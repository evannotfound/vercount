import assert from "node:assert/strict";
import { test } from "node:test";
import { testDom } from "../../../scripts/test-dom.mjs";

test("one Vue provider counts reactive routes independently of read-only consumers", async (t) => {
  const window = testDom(t);
  const { createApp, h, isReadonly, nextTick, ref } = await import("vue");
  const { VercountProvider, useVercount } = await import("../dist/index.js");
  const requests = [];
  const pending = [];
  t.mock.method(globalThis, "fetch", (_, { body }) => {
    requests.push(new URL(JSON.parse(body).url).pathname);
    return new Promise((resolve) => pending.push(resolve));
  });
  const display = {
    setup() {
      const { sitePv, pagePv, siteUv } = useVercount();
      assert.ok([sitePv, pagePv, siteUv].every(isReadonly));
      return () => h("output", `${sitePv.value}/${pagePv.value}/${siteUv.value}`);
    },
  };
  const pathname = ref(window.location.pathname);
  const displayKeys = ref([]);
  const app = createApp({
    render: () => h(VercountProvider, { pathname: pathname.value }, () =>
      displayKeys.value.map((key) => h(display, { key }))),
  });
  const counts = () => Array.from(document.querySelectorAll("output"), (e) => e.textContent);
  const navigate = async (url) => {
    window.history.pushState(null, "", url);
    pathname.value = window.location.pathname;
    await nextTick();
  };
  const resolve = async (i, value) => {
    pending[i](Response.json({ site_pv: 52, page_pv: value, site_uv: 9 }));
    await new Promise(setImmediate);
  };

  app.mount(document.body);
  assert.deepEqual(requests, ["/a"]);
  await resolve(0, 10);
  displayKeys.value = [1, 2];
  await nextTick();
  assert.deepEqual(counts(), ["52/10/9", "52/10/9"]);
  await navigate("/a?query#hash");
  await navigate("/b");
  assert.deepEqual(counts(), ["0/0/0", "0/0/0"]);
  await navigate("/a");
  displayKeys.value = [3];
  await resolve(2, 30);
  await resolve(1, 20);
  assert.deepEqual(counts(), ["52/30/9"]);
  assert.deepEqual(requests, ["/a", "/b", "/a"]);
  app.unmount();
});

test("Vue server rendering exposes defaults without recording", async (t) => {
  const { createSSRApp, h } = await import("vue");
  const { renderToString } = await import("vue/server-renderer");
  const { VercountProvider, useVercount } = await import("../dist/index.js");
  const fetch = t.mock.method(globalThis, "fetch", () => assert.fail("Unexpected request"));
  const display = {
    setup() {
      const { pagePv } = useVercount();
      return () => h("output", pagePv.value);
    },
  };
  const app = createSSRApp({
    render: () => h(VercountProvider, { pathname: "/a" }, () => h(display)),
  });
  assert.match(await renderToString(app), /<output>0<\/output>/);
  assert.equal(fetch.mock.callCount(), 0);
});
