import React from 'react';
import { motion } from 'motion/react';
import { formatClubCurrency } from '../../utils/badmintonLogic';
import { SPRING } from '../ui/motion';
import type { ClubDebtGroup } from './clubDebtGroups';

interface PaymentClubPickerProps {
  groups: ClubDebtGroup[];
  selectedClubId: string;
  /** Everything owed across the clubs, already formatted. */
  totalLabel: string;
  onSelect: (clubId: string) => void;
}

/** Shown only when money is owed at more than one club: each is paid on its own. */
export const PaymentClubPicker: React.FC<PaymentClubPickerProps> = ({
  groups,
  selectedClubId,
  totalLabel,
  onSelect,
}) => (
  <div className="space-y-2">
    <p className="text-xs text-slate-600 dark:text-slate-400">
      {totalLabel} across {groups.length} clubs. Pay each one separately.
    </p>
    <div role="radiogroup" aria-label="Club to pay" className="inset-panel p-1">
      {groups.map((group) => {
        const selected = group.club.id === selectedClubId;
        return (
          <button
            key={group.club.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onSelect(group.club.id)}
            className="relative w-full min-h-12 px-3 py-2 flex items-center justify-between gap-3 text-left text-sm rounded-lg cursor-pointer"
          >
            {selected && (
              <motion.span
                layoutId="payment-club"
                transition={SPRING.snappy}
                aria-hidden="true"
                className="absolute inset-0 rounded-lg bg-white dark:bg-slate-700 shadow-[0_1px_3px_rgba(12,32,24,0.14)] dark:shadow-none"
              />
            )}
            <span
              className={`relative min-w-0 truncate ${
                selected
                  ? 'font-semibold text-slate-900 dark:text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {group.isUnavailable ? 'Club details unavailable' : group.club.name}
            </span>
            <span className="relative shrink-0 text-right">
              <span className="block font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                {formatClubCurrency(
                  group.unpaidAmount > 0 ? group.unpaidAmount : group.pendingAmount,
                  group.club
                )}
              </span>
              {group.unpaidAmount === 0 && (
                <span className="block text-2xs text-blue-700 dark:text-blue-300">Being confirmed</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  </div>
);
