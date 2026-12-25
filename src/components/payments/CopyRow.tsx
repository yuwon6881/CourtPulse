import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { hapticTap, SPRING } from '../ui/motion';

const CONFIRMED_MS = 1600;

type CopyState = 'idle' | 'copied' | 'failed';

function useCopy(value: string) {
  const [state, setState] = useState<CopyState>('idle');
  const timerRef = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    []
  );
  const copy = async () => {
    let next: CopyState = 'copied';
    try {
      await navigator.clipboard.writeText(value);
      hapticTap();
    } catch {
      next = 'failed';
    }
    setState(next);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setState('idle'), CONFIRMED_MS);
  };
  return { state, copy };
}

const CopyMark: React.FC<{ state: CopyState }> = ({ state }) => (
  <span
    className={`shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
      state === 'copied' ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
    }`}
  >
    <span role="status">{state === 'copied' ? 'Copied' : state === 'failed' ? "Couldn't copy" : ''}</span>
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={state === 'copied' ? 'done' : 'copy'}
        initial={{ opacity: 0, scale: 0.5 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.5, transition: { duration: 0.1 } }}
        transition={SPRING.pop}
        className="inline-flex"
      >
        {state === 'copied' ? <Check className="size-[18px]" /> : <Copy className="size-[18px]" />}
      </motion.span>
    </AnimatePresence>
  </span>
);

interface CopyRowProps {
  label: string;
  value: string;
}

/** A payment detail; tapping anywhere on the row copies it. */
export const CopyRow: React.FC<CopyRowProps> = ({ label, value }) => {
  const { state, copy } = useCopy(value);
  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={`Copy ${label}: ${value}`}
      className="w-full min-h-15 px-4 py-2.5 flex items-center justify-between gap-4 text-left cursor-pointer transition-colors hover:bg-slate-900/3 dark:hover:bg-white/4 active:bg-slate-900/6 dark:active:bg-white/7 focus-visible:-outline-offset-2"
    >
      <span className="min-w-0">
        <span className="block text-xs text-slate-500 dark:text-slate-400">{label}</span>
        <span className="block text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white break-words">
          {value}
        </span>
      </span>
      <CopyMark state={state} />
    </button>
  );
};

interface CopyAmountProps {
  /** Shown, with its currency. */
  display: string;
  /** Copied: the bare number a banking app accepts. */
  value: string;
}

/** The amount at scoreboard size, copied without its currency sign. */
export const CopyAmount: React.FC<CopyAmountProps> = ({ display, value }) => {
  const { state, copy } = useCopy(value);
  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={`Copy amount: ${display}`}
      className="w-full flex items-center justify-between gap-4 text-left cursor-pointer rounded-xl active:opacity-80 transition-opacity"
    >
      <span className="font-score text-[clamp(2.25rem,14vw,3.5rem)] leading-none text-slate-900 dark:text-white min-w-0 break-all">
        {display}
      </span>
      <span className="pr-4">
        <CopyMark state={state} />
      </span>
    </button>
  );
};
