## Purpose

Define how the Vue provider records visits and exposes shared, reactive counters to displays.

## Requirements

### Requirement: One Vue provider reports client navigation

`@vercount/vue` SHALL expose one app-level provider for the reactive route pathname without requiring Vue Router. The provider SHALL record visits on client mount and pathname changes, independent of displays.

#### Scenario: A Vue app changes routes

- **WHEN** its mounted provider observes `/a → /b → /a`, including a return by browser history, and the app also reports query-only or hash-only changes
- **THEN** the provider SHALL record three visits and no extra visits for unchanged pathnames

#### Scenario: A Vue app renders on the server

- **WHEN** the provider and consumers render before browser mount
- **THEN** they SHALL expose default values without accessing browser storage or recording a visit

### Requirement: Vue displays read reactive counters without recording

The `useVercount()` composable SHALL expose read-only `sitePv`, `pagePv`, and `siteUv` refs to displays under the provider.

#### Scenario: Displays mount, remount, and receive updates

- **WHEN** multiple displays read the refs and are mounted or remounted during navigation
- **THEN** all displays SHALL see shared data for the current pathname without issuing their own requests
- **AND** a late response SHALL NOT replace that data

#### Scenario: A display has no provider

- **WHEN** `useVercount()` is used without the provider
- **THEN** it SHALL report the missing provider without issuing a request
