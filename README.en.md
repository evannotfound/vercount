<div align="right">
  <img src="https://img.shields.io/badge/-English-4A628A?style=for-the-badge" alt="English" />
  <a title="zh-CN" href="README.md">  <img src="https://img.shields.io/badge/-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-545759?style=for-the-badge" alt="简体中文"></a>
</div>

![vercount banner@3x](https://github.com/user-attachments/assets/e41667c9-f5f3-426f-b9f0-ece87d404840)

# Vercount Website Counter

> Powered by: 🚀 Go + ✨ Redis + ▲ Next.js

Vercount is a website counter and an alternative to Busuanzi. It counts views for each page, views across your site, and unique visitors.

- **One script tag** to start counting, with no backend to set up
- **Switch from Busuanzi** without changing your counter tags, and import existing counts on the first visit
- **Count views without a full page reload** with the React, Vue, or Astro package
- **Edit your counts** in the dashboard after verifying your domain
- **Self-host** the open-source counter service and dashboard

## Quick Start

If your site loads a new document on each visit, add this script to start counting:

```html
<script defer src="https://events.vercount.one/js"></script>
```

Add a tag wherever you want to display a count:

```html
Page views: <span id="vercount_value_page_pv">Loading</span>
Site views: <span id="vercount_value_site_pv">Loading</span>
Unique visitors: <span id="vercount_value_site_uv">Loading</span>
```

### Use a package

If your site navigates without a full page reload, use one of these packages instead. Don't load `/js` alongside a package.

- React and Next.js: [`@vercount/react`](packages/react/README.md)
- Vue: [`@vercount/vue`](packages/vue/README.md)
- Astro: [`@vercount/astro`](packages/astro/README.md)
- Plain JavaScript and Vite: [`@vercount/core`](packages/core/README.md)

## Switch from Busuanzi

Replace the Busuanzi script with the Vercount script above. Keep your existing `busuanzi_*` counter tags.

If a count doesn't exist in Vercount yet, Vercount uses the value Busuanzi returns as its starting count. It doesn't overwrite existing Vercount counts or keep them in sync with Busuanzi.

## How counting works

Each visit adds a view to the page and to the site as a whole. A browser cookie keeps visits from the same browser on the same site from counting as new visitors.

Don't send artificial visits to change counts. To edit a count, sign in at [vercount.one](https://vercount.one), verify your domain, and make the change in the dashboard.

## Self-hosting

- [`apps/api`](apps/api): serves the `/js` script and stores counts in Redis
- [`apps/web`](apps/web): the website and dashboard
