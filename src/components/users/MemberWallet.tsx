import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { Club, PlayerBenefitWallet } from '../../types';
import { formatClubCurrency, getClubCurrencySymbol } from '../../utils/badmintonLogic';
import { SwitchRow } from '../clubs/SwitchRow';
import { Button, IconButton } from '../ui/Button';
import { StyledInput } from '../ui/FormControls';
import { NumberTicker } from '../ui/NumberTicker';

interface MemberWalletProps {
  club: Club;
  playerName: string;
  wallet: PlayerBenefitWallet;
  /** Applies at once; `done` is what to tell the owner. */
  onChange: (updates: Partial<PlayerBenefitWallet>, done: string) => void;
  onResetCredit: () => void;
}

const FIGURE = 'text-4xl leading-none font-score text-slate-900 dark:text-white';
const HINT = 'text-xs text-slate-600 dark:text-slate-400 mt-0.5';

/** Credit, free passes and VIP for one member. Every change saves straight away. */
export const MemberWallet: React.FC<MemberWalletProps> = ({ club, playerName, wallet, onChange, onResetCredit }) => {
  const { creditBalance, freeSessionPasses, waiveAllFees } = wallet;
  const money = (n: number) => formatClubCurrency(n, club);
  const symbol = getClubCurrencySymbol(club);
  const [amount, setAmount] = useState('20');
  const [amountError, setAmountError] = useState<string | undefined>();

  const addCredit = (value: number) => {
    setAmountError(undefined);
    onChange(
      { creditBalance: Math.round((creditBalance + value) * 100) / 100 },
      `Added ${money(value)} credit`
    );
  };
  const addCustom = () => {
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setAmountError('Enter an amount greater than 0.');
      return;
    }
    addCredit(parsed);
  };
  const setPasses = (next: number) => {
    const delta = next - freeSessionPasses;
    onChange(
      { freeSessionPasses: next },
      delta < 0 ? `Removed 1 pass, ${next} left` : `Added ${delta} ${delta === 1 ? 'pass' : 'passes'}, ${next} in all`
    );
  };

  return (
    <div className="divide-y divide-slate-200/70 dark:divide-white/6 [&>section]:py-5 [&>section:first-child]:pt-0 [&>section:last-child]:pb-0">
      <section aria-label="Credit" className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Credit</h3>
            <p className={HINT}>Pays open bills first, then their share of each new session.</p>
          </div>
          <div className="shrink-0 text-right">
            <NumberTicker value={creditBalance} format={money} className={FIGURE} />
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          {[10, 20, 50].map((value) => (
            <Button key={value} onClick={() => addCredit(value)} className="flex-1 sm:flex-initial font-mono">
              +{symbol}
              {value}
            </Button>
          ))}
          <div className="flex items-start gap-2 w-full sm:w-auto sm:flex-1">
            <StyledInput
              containerClassName="flex-1 min-w-0"
              type="number"
              inputMode="decimal"
              min="0"
              step="0.5"
              prefixText={symbol}
              value={amount}
              error={amountError}
              onChange={(e) => {
                setAmount(e.target.value);
                setAmountError(undefined);
              }}
              aria-label="Another amount"
              className="font-mono no-spinner"
            />
            <Button variant="tonal" onClick={addCustom}>
              Add credit
            </Button>
          </div>
        </div>
        {creditBalance > 0 && (
          <Button size="sm" variant="ghost" onClick={onResetCredit} className="-ml-2.5 -mb-2">
            Set credit to {money(0)}
          </Button>
        )}
      </section>

      <section aria-label="Free passes" className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Free passes</h3>
            <p className={HINT}>One pass covers their own seat in one session.</p>
          </div>
          <NumberTicker value={freeSessionPasses} className={`shrink-0 ${FIGURE}`} />
        </div>
        <div className="flex items-center gap-2">
          <IconButton
            variant="secondary"
            label="Remove one pass"
            disabled={freeSessionPasses <= 0}
            onClick={() => setPasses(Math.max(0, freeSessionPasses - 1))}
          >
            <Minus />
          </IconButton>
          <IconButton variant="secondary" label="Add one pass" onClick={() => setPasses(freeSessionPasses + 1)}>
            <Plus />
          </IconButton>
          {[3, 5].map((count) => (
            <Button key={count} onClick={() => setPasses(freeSessionPasses + count)} className="font-mono">
              +{count}
            </Button>
          ))}
        </div>
      </section>

      <section aria-label="VIP">
        <SwitchRow
          label="Never charge (VIP)"
          description="They owe nothing in this club, now or later."
          checked={waiveAllFees}
          onChange={(next) =>
            onChange({ waiveAllFees: next }, next ? `${playerName} now plays free` : `${playerName} pays a share again`)
          }
        />
      </section>
    </div>
  );
};
