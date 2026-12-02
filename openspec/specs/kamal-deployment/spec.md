## Purpose

Define independent web and API deployments on existing Caddy/Kamal infrastructure, with private origin resolution and separate build, runtime, and migration environments.

## Requirements

### Requirement: Independent service deployments
The repository SHALL support separate web and API Kamal releases through the existing shared deployment wrapper, with explicit public host routing and the host's existing loopback proxy bindings.

#### Scenario: Deploy one service
- **WHEN** the operator selects web or API
- **THEN** only that service's configuration and image are deployed

#### Scenario: Combined release fails
- **WHEN** the first deployment in a combined release fails
- **THEN** the command stops without deploying the second service

### Requirement: Private origin resolution
The deployment target SHALL be resolved from a committed 1Password reference before Kamal configuration evaluation. Public configuration SHALL NOT contain the resolved origin address or credentials.

#### Scenario: Missing deployment reference
- **WHEN** 1Password cannot resolve the origin reference
- **THEN** deployment stops before Kamal connects to a host

### Requirement: Separate environment contexts
Web and API SHALL resolve runtime reference files with `op run --no-masking`. Build configuration SHALL use safe placeholders where only module initialization needs values. Migration configuration SHALL require only database credentials.

#### Scenario: Runtime secret unavailable
- **WHEN** runtime reference resolution fails
- **THEN** startup fails without a local secret fallback

#### Scenario: Structured runtime logs
- **WHEN** either runtime emits JSON
- **THEN** 1Password output masking does not rewrite the emitted fields

### Requirement: Complete production images
Web SHALL run a built standalone server with workspace dependencies, public assets and static chunks without rebuilding at startup. API SHALL retain its bundled browser script and ordinary environment-variable startup.

#### Scenario: Existing API container usage
- **WHEN** the API image is started with REDIS_URL outside Kamal
- **THEN** it starts without requiring 1Password configuration

#### Scenario: Web readiness
- **WHEN** an unauthenticated caller requests web `/healthz`
- **THEN** it receives an uncached successful process-readiness response rather than an auth redirect

### Requirement: Service-scoped migrations
The web deployment SHALL apply committed database migrations before application boot. API deployment and application rollback SHALL NOT run database migrations.

#### Scenario: API deployment or rollback
- **WHEN** the hook is invoked for API deployment or rollback
- **THEN** no migration command is executed

### Requirement: Trusted ingress identity
Web and API SHALL use the ingress-supplied X-Real-IP ahead of other forwarded headers for client identity, with the deployment documentation requiring Caddy to overwrite this header from its trusted client address. Existing rate limits SHALL remain unchanged.

#### Scenario: Conflicting incoming forwarding headers
- **WHEN** X-Real-IP and another forwarded IP header differ
- **THEN** the application uses X-Real-IP for rate-limit identity

### Requirement: Reversible hosting transition
Documentation SHALL describe separate provisioning, cutover and rollback steps with unchanged Redis/Postgres stores and public domains. Repository implementation SHALL NOT perform a production deployment or traffic switch.

#### Scenario: Operator rolls back hosting
- **WHEN** the operator restores a previous application version or traffic target
- **THEN** existing shared counter and account data remain in the same stores
