import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatClubCurrency } from '../utils/badmintonLogic';
import { CourtBookingAdvice, describeCourtRate, formatCourtCount } from '../utils/courtAdvice';
import { Button } from './ui/Button';
import { collapse } from './ui/motion';

interface CourtSuggestionProps {
  advice: CourtBookingAdvice;
  /** Fee the rate was read from, so the explanation can show the arithmetic. */
  currentFee: number;
  /** When provided, offers to copy the recommendation into the fee being edited. */
  onApply?: (courts: number, totalCost: number) => void;
  /** Hides the apply action when the draft already matches the recommendation. */
  applied?: boolean;
  /** Club (or currency code) the amounts are shown in; USD when omitted. */
  club?: { currency?: string } | string | null;
}

const FIT_LABEL: Record<Exclude<CourtBookingAdvice['scenarios'][number]['fit'], 'underfilled'>, string> = {
  good: 'good rotation',
  busy: 'busy rotation',
  crowded: 'crowded',
};

/** How many courts to book for the players who are in, with the arithmetic one tap away. */
export const CourtSuggestion: React.FC<CourtSuggestionProps> = ({
  advice,
  currentFee,
  onApply,
  applied = false,
  club,
}) => {
  const [showDetails, setShowDetails] = useState(false);
  const money = (n: number | null): string => (n === null ? 'not known' : formatClubCurrency(n, club));
  const short = `${advice.playersShort} more ${advice.playersShort === 1 ? 'player' : 'players'}`;
  const courts = formatCourtCount(advice.recommendedCourts);
  const canApply = onApply && advice.totalCost !== null && !applied;

  return (
    <div className="inset-panel p-3.5 space-y-3">
      <div>
        <p className="text-xs font-semibold text-slate-900 dark:text-white">
          {advice.status === 'need_players' ? `Wait for ${short} before booking` : `Book ${courts}`}
        </p>
        <p className="mt-0.5 text-2xs text-slate-700 dark:text-slate-300">
          {advice.goingCount} going
          {advice.status === 'borderline' && `; ${short} would fill it`}
          {advice.totalCost !== null && `. ${courts} is about ${money(advice.totalCost)}`}
          {advice.costPerPlayer !== null && `, ${money(advice.costPerPlayer)} each`}.
        </p>
      </div>

      <AnimatePresence initial={false}>
        {showDetails && (
          <motion.div variants={collapse} initial="closed" animate="open" exit="closed" className="overflow-hidden">
            <ul className="space-y-1.5 text-2xs">
              {advice.scenarios.map((option) => (
                <li
                  key={option.courts}
                  className={`flex items-baseline justify-between gap-3 ${
                    option.isRecommended
                      ? 'font-semibold text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <span>
                    {formatCourtCount(option.courts)},{' '}
                    {option.fit === 'underfilled'
                      ? `${option.courts * 4 - advice.goingCount} players short`
                      : FIT_LABEL[option.fit]}
                    {option.restingPerGame > 0 && `, ${option.restingPerGame} resting`}
                  </span>
                  <span className="font-mono whitespace-nowrap">{money(option.costPerPlayer)} each</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-2xs text-slate-600 dark:text-slate-400">
              {describeCourtRate(advice.rate, currentFee, (n) => formatClubCurrency(n, club))}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {(canApply || advice.goingCount > 0) && (
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {advice.goingCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={showDetails}
              onClick={() => setShowDetails((prev) => !prev)}
            >
              {showDetails ? 'Hide options' : 'Compare options'}
              <ChevronDown
                aria-hidden="true"
                className={`transition-transform ${showDetails ? 'rotate-180' : ''}`}
              />
            </Button>
          )}
          {canApply && (
            <Button size="sm" onClick={() => onApply(advice.recommendedCourts, advice.totalCost as number)}>
              Use {courts}
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
