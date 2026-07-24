## 1. Better Call foundation

- [x] 1.1 Add `better-call` 1.3.5 as a direct `apps/web` dependency and update the pnpm lockfile without unrelated upgrades.
- [x] 1.2 Create the API auth context with a Better Auth request-header session lookup and shared middleware that returns HTTP 401 for anonymous callers without erasing endpoint response types.
- [x] 1.3 Create the explicit endpoint registry and Better Call router at base path `/api`, disable the default OpenAPI route, and add non-sensitive unexpected-error logging and JSON handling.
- [x] 1.4 Create the inferred path-based Better Call client and small client error/data guards compatible with the 1.3.5 `{ data, error }` result type.
- [x] 1.5 Mount the shared router from `apps/web/src/app/api/[...path]/route.ts` for the HTTP methods used by the dashboard API.

## 2. Domain security and endpoint contracts

- [x] 2.1 Change `domainService.verifyDomain` to accept the authenticated user ID and domain ID, query ownership before verification, and remove the ignored verification-code argument.
- [x] 2.2 Define Zod body and query schemas for every supported `/api/domains*` operation and add narrow ISO timestamp serialization for returned domain records.
- [x] 2.3 Implement typed list-domain and add-domain endpoints with direct success payloads and mapped domain-service errors.
- [x] 2.4 Implement typed analytics read and update endpoints while preserving ownership checks, Redis writes, expiration behavior, and page tracking conflict details.
- [x] 2.5 Implement typed stored-page listing and monitored-page removal endpoints while preserving stale-path pruning and KV data retention behavior.
- [x] 2.6 Implement typed verification-method, owned-domain verification, and unlink endpoints with direct payloads and appropriate 400/404 error outcomes.
- [x] 2.7 Leave `DELETE /api/domains/pages` out of the registry and retain `DELETE /api/domains/monitored-page` as the supported removal operation.

## 3. Typed dashboard callers

- [x] 3.1 Migrate the dashboard overview domain load to the inferred client and direct `{ domains }` payload.
- [x] 3.2 Migrate the analytics page domain, counter, path, counter-update, and monitored-page calls to typed body/query options and direct payloads.
- [x] 3.3 Migrate the domains page list, add, verification-method, verify, and unlink calls to the inferred client and endpoint-specific result messages.
- [x] 3.4 Ensure a failed verification-method update stops the verification flow and remove all dashboard checks for the legacy success envelope.

## 4. Legacy handler and formatter removal

- [x] 4.1 Remove the superseded `apps/web/src/app/api/domains/**/route.ts` handlers after all supported operations are registered in Better Call.
- [x] 4.2 Replace `api-response.ts` usage in the Next.js `/api/v2/log` handler with route-local response shaping that preserves its exact envelopes, details, statuses, headers, and CORS behavior.
- [x] 4.3 Delete `apps/web/src/lib/api-response.ts` and verify no application import or legacy envelope parsing remains.
- [x] 4.4 Update `AGENTS.md` to document the Better Call dashboard API boundary and the route-local public v2 compatibility envelope.

## 5. Tests and validation

- [x] 5.1 Add a focused web API test command and handler tests using mocked Better Auth and domain dependencies without requiring live PostgreSQL or Redis services.
- [x] 5.2 Test anonymous rejection, Zod validation failures, direct success payloads, ISO domain timestamps, and expected API error statuses and messages.
- [x] 5.3 Test that verification passes the authenticated user ID, rejects an unowned domain without running external verification, and no longer requires a client verification code.
- [x] 5.4 Test or directly verify that the removed pages DELETE method is unregistered and concrete Better Auth and public counter routes take precedence over the `/api` catch-all.
- [x] 5.5 Run the new API tests, existing counter tests, web lint, and production build; resolve only failures introduced by this change.
- [ ] 5.6 Smoke-test authenticated dashboard workflows and confirm `/api/v1/log` remains plain JSON while `/api/v2/log` preserves its established envelope and CORS behavior.
