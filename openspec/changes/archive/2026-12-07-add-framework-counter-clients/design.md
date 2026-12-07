## Context

`improve-browser-counter-lifecycle` introduces the shared visit rules needed here: pathname-based reporting, page-scoped cached data, and response ordering by visit identity. The new adapters supply different navigation and presentation lifecycles; they do not reimplement counting.

## Goals / Non-Goals

**Goals:** Provide one explicit owner for Vue, Astro, and plain JavaScript/Vite, with shared data for multiple displays and no server-side writes.

**Non-Goals:** An automatic router detector, a Vue Router dependency, a Vite plugin, a Node SDK, or stacking these integrations with `/js`.

## Decisions

1. **Vue: provide from the app's persistent layout.** Export a `VercountProvider` taking a reactive `pathname` prop and a `useVercount()` composable returning read-only `sitePv`, `pagePv`, and `siteUv` refs with string values. Start reporting and observing the prop after client mount, stop observation on unmount, and keep injection and defaults safe in SSR. Give a missing-provider error rather than a second, implicit owner. An app using Vue Router can pass `route.path`, but the package only needs Vue as its framework peer. A provider gives the owner a component lifecycle without installing a router plugin.
2. **Astro: ship one shared-layout component with a bundled client script.** Export `Vercount.astro` for the consuming Astro build. Let the browser script report the current pathname when it runs and on `astro:page-load`; the core ignores the duplicate initial report if `ClientRouter` also emits it. On a page-load event find the markers again and populate the new DOM even if the pathname has not changed. Guard async DOM updates so an earlier page's response cannot be rendered into a replacement page. Use one repeatable marker, `data-vercount="site_pv|page_pv|site_uv"` (one field per element), and update its text only. This lets the author place multiple semantic counters without duplicate HTML IDs or any markup, styling, or visibility policy imposed by the package.
3. **Plain JavaScript/Vite: expose the same owner as a small browser API.** Use `createVercount()` to create one owner, `visit(pathname)` to report the initial load and later committed routes, and `subscribe(listener)` to read the current snapshot and updates without counting. A subscriber can unsubscribe. Use shared counter data rather than new framework-specific fields; show display formatting using the existing core conversion helper. Subscription does not start a visit. The app wires its own navigation rather than having the core intercept history.
4. **Verify packages as consumers receive them.** Follow existing workspace packaging for built JavaScript and declarations. Ship Astro component source and any local files it imports in the package export. Use the workspace dependency on core and verify the packed dependencies resolve to its new version without a workspace. Keep tests focused: execute Vue mounts and Astro's client entry against controlled DOM and request inputs, then build a minimal consumer of the packed Astro component to catch compiler or asset-resolution errors.

## Risks / Trade-offs

- Astro's `ClientRouter` emits `astro:page-load` on initial and subsequent navigation; listening only to that event would miss an ordinary document load without the router. Report both paths through the same owner rather than branching on router presence.
- Single ownership is a setup rule. Document alternatives instead of adding a cross-package registry to detect multiple installations.
- The packed adapters require the corresponding new core version. A workspace build alone does not verify package exports or dependencies outside the repo.

## Migration Plan

Apply `improve-browser-counter-lifecycle` first. Prepare first versions (`0.1.0`) of Vue and Astro against the updated core, and verify packed artifacts locally without publishing. Add examples for Vue Router, Astro with or without `ClientRouter`, and plain JavaScript/Vite with an explicit navigation callback. Each example starts with one owner and shows that displays do not send writes. The integrations are opt-in and do not require migrations for existing embed or React users.
