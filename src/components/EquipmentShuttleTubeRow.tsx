import React from 'react';
import { motion } from 'motion/react';
import type { FootwearAndConsumableItem } from '../types/equipment';
import { gearDate } from './gear/gearWording';
import { Button } from './ui/Button';
import { EASE_OUT, hapticTap } from './ui/motion';
import { NumberTicker } from './ui/NumberTicker';

interface ShuttleTubeRowProps {
  tube: FootwearAndConsumableItem;
  today: string;
  lowThreshold: number;
  readOnly: boolean;
  onUseShuttle: (tubeId: string) => void;
  onFinishTube: (tubeId: string) => void;
  onRestockTube: (tubeId: string) => void;
  onRemoveFinishedTube: (tubeId: string) => void;
}

export const EquipmentShuttleTubeRow = React.memo<ShuttleTubeRowProps>(
  ({ tube, today, lowThreshold, readOnly, onUseShuttle, onFinishTube, onRestockTube, onRemoveFinishedTube }) => {
    const totalPcs = Math.max(1, tube.maxRecommendedHours || 12);
    const remainingPcs = Math.max(0, totalPcs - tube.hoursOrSessionsUsed);
    const isFinished = remainingPcs === 0;
    const isLow = !isFinished && remainingPcs <= lowThreshold;

    const pipCount = Math.min(12, totalPcs);
    const filledPips = Math.round((remainingPcs / totalPcs) * pipCount);

    return (
      <li className="py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{tube.brandModel}</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {isFinished ? (
                'Empty'
              ) : isLow ? (
                <span className="font-semibold text-amber-700 dark:text-amber-400">Running low</span>
              ) : (
                `Added ${gearDate(tube.acquiredDate, today)}`
              )}
            </p>
          </div>
          <p className="shrink-0 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
            <NumberTicker value={remainingPcs} className="font-score text-2xl text-slate-900 dark:text-white" /> of{' '}
            {totalPcs} left
          </p>
        </div>

        <div
          role="meter"
          aria-label={`Shuttles left in ${tube.brandModel}`}
          aria-valuemin={0}
          aria-valuemax={totalPcs}
          aria-valuenow={remainingPcs}
          className="flex gap-1 mt-2.5"
        >
          {Array.from({ length: pipCount }, (_, i) => (
            <span key={i} className="relative h-2 flex-1 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-700/80">
              <motion.span
                initial={{ scaleX: 0 }}
                animate={{ scaleX: i < filledPips ? 1 : 0 }}
                transition={{ duration: 0.3, ease: EASE_OUT }}
                className={`absolute inset-0 origin-left rounded-full ${
                  isLow ? 'bg-amber-500 dark:bg-amber-400' : 'bg-emerald-600 dark:bg-emerald-400'
                }`}
              />
            </span>
          ))}
        </div>

        {!readOnly && (
          <div className="flex items-center justify-end gap-2 mt-3">
            {isFinished ? (
              <>
                <Button size="sm" variant="ghost" onClick={() => onRemoveFinishedTube(tube.id)}>
                  Remove
                </Button>
                <Button size="sm" variant="tonal" onClick={() => onRestockTube(tube.id)}>
                  Refill with {totalPcs}
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="ghost" onClick={() => onFinishTube(tube.id)}>
                  Mark empty
                </Button>
                <Button
                  size="sm"
                  onClick={() => {
                    hapticTap();
                    onUseShuttle(tube.id);
                  }}
                  aria-label={`Use one shuttle from ${tube.brandModel}`}
                >
                  Use one
                </Button>
              </>
            )}
          </div>
        )}
      </li>
    );
  }
);
EquipmentShuttleTubeRow.displayName = 'EquipmentShuttleTubeRow';
