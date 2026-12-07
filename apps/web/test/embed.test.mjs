import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { testDom } from "../../../scripts/test-dom.mjs";

const script = readFileSync(new URL("../public/js/client.min.js", import.meta.url), "utf8");

test("the built embed renders both kinds of IDs and keeps fallback data on its own page", async (t) => {
  const window = testDom(t);
  const { document, localStorage } = window;
  const requests = [];
  const load = async (path, response) => {
    window.history.replaceState(null, "", path);
    document.body.innerHTML = ["busuanzi", "vercount"].map((id) =>
      `<span id="${id}_container_page_pv"><span id="${id}_value_page_pv">Loading</span></span>`,
    ).join("");
    runInNewContext(script, {
      window, document, localStorage, URL, AbortController, setTimeout, clearTimeout,
      console: { warn() {} },
      fetch: async (_, { body }) => {
        requests.push(new URL(JSON.parse(body).url).pathname);
        return response;
      },
    });
    document.dispatchEvent(new window.Event("DOMContentLoaded"));
    await new Promise(setImmediate);
    return Array.from(document.body.children, ({ textContent, style }) => [textContent, style.display]);
  };

  assert.deepEqual(await load("/a", Response.json({ page_pv: 7 })), [["7", "inline"], ["7", "inline"]]);
  window.history.pushState(null, "", "/b");
  window.dispatchEvent(new window.Event("popstate"));
  assert.deepEqual(requests, ["/a"]);
  assert.deepEqual(await load("/b", new Response(null, { status: 503 })), [["Loading", "none"], ["Loading", "none"]]);
  assert.deepEqual(await load("/a", new Response(null, { status: 503 })), [["7", "inline"], ["7", "inline"]]);
  assert.deepEqual(requests, ["/a", "/b", "/a"]);
});
