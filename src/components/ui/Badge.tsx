import React from 'react';

export type BadgeTone = 'neutral' | 'brand' | 'warning' | 'danger' | 'info' | 'onCourt';

const TONES: Record<BadgeTone, string> = {
  neutral: 'bg-slate-900/6 dark:bg-white/9 text-slate-700 dark:text-slate-300',
  brand: 'bg-emerald-100/90 dark:bg-emerald-400/14 text-emerald-800 dark:text-emerald-300',
  warning: 'bg-amber-100/90 dark:bg-amber-400/14 text-amber-800 dark:text-amber-300',
  danger: 'bg-rose-100/80 dark:bg-rose-400/14 text-rose-700 dark:text-rose-300',
  info: 'bg-blue-100/80 dark:bg-blue-400/14 text-blue-800 dark:text-blue-300',
  onCourt: 'bg-white/16 text-white',
};

interface BadgeProps {
  tone?: BadgeTone;
  icon?: React.ReactNode;
  className?: string;
  title?: string;
  /** It sits on a line of text, such as beside a name, and must not make that line taller than its neighbours. */
  inLine?: boolean;
  children: React.ReactNode;
}

/** A state, never an action. Sentence case, two or three words at most. */
export const Badge: React.FC<BadgeProps> = ({ tone = 'neutral', icon, className = '', title, inLine, children }) => (
  <span
    title={title}
    className={`inline-flex items-center gap-1 h-6 px-2 rounded-full text-2xs font-semibold whitespace-nowrap [&_svg]:size-3 [&_svg]:shrink-0 ${
      inLine ? '-my-1 align-middle shrink-0' : ''
    } ${TONES[tone]} ${className}`}
  >
    {icon}
    {children}
  </span>
);
