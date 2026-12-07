## MODIFIED Requirements

### Requirement: Shared core owns common request, cache, and cookie logic

The shared browser counter core SHALL own common browser-side requests, response parsing, UV cookie handling, and page-aware cache access.

#### Scenario: Owner records a browser visit

- **WHEN** the owner starts a visit for the current browser page
- **THEN** the core SHALL send the existing counter POST for the visit URL
- **AND** it SHALL preserve the existing UV cookie, `isNewUv`, timeout, and response parsing behavior

#### Scenario: A visit needs cached data

- **WHEN** a browser client reads cached data for the current page
- **THEN** the core SHALL only return data cached for its origin and pathname
- **AND** it SHALL NOT use a legacy entry without a page identity

#### Scenario: A visit request fails

- **WHEN** the current visit's request fails
- **THEN** the request SHALL preserve its `null` result and optional `onError` notification
- **AND** the client SHALL keep the current page's cached or default state without retrying the POST

### Requirement: Shared core stays browser-specific but framework-agnostic

The shared browser core SHALL be safe to import during server rendering but SHALL perform visit recording only in the browser. It SHALL NOT depend on framework hooks, router detection, or DOM counter rendering.

#### Scenario: A client imports the core during server rendering

- **WHEN** the package is imported without browser globals
- **THEN** importing it SHALL NOT access browser storage or cookies or send a counting request

## ADDED Requirements

### Requirement: One owner reports visits by pathname

The core SHALL record one visit for the owner's initial pathname report and one for each subsequent pathname change, independently of counter display lifecycles.

#### Scenario: Same pathname is reported again

- **WHEN** the owner reports its already active pathname again, including after a query or fragment change
- **THEN** the core SHALL NOT send an additional POST

#### Scenario: Navigation revisits a page

- **WHEN** the owner reports `/a`, `/b`, and then `/a`
- **THEN** the core SHALL send three visit requests for those destinations in that order

### Requirement: Stale visit results do not replace active data

The core SHALL associate responses with individual visits, not merely with a pathname, and only an active visit result SHALL update the owner's current data or cache.

#### Scenario: The first visit to a pathname resolves after returning to it

- **WHEN** the first `/a` response arrives after the owner has moved to `/b` and returned to `/a`
- **THEN** the result from the first `/a` SHALL NOT replace the current visit's data or update its cache
