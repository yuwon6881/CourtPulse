import React from 'react';
import { motion } from 'motion/react';
import type { FootwearAndConsumableItem } from '../types/equipment';
import { Button } from './ui/Button';

interface ShuttleTubeRowProps {
  tube: FootwearAndConsumableItem;
  lowThreshold: number;
  readOnly: boolean;
  onUseShuttle: (tubeId: string) => void;
  onFinishTube: (tubeId: string) => void;
  onRestockTube: (tubeId: string) => void;
  onRemoveFinishedTube: (tubeId: string) => void;
}

export const EquipmentShuttleTubeRow = React.memo<ShuttleTubeRowProps>(
  ({ tube, lowThreshold, readOnly, onUseShuttle, onFinishTube, onRestockTube, onRemoveFinishedTube }) => {
    const totalPcs = Math.max(1, tube.maxRecommendedHours || 12);
    const remainingPcs = Math.max(0, totalPcs - tube.hoursOrSessionsUsed);
    const isFinished = remainingPcs === 0;
    const isLow = !isFinished && remainingPcs <= lowThreshold;

    const segmentCount = Math.min(12, totalPcs);
    const filledSegments = Math.round((remainingPcs / totalPcs) * segmentCount);

    return (
      <div className="p-4 sm:p-5 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-0.5">
            <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">{tube.brandModel}</h3>
            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              Added {tube.acquiredDate}
            </p>
          </div>

          {!readOnly && (
            <div className="grid grid-cols-2 gap-2 sm:gap-1.5 w-full sm:w-52 shrink-0 max-sm:[&>button]:min-h-11">
              {isFinished ? (
                <>
                  <Button size="sm" variant="success" onClick={() => onRestockTube(tube.id)}>
                    Refill {totalPcs}
                  </Button>
                  <Button size="sm" onClick={() => onRemoveFinishedTube(tube.id)}>
                    Remove
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    size="sm"
                    onClick={() => onUseShuttle(tube.id)}
                    aria-label={`Use one shuttle from ${tube.brandModel}`}
                  >
                    Use 1
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => onFinishTube(tube.id)}>
                    Mark empty
                  </Button>
                </>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <div
            role="meter"
            aria-label={`${remainingPcs} of ${totalPcs} shuttles left`}
            aria-valuemin={0}
            aria-valuemax={totalPcs}
            aria-valuenow={remainingPcs}
            className="flex-1 grid gap-1"
            style={{ gridTemplateColumns: `repeat(${segmentCount}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: segmentCount }, (_, idx) => {
              const isFilled = idx < filledSegments;
              return (
                <motion.div
                  key={idx}
                  initial={false}
                  animate={{
                    scaleY: isFilled ? 1 : 0.78,
                    opacity: isFilled ? 1 : 0.65,
                  }}
                  transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  className={`h-1.5 rounded-full transition-colors duration-300 ${
                    !isFilled
                      ? 'bg-slate-200/80 dark:bg-slate-800'
                      : isLow
                      ? 'bg-amber-400'
                      : 'bg-emerald-500'
                  }`}
                />
              );
            })}
          </div>
          <span
            className={`w-12 text-right text-xs font-mono tabular-nums font-semibold shrink-0 ${
              isFinished ? 'text-rose-600 dark:text-rose-400' : isLow ? 'text-amber-700 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {isFinished ? '0 left' : `${remainingPcs}/${totalPcs}`}
          </span>
        </div>
      </div>
    );
  }
);
EquipmentShuttleTubeRow.displayName = 'EquipmentShuttleTubeRow';
