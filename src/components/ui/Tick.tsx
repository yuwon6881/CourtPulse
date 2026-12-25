import React from 'react';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { SPRING } from './motion';

/** The ring in front of a bill: empty while it is open, ticked once it is picked or paid. */
export const Tick: React.FC<{ state: 'open' | 'picked' | 'paid' }> = ({ state }) => (
  <span
    aria-hidden="true"
    className={`size-6 shrink-0 rounded-full inline-flex items-center justify-center transition-colors duration-150 ${
      state === 'picked'
        ? 'bg-emerald-600 text-white'
        : state === 'paid'
          ? 'bg-emerald-100 dark:bg-emerald-400/14 text-emerald-700 dark:text-emerald-300'
          : 'border-2 border-slate-300 dark:border-slate-600'
    }`}
  >
    {state === 'paid' && <Check className="size-3.5" strokeWidth={3} />}
    {state === 'picked' && (
      <motion.span initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={SPRING.pop} className="inline-flex">
        <Check className="size-3.5" strokeWidth={3} />
      </motion.span>
    )}
  </span>
);
