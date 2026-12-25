import React from 'react';
import { motion } from 'motion/react';
import { plural } from '../clubs/clubFormat';
import { EASE_OUT } from '../ui/motion';
import { NumberTicker } from '../ui/NumberTicker';

interface LedgerSummaryProps {
  owed: number;
  owedBy: number;
  toConfirm: number;
  toConfirmFrom: number;
  collected: number;
  collectedShares: number;
  money: (amount: number) => string;
}

const Figure: React.FC<{ dot: string; label: string; amount: number; note: string; money: (n: number) => string }> = ({
  dot,
  label,
  amount,
  note,
  money,
}) => (
  <div className="min-w-0">
    <dt className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
      <span className={`size-2 rounded-full shrink-0 ${dot}`} aria-hidden="true" />
      {label}
    </dt>
    <dd className="mt-0.5">
      <NumberTicker
        value={amount}
        format={money}
        className={`block font-bold font-mono text-slate-900 dark:text-white ${
          money(amount).length > 10 ? 'text-sm' : money(amount).length > 9 ? 'text-base' : 'text-lg'
        }`}
      />
      <span className="block text-2xs text-slate-500 dark:text-slate-400">{note}</span>
    </dd>
  </div>
);

/** Club ledger headline: what is still owed, then how the rest of the money stands. */
export const LedgerSummary: React.FC<LedgerSummaryProps> = ({
  owed,
  owedBy,
  toConfirm,
  toConfirmFrom,
  collected,
  collectedShares,
  money,
}) => {
  const total = owed + toConfirm + collected;
  const parts = [
    { key: 'collected', amount: collected, className: 'bg-emerald-600 dark:bg-emerald-500' },
    { key: 'confirm', amount: toConfirm, className: 'bg-blue-500 dark:bg-blue-400' },
    { key: 'owed', amount: owed, className: 'bg-amber-500 dark:bg-amber-400' },
  ].filter((p) => p.amount > 0);
  const clear = owed <= 0;

  return (
    <section aria-label="Club money" className="surface p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
        <div>
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">Still owed</p>
          <NumberTicker
            value={owed}
            format={money}
            className={`block leading-none mt-1.5 font-score ${money(owed).length > 9 ? 'text-4xl' : 'text-5xl'} ${
              clear ? 'text-slate-900 dark:text-white' : 'text-amber-700 dark:text-amber-300'
            }`}
          />
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">
            {clear ? 'Nobody owes the club anything' : `by ${plural(owedBy, 'player')}`}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 sm:gap-x-8 max-sm:w-full">
          <Figure
            dot="bg-blue-500 dark:bg-blue-400"
            label="To confirm"
            amount={toConfirm}
            note={toConfirmFrom > 0 ? `from ${plural(toConfirmFrom, 'player')}` : 'Nothing waiting'}
            money={money}
          />
          <Figure
            dot="bg-emerald-600 dark:bg-emerald-500"
            label="Collected"
            amount={collected}
            note={plural(collectedShares, 'share')}
            money={money}
          />
        </dl>
      </div>
      {total > 0 && (
        <div aria-hidden="true" className="h-2.5 flex gap-0.5 rounded-full overflow-hidden">
          {parts.map((part) => (
            <motion.span
              key={part.key}
              initial={{ flexGrow: 0 }}
              animate={{ flexGrow: part.amount / total }}
              transition={{ duration: 0.6, ease: EASE_OUT }}
              className={`basis-0 min-w-1.5 rounded-xs ${part.className}`}
            />
          ))}
        </div>
      )}
    </section>
  );
};
