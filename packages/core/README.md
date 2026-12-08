# @vercount/core

Record visits and read Vercount counts in plain JavaScript or Vite.

## Install

```sh
pnpm add @vercount/core
```

## Set up counting

Create one counter in your browser entry module and call `visit()` with the
current pathname. Use this package instead of the `/js` script.

```js
import { createVercount } from "@vercount/core";

const counter = createVercount();

export function reportPage() {
  void counter.visit(window.location.pathname);
}

reportPage();
```

Call `reportPage()` after navigation finishes, including when the user goes
back or forward. Vercount doesn't detect route changes for you. Reporting the
same pathname again (for example, after a query or hash change) doesn't add a view.

## Display counts

Add `<output data-page-views>0</output>` to your page. In the same module, use
`subscribe()` to read the current counts and update the display as they change:

```js
const unsubscribe = counter.subscribe(({ data }) => {
  const output = document.querySelector("[data-page-views]");
  if (output) output.textContent = String(data.page_pv);
});
```

`data` contains the numeric counts `page_pv`, `site_pv`, and `site_uv`. If you
remove the display, call `unsubscribe()` to stop receiving updates.
