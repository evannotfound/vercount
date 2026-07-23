import assert from "node:assert/strict";
import { test } from "node:test";
import {
  admitPage,
  getStoredPagePaths,
  MAX_NEW_PAGES_PER_HOST_PER_HOUR,
  MAX_TRACKED_PAGES_PER_HOST,
  setPages,
  type PageTrackingStore,
} from "./page-tracking";

class FakeStore implements PageTrackingStore {
  readonly inventory = new Set<string>();
  pageKeys: string[] = [];
  inventoryPaths: string[] = [];
  scanCalls = 0;
  setScanCalls = 0;
  ready = false;
  locked = false;
  admitted = 0;
  deniedPaths = new Set<string>();
  existingPages = new Set<string>();

  async eval(_script: string, keys: string[], args: string[]) {
    if (this.locked) {
      return 0;
    }
    if (keys[0].includes(":ready:")) {
      this.ready = true;
      return 1;
    }
    if (keys.length >= 4 && !args[0].startsWith("/")) {
      const pages = Array.from(
        new Map(
          Array.from({ length: (args.length - 2) / 2 }, (_, index) => [
            args[2 + index * 2],
            args[3 + index * 2],
          ]),
        ),
      );
      const newPaths = pages
        .map(([path]) => path)
        .filter(
          (path) =>
            !this.inventory.has(path) && !this.existingPages.has(path),
        );
      if (
        newPaths.length > 0 &&
        this.inventory.size + newPaths.length > MAX_TRACKED_PAGES_PER_HOST
      ) {
        return 0;
      }
      newPaths.forEach((path) => this.inventory.add(path));
      pages.forEach(([path]) => {
        if (this.inventory.size < MAX_TRACKED_PAGES_PER_HOST) {
          this.inventory.add(path);
        }
        this.existingPages.add(path);
      });
      return 1;
    }
    const path = args[0];
    if (this.deniedPaths.has(path)) {
      return 0;
    }
    if (this.inventory.has(path)) {
      return 1;
    }
    if (this.existingPages.has(path)) {
      if (this.inventory.size < MAX_TRACKED_PAGES_PER_HOST) {
        this.inventory.add(path);
      }
      return 1;
    }
    if (this.inventory.size >= MAX_TRACKED_PAGES_PER_HOST) {
      return 0;
    }
    if (
      args[5] === "1" &&
      this.admitted >= MAX_NEW_PAGES_PER_HOST_PER_HOUR
    ) {
      return 0;
    }
    this.inventory.add(path);
    if (args[5] === "1") {
      this.admitted += 1;
    }
    return 1;
  }

  async exists(key: string) {
    if (key.includes(":lock:")) {
      return this.locked ? 1 : 0;
    }
    if (key.includes(":ready:")) {
      return this.ready ? 1 : 0;
    }
    return this.inventoryPaths.length > 0 || this.inventory.size > 0 ? 1 : 0;
  }

  async scan() {
    this.scanCalls += 1;
    return [0, this.pageKeys] as [number, unknown[]];
  }

  async sscan() {
    const start = this.setScanCalls * 200;
    this.setScanCalls += 1;
    const allPaths = Array.from(
      new Set([...this.inventoryPaths, ...Array.from(this.inventory)]),
    );
    const paths = allPaths.slice(start, start + 200);
    const cursor = start + 200 < allPaths.length ? this.setScanCalls : 0;
    return [cursor, paths] as [number, unknown[]];
  }
}

test("page admission stops at the host tracking limit", async () => {
  const store = new FakeStore();

  for (let index = 0; index < MAX_TRACKED_PAGES_PER_HOST; index++) {
    assert.equal(
      await admitPage(store, "example.com", `/page-${index}`, false),
      true,
    );
  }

  assert.equal(await admitPage(store, "example.com", "/denied", false), false);
  assert.equal(store.inventory.size, MAX_TRACKED_PAGES_PER_HOST);
});

test("page admission limits new public paths per host", async () => {
  const store = new FakeStore();

  for (let index = 0; index < MAX_NEW_PAGES_PER_HOST_PER_HOUR; index++) {
    assert.equal(await admitPage(store, "example.com", `/page-${index}`), true);
  }

  assert.equal(await admitPage(store, "example.com", "/denied"), false);
  assert.equal(await admitPage(store, "example.com", "/page-0"), true);
  assert.equal(store.inventory.size, MAX_NEW_PAGES_PER_HOST_PER_HOUR);
});

test("existing page counters bypass the new-path budget", async () => {
  const store = new FakeStore();
  store.admitted = MAX_NEW_PAGES_PER_HOST_PER_HOUR;
  store.existingPages.add("/existing");

  assert.equal(await admitPage(store, "example.com", "/existing"), true);
  assert.equal(store.inventory.has("/existing"), true);
  assert.equal(store.admitted, MAX_NEW_PAGES_PER_HOST_PER_HOUR);
});

test("inventory reads stop at the tracking limit", async () => {
  const store = new FakeStore();
  store.ready = true;
  store.inventoryPaths = Array.from(
    { length: MAX_TRACKED_PAGES_PER_HOST + 50 },
    (_, index) => `/page-${index}`,
  );

  const paths = await getStoredPagePaths(store, "example.com");

  assert.equal(paths.length, MAX_TRACKED_PAGES_PER_HOST);
  assert.equal(store.setScanCalls, MAX_TRACKED_PAGES_PER_HOST / 200);
});

test("batch page writes are all-or-nothing", async () => {
  const store = new FakeStore();
  for (let index = 0; index < MAX_TRACKED_PAGES_PER_HOST - 1; index++) {
    store.inventory.add(`/seed-${index}`);
  }

  assert.equal(
    await setPages(store, "example.com", [
      { path: "/new-a", value: 1 },
      { path: "/new-b", value: 2 },
    ]),
    false,
  );
  assert.equal(store.inventory.has("/new-a"), false);
  assert.equal(store.inventory.has("/new-b"), false);
});

test("batch writes keep existing unindexed pages at the tracking limit", async () => {
  const store = new FakeStore();
  for (let index = 0; index < MAX_TRACKED_PAGES_PER_HOST; index++) {
    store.inventory.add(`/seed-${index}`);
  }
  store.existingPages.add("/existing");

  assert.equal(
    await setPages(store, "example.com", [{ path: "/existing", value: 8 }]),
    true,
  );
  assert.equal(store.inventory.size, MAX_TRACKED_PAGES_PER_HOST);
  assert.equal(store.inventory.has("/existing"), false);
});

test("batch writes keep existing pages in an oversized legacy inventory", async () => {
  const store = new FakeStore();
  for (let index = 0; index <= MAX_TRACKED_PAGES_PER_HOST; index++) {
    store.inventory.add(`/seed-${index}`);
  }
  store.existingPages.add("/unindexed");

  assert.equal(
    await setPages(store, "example.com", [
      { path: "/seed-0", value: 7 },
      { path: "/unindexed", value: 8 },
    ]),
    true,
  );
  assert.equal(store.inventory.size, MAX_TRACKED_PAGES_PER_HOST + 1);
  assert.equal(store.inventory.has("/unindexed"), false);
  assert.equal(
    await setPages(store, "example.com", [{ path: "/new", value: 1 }]),
    false,
  );
});

test("maintenance lock pauses page admission", async () => {
  const store = new FakeStore();
  store.locked = true;

  assert.equal(await admitPage(store, "example.com", "/page"), false);
  assert.equal(
    await setPages(store, "example.com", [
      { path: "/page-a", value: 1 },
      { path: "/page-b", value: 2 },
    ]),
    false,
  );
  assert.equal(store.inventory.size, 0);
});

test("partial inventories backfill surviving page keys before becoming ready", async () => {
  const store = new FakeStore();
  store.inventory.add("/recent");
  store.pageKeys = [
    "pv:page:example.com:/recent",
    "pv:page:example.com:/surviving",
  ];

  const paths = await getStoredPagePaths(store, "example.com");

  assert.deepEqual(new Set(paths), new Set(["/recent", "/surviving"]));
  assert.equal(store.ready, true);
});

test("page-key backfill counts unique scan results", async () => {
  const store = new FakeStore();
  store.pageKeys = [
    "pv:page:example.com:/duplicate",
    "pv:page:example.com:/duplicate",
    "pv:page:example.com:/unique",
  ];

  const paths = await getStoredPagePaths(store, "example.com");

  assert.deepEqual(new Set(paths), new Set(["/duplicate", "/unique"]));
});

test("incomplete page-key backfill does not mark the inventory ready", async () => {
  const store = new FakeStore();
  store.pageKeys = [
    "pv:page:example.com:/admitted",
    "pv:page:example.com:/denied",
  ];
  store.deniedPaths.add("/denied");

  const paths = await getStoredPagePaths(store, "example.com");

  assert.deepEqual(paths, ["/admitted"]);
  assert.equal(store.ready, false);
});

test("lazy inventory backfill admits no more than the tracking limit", async () => {
  const store = new FakeStore();
  store.pageKeys = Array.from(
    { length: MAX_TRACKED_PAGES_PER_HOST + 50 },
    (_, index) => `pv:page:example.com:/page-${index}`,
  );

  const paths = await getStoredPagePaths(store, "example.com");

  assert.equal(paths.length, MAX_TRACKED_PAGES_PER_HOST);
  assert.equal(store.inventory.size, MAX_TRACKED_PAGES_PER_HOST);
  assert.equal(store.scanCalls, 1);
  assert.equal(store.ready, false);
});
