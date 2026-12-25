import React from 'react';
import { Check, Copy, Plus, RotateCw, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { BadmintonMatch, Player } from '../../types';
import { isPlayerInMatch } from '../../utils/badmintonLogic';
import type { SessionPlayerRecord } from '../../utils/sessionQoLHelpers';
import { ActionMenu, type ActionMenuItem } from '../ui/ActionMenu';
import { Avatar, AvatarStack } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { BadmintonMatchIcon } from '../ui/BadmintonIcons';
import { Button } from '../ui/Button';
import { ChoiceChips } from '../ui/ChoiceChips';
import { EmptyState } from '../ui/EmptyState';
import { EASE_OUT } from '../ui/motion';
import { SectionHeader } from '../ui/PageHeader';

interface TeamLineProps {
  people: { id: string; name: string }[];
  score: number;
  won: boolean;
  onOpenProfile?: (playerId: string) => void;
}

const TeamLine: React.FC<TeamLineProps> = ({ people, score, won, onOpenProfile }) => (
  <div className="flex items-center gap-2.5 min-w-0">
    <AvatarStack people={people} size="xs" max={2} />
    <p
      className={`flex-1 min-w-0 text-sm break-words ${
        won ? 'font-semibold text-slate-900 dark:text-white' : 'font-medium text-slate-600 dark:text-slate-400'
      }`}
    >
      {people.map((person, i) => (
        <React.Fragment key={person.id || i}>
          {i > 0 && ' & '}
          {onOpenProfile ? (
            <button
              type="button"
              onClick={() => onOpenProfile(person.id)}
              className="max-w-full text-left break-words rounded cursor-pointer hover:underline underline-offset-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
            >
              {person.name}
            </button>
          ) : (
            person.name
          )}
        </React.Fragment>
      ))}
    </p>
    <span
      className={`font-score text-2xl leading-7 w-9 text-right shrink-0 ${
        won ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-500'
      }`}
    >
      {score}
    </span>
  </div>
);

function sideOf(match: BadmintonMatch, side: 'A' | 'B') {
  const people =
    side === 'A'
      ? [
          { id: match.teamAPlayer1Id, name: match.teamAPlayer1Name },
          { id: match.teamAPlayer2Id, name: match.teamAPlayer2Name },
        ]
      : [
          { id: match.teamBPlayer1Id, name: match.teamBPlayer1Name },
          { id: match.teamBPlayer2Id, name: match.teamBPlayer2Name },
        ];
  return match.matchFormat === 'doubles' && people[1].id && people[1].id !== 'NONE' ? people : people.slice(0, 1);
}

interface SessionMatchesProps {
  /** Newest first. */
  matches: BadmintonMatch[];
  visibleMatches: BadmintonMatch[];
  activePlayer: Player | null;
  filter: 'all' | 'mine';
  onFilter: (value: 'all' | 'mine') => void;
  /** Set when the list is narrowed to one player from the standings. */
  filteredPlayerName: string | null;
  onClearPlayerFilter: () => void;
  copied: boolean;
  onCopyResults: () => void;
  /** Opens or closes the logger; missing for viewers who cannot record matches. */
  onToggleLogger?: () => void;
  loggerOpen: boolean;
  onRematch?: (match: BadmintonMatch) => void;
  onDelete?: (match: BadmintonMatch) => void;
  onOpenProfile?: (playerId: string) => void;
}

/** Results of the session, laid out like a scoreboard. */
export const SessionMatches: React.FC<SessionMatchesProps> = ({
  matches,
  visibleMatches,
  activePlayer,
  filter,
  onFilter,
  filteredPlayerName,
  onClearPlayerFilter,
  copied,
  onCopyResults,
  onToggleLogger,
  loggerOpen,
  onRematch,
  onDelete,
  onOpenProfile,
}) => (
  <section aria-label="Matches" className="space-y-3">
    <SectionHeader
      title="Matches"
      count={matches.length}
      action={
        matches.length > 0 && (
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              icon={copied ? <Check /> : <Copy />}
              onClick={onCopyResults}
              title="Copy the scores for your group chat"
            >
              <span className="max-[26.25rem]:sr-only">{copied ? 'Copied' : 'Copy results'}</span>
            </Button>
            {onToggleLogger && !loggerOpen && (
              <Button size="sm" variant="primary" icon={<Plus />} onClick={onToggleLogger}>
                Log match
              </Button>
            )}
          </div>
        )
      }
    />

    {matches.length > 0 && activePlayer && (
      <div className="flex flex-wrap items-center gap-2.5">
        <ChoiceChips
          label="Whose matches"
          options={[
            { value: 'all', label: 'Everyone' },
            { value: 'mine', label: 'Mine' },
          ]}
          value={filter}
          onChange={onFilter}
        />
        {filteredPlayerName && (
          <Button size="sm" variant="tonal" onClick={onClearPlayerFilter}>
            Only {filteredPlayerName}, show all
          </Button>
        )}
      </div>
    )}

    {visibleMatches.length === 0 ? (
      <div className="surface">
        <EmptyState
          size="inline"
          icon={<BadmintonMatchIcon />}
          title={matches.length === 0 ? 'No matches yet' : 'No matches here'}
        >
          {matches.length === 0
            ? onToggleLogger
              ? 'Log the first score and the standings for this session start.'
              : 'Scores show up here as the host logs them.'
            : 'Switch to everyone to see the other games.'}
        </EmptyState>
      </div>
    ) : (
      <ul className="surface overflow-hidden divide-y divide-slate-200/70 dark:divide-white/6">
        <AnimatePresence initial={false} mode="popLayout">
          {visibleMatches.map((match) => {
            const number = matches.length - matches.findIndex((m) => m.id === match.id);
            const mine = Boolean(activePlayer && isPlayerInMatch(match, activePlayer.id));
            const menu: ActionMenuItem[] = [];
            if (onRematch) {
              menu.push({
                label: 'Play again',
                description: 'Loads the same players in the logger',
                icon: <RotateCw />,
                onSelect: () => onRematch(match),
              });
            }
            if (onDelete) {
              menu.push({
                label: 'Delete match',
                icon: <Trash2 />,
                tone: 'danger',
                onSelect: () => onDelete(match),
              });
            }
            return (
              <motion.li
                key={match.id}
                layout="position"
                layoutDependency={visibleMatches.map((m) => m.id).join()}
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.28, ease: EASE_OUT }}
                className="flex items-center gap-1.5 py-3 pl-4 sm:pl-5 pr-2 sm:pr-3"
              >
                <div className="flex-1 min-w-0 space-y-1.5">
                  <p className="flex items-center gap-2 text-2xs text-slate-600 dark:text-slate-400">
                    Game {number}, {match.matchFormat}
                    {mine && <Badge inLine>You played</Badge>}
                  </p>
                  <TeamLine
                    people={sideOf(match, 'A')}
                    score={match.scoreTeamA}
                    won={match.winnerSide === 'A'}
                    onOpenProfile={onOpenProfile}
                  />
                  <TeamLine
                    people={sideOf(match, 'B')}
                    score={match.scoreTeamB}
                    won={match.winnerSide === 'B'}
                    onOpenProfile={onOpenProfile}
                  />
                </div>
                {menu.length > 0 ? (
                  <ActionMenu label={`More actions for game ${number}`} items={menu} />
                ) : (
                  <span aria-hidden="true" className="w-2 shrink-0" />
                )}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
    )}
  </section>
);

interface SessionStandingsProps {
  records: SessionPlayerRecord[];
  selectedId: string | null;
  onSelect: (playerId: string | null) => void;
}

/** Who is ahead today. Pressing a player narrows the match list to their games. */
export const SessionStandings: React.FC<SessionStandingsProps> = ({ records, selectedId, onSelect }) => (
  <section aria-labelledby="session-standings" className="surface p-4 sm:p-5">
    <h2 id="session-standings" className="text-base font-bold font-display text-slate-900 dark:text-white">
      Today's standings
    </h2>
    <p className="mt-0.5 text-2xs text-slate-600 dark:text-slate-400">Pick a player to see only their games.</p>
    <ul className="mt-3 -mx-2">
      {records.map((record, i) => {
        const selected = record.playerId === selectedId;
        return (
          <li key={record.playerId}>
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onSelect(selected ? null : record.playerId)}
              className={`w-full min-h-11 px-2 rounded-xl flex items-center gap-2.5 text-left cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
                selected ? 'bg-emerald-100/80 dark:bg-emerald-400/14' : 'hover:bg-slate-900/4 dark:hover:bg-white/6'
              }`}
            >
              <span className="w-4 text-center font-mono text-2xs font-semibold text-slate-500 dark:text-slate-400">
                {i + 1}
              </span>
              <Avatar name={record.name} seed={record.playerId} size="xs" />
              <span className="flex-1 min-w-0 truncate text-xs font-semibold text-slate-900 dark:text-white">
                {record.name}
              </span>
              <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                {record.wins}–{record.losses}
              </span>
              <span
                className={`w-9 text-right font-mono text-2xs font-semibold ${
                  record.pointDiff > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : record.pointDiff < 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
                title="Points won minus points lost"
              >
                {record.pointDiff > 0 ? `+${record.pointDiff}` : record.pointDiff}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  </section>
);
