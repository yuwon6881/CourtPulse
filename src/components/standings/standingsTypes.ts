import type { RankedPlayer } from '../../types';

export type StandingsFormat = 'all' | 'doubles' | 'singles';

/** A ranked player with the figures of the format being shown. */
export interface StandingsRow extends RankedPlayer {
  displayWins: number;
  displayLosses: number;
  displayGames: number;
  displayWinRate: number;
  displayPointDiff: number;
  displayRating: number;
  /** Oldest first, latest last. */
  displayForm: ('W' | 'L')[];
}

/** Reordering is only worth animating while the eye can follow it. */
export const MAX_ANIMATED_ROWS = 40;
