## 1. Shared browser lifecycle

- [ ] 1.1 Implement visit reporting, page-aware cache, and stale result handling in core, preserving the existing request, UV, and error contracts.
- [ ] 1.2 Exercise the real request path with controlled responses and browser storage: initial and repeated pathname, `/a → /b → /a` with a late first `/a`, and a failed visit with and without matching cache data.

## 2. React and web integration

- [ ] 2.1 Export the provider and move `useVercount()` to shared context. Test mounted consumers, display remounts, pathname changes, StrictMode replay, and server rendering without requests.
- [ ] 2.2 Migrate the web app's `PageView` within the agreed tracking scope and update the package READMEs and in-app examples to show the required provider and unchanged display hook.

## 3. Embed and build output

- [ ] 3.1 Adapt the existing embed and rebuild `client.min.js` from source. Exercise one document load with the existing IDs and a failed request with matching and non-matching cache data; confirm a client-side URL change alone does not count.
- [ ] 3.2 Prepare the core and React version bumps and verify package typechecks, affected web lint/typecheck, and build outputs. Pack core and React and smoke-test the entry points and dependency resolution in a consumer outside the workspace.
