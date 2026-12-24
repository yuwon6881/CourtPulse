import React from 'react';
import { Hand, RotateCcw, Scissors, Wrench } from 'lucide-react';
import type { RacketGearItem, StringingLogEntry, UsageProfilePreset } from '../types/equipment';
import {
  type DurationRestringRecommendation,
  type GripDurationStatus,
  getUsageProfileConfig,
} from '../utils/equipmentMath';
import { ConditionMeter } from './gear/ConditionMeter';
import { gearDate, gripCondition, stringCondition } from './gear/gearWording';
import { ActionMenu, type ActionMenuItem } from './ui/ActionMenu';
import { Badge, type BadgeTone } from './ui/Badge';
import { Button } from './ui/Button';

interface RacketRowProps {
  racket: RacketGearItem;
  today: string;
  currentLog?: StringingLogEntry;
  latestLog?: StringingLogEntry;
  durationRec: DurationRestringRecommendation;
  gripStatus: GripDurationStatus;
  profilePreset: UsageProfilePreset;
  readOnly: boolean;
  onOpenRestring: (racketId: string) => void;
  onQuickRepeatRestring: (racketId: string) => void;
  onMarkSnapped: (racketId: string) => void;
  onResetGrip: (racketId: string) => void;
  onOpenChangeGrip: (racketId: string) => void;
}

/** One racket: is it ready, how long have its string and grip got, and the one thing to do next. */
export const EquipmentRacketRow = React.memo<RacketRowProps>(
  ({
    racket,
    today,
    currentLog,
    latestLog,
    durationRec,
    gripStatus,
    profilePreset,
    readOnly,
    onOpenRestring,
    onQuickRepeatRestring,
    onMarkSnapped,
    onResetGrip,
    onOpenChangeGrip,
  }) => {
    const { healthScore } = durationRec;
    const isSnapped =
      racket.status === 'needs_restring' || currentLog?.outcome === 'snapped' || healthScore === 0;
    const isStringWarn =
      !isSnapped && healthScore <= getUsageProfileConfig(profilePreset).stringWarnThreshold;
    const repeatLog = currentLog ?? latestLog;

    const fullModel = `${racket.brand} ${racket.model}`.trim();
    const title = racket.nickname || fullModel;

    const state: { text: string; tone: BadgeTone } = isSnapped
      ? { text: currentLog ? 'String snapped' : 'Needs a string', tone: 'danger' }
      : gripStatus.isDue
      ? { text: 'Grip due', tone: 'warning' }
      : isStringWarn
      ? { text: 'Restring soon', tone: 'warning' }
      : { text: 'Ready to play', tone: 'brand' };

    // The card shows the job this racket needs most; everything else waits in the menu.
    const restring = { label: 'Restring', icon: <Wrench />, onSelect: () => onOpenRestring(racket.id) };
    const rewrap = {
      label: 'Re-wrap grip',
      description: `Same ${racket.gripBrandModel || 'grip'}, wrapped today`,
      icon: <RotateCcw />,
      onSelect: () => onResetGrip(racket.id),
    };
    const repeat = repeatLog && {
      label: `Restring at ${repeatLog.mainTensionLbs} lbs`,
      description: `${repeatLog.stringModel} again, strung today`,
      icon: <RotateCcw />,
      onSelect: () => onQuickRepeatRestring(racket.id),
    };

    const next: ActionMenuItem = isSnapped ? repeat ?? restring : gripStatus.isDue ? rewrap : restring;
    const more: ActionMenuItem[] = [
      ...(next === restring
        ? []
        : [isSnapped ? { ...restring, label: 'Use a different string or tension' } : restring]),
      ...(next === rewrap ? [] : [rewrap]),
      { label: 'Change grip', icon: <Hand />, onSelect: () => onOpenChangeGrip(racket.id) },
      ...(isSnapped
        ? []
        : [
            {
              label: 'Mark string as snapped',
              icon: <Scissors />,
              tone: 'danger' as const,
              onSelect: () => onMarkSnapped(racket.id),
            },
          ]),
    ];
    const needsAttention = isSnapped || gripStatus.isDue || isStringWarn;

    return (
      <article aria-label={title} className="surface p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">{title}</h3>
            {title !== fullModel && (
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">{fullModel}</p>
            )}
          </div>
          <Badge tone={state.tone} className="mt-0.5">
            {state.text}
          </Badge>
        </div>

        <div className="grid sm:grid-cols-2 gap-x-8 gap-y-5 mt-4">
          <ConditionMeter
            part="String"
            name={currentLog ? currentLog.stringModel : 'No string'}
            figure={currentLog && `${currentLog.mainTensionLbs} lbs`}
            condition={stringCondition({
              hasString: Boolean(currentLog),
              isSnapped,
              isWarning: isStringWarn,
              rec: durationRec,
            })}
            percent={healthScore}
            since={currentLog && `Strung ${gearDate(currentLog.strungAtDate, today)}`}
          />
          <ConditionMeter
            part="Grip"
            name={racket.gripBrandModel || 'Overgrip'}
            condition={gripCondition(gripStatus)}
            percent={gripStatus.gripHealthPercent}
            since={`Wrapped ${gearDate(gripStatus.wrappedAtDate, today)}`}
          />
        </div>

        {!readOnly && (
          <div className="flex items-center justify-end gap-2 mt-4">
            <Button
              size="sm"
              variant={needsAttention ? 'tonal' : 'secondary'}
              onClick={next.onSelect}
              title={next.description}
              className="max-sm:flex-1 max-sm:h-11"
            >
              {next.label}
            </Button>
            <ActionMenu label={`More for ${title}`} items={more} />
          </div>
        )}
      </article>
    );
  }
);
EquipmentRacketRow.displayName = 'EquipmentRacketRow';
