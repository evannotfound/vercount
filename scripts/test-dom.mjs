import { Window } from "happy-dom";

export function testDom(t, url = "https://example.test/a") {
  const window = new Window({ url });
  const { document, localStorage, Element, SVGElement } = window;
  for (const [name, value] of Object.entries({
    window,
    document,
    localStorage,
    Element,
    SVGElement,
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else delete globalThis[name];
    });
  }
  t.after(() => window.close());
  return window;
}
