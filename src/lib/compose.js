// Lets the left panel's Post button reach the home composer. Going there from
// another page carries this hash, which the composer consumes when it appears.
export const COMPOSE_HASH = "#compose";

// Focus the composer if one is on screen. Next.js can keep a page you left in
// the document but hidden, so check that it is actually visible.
export function focusComposer() {
  const box = [...document.querySelectorAll("[data-composer]")].find((el) => el.checkVisibility());
  if (!box) return false;
  window.scrollTo({ top: 0 });
  box.focus({ preventScroll: true });
  return true;
}
