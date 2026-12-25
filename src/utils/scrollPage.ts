/**
 * Moves the page at once. Returns nothing on purpose: newer browsers answer `scrollTo` with a promise, and
 * an effect that hands that to React as its cleanup crashes the page when the view goes away.
 */
export function scrollPageTo(top: number): void {
  window.scrollTo({ top, behavior: 'instant' });
}
