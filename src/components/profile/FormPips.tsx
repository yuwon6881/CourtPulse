import React from 'react';

type Outcome = 'W' | 'L';

/** One result. A win is a filled mark and a loss an open one, so the two differ without colour. */
export const ResultMark: React.FC<{ won: boolean; tone?: 'default' | 'onCourt'; className?: string }> = ({
  won,
  tone = 'default',
  className = 'size-6',
}) => (
  <span
    className={`inline-flex items-center justify-center shrink-0 rounded-full text-2xs font-bold ${
      tone === 'onCourt'
        ? won
          ? 'bg-white text-emerald-900'
          : 'ring-[1.5px] ring-inset ring-white/45 text-white/85'
        : won
        ? 'bg-emerald-600 text-white'
        : 'ring-[1.5px] ring-inset ring-slate-300 dark:ring-slate-600 text-slate-600 dark:text-slate-400'
    } ${className}`}
  >
    <span aria-hidden="true">{won ? 'W' : 'L'}</span>
    <span className="sr-only">{won ? 'Won' : 'Lost'}</span>
  </span>
);

interface FormPipsProps {
  /** Oldest first, so the latest result is always on the right. */
  form: Outcome[];
  /** `sm` is dots for a list row, `md` spells out W and L. */
  size?: 'sm' | 'md';
  tone?: 'default' | 'onCourt';
  className?: string;
}

/** The last few results, latest on the right. */
export const FormPips: React.FC<FormPipsProps> = ({ form, size = 'md', tone = 'default', className = '' }) => {
  if (form.length === 0) return null;
  const label = `Last ${form.length}, latest at the end: ${form.map((r) => (r === 'W' ? 'won' : 'lost')).join(', ')}`;
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`inline-flex items-center ${size === 'sm' ? 'gap-1' : 'gap-1.5'} ${className}`}
    >
      {form.map((result, i) =>
        size === 'md' ? (
          <ResultMark key={i} won={result === 'W'} tone={tone} />
        ) : (
          <span
            key={i}
            className={`size-2 rounded-full ${
              result === 'W'
                ? 'bg-emerald-600 dark:bg-emerald-400'
                : 'ring-[1.5px] ring-inset ring-slate-400 dark:ring-slate-500'
            }`}
          />
        )
      )}
    </span>
  );
};
