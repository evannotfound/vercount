# @vercount/core

`@vercount/core` is the browser API for plain JavaScript and Vite apps. It also
handles shared requests, page-scoped cache, and UV cookies for the embed and
framework integrations.

Use one integration per site: choose this package, a framework integration, or
the `/js` script. No Vite plugin is needed. For traditional pages without
client-side navigation, `/js` is the simplest setup.

```sh
pnpm add @vercount/core
```

In your browser entry module:

```js
import { createVercount, toDisplayCounterData } from "@vercount/core";

const counter = createVercount();
const stopDisplaying = counter.subscribe(({ data }) => {
  const output = document.querySelector("[data-page-views]");
  if (output) output.textContent = toDisplayCounterData(data).pagePv;
});

export function reportPage() {
  void counter.visit(window.location.pathname);
}

reportPage();
```

Use an element such as `<output data-page-views>0</output>` for the display.
Call `reportPage()` again after each committed client-side route, including back
and forward navigation. If your app manages history directly, call it after
`pushState()` and from your `popstate` callback. Vercount does not listen for
navigation automatically, and a repeated pathname (including query or fragment
changes) does not count again.

The subscriber immediately receives the current snapshot (`pathname` and
numeric `data`), then updates for the active page. Subscribing or calling
`stopDisplaying()` never counts a visit. Stop a subscription when its display
is removed; adding or removing displays does not affect visit recording.
