import assert from "node:assert/strict";
import { test } from "node:test";
import { act, createElement as h, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { testDom } from "../../../scripts/test-dom.mjs";
import { useVercount, VercountProvider } from "../dist/index.js";

function Display() {
  const { sitePv, pagePv, siteUv } = useVercount();
  return h("output", null, `${sitePv}/${pagePv}/${siteUv}`);
}

test("server rendering has default values, and a missing provider cannot count", (t) => {
  const request = t.mock.method(globalThis, "fetch", () => assert.fail("Unexpected request"));
  assert.equal(renderToString(h(VercountProvider, { pathname: "/a" }, h(Display))), "<output>0/0/0</output>");
  assert.throws(() => renderToString(h(Display)), /within VercountProvider/);
  assert.equal(request.mock.callCount(), 0);
});

test("one StrictMode provider counts without displays and shares the active route on remount", async (t) => {
  const window = testDom(t);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  t.after(() => { delete globalThis.IS_REACT_ACT_ENVIRONMENT; });
  const requests = [];
  const pending = [];
  t.mock.method(globalThis, "fetch", (_, { body }) => {
    requests.push(new URL(JSON.parse(body).url).pathname);
    return new Promise((resolve) => pending.push(resolve));
  });

  const container = document.body;
  const root = createRoot(container);
  const render = (pathname, ...keys) => act(() => {
    root.render(h(StrictMode, null, h(
      VercountProvider, { pathname }, keys.map((key) => h(Display, { key })),
    )));
  });
  const counts = () => Array.from(container.querySelectorAll("output"), (e) => e.textContent);
  const resolve = (i, value) => act(async () => {
    pending[i](Response.json({ page_pv: value, site_pv: 91, site_uv: 5 }));
  });

  await render("/a");
  assert.deepEqual(requests, ["/a"]);
  await resolve(0, 10);
  await render("/a", 1, 2);
  assert.deepEqual(counts(), ["91/10/5", "91/10/5"]);
  await render("/a", 3);
  assert.deepEqual(counts(), ["91/10/5"]);

  window.history.pushState(null, "", "/b");
  await render("/b", 3);
  assert.deepEqual(counts(), ["0/0/0"]);
  window.history.pushState(null, "", "/a");
  await render("/a", 3);
  await resolve(2, 30);
  await resolve(1, 20);
  assert.deepEqual(counts(), ["91/30/5"]);
  assert.deepEqual(requests, ["/a", "/b", "/a"]);
  await act(() => root.unmount());
});
