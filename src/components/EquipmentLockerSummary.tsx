import React from 'react';
import type { EquipmentIndex } from '../utils/equipmentIndex';
import { Stat, StatGrid } from './profile/StatGrid';

/** The whole locker in four figures. */
export const EquipmentLockerStats: React.FC<{ summary: EquipmentIndex['summary'] }> = ({ summary }) => {
  const total = summary.totalFramesCount;
  const toRestring = total - summary.playableCount;
  return (
    <section aria-label="Locker summary" className="surface p-4 sm:p-6">
      <StatGrid label="Locker summary" className="sm:grid-cols-4">
        <Stat
          label="Rackets ready"
          value={`${summary.playableCount} of ${total}`}
          detail={total === 0 ? 'None added yet' : toRestring > 0 ? `${toRestring} to restring` : 'All good to go'}
        />
        <Stat
          label="Grips fresh"
          value={`${summary.gripsFreshCount} of ${total}`}
          detail={total === 0 ? 'None added yet' : summary.gripsDueCount > 0 ? `${summary.gripsDueCount} to re-wrap` : 'Nothing to re-wrap'}
        />
        <Stat
          label="Shuttles left"
          value={summary.totalShuttlesRemaining}
          detail={summary.finishedTubesCount > 0 ? `${summary.finishedTubesCount} empty in the locker` : 'Across all tubes'}
        />
        <Stat
          label="Tension today"
          value={summary.meanEffectiveTension !== null ? `${summary.meanEffectiveTension} lbs` : '–'}
          detail="Average, after wear"
        />
      </StatGrid>
    </section>
  );
};
