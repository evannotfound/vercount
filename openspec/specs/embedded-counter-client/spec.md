## Purpose

Define how the existing `/js` embed records a full document load and displays counts in supported markup.

## Requirements

### Requirement: The existing embed records one visit per document load

The `/js` script SHALL continue to load with the existing script tag and record one visit on document initialization without observing SPA history changes.

#### Scenario: A page uses the existing embed markup

- **WHEN** the document initializes with the script and Busuanzi or Vercount counter IDs
- **THEN** the script SHALL make one visit request independent of the number of displayed counters
- **AND** it SHALL update values and container visibility using the existing IDs

#### Scenario: The document visit request fails with only unrelated cache data

- **WHEN** the request fails and storage contains data only for a different pathname
- **THEN** the script SHALL leave counters hidden rather than render that data

#### Scenario: The document visit request fails with matching cache data

- **WHEN** the request fails and storage has data for the current page
- **THEN** the script SHALL display the current page's cached counts
