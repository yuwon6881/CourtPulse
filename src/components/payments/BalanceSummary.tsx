import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { Club, OutstandingDebtItem } from '../../types';
import { Button } from '../ui/Button';
import { collapse } from '../ui/motion';
import { NumberTicker } from '../ui/NumberTicker';
import { buildClubDebtGroups, combinedDebtFormatter } from './clubDebtGroups';

interface BalanceSummaryProps {
  activeClub: Club;
  clubs: Club[];
  outstandingDebts: OutstandingDebtItem[];
  onOpen: () => void;
}

/** What you owe, as the first card of the Sessions view. */
export const BalanceSummary: React.FC<BalanceSummaryProps> = ({ activeClub, clubs, outstandingDebts, onOpen }) => {
  const groups = useMemo(
    () => buildClubDebtGroups(outstandingDebts, clubs, activeClub),
    [outstandingDebts, clubs, activeClub]
  );
  const money = combinedDebtFormatter(groups);
  const sumOf = (status: 'unpaid' | 'pending_approval') =>
    outstandingDebts.filter((d) => d.rsvp.paidStatus === status).reduce((sum, d) => sum + d.rsvp.feeShare, 0);
  const unpaid = sumOf('unpaid');
  const pending = sumOf('pending_approval');
  const waiting = outstandingDebts.length > 0 && outstandingDebts.every((d) => d.rsvp.paidStatus === 'pending_approval');

  return (
    <AnimatePresence initial={false}>
      {outstandingDebts.length > 0 && (
        <motion.section
          variants={collapse}
          initial="closed"
          animate="open"
          exit="closed"
          aria-label="Outstanding session balance"
          className="overflow-hidden"
        >
          <div className="pb-5">
            <div
              className={`rounded-2xl pl-4 pr-3 sm:pl-5 py-3 flex items-center justify-between gap-3 transition-colors ${
                waiting ? 'bg-blue-100/60 dark:bg-blue-400/10' : 'bg-amber-100/80 dark:bg-amber-400/10'
              }`}
            >
              <div className="min-w-0">
                <p
                  className={`text-sm font-bold ${
                    waiting ? 'text-blue-950 dark:text-blue-100' : 'text-amber-950 dark:text-amber-100'
                  }`}
                >
                  {waiting ? 'Waiting for confirmation' : 'You owe'}{' '}
                  <NumberTicker key={waiting ? 'waiting' : 'owed'} value={waiting ? pending : unpaid} format={money} />
                </p>
                <p
                  className={`text-xs truncate ${
                    waiting ? 'text-blue-900/80 dark:text-blue-200/80' : 'text-amber-900/85 dark:text-amber-200/80'
                  }`}
                >
                  {outstandingDebts.length} {outstandingDebts.length === 1 ? 'session' : 'sessions'}
                  {', '}
                  {groups.length > 1
                    ? `${groups.length} clubs`
                    : groups[0]?.isUnavailable
                    ? 'Club unavailable'
                    : groups[0]?.club.name || activeClub.name}
                  {pending > 0 && unpaid > 0 && `, ${money(pending)} being confirmed`}
                </p>
              </div>
              <Button variant={waiting ? 'secondary' : 'primary'} size="sm" className="shrink-0" onClick={onOpen}>
                {waiting ? 'Details' : 'Pay now'}
              </Button>
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
};
