# @vercount/astro

Record visits and display Vercount counts in Astro.

## Install

```sh
pnpm add @vercount/astro
```

## Set up counting

Add one `<Vercount />` to the layout shared by the pages you want to count.
It counts regular page loads and navigation through Astro's `ClientRouter`.
Use it instead of the `/js` script.

```astro
---
import Vercount from "@vercount/astro";
---

<html>
  <body>
    <Vercount />
    <main><slot /></main>
    <footer>
      Page views: <output data-vercount="page_pv">0</output>
    </footer>
  </body>
</html>
```

## Display counts

Add a `data-vercount` attribute to each element where you want a count:

- `data-vercount="page_pv"` for page views
- `data-vercount="site_pv"` for site views
- `data-vercount="site_uv"` for unique visitors
