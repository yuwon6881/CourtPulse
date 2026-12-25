import React from 'react';
import { Badge } from '../ui/Badge';
import { NumberTicker } from '../ui/NumberTicker';
import { SectionHeader } from '../ui/PageHeader';

interface WalletPerksProps {
  clubName: string;
  money: (amount: number) => string;
  credit: number;
  freePasses: number;
  feesWaived: boolean;
}

const PerkRow: React.FC<{ title: string; description: string; value: React.ReactNode }> = ({
  title,
  description,
  value,
}) => (
  <li className="py-4 first:pt-3 last:pb-0 flex items-center justify-between gap-4">
    <div className="min-w-0">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
      <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 text-pretty">{description}</p>
    </div>
    <div className="shrink-0">{value}</div>
  </li>
);

const FIGURE = 'font-score text-2xl text-slate-900 dark:text-white';

/** Credit, free sessions and waived fees in one club, to read. Whoever runs it gets `MemberWallet`. */
export const WalletPerks: React.FC<WalletPerksProps> = ({ clubName, money, credit, freePasses, feesWaived }) => (
  <section aria-label={`Credit and perks in ${clubName}`} className="surface p-4 sm:p-6">
    <SectionHeader
      title="Credit and perks"
      description={`Used when ${clubName} splits a session’s cost. The host can also use them on an unpaid one.`}
    />
    <ul className="mt-1 divide-y divide-slate-200/70 dark:divide-white/6">
      <PerkRow
        title="Club credit"
        description="Pays for court and shuttle shares before you do."
        value={<NumberTicker value={credit} format={money} className={FIGURE} />}
      />
      <PerkRow
        title="Free sessions"
        description="Each one covers your own share of a session. Guests are still charged."
        value={<NumberTicker value={freePasses} className={FIGURE} />}
      />
      <PerkRow
        title="Waived fees"
        description={`While this is on, new sessions in ${clubName} cost nothing.`}
        value={feesWaived ? <Badge tone="brand">On</Badge> : <Badge>Off</Badge>}
      />
    </ul>
  </section>
);
