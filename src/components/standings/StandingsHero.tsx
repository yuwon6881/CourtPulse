import React from 'react';
import { ChevronRight } from 'lucide-react';
import { CourtLines } from '../ui/CourtLines';
import { FormPips } from '../profile/FormPips';
import { ordinal, plural } from '../profile/profileFormat';
import { StandingsPodium } from './StandingsPodium';
import type { StandingsFormat, StandingsRow } from './standingsTypes';

const IN_FORMAT: Record<StandingsFormat, string> = {
  all: '',
  doubles: ' in doubles',
  singles: ' in singles',
};

/** The gap that matters to this player: to the one above, or for the leader, to the one below. */
function gapLine(rows: StandingsRow[], viewer: StandingsRow): string {
  if (viewer.displayGames === 0) return 'Play a match and your place starts moving.';
  const other = viewer.rank === 1 ? rows[1] : rows[viewer.rank - 2];
  if (!other) return 'You are the only player so far.';
  const gap = Math.abs(viewer.displayRating - other.displayRating);
  if (gap === 0) return `Level with ${other.name} on rating`;
  return viewer.rank === 1
    ? `${plural(gap, 'point')} clear of ${other.name}`
    : `${plural(gap, 'point')} behind ${other.name}`;
}

interface StandingsHeroProps {
  rows: StandingsRow[];
  podium: StandingsRow[];
  viewer: StandingsRow | null;
  format: StandingsFormat;
  onSelect: (playerId: string) => void;
}

/** "Where do I stand?" in words, next to the three players everyone is chasing. */
export const StandingsHero: React.FC<StandingsHeroProps> = ({ rows, podium, viewer, format, onSelect }) => {
  const played = Boolean(viewer && viewer.displayGames > 0);
  return (
    <section
      aria-label="Top of the standings"
      className="relative overflow-hidden rounded-2xl bg-court text-white px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6"
    >
      <CourtLines animated className="absolute inset-0 w-full h-full overflow-visible -translate-y-[8%] lg:-translate-y-[42%] text-white/10" />
      <div
        className={`relative grid gap-6 ${viewer ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] lg:gap-10' : ''}`}
      >
        {viewer && (
          <button
            type="button"
            onClick={() => onSelect(viewer.id)}
            className="group self-start lg:self-center lg:pb-8 text-left flex items-center gap-3 rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-white/50"
          >
            <span className="flex-1 min-w-0">
              <span className="block font-display font-bold text-xl lg:text-3xl leading-tight">
                {played ? `You’re ${ordinal(viewer.rank)} of ${rows.length}${IN_FORMAT[format]}` : `You haven’t played${IN_FORMAT[format]} yet`}
              </span>
              <span className="block text-xs lg:text-sm text-white/80 mt-1">{gapLine(rows, viewer)}</span>
              {played && (
                <span className="hidden lg:flex items-center gap-4 mt-5">
                  <FormPips form={viewer.displayForm} tone="onCourt" />
                  <span className="text-xs text-white/80">
                    {viewer.displayWins} won, {viewer.displayLosses} lost
                  </span>
                </span>
              )}
              <span className="hidden lg:inline-flex items-center gap-1 mt-5 h-9 pl-3.5 pr-2.5 rounded-xl bg-white/14 group-hover:bg-white/22 transition-colors text-xs font-semibold">
                Your results
                <ChevronRight className="size-4" />
              </span>
            </span>
            <span className="lg:hidden size-9 rounded-full bg-white/14 flex items-center justify-center shrink-0">
              <ChevronRight className="size-5" aria-hidden="true" />
              <span className="sr-only">Your results</span>
            </span>
          </button>
        )}
        <StandingsPodium players={podium} viewerId={viewer?.id} onSelect={onSelect} />
      </div>
    </section>
  );
};
