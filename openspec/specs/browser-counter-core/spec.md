## Purpose

Define the shared browser-side counter core package that owns the visit lifecycle, requests, cache, and UV cookie behavior for browser-facing clients.

## Requirements

### Requirement: Shared browser counter core package exists

The repository SHALL provide a shared browser-side counter core package under `/packages/core` that can be consumed by multiple browser-facing clients.

#### Scenario: Workspace contains shared browser core

- **WHEN** the change is implemented
- **THEN** the repository SHALL contain a workspace package at `/packages/core`
- **AND** that package SHALL own the shared browser-side counter logic instead of duplicating it in each consumer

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

### Requirement: Browser apps can report visits explicitly without a framework adapter

`@vercount/core` SHALL expose a browser API for creating one owner, reporting the initial pathname and later pathname changes, and subscribing to shared counters without recording additional visits. No framework or Vite plugin SHALL be required.

#### Scenario: A plain JavaScript or Vite application reports routes

- **WHEN** the application initializes one owner, reports the current pathname, and reports later committed navigation
- **THEN** it SHALL receive the shared cached/default and fresh values for the active page
- **AND** only the initial report and subsequent pathname changes SHALL send counting requests

#### Scenario: A display observes the owner

- **WHEN** a display subscribes or unsubscribes
- **THEN** the action SHALL NOT send a counting request
- **AND** subscribing SHALL give the display the current state and subsequent updates until it unsubscribes
