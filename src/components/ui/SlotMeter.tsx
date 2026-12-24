import React from 'react';
import { motion } from 'motion/react';
import { EASE_OUT } from './motion';

interface SlotMeterProps {
  filled: number;
  total: number;
  /** `onCourt` for use on the green court panel. */
  tone?: 'brand' | 'onCourt';
  className?: string;
}

const MAX_PIPS = 16;

/** Player slots for a session: one pip per spot, or a plain bar once there are too many to count. */
export const SlotMeter: React.FC<SlotMeterProps> = ({ filled, total, tone = 'brand', className = '' }) => {
  const full = total > 0 && filled >= total;
  const on =
    tone === 'onCourt'
      ? 'bg-white'
      : full
      ? 'bg-amber-500'
      : 'bg-emerald-600 dark:bg-emerald-400';
  const off = tone === 'onCourt' ? 'bg-white/22' : 'bg-slate-200 dark:bg-slate-700/80';

  if (total <= 0 || total > MAX_PIPS) {
    const pct = total > 0 ? Math.min(100, (filled / total) * 100) : 0;
    return (
      <div aria-hidden="true" className={`h-1.5 rounded-full overflow-hidden ${off} ${className}`}>
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: EASE_OUT }}
          className={`h-full rounded-full ${on}`}
        />
      </div>
    );
  }
  return (
    <div aria-hidden="true" className={`flex gap-[3px] ${className}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`relative h-1.5 flex-1 min-w-0 rounded-full overflow-hidden ${off}`}>
          <motion.span
            initial={{ scaleX: 0 }}
            animate={{ scaleX: i < filled ? 1 : 0 }}
            transition={{ duration: 0.32, ease: EASE_OUT, delay: i < filled ? i * 0.028 : 0 }}
            className={`absolute inset-0 origin-left rounded-full ${on}`}
          />
        </span>
      ))}
    </div>
  );
};
