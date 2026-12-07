import {
  computed,
  defineComponent,
  inject,
  onMounted,
  onUnmounted,
  provide,
  shallowRef,
  watch,
  type ComputedRef,
  type InjectionKey,
} from "vue";
import {
  createVercount,
  DEFAULT_DISPLAY_COUNTER_DATA,
  toDisplayCounterData,
  type DisplayCounterData,
} from "@vercount/core";

type Counters = { [Key in keyof DisplayCounterData]: ComputedRef<string> };
const vercount: InjectionKey<Counters> = Symbol("vercount");

export const VercountProvider = defineComponent({
  name: "VercountProvider",
  props: {
    pathname: { type: String, required: true },
  },
  setup(props, { slots }) {
    const owner = createVercount();
    const snapshot = shallowRef(owner.getSnapshot());
    const data = computed(() =>
      snapshot.value.pathname === props.pathname
        ? toDisplayCounterData(snapshot.value.data)
        : DEFAULT_DISPLAY_COUNTER_DATA,
    );
    provide(vercount, {
      sitePv: computed(() => data.value.sitePv),
      pagePv: computed(() => data.value.pagePv),
      siteUv: computed(() => data.value.siteUv),
    });

    let stop: (() => void) | undefined;
    onMounted(() => {
      const unsubscribe = owner.subscribe((next) => { snapshot.value = next; });
      const unwatch = watch(
        () => props.pathname,
        (pathname) => { void owner.visit(pathname); },
        { immediate: true },
      );
      stop = () => {
        unwatch();
        unsubscribe();
      };
    });
    onUnmounted(() => stop?.());

    return () => slots.default?.();
  },
});

export function useVercount() {
  const counters = inject(vercount, null);
  if (!counters) {
    throw new Error("useVercount must be used within VercountProvider");
  }
  return counters;
}
