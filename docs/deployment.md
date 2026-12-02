# Web and API deployment

Kamal releases the two applications independently through the existing Caddy
and shared Kamal Proxy on Toronto-03:

| Command name | Config | Service / GHCR image suffix | Public host | Container port |
| --- | --- | --- | --- | --- |
| web | `config/deploy.web.yml` | `vercount-web` | `www.vercount.one` | 3000 |
| api | `config/deploy.api.yml` | `vercount-api` | `events.vercount.one` | 8080 |

Both use the existing PostgreSQL and Redis stores. The API's direct Redis URL
and web's Redis REST credentials must reach the same counter backend. A hosting
move does not require a data migration. Both services share one host's failure
domain.

## Prerequisites

- On the deployment machine: Kamal 2.12+, Ruby, Docker/Buildx, Node 22+,
  pnpm 10.29.3 (matching the images), 1Password CLI, and `flock`.
  Install workspace dependencies with
  `pnpm install --frozen-lockfile`.
- Install the shared publishing-lock wrapper at
  `~/.local/lib/kamal-maintenance/deploy`. Its source is
  `../gpt-plus-reverse/scripts/kamal/deploy`; follow that project's
  `docs/operations/deployment.md` installation instructions and the conventions
  in `../kamal-ops/docs/deployment.md`. Runtime operation does not depend on a
  sibling checkout.
- Authenticate the deployment identity to 1Password and grant access to the
  references below. It needs GHCR publishing access and SSH access as `ubuntu`.
  Confirm that `ubuntu` and the configured `amd64` architecture match this host.
- Confirm the host already has Docker, Caddy and the shared Kamal Proxy.
  **Confirm its existing bindings are `127.0.0.1:7090` (HTTP) and
  `127.0.0.1:7091` (HTTPS)** before deploying. These are the shared standard,
  not newly allocated per-service ports. Do not reboot or reconfigure the
  shared proxy as part of an application release.
- Confirm containers can reach `https://secrets.evanovation.com` and the existing
  data stores. The deployment machine also needs database access for migrations.

## Environment and 1Password fields

Committed files contain only safe literals and references. Never replace a
reference with its resolved value or put production credentials in build args.

| File | Purpose |
| --- | --- |
| `config/env/deploy.env` | Resolve the private origin **before** Kamal evaluates ERB |
| `.kamal/secrets` | GHCR authentication and runtime Connect token |
| `config/env/web.env` | Web runtime auth, PostgreSQL and Redis REST references |
| `config/env/api.env` | API runtime direct Redis reference |
| `config/env/build.env` | Non-secret placeholders for web compilation |
| `config/env/migrate.env` | Deploy-machine-only PostgreSQL migration connection |

Provision these fields in 1Password (paths are references, not secret values):

- `op://Production/infra/ghcr-pat`
- `op://Production/vercount/production-access-token`
- `op://Production/vercount/deploy/host`
- `op://Production/vercount/auth/better-auth-secret`
- `op://Production/vercount/github/client-id`
- `op://Production/vercount/github/client-secret`
- `op://Production/vercount/postgres/url`
- `op://Production/vercount/redis/rest-url`
- `op://Production/vercount/redis/rest-token`
- `op://Production/vercount/redis/url`

Preserve existing credentials, signing keys, stores and public endpoints.
The database URL must support the existing migration command. The runtime Connect token
must be able to read the web/API runtime fields. Deployment authentication is
separate from the token injected into containers.

Both configs obtain the origin exclusively through `ENV.fetch("DEPLOY_HOST")`.
`scripts/kamal.sh` clears any inherited origin and resolves `deploy.env` with
`op run` before starting the shared wrapper. A failed reference lookup stops
the command before Kamal runs. Putting the origin in `.kamal/secrets` alone
does not make it available to configuration ERB.

Web starts with:

```sh
op run --no-masking --env-file config/env/web.env -- node apps/web/server.js
```

The API Kamal role overrides the image command with:

```sh
op run --no-masking --env-file config/env/api.env -- /app/vercount-api
```

The API image's default command remains the ordinary binary, so existing
Compose and direct environment-variable usage still work. Missing runtime
references fail startup. Runtime `--no-masking` preserves structured logs;
applications must omit credentials from logs themselves. Deployment and
migration commands retain masking. Keep deployment logs private because
infrastructure information can appear in command output.

## Local release and maintenance

Run from the repository root, with the intended release committed:

```sh
pnpm test:deploy
pnpm run deploy:web
pnpm run deploy:api
# Or web then API; a failed web release prevents the API release:
pnpm run deploy
```

Kamal builds from committed source using each service's Dockerfile. The web
image contains the standalone server, workspace dependencies, public assets and
static chunks; startup does not build the application. The API image contains
its browser script for `/js`.

Use the same entry points for maintenance so origin resolution, selected config,
and the shared publishing lock remain consistent:

```sh
pnpm run kamal:web app version
pnpm run kamal:api app logs
pnpm run kamal:web redeploy
pnpm run kamal:api rollback <known-good-version>
```

`kamal:web` and `kamal:api` accept arbitrary Kamal commands, including `setup`
when an operator has confirmed it is appropriate. Do not pass another
`--config-file`: the service entry point selects it. Avoid raw Kamal invocations
and do not set the internal `KAMAL_PUBLISH_LOCKED` marker. The shared local lock
does not coordinate publishing from other deployment machines.

### Database migrations

The executable `.kamal/hooks/pre-deploy` uses Kamal's `KAMAL_SERVICE` to select
web migrations. It rejects local changes under `apps/web/drizzle` and runs:

```sh
op run --env-file config/env/migrate.env -- pnpm run db:migrate
```

Generate and review migrations during development, then commit them with the
release. The hook applies committed migrations; it does not generate missing
migrations or check whether schema changes need a new migration. Any migration
failure stops the web release before boot. API deployments and rollback skip
database work. Drizzle validates only `DATABASE_URL`, so migration commands do
not require GitHub, auth or Redis credentials. Direct local database commands
must be supplied a development `DATABASE_URL` by the caller.

## Ingress contract

The request path is public HTTPS → Caddy → shared loopback Kamal Proxy →
application container. Caddy retains public TLS ownership. Both Kamal configs
use `ssl: false`, `forward_headers: true`, and explicit hostname routing.
Application ports are not published on the host.

The operator must configure Caddy to:

- Preserve the original `Host` and set the original HTTPS scheme in
  `X-Forwarded-Proto`.
- **Overwrite `X-Real-IP` from Caddy's trusted client address**, never from an
  arbitrary inbound header. Both apps prioritize this header for client identity.
- Sanitize incoming forwarding headers. If a CDN is used, trust only its known
  proxy ranges and derive the client address through that trusted chain.
  Strip untrusted `CF-Connecting-IP` rather than forwarding caller-supplied values.
- Restrict direct access that could bypass Caddy's header sanitation.

Keep `BETTER_AUTH_URL=https://www.vercount.one` and the existing GitHub callback
at `https://www.vercount.one/api/auth/callback/github`. Confirm secure cookies,
redirects and distinct client IPs through the complete ingress path.

## Operator cutover

Repository implementation does not deploy or change traffic. Schedule cutover
separately after the prerequisites and references are provisioned.

1. Record previous deployment targets and running versions. Keep them available
   through the rollback window; preserve the current stores.
2. Release each service on the prepared host. Verify origin routing using the
   real public Host/SNI without switching public traffic yet.
3. Verify web `/healthz` returns uncached success without authentication; API
   `/healthz` reports Redis readiness. Confirm both hosts route to the right app.
4. Check `/js`, `/log`, `/api/v1/log`, and `/api/v2/log`, counter increments,
   dashboard reads of the shared counters, GitHub sign-in, domain ownership,
   HTTPS redirects and cookies. Use a controlled test site for counter writes.
5. Check distinct clients and conflicting spoofed forwarding headers through
   Caddy; verify the trusted address is used for identity and rate limiting.
6. Move `events.vercount.one` traffic first, then `www.vercount.one`. Monitor
   readiness, errors, counters, auth and structured logs after each step.

## Rollback

For an application-only rollback, select each service and a retained compatible
version:

```sh
pnpm run kamal:web rollback <known-good-web-version>
pnpm run kamal:api rollback <known-good-api-version>
```

The hook skips migrations during rollback. Image rollback does not undo schema
changes: use backward-compatible migrations and confirm the old application can
run against the current schema. If the hosting transition fails, restore each
public hostname's previous traffic target and retain the same Redis/PostgreSQL
stores. Retire previous deployments only after the rollback window.

## Image retention

No post-deploy retention hook is installed. The shared helper defaults to
`config/deploy.yml`, which is wrong for this repository. Its current plain-YAML
reader also cannot interpret the `DEPLOY_HOST` ERB expression.

For a manual **dry run**, resolve and render only the chosen service's config
into a private temporary file, then pass that file explicitly. This command
contacts the host and GHCR; run it only during an approved operator session:

```sh
op run --env-file config/env/deploy.env -- sh -eu -c '
  umask 077
  config=$(mktemp)
  trap '\''rm -f "$config"'\'' EXIT HUP INT TERM
  ruby -rerb -e '\''print ERB.new(File.read(ARGV.fetch(0))).result'\'' \
    config/deploy.web.yml > "$config"
  node "$HOME/.local/lib/kamal-maintenance/ghcr-retention.mjs" --config "$config"
'
```

Use `config/deploy.api.yml` for API retention. The temporary file contains the
resolved origin: never commit, print or retain it. Review the dry run and retain
rollback versions before adding the helper's `--apply` flag. Apply mode uses the
shared local publishing lock and the selected application's Kamal lock.

## Verification boundaries

`pnpm test:deploy` executes the scripts with mocked 1Password, shared-wrapper,
Git and migration subprocesses, and imports the real Drizzle config using only
a test database URL. It verifies service selection, argument forwarding,
failure propagation, migration isolation and rollback skips. It does not prove
SSH, secret access, database connectivity, image boot or production ingress;
those require the operator checks above.
