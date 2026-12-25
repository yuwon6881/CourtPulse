import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { Club, PlayerBenefitWallet } from '../../types';
import { formatClubCurrency, getClubCurrencySymbol } from '../../utils/badmintonLogic';
import type { WalletUpdate } from '../../utils/walletLedger';
import { plural } from '../clubs/clubFormat';
import { SwitchRow } from '../clubs/SwitchRow';
import { Button, IconButton } from '../ui/Button';
import { ChoiceChips } from '../ui/ChoiceChips';
import { StyledInput } from '../ui/FormControls';
import { NumberTicker } from '../ui/NumberTicker';

interface MemberWalletProps {
  club: Club;
  wallet: PlayerBenefitWallet;
  /** Finalized bills with something left to pay that are not waiting to be confirmed. */
  unpaidCount: number;
  /** Goes through `useWalletChange`, which asks first when old bills could be paid with it. */
  onRequest: (update: WalletUpdate) => void;
  onClearCredit: () => void;
}

const CREDIT_PRESETS = [10, 20, 50];
const FIGURE = 'text-4xl leading-none font-score text-slate-900 dark:text-white';
const HINT = 'text-xs text-slate-600 dark:text-slate-400 mt-0.5';

/**
 * Credit, free passes and VIP for one member, for whoever runs the club. The same controls on the member's
 * profile and in the ledger. Changes are sent as differences, so two people editing at once both count.
 */
export const MemberWallet: React.FC<MemberWalletProps> = ({
  club,
  wallet,
  unpaidCount,
  onRequest,
  onClearCredit,
}) => {
  const { creditBalance, freeSessionPasses, waiveAllFees } = wallet;
  const money = (n: number) => formatClubCurrency(n, club);
  const symbol = getClubCurrencySymbol(club);
  const [amount, setAmount] = useState('20');
  const [amountError, setAmountError] = useState<string | undefined>();

  const parsed = Number(amount);
  const valid = amount.trim() !== '' && Number.isFinite(parsed) && parsed > 0;

  const addCredit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) {
      setAmountError('Enter an amount greater than 0.');
      return;
    }
    setAmountError(undefined);
    onRequest({ creditDelta: Math.round(parsed * 100) / 100 });
  };

  const canUseNow = unpaidCount > 0 && (waiveAllFees || creditBalance > 0 || freeSessionPasses > 0);

  return (
    <div className="divide-y divide-slate-200/70 dark:divide-white/6 [&>section]:py-5 [&>section:first-child]:pt-0 [&>section:last-child]:pb-0">
      {canUseNow && (
        <section aria-label="Unpaid sessions" className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {plural(unpaidCount, 'unpaid session')}
            </h3>
            <p className={HINT}>
              {waiveAllFees ? 'Still owed from before VIP.' : 'Their wallet isn’t used on these by itself.'}
            </p>
          </div>
          <Button size="sm" variant="tonal" className="shrink-0" onClick={() => onRequest({})}>
            {waiveAllFees ? 'Choose what to waive' : 'Use the wallet'}
          </Button>
        </section>
      )}

      <section aria-label="Credit" className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Credit</h3>
            <p className={HINT}>Pays their share when a session is split.</p>
          </div>
          <div className="shrink-0 text-right">
            <NumberTicker value={creditBalance} format={money} className={FIGURE} />
          </div>
        </div>
        <form noValidate onSubmit={addCredit} className="space-y-2.5">
          <div className="flex items-start gap-2">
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
              aria-label="Credit to add"
              className="font-mono no-spinner"
            />
            <Button type="submit" variant="tonal">
              {valid ? `Add ${money(parsed)}` : 'Add credit'}
            </Button>
          </div>
          <ChoiceChips
            label="Common amounts"
            options={CREDIT_PRESETS.map((n) => ({ value: n, label: `${symbol}${n}` }))}
            value={valid ? parsed : null}
            onChange={(n) => {
              setAmount(String(n));
              setAmountError(undefined);
            }}
          />
        </form>
        {creditBalance > 0 && (
          <Button size="sm" variant="ghost" onClick={onClearCredit} className="-ml-2.5 -mb-2">
            Clear credit
          </Button>
        )}
      </section>

      <section aria-label="Free passes" className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Free passes</h3>
            <p className={HINT}>Each covers their own seat when a session is split. Guests still pay.</p>
          </div>
          <NumberTicker value={freeSessionPasses} className={`shrink-0 ${FIGURE}`} />
        </div>
        <div className="flex items-center gap-2">
          <IconButton
            variant="secondary"
            label="Remove one pass"
            disabled={freeSessionPasses <= 0}
            onClick={() => onRequest({ passDelta: -1 })}
          >
            <Minus />
          </IconButton>
          <IconButton variant="secondary" label="Add one pass" onClick={() => onRequest({ passDelta: 1 })}>
            <Plus />
          </IconButton>
          {[3, 5].map((count) => (
            <Button key={count} onClick={() => onRequest({ passDelta: count })} className="font-mono">
              +{count}
            </Button>
          ))}
        </div>
      </section>

      <section aria-label="VIP">
        <SwitchRow
          label="Never charge (VIP)"
          description="Every new split in this club costs them nothing."
          checked={waiveAllFees}
          onChange={(next) => onRequest({ waiveAllFees: next })}
        />
      </section>
    </div>
  );
};
