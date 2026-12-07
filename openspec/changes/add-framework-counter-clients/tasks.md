## 1. Plain JavaScript and Vite

- [ ] 1.1 After the lifecycle change, expose the shared owner for explicit initialization, navigation reports, and counter observation. Verify that reports send requests while subscribing and unsubscribing do not, and that observers get data for the active page.
- [ ] 1.2 Document initial and later navigation with plain JavaScript and Vite, and explain when to choose this integration instead of the framework adapters and `/js`.

## 2. Vue and Astro adapters

- [ ] 2.1 Add `@vercount/vue` with a persistent provider and read-only composable. Test mounted navigation and multiple consumers with a reactive pathname, then SSR without browser requests. Document app setup with and without Vue Router.
- [ ] 2.2 Add and document the `@vercount/astro` layout component and counter markers. Exercise the bundled client entry's document-only load, duplicate initial `astro:page-load`, pathname transitions, and a DOM swap with late data and repeated markers.

## 3. Workspace and consumer builds

- [ ] 3.1 Wire the workspace package manifests, lockfile, and build/typecheck commands as needed. Verify the affected core and adapter checks, including that the existing embed build path still works with the updated lockfile.
- [ ] 3.2 Pack core and the new packages locally. Verify exports and version resolution outside the workspace and build minimal consumer examples that use the public entry points, including the Astro component and its client script. Do not start a server or publish.
