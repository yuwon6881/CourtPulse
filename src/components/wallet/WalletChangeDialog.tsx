import React, { useId, useRef, useState } from 'react';
import type { Club, OutstandingDebtItem, Player, PlayerBenefitWallet } from '../../types';
import { formatClubCurrency, getSessionDateDisplay, isOpenBillRsvp } from '../../utils/badmintonLogic';
import {
  canPayBills,
  NOTHING_CHOSEN,
  choiceForUpdate,
  pickAll,
  planWalletChange,
  type PlannedBill,
  type WalletChange,
  type WalletChangeResult,
} from '../../utils/walletChange';
import type { WalletUpdate } from '../../utils/walletLedger';
import { plural } from '../clubs/clubFormat';
import { Button } from '../ui/Button';
import { Dialog, DialogBody, DialogFooter, DialogHeader } from '../ui/Dialog';
import { hapticTap } from '../ui/motion';
import { ConfirmModal } from '../ui/FormControls';
import { NumberTicker } from '../ui/NumberTicker';
import { Tick } from '../ui/Tick';
import { changeSize, changeTitle, describeChange, describeOutcome, describeWallet } from './walletWords';

export type ChangeWallet = (
  playerId: string,
  change: WalletChange,
  clubId: string
) => Promise<WalletChangeResult>;

interface WalletChangeInput {
  club: Club;
  player: Player;
  wallet: PlayerBenefitWallet;
  /** The member's bills in this club, oldest first (`listWalletBills`). */
  bills: OutstandingDebtItem[];
  onChange: ChangeWallet;
  /** Called with what to say once it is saved. */
  onDone: (message: string) => void;
}

const LINE = 'flex items-baseline justify-between gap-4';

/**
 * Every wallet edit goes through here, wherever it starts. A change that could pay old bills asks first
 * which ones, with none ticked; anything else saves straight away. Put `dialog` in the page.
 */
export function useWalletChange(input: WalletChangeInput | null): {
  /** Resolves once it is saved, or once the question about old bills is on screen. */
  request: (update: WalletUpdate) => Promise<void>;
  /** Asks before taking all of their credit away. */
  clearCredit: () => void;
  dialog: React.ReactNode;
} {
  const titleId = useId();
  const descriptionId = useId();
  const [update, setUpdate] = useState<WalletUpdate | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  /** The credit there was when they asked to clear it: credit added meanwhile is not taken away. */
  const [clearing, setClearing] = useState<number | null>(null);
  // State alone would let a second tap through before the screen is drawn again
  const busy = useRef(false);

  const plan = input && update ? planWalletChange({ ...input, update, picks }) : null;
  // The page behind shows the result while it saves; the question stays as it was asked.
  const asked = useRef({ input, update, plan });
  if (!saving && plan) asked.current = { input, update, plan };
  const shown = asked.current;

  const save = async (target: WalletChangeInput, change: WalletChange, done: string) => {
    const result = await target.onChange(target.player.id, change, target.club.id);
    if (result.ok) {
      hapticTap([10, 40, 14]);
      target.onDone(done);
    }
    return result;
  };

  const request = async (next: WalletUpdate) => {
    if (!input || busy.current) return;
    const choice = choiceForUpdate(input.wallet, next);
    if (canPayBills(choice) && input.bills.some((b) => isOpenBillRsvp(b.rsvp))) {
      setPicks([]);
      setUpdate(next);
      return;
    }
    const money = (n: number) => formatClubCurrency(n, input.club);
    await save(input, { update: next, choice, uses: [] }, describeChange(input.wallet, next, money));
  };

  const close = () => {
    if (!busy.current) setUpdate(null);
  };

  const confirm = async () => {
    if (!input || !update || !plan || busy.current) return;
    busy.current = true;
    setSaving(true);
    const money = (n: number) => formatClubCurrency(n, input.club);
    const size = changeSize(input.wallet, update);
    const gives = size.credit > 0 || size.passes > 0 || size.vip !== null;
    const said = gives ? describeChange(input.wallet, update, money) : '';
    const used =
      plan.uses.length === 0
        ? ''
        : `${plan.choice.waiver ? 'waived' : 'used on'} ${plural(plan.uses.length, 'unpaid session')}`;
    const done = [said, used].filter(Boolean).join(', ');
    try {
      const result = await save(
        input,
        { update, choice: plan.choice, uses: plan.uses },
        done.charAt(0).toUpperCase() + done.slice(1)
      );
      // Not saved at all: leave the question open to try again. Trying again after the wallet itself was
      // saved would add the pass twice, so that closes and the error says which bills are left.
      if (result.ok || result.walletSaved) setUpdate(null);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  const toggle = (id: string) => {
    hapticTap();
    setPicks((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  };

  const body = (): React.ReactNode => {
    const { input: about, update: change, plan: now } = shown;
    if (!about || !change || !now) return null;
    const money = (n: number) => formatClubCurrency(n, about.club);
    const first = about.player.name.split(' ')[0];
    const size = changeSize(about.wallet, change);
    const gives = size.credit > 0 || size.passes > 0;
    const count = now.uses.length;
    const openCount = now.bills.filter((b) => b.state !== 'reported').length;
    const canPickMore = now.bills.some((b) => b.state === 'available');
    const waives = now.choice.waiver;

    const row = (bill: PlannedBill) => {
      const { rsvp, session, state, outcome } = bill;
      const on = state === 'picked';
      const locked = state === 'reported' || state === 'empty';
      const note =
        state === 'reported'
          ? 'Reported as paid. Confirm or reject that first.'
          : state === 'empty'
            ? 'Nothing left in the wallet for this one'
            : outcome
              ? describeOutcome(outcome, money)
              : '';
      return (
        <li key={rsvp.id}>
          <button
            type="button"
            role="checkbox"
            aria-checked={on}
            disabled={saving || locked}
            onClick={() => toggle(rsvp.id)}
            className="w-full min-h-16 py-3 flex items-center gap-3 text-left rounded-lg cursor-pointer select-none disabled:cursor-default focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-emerald-500/35"
          >
            <span className={`shrink-0 inline-flex size-6 ${locked ? 'opacity-40' : ''}`}>
              <Tick state={on ? 'picked' : 'open'} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-slate-900 dark:text-white line-clamp-2 break-words">
                {session.title}
              </span>
              <span className="block text-xs text-slate-600 dark:text-slate-400">
                {getSessionDateDisplay(session.sessionDate).compactLabel}
              </span>
              <span
                className={`block text-xs mt-0.5 ${
                  on
                    ? 'font-semibold text-emerald-800 dark:text-emerald-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {note}
              </span>
            </span>
            <span className="shrink-0 text-right font-mono">
              {on && (
                <s className="block text-xs text-slate-500 dark:text-slate-400">
                  <span className="sr-only">Was </span>
                  {money(rsvp.feeShare)}
                </s>
              )}
              <span className="block text-base font-bold text-slate-900 dark:text-white">
                {money(on && outcome ? outcome.left : rsvp.feeShare)}
              </span>
            </span>
          </button>
        </li>
      );
    };

    const label =
      count > 0
        ? waives
          ? `Waive with ${plural(count, 'session')}`
          : `${gives ? 'Add and use' : 'Use'} on ${plural(count, 'session')}`
        : size.vip
          ? 'Waive from now on'
          : gives
            ? 'Add and keep for later'
            : 'Tick a session';

    return (
      <>
        <DialogHeader
          title={changeTitle(about.wallet, change, money)}
          titleId={titleId}
          description={
            size.vip || gives
              ? `${first} has ${plural(openCount, 'unpaid session')}. ${openCount === 1 ? 'It stays unpaid unless you tick it' : 'They stay unpaid unless you tick them'} here.`
              : `Tick the sessions ${first}’s wallet should pay for.`
          }
          descriptionId={descriptionId}
          onClose={close}
        />
        <DialogBody>
          <div className="flex items-center justify-between gap-4 min-h-8">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Unpaid sessions</h3>
            {openCount > 1 && (count > 0 || canPickMore) && (
              <Button
                size="sm"
                variant="ghost"
                className="-mr-2"
                disabled={saving}
                onClick={() => setPicks(count > 0 ? [] : pickAll({ ...about, update: change }))}
              >
                {count > 0 ? 'Untick all' : 'Tick all it can pay'}
              </Button>
            )}
          </div>
          <ul className="divide-y divide-slate-200/70 dark:divide-white/6">{now.bills.map(row)}</ul>
          <dl className="inset-panel px-4 py-3 mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
            <div className={LINE}>
              <dt>Still owes after this</dt>
              <dd>
                <NumberTicker
                  value={now.owedAfter}
                  format={money}
                  className="font-mono text-sm font-bold text-slate-900 dark:text-white"
                />
              </dd>
            </div>
            <div className={LINE}>
              <dt>Kept for later sessions</dt>
              <dd className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                {describeWallet(now.walletAfter, money)}
              </dd>
            </div>
          </dl>
        </DialogBody>
        <DialogFooter>
          <Button disabled={saving} onClick={close}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={saving}
            disabled={count === 0 && !gives && !size.vip}
            onClick={() => void confirm()}
          >
            {label}
          </Button>
        </DialogFooter>
      </>
    );
  };

  const cleared = input ? formatClubCurrency(clearing ?? 0, input.club) : '';
  return {
    request,
    clearCredit: () => {
      if (input && input.wallet.creditBalance > 0) setClearing(input.wallet.creditBalance);
    },
    dialog: (
      <>
        <Dialog
          open={Boolean(plan) || (saving && Boolean(shown.plan))}
          onClose={close}
          labelledBy={titleId}
          describedBy={descriptionId}
          zClassName="z-[60]"
        >
          {body()}
        </Dialog>
        <ConfirmModal
          open={clearing !== null && Boolean(input)}
          title="Clear their credit?"
          description={
            <p>
              <strong>{cleared}</strong> comes off <strong>{input?.player.name}</strong>’s wallet in{' '}
              <strong>{input?.club.name}</strong>. Credit already used on a session stays used.
            </p>
          }
          confirmLabel={`Remove ${cleared}`}
          variant="warning"
          onCancel={() => setClearing(null)}
          onConfirm={async () => {
            if (!input || clearing === null || busy.current) return;
            busy.current = true;
            try {
              const update = { creditDelta: -clearing };
              const change = { update, choice: NOTHING_CHOSEN, uses: [] };
              const result = await save(input, change, `Removed ${cleared} credit`);
              if (result.ok) setClearing(null);
            } finally {
              busy.current = false;
            }
          }}
        />
      </>
    ),
  };
}
