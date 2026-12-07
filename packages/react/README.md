# @vercount/react

`@vercount/react` is the React hook package for Vercount.

This package is maintained inside the main Vercount monorepo at `packages/react`.
It uses the shared browser-side client logic from `packages/core`.

> Renamed from `vercount-react` to `@vercount/react`.

## Install

```bash
npm install @vercount/react
pnpm add @vercount/react
yarn add @vercount/react
```

## Usage and migration

From `0.2.0`, mount one `VercountProvider` in the persistent layout for the routes you want to count. Pass the current pathname from your router. The provider counts the initial visit and later pathname changes, even if nothing displays the counts. Query and hash changes do not count.

Use this provider **instead of** the `/js` script, not alongside it. Existing `useVercount()` consumers keep the same three string values, but must now be descendants of the provider.

### Next.js App Router

```tsx
// counters.tsx
"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { VercountProvider } from "@vercount/react";

export function Counters({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return <VercountProvider pathname={pathname}>{children}</VercountProvider>;
}
```

Import `Counters` into the layout and wrap the layout's `{children}` with `<Counters>{children}</Counters>` (inside `<body>` in the root layout). The layout itself can stay a Server Component. With other routers, pass their reactive pathname instead.

### Display counters

```tsx
"use client";

import { useVercount } from "@vercount/react";

export default function PageViews() {
  const { sitePv, pagePv, siteUv } = useVercount();

  return (
    <div>
      <h1>Site Page Views: {sitePv}</h1>
      <h2>Page Views: {pagePv}</h2>
      <h2>Unique Visitors: {siteUv}</h2>
    </div>
  );
}
```

## Source

- Monorepo: `https://github.com/EvanNotFound/vercount`
- Package directory: `https://github.com/EvanNotFound/vercount/tree/main/packages/react`
