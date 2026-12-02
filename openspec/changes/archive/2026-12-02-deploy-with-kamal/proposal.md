## Why

Vercount should support hosting web and API on the existing Toronto-03 Caddy/Kamal infrastructure without relying on Vercel. Its public repository must remain reproducible without publishing the origin address or credentials.

## What Changes

- Add independent web/API Kamal deployments and a standalone web image, preserving existing API image and Compose usage.
- Resolve the origin address from 1Password before reading Kamal configuration. Commit only safe literals and secret references.
- Resolve runtime secrets with `op run --no-masking`, isolate web migrations, and provide local deployment commands using the shared wrapper.
- Replace Vercel-specific client-IP handling with an explicit trusted ingress contract and add web readiness.
- Document deployment, cutover, and rollback without deploying, changing DNS/Caddy, or retiring Vercel during implementation.

## Capabilities

### New Capabilities
- `kamal-deployment`: Independent container releases, private deployment target resolution, runtime environment boundaries, and trusted ingress.

### Modified Capabilities

None. Existing public counter and API image contracts remain intact.

## Impact

Web Docker packaging, Next configuration, request IP handling, Drizzle configuration, API runtime packaging, deployment scripts/hooks, and documentation. Redis/PostgreSQL data and public domains stay unchanged. Automated production CI deployment, data migration, and live cutover are out of scope.
