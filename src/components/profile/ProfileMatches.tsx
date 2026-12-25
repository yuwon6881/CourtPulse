import React, { useMemo } from 'react';
import { Search } from 'lucide-react';
import type { BadmintonMatch, Session } from '../../types';
import { BadmintonMatchIcon } from '../ui/BadmintonIcons';
import { Button } from '../ui/Button';
import { ChoiceChips } from '../ui/ChoiceChips';
import { EmptyState } from '../ui/EmptyState';
import { StyledInput, StyledSelect } from '../ui/FormControls';
import { MatchScoreline } from './MatchScoreline';
import { plural, sessionDayLabel } from './profileFormat';

export type MatchFormatFilter = 'all' | 'doubles' | 'singles';
export type MatchOutcomeFilter = 'all' | 'won' | 'lost';

interface ProfileMatchesProps {
  playerId: string;
  playerName: string;
  isSelf: boolean;
  /** Every match of this player, before filtering. */
  totalCount: number;
  /** Filtered, newest first. */
  matches: BadmintonMatch[];
  sessionById: Map<string, Session>;
  search: string;
  onSearch: (value: string) => void;
  format: MatchFormatFilter;
  onFormat: (value: MatchFormatFilter) => void;
  outcome: MatchOutcomeFilter;
  onOutcome: (value: MatchOutcomeFilter) => void;
}

interface SessionGroup {
  key: string;
  session?: Session;
  matches: BadmintonMatch[];
}

function groupBySession(matches: BadmintonMatch[], sessionById: Map<string, Session>): SessionGroup[] {
  const groups: SessionGroup[] = [];
  matches.forEach((m) => {
    const last = groups[groups.length - 1];
    if (last && last.matches[0].sessionId === m.sessionId) last.matches.push(m);
    else groups.push({ key: `${m.sessionId}-${m.id}`, session: sessionById.get(m.sessionId), matches: [m] });
  });
  return groups;
}

export const ProfileMatches: React.FC<ProfileMatchesProps> = ({
  playerId,
  playerName,
  isSelf,
  totalCount,
  matches,
  sessionById,
  search,
  onSearch,
  format,
  onFormat,
  outcome,
  onOutcome,
}) => {
  const groups = useMemo(() => groupBySession(matches, sessionById), [matches, sessionById]);

  if (totalCount === 0) {
    return (
      <EmptyState icon={<BadmintonMatchIcon />} title="No matches yet">
        Every scored singles and doubles match {isSelf ? 'you play' : `${playerName} plays`} will be listed here.
      </EmptyState>
    );
  }

  return (
    <section aria-label="Match history" className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center gap-2.5">
        <StyledInput
          aria-label="Search matches"
          icon={<Search className="size-4" />}
          placeholder="Search a player or session"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          onClear={() => onSearch('')}
          containerClassName="md:w-72"
        />
        <div className="flex items-center gap-2.5 md:ml-auto">
          <ChoiceChips
            label="Results to show"
            fill
            className="flex-1 md:flex-none"
            options={[
              { value: 'all', label: 'All' },
              { value: 'won', label: 'Won' },
              { value: 'lost', label: 'Lost' },
            ]}
            value={outcome}
            onChange={onOutcome}
          />
          <StyledSelect
            aria-label="Match format"
            value={format}
            onChange={(e) => onFormat(e.target.value as MatchFormatFilter)}
            containerClassName="w-36 shrink-0"
          >
            <option value="all">All formats</option>
            <option value="doubles">Doubles</option>
            <option value="singles">Singles</option>
          </StyledSelect>
        </div>
      </div>

      {matches.length === 0 ? (
        <EmptyState
          icon={<Search />}
          title="No matches fit those filters"
          action={
            <Button
              onClick={() => {
                onSearch('');
                onFormat('all');
                onOutcome('all');
              }}
            >
              Clear filters
            </Button>
          }
        >
          {isSelf ? 'You have' : `${playerName} has`} {plural(totalCount, 'match', 'matches')} in total.
        </EmptyState>
      ) : (
        groups.map(({ key, session, matches: played }) => (
          <section key={key} aria-label={session?.title ?? 'Matches'} className="space-y-2">
            <div className="flex items-baseline justify-between gap-3 px-1">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                {session ? session.title : 'Earlier session'}
              </h2>
              {session && (
                <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                  {sessionDayLabel(session.sessionDate)}
                </p>
              )}
            </div>
            <ul className="surface px-4 sm:px-5 divide-y divide-slate-200/70 dark:divide-white/6">
              {played.map((m) => (
                <MatchScoreline key={m.id} match={m} playerId={playerId} className="py-3.5" />
              ))}
            </ul>
          </section>
        ))
      )}
    </section>
  );
};
