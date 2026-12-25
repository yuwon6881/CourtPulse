import type { PlayerBenefitWallet, SessionRsvp } from '../../types';
import { getRsvpWalletLedger } from '../../utils/badmintonLogic';
import type { BillOutcome } from '../../utils/walletChange';
import { applyWalletUpdate, normalizeWallet, type WalletUpdate } from '../../utils/walletLedger';

type Money = (amount: number) => string;

export const passes = (count: number): string => (count === 1 ? '1 pass' : `${count} passes`);

/** What a wallet change gives or takes, worked out on the wallet it applies to. */
export function changeSize(wallet: PlayerBenefitWallet, update: WalletUpdate) {
  const before = normalizeWallet(wallet);
  const after = applyWalletUpdate(before, update);
  return {
    credit: Number((after.creditBalance - before.creditBalance).toFixed(2)),
    passes: after.freeSessionPasses - before.freeSessionPasses,
    vip: after.waiveAllFees === before.waiveAllFees ? null : after.waiveAllFees,
    after,
  };
}

/** "Added 1 pass", "Removed $5.00 credit, $7.50 left": said once the change is saved. */
export function describeChange(wallet: PlayerBenefitWallet, update: WalletUpdate, money: Money): string {
  const size = changeSize(wallet, update);
  const given = [size.credit > 0 && `${money(size.credit)} credit`, size.passes > 0 && passes(size.passes)].filter(Boolean);
  const taken = [size.credit < 0 && `${money(-size.credit)} credit`, size.passes < 0 && passes(-size.passes)].filter(Boolean);
  const parts = [
    given.length > 0 && `Added ${given.join(' and ')}`,
    taken.length > 0 && `${given.length > 0 ? 'removed' : 'Removed'} ${taken.join(' and ')}`,
    size.vip !== null && (size.vip ? 'Plays free from now on' : 'Pays a share again from now on'),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Nothing changed';
}

export function changeTitle(wallet: PlayerBenefitWallet, update: WalletUpdate, money: Money): string {
  const size = changeSize(wallet, update);
  if (size.vip) return 'Waive all fees?';
  if (size.credit > 0 && size.passes > 0) return `Add ${money(size.credit)} and ${passes(size.passes)}?`;
  if (size.passes > 0) return `Add ${size.passes === 1 ? '1 free pass' : `${size.passes} free passes`}?`;
  if (size.credit > 0) return `Add ${money(size.credit)} credit?`;
  return 'Use it on unpaid sessions?';
}

/** What the wallet does to one bill, in the order it matters: how it is paid, then what is left. */
export function describeOutcome(outcome: BillOutcome, money: Money): string {
  if (outcome.waived) return outcome.refund > 0 ? `Waived, ${money(outcome.refund)} to give back` : 'Waived';
  const uses = [
    outcome.pass && 'Uses 1 pass',
    outcome.credit > 0 && `${outcome.pass ? '' : 'Uses '}${money(outcome.credit)} credit`,
  ].filter(Boolean);
  const rest = [
    outcome.creditMoved < 0 && `${money(-outcome.creditMoved)} credit goes back`,
    outcome.left > 0 && `${money(outcome.left)} left to pay`,
    outcome.refund > 0 && `${money(outcome.refund)} to give back`,
  ].filter(Boolean);
  return [uses.join(' and '), ...rest].filter(Boolean).join(', ');
}

export function describeWallet(wallet: PlayerBenefitWallet, money: Money): string {
  if (wallet.waiveAllFees) return 'Plays free';
  const holds = [
    wallet.freeSessionPasses > 0 && passes(wallet.freeSessionPasses),
    wallet.creditBalance > 0 && money(wallet.creditBalance),
  ].filter(Boolean);
  return holds.join(', ') || 'Nothing';
}

/** What is on the bill, as the thing that would go back. */
function usedOn(rsvp: SessionRsvp): { pass: boolean; credit: number; waiver: boolean } {
  const ledger = getRsvpWalletLedger(rsvp);
  return {
    pass: ledger.walletPassApplied,
    credit: ledger.walletCreditApplied,
    waiver: ledger.walletWaiverApplied,
  };
}

export function takeBackLabel(rsvp: SessionRsvp): string {
  const used = usedOn(rsvp);
  if (used.waiver) return 'Stop waiving this one';
  if (used.pass && used.credit > 0) return 'Take back pass and credit';
  return used.pass ? 'Take back the pass' : 'Take back the credit';
}

export function describeTakeBack(rsvp: SessionRsvp, money: Money): string {
  const used = usedOn(rsvp);
  if (used.waiver) return 'Their VIP status stays as it is.';
  const things = [used.pass && 'the free pass', used.credit > 0 && `${money(used.credit)} credit`].filter(Boolean);
  const text = things.join(' and ');
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} ${things.length > 1 ? 'go' : 'goes'} back to their wallet.`;
}
