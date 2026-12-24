import type { TierRank } from '../../types';

const FLOOR: Record<TierRank, number> = { C: 950, B: 1160, A: 1290, S: 1400 };
const NEXT: Partial<Record<TierRank, TierRank>> = { C: 'B', B: 'A', A: 'S' };

export interface TierProgress {
  /** Null once the player is in the top tier. */
  nextTier: TierRank | null;
  pointsNeeded: number;
  progressPct: number;
}

/** How far a rating is through the player's current tier, and what the next one takes. */
export function tierProgress(tier: TierRank, rating: number): TierProgress {
  const nextTier = NEXT[tier] ?? null;
  if (!nextTier) return { nextTier: null, pointsNeeded: 0, progressPct: 100 };
  const span = FLOOR[nextTier] - FLOOR[tier];
  const pct = Math.round(((rating - FLOOR[tier]) / span) * 100);
  return {
    nextTier,
    pointsNeeded: Math.max(0, FLOOR[nextTier] - rating),
    progressPct: Math.min(100, Math.max(6, pct)),
  };
}
