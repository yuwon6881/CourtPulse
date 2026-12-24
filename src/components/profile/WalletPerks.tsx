import React, { useState } from 'react';
import type { WalletUpdate } from '../../utils/walletLedger';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { StyledInput } from '../ui/FormControls';
import { NumberTicker } from '../ui/NumberTicker';
import { SectionHeader } from '../ui/PageHeader';

interface WalletPerksProps {
  clubName: string;
  currencySymbol: string;
  money: (amount: number) => string;
  credit: number;
  freePasses: number;
  feesWaived: boolean;
  /** Present only for someone who may change this wallet. */
  onAdjust?: (update: WalletUpdate) => void;
  onToggleWaiver?: () => void;
}

const PerkRow: React.FC<{
  title: string;
  description: string;
  value: React.ReactNode;
  children?: React.ReactNode;
}> = ({ title, description, value, children }) => (
  <li className="py-4 first:pt-3 last:pb-0">
    <div className="flex items-center justify-between gap-4">
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
        <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 text-pretty">{description}</p>
      </div>
      <div className="shrink-0">{value}</div>
    </div>
    {children && <div className="flex flex-wrap items-end justify-end gap-2 mt-3">{children}</div>}
  </li>
);

/** Credit, free sessions and waived fees in one club, with the controls for whoever runs it. */
export const WalletPerks: React.FC<WalletPerksProps> = ({
  clubName,
  currencySymbol,
  money,
  credit,
  freePasses,
  feesWaived,
  onAdjust,
  onToggleWaiver,
}) => {
  const [customCredit, setCustomCredit] = useState('20');
  const figure = 'font-score text-2xl text-slate-900 dark:text-white';

  const addCustomCredit = () => {
    const amount = Number(customCredit);
    if (!onAdjust || !Number.isFinite(amount) || amount <= 0) return;
    onAdjust({ creditDelta: Math.round(amount * 100) / 100 });
  };

  return (
    <section aria-label={`Credit and perks in ${clubName}`} className="surface p-4 sm:p-6">
      <SectionHeader title="Credit and perks" description={`Used automatically when ${clubName} splits a session’s cost.`} />
      <ul className="mt-1 divide-y divide-slate-200/70 dark:divide-white/6">
        <PerkRow
          title="Club credit"
          description="Pays for court and shuttle shares before you do."
          value={<NumberTicker value={credit} format={money} className={figure} />}
        >
          {onAdjust && (
            <>
              {/* Deltas are applied to the server balance, never to a stale local one. */}
              {[10, 20, 50].map((amount) => (
                <Button key={amount} size="sm" onClick={() => onAdjust({ creditDelta: amount })}>
                  +{currencySymbol}
                  {amount}
                </Button>
              ))}
              <div className="flex items-end gap-2 max-sm:w-full">
                <StyledInput
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.5"
                  prefixText={currencySymbol}
                  value={customCredit}
                  onChange={(e) => setCustomCredit(e.target.value)}
                  aria-label="Credit to add"
                  placeholder="Amount"
                  containerClassName="flex-1 sm:flex-none sm:w-28"
                  className="sm:h-8! font-mono no-spinner"
                />
                <Button size="sm" variant="tonal" className="max-sm:h-11" onClick={addCustomCredit}>
                  Add credit
                </Button>
              </div>
            </>
          )}
        </PerkRow>

        <PerkRow
          title="Free sessions"
          description="Each one covers your own share of a session. Guests are still charged."
          value={<NumberTicker value={freePasses} className={figure} />}
        >
          {onAdjust && (
            <>
              <Button size="sm" variant="ghost" disabled={freePasses === 0} onClick={() => onAdjust({ passDelta: -1 })}>
                Remove 1
              </Button>
              {[1, 3, 5].map((count) => (
                <Button key={count} size="sm" onClick={() => onAdjust({ passDelta: count })}>
                  Add {count}
                </Button>
              ))}
            </>
          )}
        </PerkRow>

        <PerkRow
          title="Waived fees"
          description={`No charge for any session in ${clubName}, including unpaid ones.`}
          value={feesWaived ? <Badge tone="brand">On</Badge> : <Badge>Off</Badge>}
        >
          {onToggleWaiver && (
            <Button size="sm" onClick={onToggleWaiver}>
              {feesWaived ? 'Stop waiving fees' : 'Waive all fees'}
            </Button>
          )}
        </PerkRow>
      </ul>
    </section>
  );
};
