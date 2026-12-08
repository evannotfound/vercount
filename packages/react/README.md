# @vercount/react

Record visits and display Vercount counts in React and Next.js.

## Install

```sh
pnpm add @vercount/react
```

## Set up counting

Put one `VercountProvider` in a layout that stays mounted as users navigate. Pass the current `pathname` from your router. The provider counts the first visit and subsequent path changes. Use it instead of the `/js` script.

For the Next.js App Router, read the pathname in a client component:

```tsx
// app/counters.tsx
"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { VercountProvider } from "@vercount/react";

export function Counters({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return <VercountProvider pathname={pathname}>{children}</VercountProvider>;
}
```

Wrap your pages with that component in the layout:

```tsx
// app/layout.tsx
import type { ReactNode } from "react";
import { Counters } from "./counters";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Counters>{children}</Counters>
      </body>
    </html>
  );
}
```

## Display counts

Call `useVercount()` from a client component inside the provider. It returns three strings: `sitePv` for site views, `pagePv` for page views, and `siteUv` for unique visitors.

```tsx
"use client";

import { useVercount } from "@vercount/react";

export default function PageViews() {
  const { sitePv, pagePv, siteUv } = useVercount();

  return (
    <div>
      <p>Site views: {sitePv}</p>
      <p>Page views: {pagePv}</p>
      <p>Unique visitors: {siteUv}</p>
    </div>
  );
}
```

## Upgrading to 0.2

If you're still using `vercount-react`, switch to `@vercount/react`. In 0.2, `useVercount()` returns the same strings, but it must be used inside `VercountProvider`.
