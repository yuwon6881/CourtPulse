import React from 'react';
import { ArrowLeftRight, RotateCw, Scale, X } from 'lucide-react';
import type { MatchFormat, RankedPlayer } from '../../types';
import { filterAvailableTeammatePlayers } from '../../utils/badmintonLogic';
import type { MatchSlotKey } from '../../utils/sessionFlowHelpers';
import { Avatar } from '../ui/Avatar';
import { Button, IconButton } from '../ui/Button';
import { ChoiceChips } from '../ui/ChoiceChips';
import { FormAlertBanner, SegmentedControl, StyledSelect } from '../ui/FormControls';
import { ScorePickerInput } from '../ui/ScorePickerInput';

const SLOT_NAMES: Record<MatchSlotKey, string> = {
  teamA1Id: 'side A',
  teamA2Id: 'side A, second player',
  teamB1Id: 'side B',
  teamB2Id: 'side B, second player',
};

export interface MatchLineup {
  a1: RankedPlayer | null | undefined;
  a2: RankedPlayer | null;
  b1: RankedPlayer | null | undefined;
  b2: RankedPlayer | null;
}

interface MatchLoggerProps {
  /** Players who joined the session: only they can be in its matches. */
  roster: RankedPlayer[];
  /** Games each player has played in this session, for a fair rotation. */
  gamesPlayed: Map<string, number>;
  format: MatchFormat;
  onFormat: (format: MatchFormat) => void;
  lineup: MatchLineup;
  activeSlot: MatchSlotKey;
  onActiveSlot: (slot: MatchSlotKey) => void;
  onPick: (slot: MatchSlotKey, playerId: string) => void;
  onQuickPick: (playerId: string) => void;
  onBalance: () => void;
  /** Winners stay on, the least-played come in. Only offered once there is a last game. */
  onRotate?: () => void;
  onSwap: () => void;
  scoreA: string;
  scoreB: string;
  onScoreA: (value: string) => void;
  onScoreB: (value: string) => void;
  target: number;
  clubTarget: number;
  onTarget: (points: number) => void;
  error: string | null;
  onClearError: () => void;
  saving: boolean;
  /** Why the match cannot be saved yet. */
  blockedReason: string | null;
  onSubmit: (e: React.FormEvent) => void;
  onClose?: () => void;
}

/** Record a result: pick the sides, tap the scores, save. */
export const MatchLogger: React.FC<MatchLoggerProps> = ({
  roster,
  gamesPlayed,
  format,
  onFormat,
  lineup,
  activeSlot,
  onActiveSlot,
  onPick,
  onQuickPick,
  onBalance,
  onRotate,
  onSwap,
  scoreA,
  scoreB,
  onScoreA,
  onScoreB,
  target,
  clubTarget,
  onTarget,
  error,
  onClearError,
  saving,
  blockedReason,
  onSubmit,
  onClose,
}) => {
  const doubles = format === 'doubles';
  const maxScore = target >= 21 ? Math.min(500, target + 9) : 30;
  const numA = parseInt(scoreA, 10) || 0;
  const numB = parseInt(scoreB, 10) || 0;
  const enough = roster.length >= (doubles ? 4 : 2);

  const winWith = (set: (value: string) => void, other: number, setOther: (value: string) => void) => {
    set(String(target));
    if (other >= target - 1) setOther(String(Math.max(0, target - 2)));
  };

  const slot = (key: MatchSlotKey, player: RankedPlayer | null | undefined, partner: RankedPlayer | null | undefined) => (
    <StyledSelect
      aria-label={`Player for ${SLOT_NAMES[key]}`}
      value={player?.id || ''}
      onFocus={() => onActiveSlot(key)}
      onChange={(e) => onPick(key, e.target.value)}
    >
      {filterAvailableTeammatePlayers(roster, partner?.id ? [partner.id] : []).map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </StyledSelect>
  );

  const side = (
    name: 'A' | 'B',
    score: string,
    onScore: (value: string) => void,
    winning: boolean,
    onWin: () => void,
    selects: React.ReactNode
  ) => (
    <div className="inset-panel p-3 sm:p-4 min-w-0 space-y-3">
      <div className="flex items-center justify-between gap-2 min-h-8">
        <span className="text-xs font-semibold text-slate-900 dark:text-white">Side {name}</span>
        {winning && (
          <span className="text-2xs font-semibold text-emerald-700 dark:text-emerald-400">Winner</span>
        )}
      </div>
      <ScorePickerInput
        ariaLabel={`Score for side ${name}`}
        headerLabel={`Side ${name}`}
        value={score}
        min={0}
        max={maxScore}
        targetPoints={target}
        hasError={Boolean(error)}
        isWinning={winning}
        onChange={onScore}
      />
      <Button size="sm" variant="ghost" fullWidth onClick={onWin}>
        Won with {target}
      </Button>
      <div className="space-y-2">{selects}</div>
    </div>
  );

  return (
    <form noValidate onSubmit={onSubmit} aria-labelledby="match-logger" className="surface p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-3">
        <h2
          id="match-logger"
          className="flex-1 text-base font-bold font-display text-slate-900 dark:text-white whitespace-nowrap"
        >
          Log a match
        </h2>
        <SegmentedControl
          size="sm"
          fullWidth
          className="max-sm:order-last sm:w-fit"
          options={[
            { value: 'doubles', label: 'Doubles' },
            { value: 'singles', label: 'Singles' },
          ]}
          value={format}
          onChange={onFormat}
        />
        {onClose && (
          <IconButton label="Close the match logger" size="sm" onClick={onClose} className="max-sm:-mr-2 max-sm:-my-1">
            <X />
          </IconButton>
        )}
      </div>

      {roster.length >= 2 && (
        <div className="space-y-2.5">
          <p className="text-2xs text-slate-600 dark:text-slate-400">
            Tap players to fill the sides. Next up:{' '}
            <span className="font-semibold text-slate-900 dark:text-white">{SLOT_NAMES[activeSlot]}</span>
          </p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Players in this session">
            {roster.map((p) => {
              const on =
                p.id === lineup.a1?.id || (doubles && p.id === lineup.a2?.id)
                  ? 'A'
                  : p.id === lineup.b1?.id || (doubles && p.id === lineup.b2?.id)
                  ? 'B'
                  : null;
              const games = gamesPlayed.get(p.id) || 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onQuickPick(p.id)}
                  aria-label={`${p.name}, ${games} ${games === 1 ? 'game' : 'games'} today${on ? `, on side ${on}` : ''}`}
                  className={`h-11 sm:h-9 pl-1.5 pr-3 rounded-full inline-flex items-center gap-2 text-xs font-semibold cursor-pointer transition-[background-color,color,transform] duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-emerald-500/35 ${
                    on === 'A'
                      ? 'bg-emerald-600 text-white'
                      : on === 'B'
                      ? 'bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                  }`}
                >
                  <Avatar name={p.name} seed={p.id} size="xs" className="size-8! sm:size-6!" />
                  <span className="truncate max-w-28">{p.name}</span>
                  <span className={`font-mono text-2xs ${on ? 'opacity-85' : 'text-slate-500 dark:text-slate-400'}`}>
                    {on ?? games}
                  </span>
                </button>
              );
            })}
          </div>
          {enough && (
            <div className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                icon={<Scale />}
                onClick={onBalance}
                title="Picks who has played least and evens out the ratings"
              >
                Even teams
              </Button>
              {onRotate && (
                <Button
                  size="sm"
                  icon={<RotateCw />}
                  onClick={onRotate}
                  title="The last winners stay on; whoever has played least comes in"
                >
                  Winners stay
                </Button>
              )}
              <Button size="sm" icon={<ArrowLeftRight />} onClick={onSwap}>
                Swap sides
              </Button>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
        {side(
          'A',
          scoreA,
          onScoreA,
          numA > numB,
          () => winWith(onScoreA, numB, onScoreB),
          <>
            {slot('teamA1Id', lineup.a1, doubles ? lineup.a2 : null)}
            {doubles && slot('teamA2Id', lineup.a2, lineup.a1)}
          </>
        )}
        {side(
          'B',
          scoreB,
          onScoreB,
          numB > numA,
          () => winWith(onScoreB, numA, onScoreA),
          <>
            {slot('teamB1Id', lineup.b1, doubles ? lineup.b2 : null)}
            {doubles && slot('teamB2Id', lineup.b2, lineup.b1)}
          </>
        )}
      </div>

      <FormAlertBanner message={error} variant="error" onDismiss={onClearError} />

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            Play to, win by 2, {maxScore} at most
          </p>
          <ChoiceChips
            label="Points to play to"
            options={Array.from(new Set([11, 15, 21, 30, clubTarget]))
              .sort((a, b) => a - b)
              .map((points) => ({ value: points, label: String(points) }))}
            value={target}
            onChange={onTarget}
          />
        </div>
        <div className="sm:text-right space-y-2">
          {blockedReason && <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{blockedReason}</p>}
          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={saving}
            disabled={Boolean(blockedReason)}
            className="max-sm:w-full"
          >
            Save result
          </Button>
        </div>
      </div>
    </form>
  );
};
