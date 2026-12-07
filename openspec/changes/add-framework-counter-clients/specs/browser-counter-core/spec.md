## ADDED Requirements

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
