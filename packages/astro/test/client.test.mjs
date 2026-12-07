import assert from "node:assert/strict";
import { test } from "node:test";
import { testDom } from "../../../scripts/test-dom.mjs";

const markup = '<output data-vercount="page_pv">0</output>'.repeat(2);

test("the Astro script counts a document load without ClientRouter", async (t) => {
  testDom(t);
  document.body.innerHTML = markup;
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ page_pv: 12 }));
  await import("../src/client.js?document");
  await new Promise(setImmediate);
  assert.equal(fetch.mock.callCount(), 1);
  assert.deepEqual(Array.from(document.body.children, (e) => e.textContent), ["12", "12"]);
});

test("Astro re-queries swapped markers, ignores duplicate events and never renders old routes", async (t) => {
  const window = testDom(t);
  const requests = [];
  const pending = [];
  t.mock.method(globalThis, "fetch", (_, { body }) => {
    requests.push(new URL(JSON.parse(body).url).pathname);
    return new Promise((resolve) => pending.push(resolve));
  });
  const swap = (url) => {
    window.history.pushState(null, "", url);
    document.body.innerHTML = markup;
  };
  const pageLoad = () => document.dispatchEvent(new window.Event("astro:page-load"));
  const resolve = async (i, value) => {
    pending[i](Response.json({ page_pv: value }));
    await new Promise(setImmediate);
  };
  const counts = () => Array.from(document.body.children, (e) => e.textContent);

  document.body.innerHTML = markup;
  await import("../src/client.js?router");
  pageLoad();
  swap("/b");
  await resolve(0, 10);
  assert.deepEqual(counts(), ["0", "0"]);
  pageLoad();
  await resolve(1, 20);
  assert.deepEqual(counts(), ["20", "20"]);
  swap("/b?query#hash");
  pageLoad();
  assert.deepEqual(counts(), ["20", "20"]);
  swap("/a");
  pageLoad();
  await resolve(2, 30);
  assert.deepEqual(counts(), ["30", "30"]);
  assert.deepEqual(requests, ["/a", "/b", "/a"]);
});
