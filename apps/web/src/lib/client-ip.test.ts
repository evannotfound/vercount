import assert from "node:assert/strict";
import test from "node:test";
import { clientIP } from "./client-ip";

test("ingress identity takes precedence over other forwarded addresses", () => {
  const headers = new Headers({
    "x-real-ip": "203.0.113.10",
    "cf-connecting-ip": "192.0.2.1",
    "x-forwarded-for": "192.0.2.2, 192.0.2.3",
  });
  assert.equal(clientIP(headers), "203.0.113.10");
  headers.set("x-real-ip", "203.0.113.11");
  assert.equal(clientIP(headers), "203.0.113.11");
});

test("forwarded-only and local requests retain their identity fallback", () => {
  assert.equal(clientIP(new Headers({
    "x-forwarded-for": " 2001:db8::1, 192.0.2.3",
  })), "2001:db8::1");
  assert.equal(clientIP(new Headers()), "127.0.0.1");
});
