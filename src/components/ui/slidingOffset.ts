interface Box {
  offsetLeft: number;
  offsetTop: number;
  offsetParent: Element | null;
}

/**
 * Where `el` sits inside `track`, in the track's own coordinates. Scroll position, page height and
 * transforms (a pressed tab, a dialog scaling in) do not change the answer.
 */
export function offsetWithin(el: Box, track: unknown): { left: number; top: number } {
  let left = 0;
  let top = 0;
  let node: Box | null = el;
  while (node && node !== track) {
    left += node.offsetLeft;
    top += node.offsetTop;
    node = node.offsetParent as (Element & Box) | null;
  }
  return { left, top };
}
