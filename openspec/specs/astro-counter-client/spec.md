## Purpose

Define how the Astro layout component records browser visits and updates counters after page navigation.

## Requirements

### Requirement: One Astro layout component records browser visits

`@vercount/astro` SHALL provide a component for one shared layout that records the initial browser pathname and subsequent pathname transitions reported by Astro client navigation.

#### Scenario: A site loads with or without ClientRouter

- **WHEN** a document initializes with the component, including when `ClientRouter` also emits its initial `astro:page-load`
- **THEN** exactly one visit SHALL be recorded in the browser
- **AND** rendering the Astro component on the server SHALL NOT record a visit

#### Scenario: ClientRouter reports a later page load

- **WHEN** an `astro:page-load` follows a pathname change, including back or forward navigation
- **THEN** the component SHALL record one visit for that destination, even if visited earlier
- **AND** a same-pathname event after a query or fragment change SHALL NOT record another visit

### Requirement: Astro updates counters in the current document

The Astro component SHALL render shared counter data as text in the documented `data-vercount` markers without requiring displays to initiate visits.

#### Scenario: Astro swaps the page's counter elements

- **WHEN** Astro replaces the page DOM, including a same-pathname swap, and multiple elements request the same count
- **THEN** the component SHALL find the current elements again and render the current page's count in each
- **AND** late responses from a previous visit SHALL NOT update the swapped elements
