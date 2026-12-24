import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Avatar } from '../ui/Avatar';
import { EASE_OUT, SPRING } from '../ui/motion';
import { NumberTicker } from '../ui/NumberTicker';
import { ordinal } from '../profile/profileFormat';
import type { StandingsRow } from './standingsTypes';

/** Second, first, third: read left to right the way a podium stands, first in reading order. */
const SPOT = [
  { order: 'order-2', step: 'h-22 sm:h-26', numeral: 'text-4xl sm:text-5xl', delay: 0.16 },
  { order: 'order-1', step: 'h-15 sm:h-17', numeral: 'text-3xl', delay: 0.08 },
  { order: 'order-3', step: 'h-11 sm:h-12', numeral: 'text-2xl', delay: 0 },
];

interface StandingsPodiumProps {
  players: StandingsRow[];
  viewerId?: string;
  onSelect: (playerId: string) => void;
}

export const StandingsPodium: React.FC<StandingsPodiumProps> = ({ players, viewerId, onSelect }) => (
  <ol className="relative flex items-end justify-center gap-2 sm:gap-3 w-full max-w-md mx-auto">
    {players.map((p, i) => {
      const spot = SPOT[i];
      const isFirst = i === 0;
      return (
        <li key={i} className={`flex-1 min-w-0 max-w-36 ${spot.order}`}>
          <button
            type="button"
            onClick={() => onSelect(p.id)}
            aria-label={`${ordinal(p.rank)}: ${p.name}, rating ${p.displayRating}, ${p.displayWins} won, ${p.displayLosses} lost`}
            className="group w-full flex flex-col items-center text-center cursor-pointer rounded-t-2xl focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-white/50"
          >
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={p.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.12 } }}
                transition={SPRING.soft}
                className="w-full flex flex-col items-center"
              >
                <span className="relative">
                  <Avatar
                    name={p.name}
                    seed={p.id}
                    size={isFirst ? 'xl' : 'lg'}
                    className="ring-3 ring-white/85 transition-transform duration-200 group-hover:scale-[1.04]"
                  />
                  {p.id === viewerId && (
                    <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 h-5 px-2 rounded-full bg-white text-emerald-900 text-2xs font-bold flex items-center">
                      You
                    </span>
                  )}
                </span>
                <span
                  className={`mt-2.5 w-full px-0.5 font-semibold text-white leading-tight line-clamp-2 text-balance break-words ${
                    isFirst ? 'text-sm' : 'text-xs'
                  }`}
                >
                  {p.name}
                </span>
              </motion.span>
            </AnimatePresence>
            <NumberTicker
              value={p.displayRating}
              className={`font-score text-white ${isFirst ? 'text-3xl' : 'text-2xl'} leading-none mt-1`}
            />
            <motion.span
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.55, ease: EASE_OUT, delay: spot.delay }}
              className={`mt-2.5 w-full origin-bottom rounded-t-xl flex items-start justify-center pt-1.5 transition-colors ${spot.step} ${
                isFirst ? 'bg-white/24 group-hover:bg-white/30' : 'bg-white/14 group-hover:bg-white/20'
              }`}
            >
              <span aria-hidden="true" className={`font-score text-white leading-tight ${spot.numeral}`}>
                {p.rank}
              </span>
            </motion.span>
          </button>
        </li>
      );
    })}
  </ol>
);
