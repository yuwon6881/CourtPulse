import React from 'react';
import type { Session } from '../../types';
import { getSessionDateDisplay } from '../../utils/badmintonLogic';
import { DateBlock } from '../ui/DateBlock';

interface SessionLineProps {
  session: Session;
  onOpen?: (sessionId: string) => void;
  /** Lines under the title. */
  children?: React.ReactNode;
  /** Money or state on the trailing edge. */
  aside?: React.ReactNode;
  /** State and buttons: beside the row from `sm` up, under it on phones. */
  actions?: React.ReactNode;
}

/** One session in a list: its date tile, its title (which opens it) and what matters about it. */
export const SessionLine: React.FC<SessionLineProps> = ({ session, onOpen, children, aside, actions }) => {
  const date = getSessionDateDisplay(session.sessionDate);
  return (
    <li className="py-3 flex flex-col sm:flex-row sm:items-center gap-3">
      {/* A wide amount drops under the title rather than squeezing it */}
      <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
        <DateBlock weekday={date.weekdayShort} day={date.dayInt || '–'} month={date.monthShort} label={date.fullLabel} />
        <div className="flex-1 basis-28 min-w-0">
          {onOpen ? (
            <button
              type="button"
              onClick={() => onOpen(session.id)}
              className="relative block max-w-full text-left text-sm font-semibold text-slate-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer rounded before:absolute before:inset-x-0 before:-inset-y-2.5"
            >
              <span className="line-clamp-2 break-words">{session.title}</span>
            </button>
          ) : (
            <p className="text-sm font-semibold text-slate-900 dark:text-white line-clamp-2">{session.title}</p>
          )}
          <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 space-y-0.5 text-pretty">{children}</div>
        </div>
        {aside && <div className="ml-auto shrink-0 text-right">{aside}</div>}
      </div>
      {actions && <div className="flex items-center justify-end gap-3 shrink-0">{actions}</div>}
    </li>
  );
};
