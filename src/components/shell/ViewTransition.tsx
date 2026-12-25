import React, { useLayoutEffect, useRef } from 'react';
import { AnimatePresence, motion, type Variants } from 'motion/react';
import { scrollPageTo } from '../../utils/scrollPage';
import { EASE_OUT } from '../ui/motion';

interface ViewTransitionProps {
  viewKey: string;
  /** 0 for a tab, 1 for a screen opened from a tab. Decides the direction of travel. */
  depth: number;
  children: React.ReactNode;
}

const variants: Variants = {
  enter: (direction: number) => ({ opacity: 0, x: direction * 28, y: direction === 0 ? 10 : 0 }),
  shown: { opacity: 1, x: 0, y: 0, transition: { duration: 0.34, ease: EASE_OUT } },
  leave: (direction: number) => ({
    opacity: 0,
    x: direction * -14,
    transition: { duration: 0.1, ease: 'easeIn' },
  }),
};

/**
 * Puts the page where the arriving view needs it. It runs once that view is in the document: before then
 * the page may still be too short to scroll back to where the list was.
 */
const ArriveAt: React.FC<{ top: number }> = ({ top }) => {
  const target = useRef(top);
  useLayoutEffect(() => {
    scrollPageTo(target.current);
  }, []);
  return null;
};

/**
 * Swaps views with one consistent rule: tabs rise into place, a detail pushes in from the right,
 * and going back slides the other way and returns to where the list was scrolled.
 */
export const ViewTransition: React.FC<ViewTransitionProps> = ({ viewKey, depth, children }) => {
  const previous = useRef({ viewKey, depth });
  const scrollByView = useRef<Record<string, number>>({});
  const direction = useRef(0);
  /** False until the first change of view: the page opens wherever the browser put it. */
  const arrived = useRef(false);

  if (previous.current.viewKey !== viewKey) {
    direction.current = Math.sign(depth - previous.current.depth);
    arrived.current = true;
  }

  useLayoutEffect(() => {
    // The outgoing view is still on screen here, so this is its scroll position.
    if (previous.current.viewKey !== viewKey) {
      scrollByView.current[previous.current.viewKey] = window.scrollY;
      previous.current = { viewKey, depth };
    }
  }, [viewKey, depth]);

  return (
    <AnimatePresence mode="wait" custom={direction.current}>
      <motion.div
        key={viewKey}
        custom={direction.current}
        variants={variants}
        initial="enter"
        animate="shown"
        exit="leave"
      >
        {arrived.current && (
          <ArriveAt top={direction.current < 0 ? scrollByView.current[viewKey] ?? 0 : 0} />
        )}
        {children}
      </motion.div>
    </AnimatePresence>
  );
};
