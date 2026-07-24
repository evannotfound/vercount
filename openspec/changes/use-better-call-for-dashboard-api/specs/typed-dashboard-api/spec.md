## ADDED Requirements

### Requirement: Shared typed dashboard API
The web application SHALL expose authenticated dashboard JSON operations through one Better Call router and an inferred Better Call client while retaining the existing `/api/domains*` URL paths and HTTP methods unless explicitly removed by this change.

#### Scenario: Dashboard caller invokes a read endpoint
- **WHEN** dashboard code requests domains, analytics, or stored page paths
- **THEN** it SHALL call the inferred Better Call client with a typed query when the operation requires one

#### Scenario: Dashboard caller invokes a write endpoint
- **WHEN** dashboard code adds a domain, updates analytics, changes verification, verifies or unlinks a domain, or removes a monitored page
- **THEN** it SHALL call the inferred Better Call client with a request body or query that is checked against the endpoint definition by TypeScript

#### Scenario: Existing dashboard path is requested directly
- **WHEN** an HTTP caller requests a migrated `/api/domains*` path with its supported method
- **THEN** the shared Better Call router SHALL handle the request without requiring a new API namespace

### Requirement: Validated direct JSON contracts
Migrated dashboard endpoints SHALL validate request bodies and queries with Zod and SHALL return domain-specific success payloads directly instead of the generic `{ status, message, data }` success envelope.

#### Scenario: Valid request succeeds
- **WHEN** a migrated endpoint receives a valid authenticated request
- **THEN** its HTTP response SHALL contain the endpoint's direct payload without `status: "success"` or a nested `data` property

#### Scenario: Invalid input is rejected
- **WHEN** a migrated endpoint receives a missing or invalid required body or query value
- **THEN** it SHALL return an HTTP 400-class Better Call validation error and SHALL NOT run the domain operation

#### Scenario: Domain operation fails
- **WHEN** a validated request cannot be completed because of a domain rule, missing resource, conflict, or unexpected server failure
- **THEN** the endpoint SHALL return the corresponding non-success HTTP status with a client-readable error message

#### Scenario: Domain timestamps cross the JSON boundary
- **WHEN** a migrated endpoint returns domain records containing creation or update timestamps
- **THEN** it SHALL expose those timestamps as ISO-formatted strings whose runtime representation matches the client-visible type

### Requirement: Authenticated and ownership-scoped domain access
All migrated domain endpoints MUST require a Better Auth session and MUST scope domain reads and mutations to the signed-in user where the operation addresses an existing domain.

#### Scenario: Anonymous caller requests a dashboard endpoint
- **WHEN** a request reaches a migrated domain endpoint without an authenticated user
- **THEN** the endpoint SHALL return HTTP 401 and SHALL NOT execute the domain operation

#### Scenario: User operates on an owned domain
- **WHEN** an authenticated user requests an operation for a domain they own with valid input
- **THEN** the endpoint SHALL execute the requested operation using that user's identifier

#### Scenario: User attempts to verify another user's domain
- **WHEN** an authenticated user submits the identifier of a domain owned by another user for verification
- **THEN** the system SHALL reject the request without performing DNS or file verification or modifying the domain

#### Scenario: Domain verification is requested
- **WHEN** an authenticated user requests verification of an owned domain
- **THEN** the request contract SHALL require the domain identifier and SHALL NOT require or consume a client-supplied verification code

### Requirement: Dashboard domain workflows remain available
The typed dashboard API SHALL continue to provide the supported domain management and analytics workflows with their existing counter and persistence semantics.

#### Scenario: User manages registered domains
- **WHEN** an authenticated user lists or adds domains
- **THEN** the system SHALL use the existing domain service behavior and return the resulting domain data

#### Scenario: User reads or updates domain analytics
- **WHEN** an authenticated owner reads or updates site and page counter values
- **THEN** the system SHALL use the existing Redis-backed counter operations, page tracking limit, and expiration behavior

#### Scenario: User manages tracked page visibility
- **WHEN** an authenticated owner lists stored paths or removes a monitored page through `/api/domains/monitored-page`
- **THEN** the system SHALL preserve the established behavior for stored counter data and return the resulting page information

#### Scenario: User manages verification and unlinking
- **WHEN** an authenticated owner changes a verification method, verifies a domain, or unlinks a domain
- **THEN** the system SHALL preserve the existing verification and PostgreSQL/KV persistence semantics while enforcing ownership

### Requirement: Unused duplicate page deletion is not migrated
The typed dashboard API MUST omit the unreferenced `DELETE /api/domains/pages` operation and SHALL retain `/api/domains/monitored-page` as the supported monitored-page removal path.

#### Scenario: Caller uses the supported removal endpoint
- **WHEN** the dashboard removes a monitored page
- **THEN** it SHALL send `DELETE /api/domains/monitored-page` through the Better Call client

#### Scenario: Caller uses the removed duplicate method
- **WHEN** a caller sends `DELETE /api/domains/pages`
- **THEN** the Better Call router SHALL report that no such endpoint is registered

### Requirement: Special-purpose API routes remain independent
Better Auth and the public counter compatibility routes MUST remain on their existing handlers and MUST NOT be migrated into the dashboard Better Call router.

#### Scenario: Better Auth route is requested
- **WHEN** a caller requests `/api/auth/*`
- **THEN** the existing Better Auth Next.js handler SHALL process the request

#### Scenario: Public v1 counter route is requested
- **WHEN** a caller requests `/log` or `/api/v1/log`
- **THEN** the existing public compatibility flow SHALL preserve its plain counter JSON contract

#### Scenario: Public v2 counter route is requested
- **WHEN** a caller requests `/api/v2/log`
- **THEN** the compatibility handler SHALL preserve its established success and error envelopes, statuses, and CORS behavior without using the generic dashboard response formatter

#### Scenario: Production public service handles counter traffic
- **WHEN** counter traffic reaches the public events host
- **THEN** the Go service SHALL continue to own the public route and counter behavior independently of the dashboard API migration
