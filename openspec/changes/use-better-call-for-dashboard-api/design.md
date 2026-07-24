## Context

The web dashboard currently calls seven colocated Next.js route files under `apps/web/src/app/api/domains`. Those handlers repeatedly read a Better Auth session, parse untyped bodies and queries, map errors into `apps/web/src/lib/api-response.ts`, and return a generic `{ status, message, data }` envelope. The three dashboard pages then repeat manual `fetch`, JSON parsing, envelope checks, and locally maintained response assumptions.

The repository already uses Better Auth, whose installed dependency graph contains Better Call 1.3.5, and the neighboring Code Share and SaaS Boilerplate projects demonstrate two relevant patterns: a shared web-standard router with a path-based inferred client, and small authenticated endpoint factories. Better Call is appropriate for the authenticated JSON application API, but the public counter routes have external compatibility, CORS, and legacy response requirements that should remain independent.

The migration must coexist with concrete Next.js handlers for `/api/auth/*`, `/api/v1/log`, and `/api/v2/log`. It must also preserve Redis counter behavior, Busuanzi initialization, page tracking limits, PostgreSQL ownership data, and the production Go service.

## Goals / Non-Goals

**Goals:**
- Replace the generic dashboard response formatter and manual dashboard API calls with Better Call endpoints and an inferred client.
- Keep supported authenticated `/api/domains*` paths and methods stable while changing their internal success response bodies to direct payloads.
- Validate endpoint bodies and queries with Zod.
- Centralize session enforcement in a small Better Call auth middleware.
- Enforce ownership during domain verification and remove its ignored request field.
- Preserve useful endpoint-specific messages and HTTP status intent.
- Keep the public v2 envelope as a narrow compatibility contract rather than an application-wide convention.
- Add focused contract tests without introducing a generic API framework on top of Better Call.

**Non-Goals:**
- Do not migrate Better Auth routes into Better Call.
- Do not migrate the public `/log`, `/api/v1/log`, or `/api/v2/log` protocols into Better Call.
- Do not change the Go public service, Redis keys, counter semantics, TTLs, page admission limits, or Busuanzi initialization.
- Do not redesign `domainService` or move all route-embedded domain logic into a new service layer.
- Do not add endpoint auto-discovery, generated client wrappers, generic CRUD factories, or a permissions framework.
- Do not preserve the old authenticated success envelope for untracked callers.

## Decisions

### Mount one Better Call router at `/api`

Add `apps/web/src/app/api/[...path]/route.ts` and configure one router with `basePath: "/api"`. Register the supported domain endpoints at their current paths, such as `/domains`, `/domains/analytics`, and `/domains/verify`. Concrete Next.js routes for Better Auth and public counter versions remain in place and take precedence over the catch-all.

Disable Better Call's OpenAPI endpoint explicitly. Better Call 1.3.5 enables an API reference route by default, and this migration should not expose an undocumented endpoint.

Alternatives considered:
- Mount under `/api/rpc`: clean separation, but needlessly changes every dashboard URL and duplicates the existing namespace.
- Use one router per domain path: keeps files near routes, but fragments the inferred client and repeats setup.
- Migrate every API route: rejected because public counter and auth routes have different owners and contracts.

### Declare Better Call 1.3.5 directly

Add Better Call as a direct web-app dependency at version 1.3.5, matching the version already required by the installed Better Auth release. Do not upgrade Better Auth or introduce a second Better Call version as part of this change.

Better Call 1.3.5 returns a discriminated `{ data, error }` client result by type. The client module will expose the raw inferred path client plus small error/data guards like the mature Code Share implementation instead of relying on `throw: true`, whose global type inference is improved only in later Better Call versions.

Alternatives considered:
- Upgrade Better Auth and Better Call together: unrelated dependency churn with no product requirement.
- Rely on Better Call transitively: package imports should be backed by a direct dependency.
- Add manually scoped wrappers for every endpoint: readable for a two-endpoint sample, but duplicates paths and adds maintenance for this larger API surface.

### Use one auth middleware and direct endpoint definitions

Create a small `requireUser` middleware that calls `auth.api.getSession` with the Better Call request headers, throws `APIError(401)` when no user is present, and adds the session and user to endpoint context. Each endpoint uses Better Call's direct `createEndpoint` API with `use: [requireUser]`.

Better Call 1.3.5's `createEndpoint.create` factory erases handler return types to `any`, which would also erase inferred client response types. Direct endpoint definitions preserve both middleware context and handler return inference without adding a custom generic wrapper.

Keep the migrated operations in a direct `endpoints/domains.ts` module and compose them through an explicit endpoint registry. Existing `domainService`, database, KV, and counter utilities remain the sources of domain behavior. Route-embedded logic can move into the endpoint module without a parallel service refactor.

Alternatives considered:
- Continue calling `getServerSession()` inside every endpoint: preserves repetition and couples endpoint code to Next's ambient headers.
- Use `createEndpoint.create` for a protected factory: concise, but loses response inference in the installed Better Call types.
- Add a custom typed endpoint factory: restores inference but adds a generic wrapper around the library for minimal repetition savings.
- Put database and every service into generic context: unnecessary indirection for imports that already have clear ownership.
- Create resource or CRUD factories: the operations have distinct validation, Redis, and verification behavior.

### Return direct success payloads and standard Better Call errors

Each endpoint returns its domain payload directly. Endpoint-specific `message` fields remain only where the dashboard displays operation feedback. Expected failures use `APIError` with the established 400, 401, 404, 409, or 500 intent; Zod handles malformed bodies and queries. Unexpected router errors are logged with method and URL and return a non-sensitive JSON 500 message.

The three dashboard pages switch all domain calls to the inferred path client, use typed `body` and `query` options, inspect the Better Call client result, and consume `result.data` directly. The migration updates all repository callers in one change rather than keeping a compatibility wrapper.

Alternatives considered:
- Preserve `{ status, message, data }` inside Better Call: retains the boilerplate this change is intended to remove and weakens the inferred return shape.
- Configure every call to throw: concise at runtime, but Better Call 1.3.5 does not accurately reflect global throw behavior in the client return type.

### Serialize domain timestamps at the endpoint boundary

Map domain `createdAt` and `updatedAt` values to ISO strings before returning them. Better Call 1.3.5 infers the handler's TypeScript return type directly while its HTTP response JSON-stringifies `Date`; explicit conversion keeps inferred client types aligned with browser runtime values.

Alternatives considered:
- Return Drizzle records unchanged: works at runtime but tells client code the timestamp is a `Date` when it is a string.
- Add a general serialization framework: disproportionate for two known timestamp fields.

### Make verification ownership part of the domain operation

Change `domainService.verifyDomain` to accept `userId` and `domainId`, query by both values, and only then perform DNS or file verification. Remove the `verificationCode` argument because the service already reads the stored code used for external verification. The Better Call endpoint accepts only `domainId` and passes the authenticated user ID.

This places the security check next to the operation rather than relying only on transport code. A domain that is absent or owned by another user is treated as unavailable and is not verified.

Alternatives considered:
- Check ownership only in the endpoint: easier to bypass from a future server-side caller.
- Preserve the ignored request field: creates a misleading security contract and unnecessary client input.

### Keep the public v2 envelope route-local

After authenticated endpoints stop importing `api-response.ts`, remove that shared file. Replace its use in the Next.js `/api/v2/log` compatibility handler with direct or small route-local response shaping that preserves the exact public v2 success/error envelope, status behavior, details, and CORS headers.

The v1 handler and Go service remain untouched. The distinction is intentional: the public envelope is an external protocol requirement, not the default shape for application APIs.

Alternatives considered:
- Keep `api-response.ts` only for v2: its generic name and exported helpers continue to imply an application-wide convention.
- Migrate v2 to Better Call: risks its public cross-origin compatibility without giving the dashboard typed-client value.
- Remove the Next.js compatibility route because Go owns production: outside scope and inconsistent with the checked-in compatibility surface.

### Remove only the confirmed duplicate method

Do not register `DELETE /domains/pages`, which has no repository caller and overlaps the used `/domains/monitored-page` operation. Continue registering `GET /domains/pages` and `DELETE /domains/monitored-page` with their existing KV-preserving semantics.

## Risks / Trade-offs

- [An untracked caller depends on the old dashboard envelope or removed DELETE method] -> Treat the authenticated API break as intentional, update every repository caller atomically, and document it in the proposal and release notes if needed.
- [The `/api` catch-all intercepts auth or public counter requests] -> Keep concrete route files, verify route precedence with a production build, and smoke-test each special-purpose path.
- [Inferred output types diverge from serialized JSON] -> Convert domain timestamps to ISO strings before endpoint return and cover them in a contract test.
- [Validation changes permissive legacy input behavior] -> Define schemas around actual dashboard inputs and test missing, invalid, and valid cases explicitly.
- [Authorization hardening blocks a previously accepted verification request] -> This is intentional; test owned and unowned domain IDs and return a non-disclosing unavailable response.
- [Large endpoint migration obscures business regressions] -> Preserve existing domain, Redis, and counter calls; organize by operation; add focused handler tests and perform dashboard smoke tests.
- [Better Call or Better Auth dependency resolution changes] -> Pin the direct dependency to the already installed 1.3.5 peer version and avoid unrelated lockfile updates.

## Migration Plan

1. Add the direct dependency and Better Call router, auth context, endpoint registry, client, and catch-all mount.
2. Implement and test migrated domain endpoints against existing domain, database, KV, and counter behavior.
3. Harden `domainService.verifyDomain` and update the verification endpoint contract.
4. Move all three dashboard pages to the typed client and direct payloads.
5. Remove the old domain route files and the duplicate pages DELETE method.
6. Localize the public v2 envelope, remove `api-response.ts`, and update repository guidance.
7. Run API tests, existing counter tests, lint, build, and authenticated/public route smoke checks.

Rollback requires restoring the old domain route files and dashboard fetch calls, removing the catch-all router and direct dependency, restoring the shared formatter, and reverting the verification signature. The public Go service and stored data require no rollback.

## Open Questions

None. The response contract, verification hardening, removed method, version choice, and public-route boundary were resolved during exploration.
