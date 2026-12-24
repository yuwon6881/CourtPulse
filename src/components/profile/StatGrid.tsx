import React from 'react';

interface StatProps {
  label: React.ReactNode;
  value: React.ReactNode;
  /** One short line that gives the figure its scale. */
  detail?: React.ReactNode;
  tone?: 'default' | 'good' | 'owed' | 'waiting';
}

const VALUE_TONE = {
  default: 'text-slate-900 dark:text-white',
  good: 'text-emerald-700 dark:text-emerald-400',
  owed: 'text-amber-700 dark:text-amber-400',
  waiting: 'text-blue-700 dark:text-blue-400',
};

export const Stat: React.FC<StatProps> = ({ label, value, detail, tone = 'default' }) => (
  <div className="min-w-0">
    <dt className="text-xs text-slate-600 dark:text-slate-400 truncate">{label}</dt>
    <dd className="m-0">
      <span className={`block font-score text-3xl mt-0.5 truncate ${VALUE_TONE[tone]}`}>{value}</span>
      {detail && (
        <span className="block text-2xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">{detail}</span>
      )}
    </dd>
  </div>
);

/** Figures side by side on one surface, separated by space alone. */
export const StatGrid: React.FC<{ label: string; className?: string; children: React.ReactNode }> = ({
  label,
  className = '',
  children,
}) => (
  <dl aria-label={label} className={`grid grid-cols-2 gap-x-4 gap-y-5 ${className}`}>
    {children}
  </dl>
);
