import React from 'react';
import { Avatar } from '../ui/Avatar';
import { DEV_LOGIN_PERSONAS, type DevLoginPersona } from './devPersonas';

/** Local development only: one tap into the seeded accounts. Kept quiet, it is not part of the product. */
export const DevQuickAccess: React.FC<{
  disabled: boolean;
  onSelect: (persona: DevLoginPersona) => void;
}> = ({ disabled, onSelect }) => (
  <div className="space-y-2">
    <p className="text-2xs text-slate-500 dark:text-slate-400 text-center">Local preview: sign in as</p>
    <div className="flex gap-2">
      {DEV_LOGIN_PERSONAS.map((persona) => (
        <button
          key={persona.id}
          type="button"
          disabled={disabled}
          title={persona.roleLabel}
          onClick={() => onSelect(persona)}
          className="flex-1 min-w-0 h-11 px-2 rounded-xl flex items-center justify-center gap-1.5 text-2xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-900/5 dark:hover:bg-white/7 active:scale-[0.98] transition-[background-color,transform] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Avatar name={persona.name} seed={persona.playerId} size="xs" />
          <span className="truncate">{persona.name.split(' ')[0]}</span>
        </button>
      ))}
    </div>
  </div>
);
