import React, { useId } from 'react';

interface SettingsSectionProps {
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
}

/** One group of settings: its name beside the card from 1024px, above it on smaller screens. */
export const SettingsSection: React.FC<SettingsSectionProps> = ({ title, description, children }) => {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="grid gap-3 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-10"
    >
      <div className="lg:pt-5">
        <h2 id={titleId} className="text-base font-bold text-slate-900 dark:text-white font-display">
          {title}
        </h2>
        {description && (
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 text-pretty">{description}</p>
        )}
      </div>
      <div className="surface min-w-0 divide-y divide-slate-200/70 dark:divide-white/6">{children}</div>
    </section>
  );
};

interface SettingsRowProps {
  label: string;
  children: React.ReactNode;
}

/** A setting with its value or control on the trailing edge. */
export const SettingsRow: React.FC<SettingsRowProps> = ({ label, children }) => (
  <div className="min-h-14 px-4 sm:px-5 py-3 flex items-center justify-between gap-4">
    <span className="text-sm text-slate-600 dark:text-slate-400 shrink-0">{label}</span>
    <div className="min-w-0 text-sm font-semibold text-slate-900 dark:text-white text-right">{children}</div>
  </div>
);
