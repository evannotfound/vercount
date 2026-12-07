# @vercount/vue

Add one provider to your Vue 3 app and display counts anywhere underneath it.
Use this integration instead of the `/js` script or another Vercount client.

```sh
pnpm add @vercount/vue
```

In the app's shared layout, pass the reactive pathname to the provider. For
example, in a Vue Router app with `route` from `useRoute()`:

```vue
<script setup>
import { useRoute } from "vue-router";
import { VercountProvider } from "@vercount/vue";

const route = useRoute();
</script>

<template>
  <VercountProvider :pathname="route.path">
    <RouterView />
  </VercountProvider>
</template>
```

Vue Router is not required. In a browser-only app, initialize a `ref` with
`window.location.pathname`, pass it as `:pathname="pathname"`, and update it
when your app changes routes.

Use `useVercount()` from a descendant component to read the shared counts:

```vue
<script setup>
import { useVercount } from "@vercount/vue";

const { pagePv } = useVercount();
</script>

<template>
  <output>Page views: {{ pagePv }}</output>
</template>
```

The composable returns read-only string refs `sitePv`, `pagePv`, and `siteUv`.
The provider records the initial client visit and later pathname changes.
Adding displays, rendering on the server, or changing only the query or
fragment does not record another visit.
