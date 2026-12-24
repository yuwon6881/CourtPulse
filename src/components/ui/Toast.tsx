import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { SPRING } from './motion';

interface ToastProps {
  message: string | null;
  tone?: 'error' | 'success';
  onDismiss: () => void;
}

/** One message above the tab bar (phones) or in the corner (desktop). The caller owns how long it stays. */
export const Toast: React.FC<ToastProps> = ({ message, tone = 'error', onDismiss }) => (
  <AnimatePresence>
    {message && (
      <motion.div
        key={message}
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.97, transition: { duration: 0.15 } }}
        transition={SPRING.soft}
        role={tone === 'error' ? 'alert' : 'status'}
        className="fixed z-[70] inset-x-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] md:inset-x-auto md:right-6 md:bottom-6 md:w-full md:max-w-sm rounded-2xl bg-slate-900 dark:bg-slate-800 text-white shadow-[0_16px_40px_-8px_rgba(6,24,17,0.45)] dark:ring-1 dark:ring-white/10 pl-4 pr-2 py-2 flex items-center gap-3 text-xs font-medium"
      >
        {tone === 'error' ? (
          <AlertCircle className="size-5 shrink-0 text-rose-300" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="size-5 shrink-0 text-emerald-300" aria-hidden="true" />
        )}
        <span className="flex-1 min-w-0 break-words py-1.5">{message}</span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="size-10 shrink-0 rounded-xl flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
        >
          <X className="size-4" />
        </button>
      </motion.div>
    )}
  </AnimatePresence>
);
