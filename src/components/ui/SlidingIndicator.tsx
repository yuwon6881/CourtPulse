import React, { useCallback, useLayoutEffect, useRef } from 'react';
import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { SPRING } from './motion';
import { offsetWithin } from './slidingOffset';

interface SlidingIndicatorProps {
  /** What is selected. The pill slides when this changes and only follows quietly when the layout does. */
  activeKey: string;
  className?: string;
  'data-testid'?: string;
}

/**
 * The pill behind the selected tab. Put it first inside a `relative` track and mark the element it sits
 * behind with `data-indicator`.
 *
 * It is placed from its own track, never from the page. A shared `layoutId` measures the page, so when the
 * view under the tabs changed height (or the page scrolled, or a dialog re-centred) the pill also travelled
 * up or down on its way across.
 */
export const SlidingIndicator: React.FC<SlidingIndicatorProps> = ({ activeKey, className = '', ...rest }) => {
  const pillRef = useRef<HTMLSpanElement | null>(null);
  const reduceMotion = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const width = useMotionValue(0);
  const height = useMotionValue(0);
  const opacity = useMotionValue(0);
  /** The selection the pill was last placed for; null while it has never been placed. */
  const placedFor = useRef<string | null>(null);

  const place = useCallback(
    (key: string) => {
      const track = pillRef.current?.parentElement;
      const target = track?.querySelector<HTMLElement>('[data-indicator]');
      // Nothing selected, or the track is not on screen at this width.
      if (!track || !target || target.offsetWidth === 0) {
        opacity.jump(0);
        placedFor.current = null;
        return;
      }
      const at = offsetWithin(target, track);
      const to = [
        [x, at.left],
        [y, at.top],
        [width, target.offsetWidth],
        [height, target.offsetHeight],
      ] as const;
      const slides = placedFor.current !== null && placedFor.current !== key && !reduceMotion;
      const moving = placedFor.current === key && (x.isAnimating() || width.isAnimating());
      placedFor.current = key;
      opacity.jump(1);
      to.forEach(([value, next]) => {
        if (slides || moving) animate(value, next, SPRING.snappy);
        else value.jump(next);
      });
    },
    [x, y, width, height, opacity, reduceMotion]
  );

  useLayoutEffect(() => {
    place(activeKey);
    const track = pillRef.current?.parentElement;
    if (!track || typeof ResizeObserver === 'undefined') return;
    // Labels, counts and fonts can change the widths without a new selection.
    let first = true;
    const observer = new ResizeObserver(() => {
      if (first) first = false;
      else place(activeKey);
    });
    observer.observe(track);
    track.querySelectorAll('[data-indicator]').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [activeKey, place]);

  return (
    <motion.span
      ref={pillRef}
      aria-hidden="true"
      style={{ x, y, width, height, opacity }}
      className={`absolute left-0 top-0 pointer-events-none ${className}`}
      {...rest}
    />
  );
};
