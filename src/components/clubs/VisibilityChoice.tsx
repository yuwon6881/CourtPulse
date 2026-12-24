import React, { useId } from 'react';
import { Globe, Lock } from 'lucide-react';
import type { ClubVisibility } from '../../types';

const OPTIONS: { value: ClubVisibility; title: string; detail: string; icon: React.ReactNode }[] = [
  {
    value: 'public',
    title: 'Public',
    detail: 'Anyone can join straight away, from the Clubs page or an invite link.',
    icon: <Globe />,
  },
  {
    value: 'private',
    title: 'Private',
    detail: 'Players ask to join. The owner accepts or declines each one.',
    icon: <Lock />,
  },
];

/** Who can join, with the consequence spelled out beside each choice. */
export const VisibilityChoice: React.FC<{
  value: ClubVisibility;
  onChange: (value: ClubVisibility) => void;
}> = ({ value, onChange }) => {
  const name = useId();
  return (
    <fieldset className="space-y-2">
      <legend className="sr-only">Who can join</legend>
      {OPTIONS.map((option) => {
        const checked = option.value === value;
        return (
          <label
            key={option.value}
            className={`flex items-center gap-3.5 p-3.5 rounded-xl cursor-pointer transition-colors [&_svg]:size-5 [&_svg]:shrink-0 has-focus-visible:ring-3 has-focus-visible:ring-emerald-500/35 ${
              checked
                ? 'bg-emerald-100/70 dark:bg-emerald-400/12 text-emerald-800 dark:text-emerald-300'
                : 'bg-slate-100/80 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
          >
            {option.icon}
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-900 dark:text-white">{option.title}</span>
              <span className="block text-xs text-slate-600 dark:text-slate-400 text-pretty">{option.detail}</span>
            </span>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={checked}
              onChange={() => onChange(option.value)}
              className="size-5 shrink-0 accent-emerald-600 cursor-pointer focus-visible:outline-none"
            />
          </label>
        );
      })}
    </fieldset>
  );
};
