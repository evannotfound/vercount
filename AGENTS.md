# AGENTS.md

## Commands

- Use `pnpm`; this is now a workspace repo with the Next.js app in `apps/web/` and packages under `packages/*`.
- Root commands (`pnpm dev`, `pnpm build`, `pnpm start`, `pnpm lint`, `pnpm db:generate`, `pnpm db:migrate`) delegate to the web app in `apps/web/`.
- Use `pnpm api:dev` and `pnpm api:build` for the Go public events service in `apps/api/`.
- Use `pnpm api:docker:build`, `pnpm api:compose`, and `pnpm api:compose:local` for the checked-in API container workflows. `compose.yaml` is the production-like GHCR path and `compose.local.yaml` is the local development path.
- Compose workflows read repo-root `.env`; direct source runs in `apps/api` read `apps/api/.env` first and then fall back to the repo-root `.env`.
- The web app bundles `apps/web/src/lib/client.js` into `apps/web/public/js/client.min.js` during app scripts. Edit `apps/web/src/lib/client.js`, not the built output.
- Shared browser-side request/cache/cookie logic lives in `packages/core`.
- `pnpm react:build` runs the React package build in `packages/react`.
- `pnpm core:build` runs the shared core package build in `packages/core`.
- The repo includes a checked-in GitHub Actions workflow for building and publishing the API image to GHCR.
- Database commands run from `apps/web/`; `apps/web/drizzle.config.ts` validates only `DATABASE_URL`, supplied by the caller.
- Use `pnpm run deploy:web`, `pnpm run deploy:api`, or `pnpm run deploy` (web then API, stop on failure). Maintenance commands use `pnpm run kamal:web <command>` or `pnpm run kamal:api <command>` through the same origin-resolution and shared-lock wrapper.
- `pnpm test:deploy` tests deployment commands and hooks with mocked external commands. Read `docs/deployment.md` before operating deployments.

## Environment

- Trust `apps/web/src/env.ts` and `apps/web/.env.example` for web env names. Required web vars are `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `DATABASE_URL`, `KV_REST_API_URL`, and `KV_REST_API_TOKEN`.
- The Go service in `apps/api/` uses the existing Redis backend through a direct connection URL and serves the public `events.vercount.one` surface.
- `CLAUDE.md` still mentions `GITHUB_ID` and `GITHUB_SECRET`; those names are stale.
- Kamal resolves `config/env/deploy.env` before evaluating `DEPLOY_HOST` in `config/deploy.web.yml` / `config/deploy.api.yml`. Never commit the resolved origin.
- Runtime reference files are `config/env/web.env` and `config/env/api.env`; runtime `op run` must use `--no-masking`. Build placeholders and deploy-machine-only migration credentials have separate files.
- The pre-deploy hook uses `KAMAL_SERVICE` to run committed migrations for web only; API and rollback skip migrations. Both services reuse the existing shared loopback Kamal Proxy, subject to operator confirmation.

## Architecture

- Main web app is the Next.js App Router site under `apps/web/src/app`; landing page is `apps/web/src/app/page.tsx`.
- Dashboard UI lives under `apps/web/src/app/dashboard/**`; `apps/web/src/app/dashboard/layout.tsx` enforces auth with `getServerSession()` and redirects to `/auth/signin`.
- Public counter client source is `apps/web/src/lib/client.js`.
- The Go service under `apps/api/` owns the public `events.vercount.one` surface for `/js`, `/log`, `/api/v1/log`, and `/api/v2/log`.
- The Next.js app still contains the existing counter utilities and dashboard/domain flows under `apps/web/src/**`.
- Authenticated dashboard JSON endpoints use the Better Call router under `apps/web/src/lib/api` mounted by `apps/web/src/app/api/[...path]/route.ts`; dashboard callers use the inferred client from `apps/web/src/lib/api/client.ts`.
- `v1` is the legacy plain-JSON API; the Next.js `v2` compatibility handler keeps its standardized envelope local to `apps/web/src/app/api/v2/log/route.ts`.
- Counter state lives in Upstash Redis via `apps/web/src/lib/kv.ts` and `apps/web/src/utils/counter.ts`. Domain ownership/auth data lives in Postgres via Drizzle in `apps/web/src/db/*`.
- `apps/web/src/utils/counter.ts` lazily initializes counters from Busuanzi on first access. Be careful not to bypass that initialization path when changing counter logic.
- Domain verification and analytics logic are centered in `apps/web/src/lib/domain-service.ts` and `apps/web/src/lib/api/endpoints/domains.ts`.
- The React hook package lives in `packages/react` and is consumed by the app via the workspace package name `@vercount/react`.

## Behavioral Gotchas

- `apps/web/next.config.js` still owns the old Next.js-side CORS and rewrite config for `/log`, `/api/v1/log`, and `/api/v2/log`, but the dedicated public host now lives in `apps/api/`.
- Rate limiting is implemented in `apps/web/src/lib/rate-limit.ts` as an 80 requests/minute sliding window per IP. Suspicious user-agent detection only logs warnings; IP blocking helpers exist but are not currently enabled.

## Code Style Preferences

- Prefer short, direct, human-like names for functions and helpers. Avoid awkwardly formal, overly clever, or uncommon wording when a simpler name would read more naturally.
- Prefer straightforward code over unnecessary abstraction. Add functionality to existing files when that keeps the code simpler; do not introduce generic helper layers or callback-heavy flows unless they clearly improve the code.
- Keep implementations small and readable. Avoid abstraction for its own sake, avoid overengineering, and avoid turning simple flows into systems.
- Preserve backward compatibility only when it is an intentional product or API requirement. Do not keep compatibility wrappers, fallback paths, or extra indirection just because older code happened to work that way.
- Avoid redundant fallback logic after inputs have already been validated. Do not add sentinel values or defensive fallback syntax unless there is a real runtime need.
- The Busuanzi fallback/bootstrapping path is intentional and should be preserved when changing counter initialization logic.

## Repo-local OpenCode Context

- The repo includes OpenSpec/OpenCode scaffolding under `.opencode/command/*`, `.opencode/skills/*`, and `openspec/config.yaml`.
- `openspec/config.yaml` declares a `spec-driven` workflow. If the user asks for OpenSpec work, follow that flow instead of inventing a new artifact process.
