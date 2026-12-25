/**
 * How tall `main` has to be for the page to keep its scroll position. `rest` is everything on the page
 * outside `main`.
 */
export function heldMainHeight(scrollY: number, viewportHeight: number, rest: number): number {
  return scrollY <= 0 ? 0 : Math.max(0, Math.ceil(scrollY + viewportHeight - rest));
}

let stopListening: (() => void) | null = null;

/**
 * Call just before a tab swaps what is under it. When the new content is shorter than how far the page is
 * scrolled, the browser pulls the page down and the tabs jump away from the finger. This keeps just enough
 * room for the page to stay where it is, and gives it back as the person scrolls up.
 */
export function holdPageScroll(from: Element): void {
  const main = from.closest('main');
  if (!main || typeof window === 'undefined') return;
  stopListening?.();
  // Read while any earlier hold is still in place: letting go first would let the page jump.
  const rest = document.documentElement.scrollHeight - main.offsetHeight;
  let held = heldMainHeight(window.scrollY, window.innerHeight, rest);
  main.style.minHeight = held > 0 ? `${held}px` : '';
  if (held === 0) return;

  const onScroll = () => {
    const needed = heldMainHeight(window.scrollY, window.innerHeight, rest);
    if (needed >= held) return;
    held = needed;
    main.style.minHeight = held > 0 ? `${held}px` : '';
    if (held === 0) stopListening?.();
  };
  stopListening = () => {
    window.removeEventListener('scroll', onScroll);
    stopListening = null;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
}
