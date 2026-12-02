## Context

The workspace has Next.js web in `apps/web`, shared browser packages, and an already-containerized Go API in `apps/api`. Web still uses `@vercel/functions` for rate-limit identity. Its Drizzle config imports all application environment validation. Existing API Compose and GHCR delivery must continue working.

Toronto-03 already has Caddy and a shared Kamal Proxy. `../kamal-ops` defines runtime `op run --no-masking`, separate environment contexts, and shared loopback proxy settings. Code Share/GPT Plus supply examples, not host addresses to copy.

## Goals / Non-Goals

**Goals:** Independently deploy web and API with the existing shared wrapper, keep origin addressing in 1Password, package complete production images, preserve counters and auth, and document a reversible hosting cutover.

**Non-Goals:** Live deployment or ingress changes, moving databases, automatic production CI, workers, removal of legacy web endpoints, or a new secrets platform.

## Decisions

- Use `config/deploy.web.yml` and `config/deploy.api.yml`, independent images and explicit public hostname routing. Keep shared-host service identities unique while commands/files use web and api. Reuse shared loopback bindings (standard 7090/7091), subject to operator confirmation before deployment.
- Resolve `config/env/deploy.env` through `op run` before Kamal evaluates `ENV.fetch("DEPLOY_HOST")`. `.kamal/secrets` cannot supply ERB environment variables. Public files contain only references; runtime files can ship in images. Deployment output remains masked, while web/API runtime commands explicitly disable masking.
- Package web with Next standalone output, repository-root tracing, built shared packages, static files and public assets. Run the generated monorepo server directly, not the build-on-start package script. Use non-secret build placeholders without network access to production.
- Keep the API image's ordinary binary entry point. Supply `op run` as the Kamal command so Compose users still pass ordinary env vars. Include the CLI and reference file in the runtime image.
- Use separate web/API runtime files and a database-only migration file. Make Drizzle configuration validate only DATABASE_URL. Web pre-deploy applies committed migrations; API and rollback skip them.
- Use Caddy-supplied `X-Real-IP` as the authoritative ingress identity, ahead of other forwarded headers. Caddy must overwrite it from its trusted client address and sanitize untrusted Cloudflare headers. Preserve current API fallback behavior when no trusted header is present. Remove the web Vercel helper without changing limit values.
- Add a cheap uncached web `/healthz`; retain API Redis readiness. Keep credentials out of logs instead of relying on output masking.
- Local commands resolve deployment references, invoke the installed shared publishing-lock wrapper with the selected config, and support arbitrary Kamal maintenance/rollback commands. Both-service deploy runs sequentially and stops on failure. Retention, if wired, receives the matching config and remains dry-run by default.

## Risks / Trade-offs

- Shared host outage affects both services → document the limitation; don't invent HA.
- Host bindings, SSH access, architecture and 1Password fields need operator confirmation → document prerequisites without accessing or publishing secrets.
- Build-time initialization can accidentally use production services → build with placeholders and verify images where Docker is available.
- Proxy identity errors change rate limiting → cover distinct IPs and conflicting headers with focused tests.
- Database schema rollback is not automatic → keep stores unchanged and skip migrations during app rollback.

## Migration Plan

Implementation changes repository files only. Operator provisions 1Password fields and confirms host settings, deploys both services, validates origin routing and auth, moves events then web traffic, and retains prior deployment targets for rollback. No production smoke checks or traffic changes run automatically in this task.
