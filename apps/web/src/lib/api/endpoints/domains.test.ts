import assert from "node:assert/strict";
import test from "node:test";

function setRequiredEnv() {
  process.env.GITHUB_CLIENT_ID ??= "github-client";
  process.env.GITHUB_CLIENT_SECRET ??= "github-secret";
  process.env.BETTER_AUTH_URL ??= "http://localhost:3000";
  process.env.BETTER_AUTH_SECRET ??=
    "e6c0b3288e156980903200eb6481886cf1cb48dc4dc00f7a1439f82d0a7ef490";
  process.env.DATABASE_URL ??= "postgres://user:pass@localhost:5432/test";
  process.env.KV_REST_API_URL ??= "https://redis.example.com";
  process.env.KV_REST_API_TOKEN ??= "redis-token";
}

let modulesPromise: ReturnType<typeof importModules> | undefined;

function loadModules() {
  setRequiredEnv();
  modulesPromise ??= importModules();
  return modulesPromise;
}

async function importModules() {
  const [routerModule, authModule, domainModule, dbModule, v2Module] =
    await Promise.all([
      import("@/lib/api/router"),
      import("@/lib/auth"),
      import("@/lib/domain-service"),
      import("@/db"),
      import("@/app/api/v2/log/route"),
    ]);

  return {
    apiRouter: routerModule.apiRouter,
    auth: authModule.auth,
    domainService: domainModule.domainService,
    db: dbModule.db,
    v2: v2Module,
  };
}

const session = {
  user: {
    id: "user_1",
  },
};

test("dashboard endpoints reject anonymous callers", async (t) => {
  const { apiRouter, auth, domainService } = await loadModules();
  t.mock.method(auth.api, "getSession", async () => null);
  const getDomains = t.mock.method(
    domainService,
    "getDomains",
    async () => ({ success: true, domains: [] }) as never,
  );

  const response = await apiRouter.handler(
    new Request("http://localhost/api/domains"),
  );

  assert.equal(response.status, 401);
  assert.deepEqual(await response.json(), { message: "Unauthorized" });
  assert.equal(getDomains.mock.callCount(), 0);
});

test("domain list returns a direct payload with ISO timestamps", async (t) => {
  const { apiRouter, auth, domainService } = await loadModules();
  t.mock.method(auth.api, "getSession", async () => session as never);
  t.mock.method(
    domainService,
    "getDomains",
    async () =>
      ({
        success: true,
        domains: [
          {
            id: "domain_1",
            name: "example.com",
            verified: false,
            verificationCode: "verify_1",
            verificationType: "DNS",
            userId: "user_1",
            createdAt: new Date("2026-07-24T10:00:00.000Z"),
            updatedAt: new Date("2026-07-24T11:00:00.000Z"),
            counters: {
              sitePv: 4,
              siteUv: 2,
              pageViews: [{ path: "/", views: 4 }],
            },
          },
        ],
      }) as never,
  );

  const response = await apiRouter.handler(
    new Request("http://localhost/api/domains"),
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.domains[0].createdAt, "2026-07-24T10:00:00.000Z");
  assert.equal(body.domains[0].updatedAt, "2026-07-24T11:00:00.000Z");
  assert.equal("status" in body, false);
  assert.equal("data" in body, false);
});

test("invalid domain input is rejected before the operation runs", async (t) => {
  const { apiRouter, auth, domainService } = await loadModules();
  t.mock.method(auth.api, "getSession", async () => session as never);
  const addDomain = t.mock.method(
    domainService,
    "addDomain",
    async () => ({ success: true, domain: [] }) as never,
  );

  const response = await apiRouter.handler(
    new Request("http://localhost/api/domains", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    }),
  );

  assert.equal(response.status >= 400 && response.status < 500, true);
  assert.equal(addDomain.mock.callCount(), 0);
});

test("domain errors retain their status and client message", async (t) => {
  const { apiRouter, auth, domainService } = await loadModules();
  t.mock.method(auth.api, "getSession", async () => session as never);
  t.mock.method(
    domainService,
    "getDomains",
    async () => ({ success: false, message: "Failed to get domains" }) as never,
  );

  const response = await apiRouter.handler(
    new Request("http://localhost/api/domains"),
  );

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    message: "Failed to get domains",
  });
});

test("verification uses the authenticated user and needs only a domain ID", async (t) => {
  const { apiRouter, auth, domainService } = await loadModules();
  t.mock.method(auth.api, "getSession", async () => session as never);
  const verifyDomain = t.mock.method(
    domainService,
    "verifyDomain",
    async (userId, domainId) => {
      assert.equal(userId, "user_1");
      assert.equal(domainId, "domain_1");
      return { success: true, message: "Domain verified" } as never;
    },
  );

  const response = await apiRouter.handler(
    new Request("http://localhost/api/domains/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ domainId: "domain_1" }),
    }),
  );

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    verified: true,
    domainId: "domain_1",
    message: "Domain verified",
  });
  assert.equal(verifyDomain.mock.callCount(), 1);
});

test("unowned domains are rejected before external verification", async (t) => {
  const { domainService, db } = await loadModules();
  t.mock.method(db.query.domains, "findFirst", async () => undefined);
  const verifyDns = t.mock.method(
    domainService,
    "verifyDomainViaDNS",
    async () => ({ success: true }) as never,
  );
  const verifyFile = t.mock.method(
    domainService,
    "verifyDomainViaFile",
    async () => ({ success: true }) as never,
  );

  const result = await domainService.verifyDomain("user_1", "other_domain");

  assert.deepEqual(result, { success: false, message: "Domain not found" });
  assert.equal(verifyDns.mock.callCount(), 0);
  assert.equal(verifyFile.mock.callCount(), 0);
});

test("duplicate and special-purpose paths are absent from the router", async () => {
  const { apiRouter } = await loadModules();
  const requests = [
    new Request("http://localhost/api/domains/pages", { method: "DELETE" }),
    new Request("http://localhost/api/auth/get-session"),
    new Request("http://localhost/api/v1/log"),
    new Request("http://localhost/api/v2/log"),
  ];

  for (const request of requests) {
    const response = await apiRouter.handler(request);
    assert.equal(response.status, 404);
  }
});

test("v2 preflight preserves its envelope and CORS headers", async () => {
  const { v2 } = await loadModules();
  const response = await v2.OPTIONS();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("access-control-allow-origin"), "*");
  assert.equal(
    response.headers.get("access-control-allow-methods"),
    "GET, HEAD, POST, OPTIONS",
  );
  assert.deepEqual(await response.json(), {
    status: "success",
    message: "CORS preflight successful",
    data: { message: "OK" },
  });
});
