import assert from "node:assert/strict";
import { test } from "node:test";
import { testDom } from "../../../scripts/test-dom.mjs";
import { createVercount, getCachedCounterData } from "../dist/index.js";

test("explicit pathname reports count visits, but stale responses cannot replace the current page", async (t) => {
  const window = testDom(t, "https://example.test/a?from=home#intro");
  const requests = [];
  const pending = [];
  t.mock.method(globalThis, "fetch", (url, { method, body }) => {
    requests.push([url, method, JSON.parse(body)]);
    return new Promise((resolve) => pending.push(resolve));
  });

  const owner = createVercount();
  const seen = [];
  const stop = owner.subscribe(({ data }) => seen.push(data.page_pv));
  const first = owner.visit("/a");
  window.history.replaceState(null, "", "/a?from=another#details");
  await owner.visit(window.location.pathname);
  window.history.pushState(null, "", "/b");
  const second = owner.visit("/b");
  window.history.pushState(null, "", "/a");
  const third = owner.visit("/a");

  assert.deepEqual(
    requests,
    [
      { url: "https://example.test/a?from=home#intro", isNewUv: true },
      { url: "https://example.test/b", isNewUv: false },
      { url: "https://example.test/a", isNewUv: false },
    ].map((body) => ["https://events.vercount.one/api/v2/log", "POST", body]),
  );
  assert.equal(document.cookie, "vercount_uv_example_test=1");
  pending[2](Response.json({ status: "success", data: { page_pv: 30 } }));
  await third;
  pending[0](Response.json({ page_pv: 10 }));
  pending[1](Response.json({ page_pv: 20 }));
  await Promise.all([first, second]);
  assert.deepEqual(seen, [0, 0, 0, 0, 30]);
  assert.equal(getCachedCounterData("https://example.test/a?again=1#hash").page_pv, 30);
  assert.equal(getCachedCounterData("https://example.test/b"), null);
  assert.equal(getCachedCounterData("https://other.test/a"), null);
  stop();
  assert.equal(requests.length, 3);
  window.history.pushState(null, "", "/c");
  const fourth = owner.visit("/c");
  pending[3](Response.json({ page_pv: 40 }));
  await fourth;
  assert.equal(owner.getSnapshot().data.page_pv, 40);
  assert.deepEqual(seen, [0, 0, 0, 0, 30]);
});

test("failed visits keep only their own cached or default values without retrying", async (t) => {
  const window = testDom(t);
  window.localStorage.setItem("visitorCountData", '{"page_pv":999}');
  const errors = [];
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    return calls === 1 ? Response.json({ page_pv: 14 }) : new Response(null, { status: 503 });
  });

  const owner = createVercount({ onError: (error) => errors.push(error.message) });
  await owner.visit("/a");
  window.history.pushState(null, "", "/b");
  await owner.visit("/b");
  assert.equal(owner.getSnapshot().data.page_pv, 0);
  window.history.pushState(null, "", "/a");
  await owner.visit("/a");
  assert.equal(owner.getSnapshot().data.page_pv, 14);
  assert.deepEqual(errors, ["HTTP 503", "HTTP 503"]);
  assert.equal(calls, 3);
});
