import React from 'react';

interface SwitchRowProps {
  label: string;
  description: React.ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}

/** A labelled on/off setting. The whole row is the target. */
export const SwitchRow: React.FC<SwitchRowProps> = ({ label, description, checked, onChange, className = '' }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`w-full min-h-14 flex items-center gap-4 text-left cursor-pointer rounded-xl focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-emerald-500/35 ${className}`}
  >
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-semibold text-slate-900 dark:text-white">{label}</span>
      <span className="block text-xs text-slate-600 dark:text-slate-400 mt-0.5 text-pretty">{description}</span>
    </span>
    <span
      aria-hidden="true"
      className={`shrink-0 h-7 w-12 p-0.5 rounded-full transition-colors duration-200 ${
        checked ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
      }`}
    >
      <span
        className={`block size-6 rounded-full bg-white shadow-xs transition-transform duration-200 ease-(--ease-out-expo) ${
          checked ? 'translate-x-5' : ''
        }`}
      />
    </span>
  </button>
);
