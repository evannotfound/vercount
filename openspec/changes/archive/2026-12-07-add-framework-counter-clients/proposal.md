## Why

Vue, Astro, and plain JavaScript sites need to record client-side visits without mounting a React component or making individual displays send counting requests.

## What Changes

- Add `@vercount/vue` with one app-level provider taking the reactive pathname and a `useVercount()` composable exposing read-only counter refs.
- Add `@vercount/astro` with one shared-layout component that counts full document loads and Astro client navigation and updates the counters in the current DOM.
- Document and expose explicit browser initialization and navigation reporting in `@vercount/core` for plain JavaScript and Vite. Do not add a Vite package or plugin.
- Document the integrations as alternatives: install one counting owner, then render any number of displays.

## Capabilities

### New Capabilities

- `vue-counter-client`: App-level navigation reporting and read-only reactive counters for Vue.
- `astro-counter-client`: Shared-layout counting and DOM updates for Astro document loads and client navigation.

### Modified Capabilities

- `browser-counter-core`: Expose the shared visit lifecycle as a browser API for applications without a framework adapter.

## Impact

Depends on `improve-browser-counter-lifecycle`; apply it first. Adds workspace packages under `packages/vue` and `packages/astro`, package and usage documentation, and a supported plain JavaScript entry point in `@vercount/core`. No change to the existing embed or public server routes.
