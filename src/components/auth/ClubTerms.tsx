import React from 'react';
import type { Club } from '../../types';

type ClubTermsSource = Pick<
  Club,
  'freeCancelHours' | 'lockCancelHours' | 'lateCancelFeePercent' | 'noShowFeePercent'
>;

const hours = (n: number) => `${n} ${n === 1 ? 'hour' : 'hours'}`;
const share = (percent: number) => (percent > 0 ? `${percent}% of your court share` : 'No charge');

/** What dropping out costs, in the order it would happen to a player. */
export const ClubTerms: React.FC<{ terms: ClubTermsSource; className?: string }> = ({
  terms,
  className = '',
}) => {
  const freeUntil = Math.max(terms.freeCancelHours, terms.lockCancelHours);
  const rows: [string, string][] = [
    [freeUntil > 0 ? `More than ${hours(freeUntil)} before` : 'Any time before it starts', 'Free'],
  ];
  // No late window when cancelling locks as soon as the free period ends.
  if (terms.freeCancelHours > terms.lockCancelHours) {
    rows.push(['Later than that', share(terms.lateCancelFeePercent)]);
  }
  if (terms.lockCancelHours > 0) rows.push([`Last ${hours(terms.lockCancelHours)}`, 'Too late to cancel']);
  rows.push(["Don't show up", share(terms.noShowFeePercent)]);

  return (
    <dl className={`divide-y divide-slate-200/70 dark:divide-white/6 text-sm ${className}`}>
      {rows.map(([when, cost]) => (
        <div key={when} className="flex items-baseline justify-between gap-4 py-2.5">
          <dt className="text-slate-600 dark:text-slate-400">{when}</dt>
          <dd className="font-semibold text-slate-900 dark:text-white text-right">{cost}</dd>
        </div>
      ))}
    </dl>
  );
};
