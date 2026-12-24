import type { UsageProfilePreset } from '../../types/equipment';
import {
  type DurationRestringRecommendation,
  type GripDurationStatus,
  getUsageProfileConfig,
} from '../../utils/equipmentMath';

export type GearTone = 'good' | 'warn' | 'danger';

export interface GearCondition {
  tone: GearTone;
  /** What a player would say about it: "About 14 days left". */
  text: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2 Oct", with the year only when it is not this one. */
export function gearDate(iso: string, today: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  const month = match && MONTHS[Number(match[2]) - 1];
  if (!match || !month) return iso;
  const day = `${Number(match[3])} ${month}`;
  return match[1] === today.slice(0, 4) ? day : `${day} ${match[1]}`;
}

export function days(count: number): string {
  return count === 1 ? '1 day' : `${count} days`;
}

function dueText(daysLeft: number, doIt: string): string {
  if (daysLeft > 0) return `About ${days(daysLeft)} left`;
  return daysLeft === 0 ? `${doIt} today` : `${days(-daysLeft)} overdue`;
}

export function stringCondition(params: {
  hasString: boolean;
  isSnapped: boolean;
  isWarning: boolean;
  rec: DurationRestringRecommendation;
}): GearCondition {
  if (!params.hasString) return { tone: 'danger', text: 'Nothing strung yet' };
  if (params.isSnapped) return { tone: 'danger', text: 'Snapped, needs a restring' };
  return {
    tone: params.isWarning ? 'warn' : 'good',
    text: dueText(params.rec.daysUntilRestring, 'Restring'),
  };
}

export function gripCondition(grip: GripDurationStatus): GearCondition {
  return {
    tone: grip.isDue ? 'danger' : grip.isWarning ? 'warn' : 'good',
    text: dueText(grip.daysUntilRewrap, 'Re-wrap'),
  };
}

export const CARE_LABEL: Record<UsageProfilePreset, string> = {
  cost_saving: 'Make it last',
  balanced: 'Regular',
  performance: 'Peak feel',
};

/** What the chosen care schedule means in practice. */
export function careSummary(preset: UsageProfilePreset): string {
  const { baseRestringCycleDays, baseGripCycleDays } = getUsageProfileConfig(preset);
  return `Restring about every ${baseRestringCycleDays} days and re-wrap every ${baseGripCycleDays}, adjusted to your history.`;
}
