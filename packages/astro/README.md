# @vercount/astro

Put one `Vercount` component in the layout shared by the pages you want to
count. The component records full document loads and also handles Astro
`ClientRouter` navigation if your site uses it. Do not also load `/js` or a
different Vercount integration on those pages.

```sh
pnpm add @vercount/astro
```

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

Use `data-vercount="page_pv"` for page views, `data-vercount="site_pv"` for
site-wide views, and `data-vercount="site_uv"` for unique visitors. Place as
many markers as you need; they display counts without sending requests.
Query and fragment changes do not count as new visits.

If you already use `<ClientRouter />` in your layout's `<head>`, leave it in
place. You do not need to add it just for Vercount.
