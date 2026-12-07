# @vercount/react

`@vercount/react` 是 Vercount 的 React Hook 包。

这个包现在维护在 Vercount 主仓库中的 `packages/react` 目录里。
它使用 `packages/core` 中共享的浏览器端计数逻辑。

> 已从 `vercount-react` 更名为 `@vercount/react`。

## 安装

```bash
npm install @vercount/react
pnpm add @vercount/react
yarn add @vercount/react
```

## 使用与升级

从 `0.2.0` 开始，请在需要统计的路由的共享布局中挂载一个 `VercountProvider`，并传入路由的当前 `pathname`。即使没有显示计数，Provider 也会记录首次访问和后续路径变化。仅修改查询参数或片段不会重复计数。

请在 `VercountProvider` 和 `/js` 脚本之间二选一。现有的 `useVercount()` 仍返回相同的三个字符串字段，但必须在 Provider 内使用。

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

在布局中导入 `Counters`，并使用 `<Counters>{children}</Counters>` 包裹页面内容（根布局中放在 `<body>` 内）。布局本身可以保持为 Server Component。使用其他路由时，传入该路由的当前 `pathname` 即可。

### 显示计数

```tsx
"use client";

import { useVercount } from "@vercount/react";

export default function PageViews() {
  const { sitePv, pagePv, siteUv } = useVercount();

  return (
    <div>
      <h1>全站浏览量：{sitePv}</h1>
      <h2>当前页面浏览量：{pagePv}</h2>
      <h2>独立访客：{siteUv}</h2>
    </div>
  );
}
```

## 源码位置

- 主仓库：`https://github.com/EvanNotFound/vercount`
- 包目录：`https://github.com/EvanNotFound/vercount/tree/main/packages/react`
