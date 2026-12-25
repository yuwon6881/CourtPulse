import React, { useState } from 'react';
import { Avatar } from '../ui/Avatar';
import { Badge, type BadgeTone } from '../ui/Badge';
import { Button } from '../ui/Button';
import { SectionHeader } from '../ui/PageHeader';

export interface PersonRecord {
  id: string;
  name: string;
  wins: number;
  losses: number;
  /** One line on how the record came about. */
  detail: string;
  note?: { text: string; tone: BadgeTone };
}

interface OpponentRowsProps {
  title: string;
  description: string;
  people: PersonRecord[];
  emptyText: string;
  /** Rows shown before "Show all". */
  initialCount?: number;
  onSelectPlayer?: (playerId: string) => void;
}

const ROW = 'w-full min-h-14 py-2.5 flex items-center gap-3 text-left';

/** People this player shares a court with, each with the record between them. */
export const OpponentRows: React.FC<OpponentRowsProps> = ({
  title,
  description,
  people,
  emptyText,
  initialCount = 5,
  onSelectPlayer,
}) => {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? people : people.slice(0, initialCount);
  return (
    <section className="surface p-4 sm:p-5">
      <SectionHeader title={title} description={people.length > 0 ? description : undefined} />
      {people.length === 0 ? (
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">{emptyText}</p>
      ) : (
        <ul className="-mb-2 mt-2 divide-y divide-slate-200/70 dark:divide-white/6">
          {shown.map((p) => {
            const content = (
              <>
                <Avatar name={p.name} seed={p.id} />
                <span className="flex-1 min-w-0">
                  <span className="flex items-center gap-1.5">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{p.name}</span>
                    {p.note && <Badge inLine tone={p.note.tone}>{p.note.text}</Badge>}
                  </span>
                  <span className="block text-xs text-slate-600 dark:text-slate-400 truncate">{p.detail}</span>
                </span>
                <span className="font-score text-2xl text-slate-900 dark:text-white shrink-0">
                  <span className="sr-only">
                    {p.wins} won, {p.losses} lost
                  </span>
                  <span aria-hidden="true">
                    {p.wins}–{p.losses}
                  </span>
                </span>
              </>
            );
            return (
              <li key={p.id}>
                {onSelectPlayer ? (
                  <button
                    type="button"
                    onClick={() => onSelectPlayer(p.id)}
                    className={`${ROW} cursor-pointer -mx-2 px-2 w-[calc(100%+1rem)] rounded-xl hover:bg-slate-50 dark:hover:bg-white/4 transition-colors`}
                  >
                    {content}
                  </button>
                ) : (
                  <div className={ROW}>{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {people.length > initialCount && (
        <Button variant="ghost" size="sm" fullWidth className="mt-1" onClick={() => setExpanded((prev) => !prev)}>
          {expanded ? 'Show fewer' : `Show all ${people.length}`}
        </Button>
      )}
    </section>
  );
};
