import assert from "node:assert/strict";
import test from "node:test";
import { GET } from "./route";

test("healthz reports uncached process readiness without credentials", async () => {
  const response = GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { service: "web", status: "ready" });
});
