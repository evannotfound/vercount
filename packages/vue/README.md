# @vercount/vue

Record visits and display Vercount counts in Vue 3.

## Install

```sh
pnpm add @vercount/vue
```

## Set up counting

Put one `VercountProvider` in `App.vue` or in a layout shared by the pages you
want to count. Pass it the current path so it can count the first visit and
later path changes. Use the provider instead of the `/js` script.

With Vue Router, pass `route.path`:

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

Vue Router is optional. If your app handles navigation itself, pass its current
pathname as a ref and update it after navigation.

## Display counts

Call `useVercount()` in a component inside the provider. It returns read-only
string refs: `sitePv` for site views, `pagePv` for page views, and `siteUv` for
unique visitors.

```vue
<script setup>
import { useVercount } from "@vercount/vue";

const { pagePv } = useVercount();
</script>

<template>
  <output>Page views: {{ pagePv }}</output>
</template>
```
