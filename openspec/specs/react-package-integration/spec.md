## Purpose

Define how the React package is maintained in the monorepo and how its provider records visits through the shared browser counter core.

## Requirements

### Requirement: React package is maintained inside the monorepo

The repository SHALL include the `@vercount/react` package under `/packages/react` as a first-class workspace package.

#### Scenario: React package exists in repository layout

- **WHEN** the monorepo migration is complete
- **THEN** the source for `@vercount/react` SHALL exist under `/packages/react`
- **AND** the package SHALL remain independently buildable and publishable

### Requirement: Web app can reference the local React package

The web app SHALL be able to depend on the colocated React package through workspace-aware package resolution.

#### Scenario: Web app imports the React package after rename

- **WHEN** code in the `/app` package imports `@vercount/react`
- **THEN** the repository workspace configuration SHALL resolve that import to the local `/packages/react` package during development and build

### Requirement: Docs reflect in-repo React package ownership

Repository documentation SHALL describe `@vercount/react` as part of this monorepo instead of pointing contributors to a separate source repository for maintenance.

#### Scenario: Reader looks up React package information

- **WHEN** a reader checks repository docs or in-app usage references about `@vercount/react`
- **THEN** those references SHALL reflect that the package is maintained inside this repository

### Requirement: React package uses the shared browser counter core

The React package SHALL use the shared browser counter core for visit recording, cache, response parsing, and UV cookie behavior. The hook SHALL retain its string-valued `sitePv`, `pagePv`, and `siteUv` fields.

#### Scenario: Counters read the shared snapshot

- **WHEN** `useVercount()` is called beneath `VercountProvider`
- **THEN** it SHALL return the provider's counters for the current pathname without recording a visit
- **AND** it SHALL NOT return data from the previous pathname while waiting for the current pathname's result

### Requirement: A persistent React provider owns visit recording

Applications SHALL mount one `VercountProvider` in a persistent layout and pass the router's current `pathname`. The provider SHALL record the initial client visit and pathname transitions whether or not any counters are rendered.

#### Scenario: Counters mount or remount

- **WHEN** multiple displays use `useVercount()` or a display remounts under the provider
- **THEN** the displays SHALL read the same counters without adding visit requests

#### Scenario: Client navigation and effect replay

- **WHEN** the router changes pathname, including on back or forward navigation, or React replays an effect for the current pathname
- **THEN** each pathname transition SHALL record one visit
- **AND** the replay of an effect for the same visit SHALL NOT issue another request or prevent the existing request's result from reaching the display

#### Scenario: Provider renders on the server

- **WHEN** the provider renders on the server
- **THEN** it SHALL expose default data without recording a visit

#### Scenario: Hook is used without a provider

- **WHEN** a display calls `useVercount()` without a provider
- **THEN** the hook SHALL report the missing provider without issuing a request

### Requirement: React documentation explains the provider migration

The package and web usage examples SHALL show one router-connected provider in a persistent layout, with displays only calling `useVercount()`.

#### Scenario: An application upgrades from hook-only setup

- **WHEN** a reader follows the migration instructions
- **THEN** they SHALL see how to add the required provider, including a Next.js App Router example
- **AND** the instructions SHALL identify the React integration as an alternative to `/js`, not an addition to it
