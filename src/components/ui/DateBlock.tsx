import React from 'react';

interface DateBlockProps {
  weekday: string;
  day: string | number;
  month: string;
  /** Full spoken date. */
  label: string;
  tone?: 'neutral' | 'brand' | 'onCourt';
  className?: string;
}

const TONES = {
  neutral: 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white',
  brand: 'bg-emerald-100/80 dark:bg-emerald-400/12 text-emerald-900 dark:text-emerald-100',
  onCourt: 'bg-white text-emerald-950',
};

/** Calendar tile for a session: weekday, big condensed day, month. */
export const DateBlock: React.FC<DateBlockProps> = ({
  weekday,
  day,
  month,
  label,
  tone = 'neutral',
  className = '',
}) => (
  <div
    role="img"
    aria-label={label}
    className={`w-13 h-15 rounded-xl flex flex-col items-center justify-center shrink-0 select-none ${TONES[tone]} ${className}`}
  >
    <span className="text-3xs font-semibold leading-none opacity-70 capitalize">{weekday.toLowerCase()}</span>
    <span className="font-score text-2xl leading-[1.5rem] mt-0.5">{day}</span>
    <span className="text-3xs font-semibold leading-none opacity-70 capitalize">{month.toLowerCase()}</span>
  </div>
);
