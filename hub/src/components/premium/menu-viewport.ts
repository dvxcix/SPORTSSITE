/** Portalled lists escape scrolling panels. Keep each above its own opener,
 * including legacy full-screen drawers with a custom stacking layer. */
export function menuLayer(trigger: HTMLElement | null) {
  if (!trigger) return undefined;
  const win = trigger.ownerDocument.defaultView;
  if (!win) return undefined;
  let layer = 0;
  for (let el: HTMLElement | null = trigger; el && el !== trigger.ownerDocument.body; el = el.parentElement) {
    const level = Number.parseInt(win.getComputedStyle(el).zIndex, 10);
    if (Number.isFinite(level)) layer = Math.max(layer, level);
  }
  // Both lists already use z-[120]. Leave their CSS alone for ordinary panels.
  if (layer < 120) return undefined;
  const base = Number.parseInt(win.getComputedStyle(trigger.ownerDocument.documentElement).getPropertyValue("--layer-critical"), 10);
  return Math.max(base || 900, layer + 1);
}

/** Coordinates for fixed, portalled controls are relative to the layout
 * viewport. The visible window can be shorter and offset with a phone
 * keyboard, pinch zoom or browser chrome. Measure the actual dock so a
 * hidden dock in a dialog never reserves space. */
export function menuViewport() {
  const view = window.visualViewport;
  const left = view?.offsetLeft ?? 0;
  const top = view?.offsetTop ?? 0;
  const right = left + (view?.width ?? window.innerWidth);
  const bottom = top + (view?.height ?? window.innerHeight);
  const dock = document.querySelector<HTMLElement>(".ss-mobile-dock:not([data-hidden=true])");
  const rect = dock?.getBoundingClientRect();
  const dockInset = dock && rect && rect.height > 0 && rect.top > top && rect.top < bottom
    && getComputedStyle(dock).visibility !== "hidden" ? bottom - rect.top : 0;
  return { left, top, right, bottom: bottom - dockInset, dockInset };
}

/** Subscribe only for open menus. A dialog or keyboard can hide the dock
 * independently of a resize, including while its trigger stays mounted. */
export function observeMenuViewport(update: () => void, anchor?: HTMLElement | null) {
  const view = window.visualViewport;
  const dock = document.querySelector<HTMLElement>(".ss-mobile-dock");
  const resize = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
  const changes = typeof MutationObserver === "undefined" ? null : new MutationObserver(update);
  if (anchor) resize?.observe(anchor);
  if (dock) {
    resize?.observe(dock);
    changes?.observe(dock, { attributeFilter: ["data-hidden", "class"] });
    changes?.observe(document.body, { attributeFilter: ["class"] });
  }
  window.addEventListener("resize", update);
  view?.addEventListener("resize", update);
  view?.addEventListener("scroll", update);
  update();
  return () => {
    resize?.disconnect();
    changes?.disconnect();
    window.removeEventListener("resize", update);
    view?.removeEventListener("resize", update);
    view?.removeEventListener("scroll", update);
  };
}
