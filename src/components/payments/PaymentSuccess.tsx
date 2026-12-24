import React from 'react';
import { motion } from 'motion/react';
import { EASE_OUT, SPRING } from '../ui/motion';

interface PaymentSuccessProps {
  title: string;
  message: string;
  /** Height of what it replaces, so the sheet does not jump when the bills disappear. */
  minHeight?: number;
}

/** The one celebratory moment in the flow: a check that lands once. */
export const PaymentSuccess: React.FC<PaymentSuccessProps> = ({ title, message, minHeight }) => (
  <div
    role="status"
    style={minHeight ? { minHeight } : undefined}
    className="flex flex-col items-center justify-center text-center px-6 py-14"
  >
    <motion.span
      initial={{ scale: 0 }}
      animate={{ scale: 1 }}
      transition={SPRING.pop}
      className="size-20 rounded-full bg-emerald-600 text-white flex items-center justify-center"
    >
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="size-10">
        <motion.path
          d="M5 12.5l4.5 4.5L19 7.5"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.32, delay: 0.14, ease: EASE_OUT }}
        />
      </svg>
    </motion.span>
    <p className="mt-5 text-lg font-bold text-slate-900 dark:text-white font-display">{title}</p>
    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-xs text-pretty">{message}</p>
  </div>
);
