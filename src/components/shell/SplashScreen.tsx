import React from 'react';
import { motion } from 'motion/react';
import { CourtPulseMark } from '../ui/CourtPulseMark';

/** Same mark, size and position as the static splash in index.html, so the hand-over is invisible. */
export const SplashScreen: React.FC = () => (
  <div role="status" aria-label="Loading CourtPulse" className="min-h-dvh flex flex-col items-center justify-center gap-6">
    <CourtPulseMark className="size-16" />
    <span className="relative block w-24 h-1 rounded-full overflow-hidden bg-slate-900/8 dark:bg-white/10">
      <motion.span
        initial={{ x: '-100%' }}
        animate={{ x: '240%' }}
        transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute inset-y-0 left-0 w-2/5 rounded-full bg-emerald-600 dark:bg-emerald-400"
      />
    </span>
  </div>
);
