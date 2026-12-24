import React from 'react';
import { motion } from 'motion/react';
import { EASE_OUT } from '../ui/motion';
import type { GearCondition, GearTone } from './gearWording';

const BAR: Record<GearTone, string> = {
  good: 'bg-emerald-600 dark:bg-emerald-400',
  warn: 'bg-amber-500 dark:bg-amber-400',
  danger: 'bg-rose-600 dark:bg-rose-400',
};

const TEXT: Record<GearTone, string> = {
  good: 'text-slate-800 dark:text-slate-200',
  warn: 'text-amber-700 dark:text-amber-400',
  danger: 'text-rose-700 dark:text-rose-400',
};

interface ConditionMeterProps {
  /** "String" or "Grip". */
  part: string;
  /** What is fitted, e.g. "Yonex Exbolt 65". */
  name: string;
  /** A figure worth reading at a glance, e.g. the tension. */
  figure?: React.ReactNode;
  condition: GearCondition;
  percent: number;
  /** When it was fitted. */
  since?: string;
}

/** One wearing part of a racket: what it is, how much life it has, in words and as a bar. */
export const ConditionMeter: React.FC<ConditionMeterProps> = ({
  part,
  name,
  figure,
  condition,
  percent,
  since,
}) => (
  <div className="min-w-0">
    <div className="flex items-end justify-between gap-3 min-h-11">
      <div className="min-w-0">
        <p className="text-2xs text-slate-500 dark:text-slate-400">{part}</p>
        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{name}</p>
      </div>
      {figure && <p className="font-score text-2xl leading-7 text-slate-900 dark:text-white shrink-0">{figure}</p>}
    </div>
    <div
      role="meter"
      aria-label={`${part} condition`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={condition.text}
      className="h-2 mt-2 rounded-full bg-slate-200 dark:bg-slate-700/80 overflow-hidden"
    >
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(3, percent)}%` }}
        transition={{ duration: 0.6, ease: EASE_OUT }}
        className={`h-full rounded-full transition-colors duration-300 ${BAR[condition.tone]}`}
      />
    </div>
    <div className="flex items-baseline justify-between gap-3 mt-2 text-xs">
      <span className={`font-semibold ${TEXT[condition.tone]}`}>{condition.text}</span>
      {since && <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">{since}</span>}
    </div>
  </div>
);
