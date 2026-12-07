import { COUNTER_IDS, createVercount } from "@vercount/core";

const owner = createVercount();

/** @param {import("@vercount/core").CounterData} data */
function render(data) {
  for (const id of COUNTER_IDS) {
    for (const element of document.querySelectorAll(`[data-vercount="${id}"]`)) {
      element.textContent = String(data[id]);
    }
  }
}

function loadPage() {
  const pathname = window.location.pathname;
  const current = owner.getSnapshot();
  if (current.pathname === pathname) {
    render(current.data);
  } else {
    void owner.visit(pathname);
  }
}

owner.subscribe(({ pathname, data }) => {
  if (pathname === window.location.pathname) render(data);
});
document.addEventListener("astro:page-load", loadPage);
loadPage();
