import React from 'react';
import { motion } from 'motion/react';
import type { RankedPlayer } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Badge } from '../ui/Badge';
import { CourtLines } from '../ui/CourtLines';
import { EASE_OUT } from '../ui/motion';
import { FormPips } from './FormPips';
import { ordinal, plural } from './profileFormat';
import { tierProgress } from './tierProgress';

interface ProfileHeroProps {
  player: RankedPlayer;
  totalPlayers: number;
  clubNames: string[];
  /** Standing benefits such as "Fees waived". Empty when the viewer may not see them. */
  perks: string[];
  /** Oldest first. */
  form: ('W' | 'L')[];
  streakLine: string;
  /** False for clubs that do not keep standings: the hero is then just the person. */
  showStanding: boolean;
}

const RatingPanel: React.FC<Pick<ProfileHeroProps, 'player' | 'form' | 'streakLine'>> = ({
  player,
  form,
  streakLine,
}) => {
  const { nextTier, pointsNeeded, progressPct } = tierProgress(player.tier, player.ratingScore);
  return (
    <div className="w-full lg:w-96 shrink-0">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs text-white/80">Rating</p>
          <p className="font-score text-6xl leading-[0.95] mt-1">{player.ratingScore}</p>
        </div>
        <div className="text-right pb-1 min-w-0">
          <FormPips form={form} tone="onCourt" />
          <p className="text-xs text-white/80 mt-1.5">{streakLine}</p>
        </div>
      </div>
      <div
        role="progressbar"
        aria-label={nextTier ? `Progress to tier ${nextTier}` : 'Top tier reached'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progressPct}
        className="h-2 rounded-full bg-white/22 overflow-hidden mt-4"
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${progressPct}%` }}
          transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.15 }}
          className="h-full rounded-full bg-white"
        />
      </div>
      <div className="flex items-baseline justify-between gap-3 mt-2 text-xs">
        <span className="font-semibold">
          Tier {player.tier}, {player.tierTitle}
        </span>
        <span className="text-white/80 text-right">
          {!nextTier
            ? 'Top tier reached'
            : pointsNeeded > 0
            ? `${plural(pointsNeeded, 'point')} to tier ${nextTier}`
            : `Tier ${nextTier} is next`}
        </span>
      </div>
    </div>
  );
};

/** Who this is and how good they are, on the court. */
export const ProfileHero: React.FC<ProfileHeroProps> = ({
  player,
  totalPlayers,
  clubNames,
  perks,
  form,
  streakLine,
  showStanding,
}) => {
  const played = player.gamesPlayed > 0;
  return (
    <section aria-label={player.name} className="relative overflow-hidden rounded-2xl bg-court text-white p-4 sm:p-6 lg:p-8">
      <CourtLines animated className="absolute inset-0 w-full h-full overflow-visible -translate-y-[7.5%] lg:-translate-y-[42%] text-white/10 [mask-image:linear-gradient(to_bottom,black_35%,transparent_90%)]" />
      <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6 lg:gap-10">
        <div className="flex items-center gap-4 sm:gap-5 min-w-0">
          <Avatar name={player.name} seed={player.id} size="xl" className="ring-3 ring-white/85 lg:size-24!" />
          <div className="min-w-0">
            <h2
              className={`font-display font-bold leading-tight break-words ${
                player.name.length > 18 ? 'text-xl sm:text-2xl' : 'text-2xl'
              }`}
            >
              {player.name}
            </h2>
            {showStanding && played && (
              <p className="text-sm font-semibold mt-1">
                {ordinal(player.rank)} of {totalPlayers}
              </p>
            )}
            <p className="text-xs text-white/80 mt-0.5 break-words">{clubNames.length > 0 ? clubNames.join(', ') : 'Not in a club yet'}</p>
            <p className="text-2xs text-white/70 mt-0.5">{player.playerTag}</p>
            {perks.length > 0 && (
              <p className="flex flex-wrap gap-1.5 mt-2.5">
                {perks.map((perk) => (
                  <Badge key={perk} tone="onCourt">
                    {perk}
                  </Badge>
                ))}
              </p>
            )}
          </div>
        </div>
        {showStanding && <RatingPanel player={player} form={form} streakLine={streakLine} />}
      </div>
    </section>
  );
};
