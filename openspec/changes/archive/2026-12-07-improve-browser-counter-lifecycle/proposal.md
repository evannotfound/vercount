## Why

Today, React counts when a counter display mounts, so adding displays can overcount and client-side navigation can go uncounted. The browser clients also share a single cache entry, which can show another page's count when a request fails or is still pending.

## What Changes

- Give each browser integration one visit owner. Record the initial pathname and each subsequent pathname change; ignore adjacent reports of the same pathname.
- Make the shared cache page-aware and prevent late responses from replacing active visit data, including on return to the same pathname.
- **BREAKING**: Require a persistent, router-connected `VercountProvider` in `@vercount/react`. `useVercount()` reads shared counts and keeps its string-valued `sitePv`, `pagePv`, and `siteUv` fields.
- Keep the existing `/js` tag and Busuanzi/Vercount counter IDs working on full document loads, using the new cache without adding SPA navigation detection.
- Preserve public counter requests, UV cookies, and existing request failure behavior.

## Capabilities

### New Capabilities

- `embedded-counter-client`: Record once on document load and render the existing embed markup.

### Modified Capabilities

- `browser-counter-core`: Share visit coordination and page-aware cache access without detecting router events or rendering counters.
- `react-package-integration`: Move recording to a required provider and document how applications connect it to navigation.

## Impact

Affects `packages/core`, `packages/react`, the web app's React integration and usage docs, and the source build for the `/js` asset. No public API, server counting, or Redis change. This is the prerequisite for `add-framework-counter-clients`.
