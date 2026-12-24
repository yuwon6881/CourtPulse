import React from 'react';
import type { BadmintonMatch } from '../../types';
import { AvatarStack } from '../ui/Avatar';
import { ResultMark } from './FormPips';
import { matchFromPlayerSide, shortName, type MatchPerson } from './profileFormat';

const SideLine: React.FC<{ people: MatchPerson[]; score: number; isWinner: boolean }> = ({
  people,
  score,
  isWinner,
}) => (
  <div className="flex items-center gap-2.5 min-w-0">
    <AvatarStack people={people} size="xs" max={2} className="space-x-0.5!" />
    <span
      className={`flex-1 min-w-0 truncate text-sm sm:text-xs ${
        isWinner
          ? 'font-semibold text-slate-900 dark:text-white'
          : 'font-medium text-slate-600 dark:text-slate-400'
      }`}
    >
      {people.length > 1 ? (
        <>
          <span className="sm:hidden">{people.map((p) => shortName(p.name)).join(' & ')}</span>
          <span className="hidden sm:inline">{people.map((p) => p.name).join(' & ')}</span>
        </>
      ) : (
        people[0].name
      )}
    </span>
    <span
      className={`font-score text-xl leading-6 w-8 text-right shrink-0 ${
        isWinner ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-500'
      }`}
    >
      {score}
    </span>
  </div>
);

interface MatchScorelineProps {
  match: BadmintonMatch;
  /** The match is told from this player's side: their team on top. */
  playerId: string;
  /** Extra context after the format, such as the date. */
  context?: string;
  className?: string;
}

/** A result laid out like a scoreboard: two teams, two scores, the winner in full strength. */
export const MatchScoreline: React.FC<MatchScorelineProps> = ({ match, playerId, context, className = '' }) => {
  const { won, myScore, theirScore, mine, theirs } = matchFromPlayerSide(match, playerId);
  const margin = Math.abs(myScore - theirScore);
  return (
    <li className={`flex items-center gap-3 sm:gap-4 ${className}`}>
      <ResultMark won={won} className="size-7" />
      <div className="flex-1 min-w-0 space-y-1">
        <SideLine people={mine} score={myScore} isWinner={won} />
        <SideLine people={theirs} score={theirScore} isWinner={!won} />
        <p className="text-2xs text-slate-500 dark:text-slate-400 pt-0.5">
          {match.matchFormat === 'doubles' ? 'Doubles' : 'Singles'}, {won ? 'won' : 'lost'} by {margin}
          {context && ` on ${context}`}
        </p>
      </div>
    </li>
  );
};
