## 1. Plain JavaScript and Vite

- [x] 1.1 After the lifecycle change, expose the shared owner for explicit initialization, navigation reports, and counter observation. Verify that reports send requests while subscribing and unsubscribing do not, and that observers get data for the active page.
- [x] 1.2 Document initial and later navigation with plain JavaScript and Vite, and explain when to choose this integration instead of the framework adapters and `/js`.

## 2. Vue and Astro adapters

- [x] 2.1 Add `@vercount/vue` with a persistent provider and read-only composable. Test mounted navigation and multiple consumers with a reactive pathname, then SSR without browser requests. Document app setup with and without Vue Router.
- [x] 2.2 Add and document the `@vercount/astro` layout component and counter markers. Exercise the bundled client entry's document-only load, duplicate initial `astro:page-load`, pathname transitions, and a DOM swap with late data and repeated markers.

## 3. Workspace and consumer builds

- [x] 3.1 Wire the workspace package manifests, lockfile, and build/typecheck commands as needed. Verify the affected core and adapter checks, including that the existing embed build path still works with the updated lockfile.
- [x] 3.2 Pack core and the new packages locally. Verify exports and version resolution outside the workspace and build minimal consumer examples that use the public entry points, including the Astro component and its client script. Do not start a server or publish.

## Verification

- All nine browser-client tests passed, including an independent rerun. Core, React, Vue, and Astro typechecks passed. The existing embed build path and its focused test passed with the updated lockfile.
- An external consumer imported packed core and Vue and server-rendered the Vue provider. A two-page Astro 5.18.2 consumer built from the tarballs, and its emitted counter script passed a simulated DOM check.
- Independent review found no in-scope defects. The lifecycle archive records the unchanged standalone web typecheck errors.
