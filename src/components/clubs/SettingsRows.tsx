import React from 'react';
import { ChevronRight } from 'lucide-react';

/** One group on a settings page: a heading over rows that share a single card. */
export const SettingsGroup: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section aria-label={title}>
    <h2 className="px-1 mb-2 text-base font-bold font-display text-slate-900 dark:text-white">{title}</h2>
    <div className="surface overflow-hidden divide-y divide-slate-200/70 dark:divide-white/6">{children}</div>
  </section>
);

interface SettingsRowProps {
  label: string;
  /** What the setting is now, in words. */
  value: React.ReactNode;
  /** Amber text for something the owner still has to fill in. */
  attention?: boolean;
  tone?: 'default' | 'danger';
  /** Replaces the chevron. */
  trailing?: React.ReactNode;
  onClick?: () => void;
}

export const SettingsRow: React.FC<SettingsRowProps> = ({
  label,
  value,
  attention = false,
  tone = 'default',
  trailing,
  onClick,
}) => {
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span
          className={`block text-sm font-semibold ${
            tone === 'danger' ? 'text-rose-700 dark:text-rose-300' : 'text-slate-900 dark:text-white'
          }`}
        >
          {label}
        </span>
        <span
          className={`block text-xs mt-0.5 break-words ${
            attention ? 'text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {value}
        </span>
      </span>
      {trailing ??
        (onClick && <ChevronRight className="size-5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />)}
    </>
  );
  const layout = 'w-full min-h-14 px-4 sm:px-5 py-3 flex items-center gap-3 text-left';
  if (!onClick) return <div className={layout}>{content}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${layout} cursor-pointer transition-colors hover:bg-slate-900/3 dark:hover:bg-white/4 active:bg-slate-900/5 dark:active:bg-white/6 focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-emerald-500/35`}
    >
      {content}
    </button>
  );
};
