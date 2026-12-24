import React, { useId } from 'react';
import { X } from 'lucide-react';
import type { BadmintonMatch, Session } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Button, IconButton } from '../ui/Button';
import { Dialog, DialogBody, DialogFooter } from '../ui/Dialog';
import { MatchScoreline } from '../profile/MatchScoreline';
import { ordinal, sessionDayLabel, signed } from '../profile/profileFormat';
import { Stat, StatGrid } from '../profile/StatGrid';
import type { StandingsFormat, StandingsRow } from './standingsTypes';

function record(wins = 0, losses = 0): { value: string; detail: string } {
  const games = wins + losses;
  return games === 0
    ? { value: '–', detail: 'Not played' }
    : { value: `${wins}–${losses}`, detail: `${Math.round((wins / games) * 100)}% won` };
}

interface PlayerSummaryDialogProps {
  /** Null while closed. */
  player: StandingsRow | null;
  totalPlayers: number;
  format: StandingsFormat;
  recentMatches: BadmintonMatch[];
  sessions: Session[];
  onClose: () => void;
  onOpenProfile?: (playerId: string) => void;
}

/** A player at a glance from the standings: where they are, how they got there, and a way to more. */
export const PlayerSummaryDialog: React.FC<PlayerSummaryDialogProps> = ({
  player,
  totalPlayers,
  format,
  recentMatches,
  sessions,
  onClose,
  onOpenProfile,
}) => {
  const titleId = useId();
  if (!player) return <Dialog open={false} onClose={onClose} children={null} />;

  const overall = record(player.wins, player.losses);
  const singles = record(player.singlesWins, player.singlesLosses);
  const doubles = record(player.doublesWins, player.doublesLosses);

  return (
    <Dialog open onClose={onClose} labelledBy={titleId}>
      <div className="shrink-0 pl-5 pr-3 sm:pl-6 sm:pr-4 pt-2 sm:pt-6 pb-4 flex items-start gap-4">
        <Avatar name={player.name} seed={player.id} size="lg" />
        <div className="flex-1 min-w-0 pt-0.5">
          <h2 id={titleId} className="text-lg font-bold text-slate-900 dark:text-white break-words">
            {player.name}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            {ordinal(player.rank)} of {totalPlayers}
            {format !== 'all' && ` in ${format}`}, tier {player.tier}
          </p>
          <p className="text-2xs text-slate-500 dark:text-slate-400">{player.playerTag}</p>
        </div>
        <IconButton label="Close dialog" size="sm" onClick={onClose} className="-mt-1">
          <X />
        </IconButton>
      </div>
      <DialogBody className="space-y-6">
        <StatGrid label={`${player.name} in figures`} className="sm:grid-cols-4">
          <Stat
            label="Rating"
            value={player.displayRating}
            detail={player.displayGames > 0 ? `${signed(player.displayPointDiff)} points` : 'Starting rating'}
          />
          <Stat label="All matches" {...overall} />
          <Stat label="Singles" {...singles} />
          <Stat label="Doubles" {...doubles} />
        </StatGrid>
        <section aria-label="Latest matches">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Latest {format === 'all' ? '' : `${format} `}matches
          </h3>
          {recentMatches.length === 0 ? (
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5">
              Nothing yet. Results show up here once {player.name} plays{format === 'all' ? '' : ` ${format}`}.
            </p>
          ) : (
            <ul className="mt-1 divide-y divide-slate-200/70 dark:divide-white/6">
              {recentMatches.map((m) => {
                const session = sessions.find((s) => s.id === m.sessionId);
                return (
                  <MatchScoreline
                    key={m.id}
                    match={m}
                    playerId={player.id}
                    context={session && sessionDayLabel(session.sessionDate)}
                    className="py-3.5"
                  />
                );
              })}
            </ul>
          )}
        </section>
      </DialogBody>
      {onOpenProfile && (
        <DialogFooter>
          <Button variant="primary" onClick={() => onOpenProfile(player.id)}>
            View full profile
          </Button>
        </DialogFooter>
      )}
    </Dialog>
  );
};
