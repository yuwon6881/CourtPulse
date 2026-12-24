import type { Transition, Variants } from 'motion/react';

/** Shared motion vocabulary (docs/DESIGN.md → Motion). Import these instead of writing new curves. */
export const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const SPRING = {
  /** Indicators, pills, small toggles. */
  snappy: { type: 'spring', stiffness: 520, damping: 40, mass: 0.8 },
  /** Cards and rows settling into place. */
  soft: { type: 'spring', stiffness: 320, damping: 32 },
  /** Sheets and drawers. */
  sheet: { type: 'spring', stiffness: 400, damping: 40, mass: 0.9 },
  /** Confirmation marks: a small overshoot. */
  pop: { type: 'spring', stiffness: 520, damping: 22 },
} satisfies Record<string, Transition>;

/** Parent of a short list whose rows arrive one after another. Pair with `listItem`. */
export const listContainer: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.035, delayChildren: 0.02 } },
};

export const listItem: Variants = {
  hidden: { opacity: 0, y: 10 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.32, ease: EASE_OUT } },
};

/** Collapsible region: animate with `initial="closed" animate="open" exit="closed"`. */
export const collapse: Variants = {
  closed: { height: 0, opacity: 0, transition: { duration: 0.2, ease: EASE_OUT } },
  open: { height: 'auto', opacity: 1, transition: { duration: 0.28, ease: EASE_OUT } },
};

/** Light tap feedback on phones that support it. Never the only feedback. */
export function hapticTap(pattern: number | number[] = 8): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) navigator.vibrate(pattern);
  } catch {
    // Unsupported or blocked: the visual feedback stands on its own.
  }
}
