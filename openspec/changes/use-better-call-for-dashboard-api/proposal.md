## Why

The dashboard currently relies on repeated Next.js route glue, manual `fetch` calls, and a generic `{ status, message, data }` response formatter that does not provide end-to-end request or response types. Better Call can make the authenticated dashboard API smaller and type-safe while keeping the public counter service and its compatibility contracts independent.

## What Changes

- Add a shared Better Call router and inferred client for authenticated dashboard JSON APIs under the existing `/api` paths.
- Migrate the domain, analytics, page, verification, and unlink dashboard operations from individual Next.js route handlers to typed Better Call endpoints with Zod validation.
- Add shared authenticated endpoint context backed by the existing Better Auth session.
- **BREAKING** Replace the internal `{ status, message, data }` success envelope with direct domain-specific payloads and update all dashboard callers in the same change.
- **BREAKING** Require domain verification to operate on a domain owned by the signed-in user and remove the ignored `verificationCode` request field.
- **BREAKING** Remove the unused `DELETE /api/domains/pages` method while retaining the used monitored-page removal endpoint.
- Remove the generic `apps/web/src/lib/api-response.ts` formatter; keep the public v2 counter envelope explicit and local to its compatibility route.
- Keep Better Auth, public counter v1/v2 routes, the Go public service, CORS behavior, and counter semantics outside the Better Call migration.

## Capabilities

### New Capabilities
- `typed-dashboard-api`: Defines the authenticated Better Call router, typed dashboard client, direct response contracts, validation, authorization, and coexistence with special-purpose API routes.

### Modified Capabilities

None.

## Impact

- Affected code: `apps/web/src/lib/api/**`, `apps/web/src/app/api/domains/**`, the dashboard pages under `apps/web/src/app/dashboard/**`, `apps/web/src/lib/domain-service.ts`, and the Next.js v2 compatibility handler.
- Affected API: authenticated `/api/domains*` response bodies and the domain verification request body change; one unused authenticated DELETE method is removed.
- Dependencies: `better-call` becomes a direct web-app dependency at the version already paired with Better Auth.
- Unaffected systems: the Go service, Redis key and counter behavior, Better Auth routes, and public `/log`, `/api/v1/log`, and `/api/v2/log` contracts.
