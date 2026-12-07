## Context

`packages/core` already owns the POST, UV cookie, response parsing, and browser cache. React currently issues a POST per mounted hook; the embed already owns one document-ready run. The cache has no page identity.

## Goals / Non-Goals

**Goals:** Count per visit rather than per display, share the page-aware cache and visit rules, and preserve existing counter data and embed markup.

**Non-Goals:** Server changes, retries, history interception, or deduplication across independently mounted owners or full document loads.

## Decisions

1. **Drive visits from one persistent owner.** The owner reports the initial client pathname and subsequent committed pathname changes. Adjacent identical reports are no-ops; `/a → /b → /a` visits `/a` twice. Keep this state in one small core lifecycle per owner, not a global registry. Capture the destination URL at the start of each accepted visit so the request and cache use the same page.
2. **Separate visit identity from cache identity.** Use a fresh visit identity for each accepted report. Only that visit, while still active, can update the shared snapshot or cache. A pathname-only response check would mistake the first `/a` for the last `/a`. Key cached counter data by browser origin and pathname, not query or fragment. The Go handler already parses the URL's path without its query or fragment and also normalizes aliases such as trailing slashes and `index.html`; browser visit identity follows the reported pathname rather than duplicating those backend rules. Ignore the old unkeyed entry: its page cannot be determined.
3. **Keep React state and rendering in React.** Expose the existing string fields through context. Use one owner for the lifetime of the provider and start browser work after commit, never in render. Keep the owner across React StrictMode effect replay; clean up observation without resetting the visit or ignoring its only response. Do not render a previous pathname's values while the current pathname is waiting for its effect. A hook outside the provider reports a missing provider rather than starting a request.
4. **Keep the embed's document-ready behavior.** Use the shared request/cache rules while leaving element lookup, text updates, and visibility in `apps/web/src/lib/client.js`. A failed visit can display matching cached data; nothing is revealed if there is neither fresh nor matching cached data. Regenerate the tracked bundle with the existing script; do not edit it directly. Unlike Astro, the embed does not listen for client-side swaps.
5. **Keep web app tracking on the landing page.** Mount the provider in the landing route's layout, not the shared root layout. Sign-in, dashboard, and other routes remain outside the tracking scope.

## Risks / Trade-offs

- A slow POST can still finish on the server after the visitor navigates away. Drop its stale client result rather than aborting and retrying a possibly counted write.
- Old cache entries cannot be carried forward safely. A page without its own entry starts at the default state until its first successful request.

## Migration Plan

Migrate the web app and React examples together. Show how one client wrapper at the persistent tracking layout passes the router pathname, including a Next.js App Router example that keeps the layout itself server-renderable. Remove any instruction that suggests the old hook records visits on its own or that users should also load `/js`.

Mark the provider requirement as breaking and use the next pre-1.0 minor for React (`0.2.0` from `0.1.4`) and for the core cache/lifecycle contract (`0.2.0` from `0.1.0`). Build and pack both together to verify entry points and dependency versions; no publishing is part of this work. If reverting, restore core, its React consumer, and the generated embed bundle together.
