/**
 * Changing a member's wallet, and what (if anything) that change pays.
 *
 * Adding a pass or credit never settles an old bill on its own. The organiser picks the bills, sees what
 * each one takes from the wallet and what is left to pay, and only then saves. Nothing here touches
 * Firebase: the screen plans with these functions and the transaction checks the plan with the same ones.
 */
import type { OutstandingDebtItem, PlayerBenefitWallet, Session, SessionRsvp } from '../types';
import {
  getRsvpAdjustment,
  getRsvpCashPaid,
  getRsvpWalletLedger,
  isOpenBillRsvp,
  type WalletBenefitChoice,
} from './badmintonLogic';
import {
  applyWalletUpdate,
  clampMoney,
  computeFullWalletRefund,
  computeRsvpWalletPair,
  normalizeWallet,
  rsvpLedgerChanged,
  walletsEqual,
  type PairComputation,
  type WalletUpdate,
} from './walletLedger';

/** What the wallet does to one bill. Money amounts are what the bill holds afterwards. */
export interface BillOutcome {
  pass: boolean;
  waived: boolean;
  /** Credit on the bill, counting any it already had. */
  credit: number;
  /** Credit this step takes from the wallet; below zero when a pass replaces credit and it comes back. */
  creditMoved: number;
  /** Still to pay. */
  left: number;
  /** Money already paid that the wallet now covers, to hand back. */
  refund: number;
}

/** A bill the organiser ticked, with the outcome they were shown. */
export interface WalletBillUse {
  rsvpId: string;
  expected: BillOutcome;
}

/** Everything the organiser agreed to: the wallet change and the bills it pays. */
export interface WalletChange {
  update: WalletUpdate;
  choice: WalletBenefitChoice;
  uses: WalletBillUse[];
}

export type WalletChangeResult = { ok: true } | { ok: false; walletSaved: boolean };

export const NOTHING_CHOSEN: WalletBenefitChoice = { pass: false, credit: false, waiver: false };

export const STALE_BILL_MESSAGE = 'the bill or the wallet changed just now, so it was left alone';

/** A member's finalized bills with something left to pay, reported ones included, oldest session first. */
export function listWalletBills(input: {
  playerId: string;
  clubId: string;
  sessions: Session[];
  rsvps: SessionRsvp[];
}): OutstandingDebtItem[] {
  const sessionById = new Map(input.sessions.map((s) => [s.id, s]));
  return input.rsvps
    .flatMap((rsvp): OutstandingDebtItem[] => {
      if (rsvp.playerId !== input.playerId || rsvp.clubId !== input.clubId) return [];
      const session = sessionById.get(rsvp.sessionId);
      if (!session || session.clubId !== input.clubId) return [];
      if (session.bookingStatus !== 'completed' || !session.feeSplitFinalized) return [];
      const owed = isOpenBillRsvp(rsvp) || (rsvp.paidStatus === 'pending_approval' && rsvp.feeShare > 0);
      return owed ? [{ rsvp, session }] : [];
    })
    .sort((a, b) =>
      `${a.session.sessionDate} ${a.session.startTime}`.localeCompare(
        `${b.session.sessionDate} ${b.session.startTime}`
      )
    );
}

/**
 * What a change may spend on old bills: only what is being given. Adding credit never uses up a pass, and
 * adding a pass never spends credit. With no change at all, whatever the wallet holds may be used.
 */
export function choiceForUpdate(wallet: PlayerBenefitWallet, update: WalletUpdate): WalletBenefitChoice {
  const before = normalizeWallet(wallet);
  const after = applyWalletUpdate(before, update);
  if (walletsEqual(before, after)) {
    return after.waiveAllFees
      ? { ...NOTHING_CHOSEN, waiver: true }
      : { pass: after.freeSessionPasses > 0, credit: after.creditBalance > 0, waiver: false };
  }
  if (after.waiveAllFees) return { ...NOTHING_CHOSEN, waiver: !before.waiveAllFees };
  return {
    pass: after.freeSessionPasses > before.freeSessionPasses,
    credit: after.creditBalance > before.creditBalance + 0.004,
    waiver: false,
  };
}

export const canPayBills = (choice: WalletBenefitChoice): boolean =>
  choice.pass || choice.credit || choice.waiver;

function outcomeOf(before: SessionRsvp, after: SessionRsvp): BillOutcome {
  const was = getRsvpWalletLedger(before);
  const now = getRsvpWalletLedger(after);
  const adjustment = getRsvpAdjustment(after);
  return {
    pass: now.walletPassApplied,
    waived: now.walletWaiverApplied,
    credit: now.walletCreditApplied,
    creditMoved: Number((now.walletCreditApplied - was.walletCreditApplied).toFixed(2)),
    left: after.paidStatus === 'unpaid' ? clampMoney(after.feeShare) : 0,
    refund: adjustment.kind === 'refund' ? adjustment.amount : 0,
  };
}

const sameOutcome = (a: BillOutcome, b: BillOutcome): boolean =>
  a.pass === b.pass &&
  a.waived === b.waived &&
  Math.abs(a.credit - b.credit) < 0.005 &&
  Math.abs(a.left - b.left) < 0.005 &&
  Math.abs(a.refund - b.refund) < 0.005;

function payBill(
  rsvp: SessionRsvp,
  wallet: PlayerBenefitWallet,
  choice: WalletBenefitChoice
): { pair: PairComputation; outcome: BillOutcome } | null {
  if (!isOpenBillRsvp(rsvp)) return null;
  const pair = computeRsvpWalletPair({
    serverRsvp: rsvp,
    serverWallet: wallet,
    finalizeSplit: true,
    use: choice,
  });
  return pair.rsvpChanged && rsvpLedgerChanged(rsvp, pair.rsvp)
    ? { pair, outcome: outcomeOf(rsvp, pair.rsvp) }
    : null;
}

export interface PlannedBill extends OutstandingDebtItem {
  /** `reported` waits for the organiser to confirm the money first; `empty` has nothing left to pay it. */
  state: 'picked' | 'available' | 'empty' | 'reported';
  /** What happens to it, or would if it were ticked next. */
  outcome: BillOutcome | null;
}

export interface WalletPlan {
  choice: WalletBenefitChoice;
  bills: PlannedBill[];
  uses: WalletBillUse[];
  /** The wallet once the change and every ticked bill are saved. */
  walletAfter: PlayerBenefitWallet;
  /** The ticked rows as they will be, for showing the result at once. */
  rows: Map<string, SessionRsvp>;
  owedBefore: number;
  owedAfter: number;
}

/** `picks` are paid in the order they were ticked, so ticking another never takes from an earlier one. */
export function planWalletChange(input: {
  wallet: PlayerBenefitWallet;
  update: WalletUpdate;
  bills: OutstandingDebtItem[];
  picks: readonly string[];
}): WalletPlan {
  const { bills, picks } = input;
  const choice = choiceForUpdate(input.wallet, input.update);
  let wallet = applyWalletUpdate(input.wallet, input.update);
  const billById = new Map(bills.map((b) => [b.rsvp.id, b]));
  const rows = new Map<string, SessionRsvp>();
  const uses: WalletBillUse[] = [];

  for (const id of picks) {
    const bill = billById.get(id);
    const paid = bill && !rows.has(id) ? payBill(bill.rsvp, wallet, choice) : null;
    if (!paid) continue;
    wallet = paid.pair.wallet;
    rows.set(id, paid.pair.rsvp);
    uses.push({ rsvpId: id, expected: paid.outcome });
  }
  const expectedById = new Map(uses.map((u) => [u.rsvpId, u.expected]));

  const planned = bills.map((bill): PlannedBill => {
    const outcome = expectedById.get(bill.rsvp.id);
    if (outcome) return { ...bill, state: 'picked', outcome };
    if (bill.rsvp.paidStatus === 'pending_approval') return { ...bill, state: 'reported', outcome: null };
    const next = payBill(bill.rsvp, wallet, choice);
    return next
      ? { ...bill, state: 'available', outcome: next.outcome }
      : { ...bill, state: 'empty', outcome: null };
  });

  const open = bills.filter((b) => isOpenBillRsvp(b.rsvp));
  const sum = (amounts: number[]) => Number(amounts.reduce((total, n) => total + n, 0).toFixed(2));
  return {
    choice,
    bills: planned,
    uses,
    walletAfter: wallet,
    rows,
    owedBefore: sum(open.map((b) => b.rsvp.feeShare)),
    owedAfter: sum(open.map((b) => expectedById.get(b.rsvp.id)?.left ?? b.rsvp.feeShare)),
  };
}

/** Every bill the change can pay, oldest first. */
export function pickAll(input: {
  wallet: PlayerBenefitWallet;
  update: WalletUpdate;
  bills: OutstandingDebtItem[];
}): string[] {
  const picks = input.bills.map((b) => b.rsvp.id);
  return planWalletChange({ ...input, picks }).uses.map((u) => u.rsvpId);
}

/**
 * Pays one ticked bill on the documents as the SERVER holds them. Refuses unless it comes out exactly as
 * the organiser was shown: somebody else may have confirmed, changed or paid it in the meantime.
 */
export function computeWalletBillUse(input: {
  serverRsvp: SessionRsvp;
  serverWallet: PlayerBenefitWallet;
  choice: WalletBenefitChoice;
  expected: BillOutcome;
}): PairComputation {
  const paid = payBill(input.serverRsvp, input.serverWallet, input.choice);
  if (!paid || !sameOutcome(paid.outcome, input.expected)) throw new Error(STALE_BILL_MESSAGE);
  return paid.pair;
}

/** Whether a pass, credit or a VIP waiver on this bill can be taken back off it. */
export function hasWalletUse(rsvp: SessionRsvp): boolean {
  if (rsvp.paidStatus === 'pending_approval') return false;
  const ledger = getRsvpWalletLedger(rsvp);
  return (
    ledger.grossFeeShare > 0 &&
    (ledger.walletPassApplied || ledger.walletWaiverApplied || ledger.walletCreditApplied > 0)
  );
}

/**
 * Takes the wallet off a bill: the pass and credit go back, and what the member has not paid in money is
 * owed again. The bill then stays that way until the organiser uses the wallet on it again.
 */
export function computeWalletTakeBack(input: {
  serverRsvp: SessionRsvp;
  serverWallet: PlayerBenefitWallet;
}): PairComputation {
  const { serverRsvp } = input;
  if (!hasWalletUse(serverRsvp)) throw new Error(STALE_BILL_MESSAGE);
  const refund = computeFullWalletRefund(input);
  const gross = getRsvpWalletLedger(serverRsvp).grossFeeShare;
  const cash = getRsvpCashPaid(serverRsvp);
  const left = clampMoney(gross - cash);
  const settled = left <= 0.004;
  const rsvp: SessionRsvp = {
    ...refund.rsvp,
    grossFeeShare: gross,
    feeShare: settled ? cash : left,
    ...(cash > 0 || typeof serverRsvp.cashPaidAmount === 'number' ? { cashPaidAmount: cash } : {}),
    paidStatus: settled ? 'paid' : 'unpaid',
    paidMethod: settled ? 'Received' : cash > 0 ? 'Partial Paid' : 'pending',
  };
  return {
    rsvp,
    wallet: refund.wallet,
    rsvpChanged: rsvpLedgerChanged(serverRsvp, rsvp),
    walletChanged: refund.walletChanged,
  };
}
