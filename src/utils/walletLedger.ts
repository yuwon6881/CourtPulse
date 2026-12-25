/**
 * Pure helpers for the per-RSVP wallet ledger. Nothing here touches Firebase, so the exact
 * same functions run inside a Firestore transaction (on SERVER-read documents) and in unit
 * tests (against an in-memory "server").
 */
import type { PlayerBenefitWallet, SessionRsvp } from '../types';
import {
  applyWalletToSingleRsvp,
  getRsvpCashPaid,
  getRsvpGuestCount,
  getRsvpWalletLedger,
  MAX_STORED_FEE_AMOUNT,
  splitPartyShareForPass,
  type WalletBenefitChoice,
} from './badmintonLogic';

export const EMPTY_WALLET: PlayerBenefitWallet = {
  creditBalance: 0,
  freeSessionPasses: 0,
  waiveAllFees: false,
};

/** An owner/admin wallet edit. `*Delta` fields are applied to the server value. */
export type WalletUpdate = Partial<PlayerBenefitWallet> & {
  creditDelta?: number;
  passDelta?: number;
};

export type ActionResult = { ok: true } | { ok: false; reason: string };

export const GENERIC_SAVE_ERROR = 'Could not save. Refresh and try again.';

/** Turns any thrown value into a message safe to show: raw JSON error dumps become generic. */
export function friendlyWriteError(err: unknown): string {
  const message = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const trimmed = message.trim();
  if (!trimmed || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return GENERIC_SAVE_ERROR;
  }
  return trimmed;
}

export function clampMoney(value: number, max = MAX_STORED_FEE_AMOUNT): number {
  const num = Number.isFinite(Number(value)) ? Number(value) : 0;
  return Number(Math.min(max, Math.max(0, num)).toFixed(2));
}

export function normalizeWallet(
  wallet: Partial<PlayerBenefitWallet> | null | undefined
): PlayerBenefitWallet {
  return {
    creditBalance: clampMoney(Number(wallet?.creditBalance) || 0),
    freeSessionPasses: Math.min(
      1000,
      Math.max(0, Math.floor(Number(wallet?.freeSessionPasses) || 0))
    ),
    waiveAllFees: Boolean(wallet?.waiveAllFees),
  };
}

export function walletsEqual(a: PlayerBenefitWallet, b: PlayerBenefitWallet): boolean {
  return (
    Math.abs(a.creditBalance - b.creditBalance) < 0.005 &&
    a.freeSessionPasses === b.freeSessionPasses &&
    a.waiveAllFees === b.waiveAllFees
  );
}

/** Wallet document id; mirrors firestore.rules (`wallet_<clubId>_<playerId>`). */
export function walletDocIdFor(clubId: string, playerId: string): string {
  return `wallet_${clubId}_${playerId}`.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
}

/** Applies an owner/admin edit to the wallet value read from the SERVER. */
export function applyWalletUpdate(
  serverWallet: PlayerBenefitWallet,
  update: WalletUpdate
): PlayerBenefitWallet {
  const base = normalizeWallet(serverWallet);
  let credit = base.creditBalance;
  if (update.creditBalance !== undefined) credit = Number(update.creditBalance) || 0;
  if (update.creditDelta !== undefined) credit += Number(update.creditDelta) || 0;
  let passes = base.freeSessionPasses;
  if (update.freeSessionPasses !== undefined) passes = Number(update.freeSessionPasses) || 0;
  if (update.passDelta !== undefined) passes += Number(update.passDelta) || 0;
  return normalizeWallet({
    creditBalance: credit,
    freeSessionPasses: passes,
    waiveAllFees:
      update.waiveAllFees !== undefined ? Boolean(update.waiveAllFees) : base.waiveAllFees,
  });
}

/** Normalises a raw Firestore rsvp document into the SessionRsvp shape. */
export function rsvpFromDocData(id: string, data: Record<string, unknown>): SessionRsvp {
  const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  const str = (v: unknown, fallback: string) => (typeof v === 'string' && v ? v : fallback);
  return {
    id,
    clubId: str(data.clubId, ''),
    sessionId: str(data.sessionId, ''),
    playerId: str(data.playerId, ''),
    playerName: str(data.playerName, 'Player'),
    guestCount: num(data.guestCount),
    guestNames: typeof data.guestNames === 'string' ? data.guestNames : undefined,
    status: str(data.status, 'going') as SessionRsvp['status'],
    attendanceOutcome: str(data.attendanceOutcome, 'present') as SessionRsvp['attendanceOutcome'],
    penaltyPercentApplied: num(data.penaltyPercentApplied),
    feeShare: num(data.feeShare),
    grossFeeShare: typeof data.grossFeeShare === 'number' ? data.grossFeeShare : undefined,
    walletCreditApplied:
      typeof data.walletCreditApplied === 'number' ? data.walletCreditApplied : undefined,
    walletPassApplied:
      typeof data.walletPassApplied === 'boolean' ? data.walletPassApplied : undefined,
    walletWaiverApplied:
      typeof data.walletWaiverApplied === 'boolean' ? data.walletWaiverApplied : undefined,
    cashPaidAmount:
      typeof data.cashPaidAmount === 'number' && Number.isFinite(data.cashPaidAmount)
        ? data.cashPaidAmount
        : undefined,
    paidStatus: str(data.paidStatus, 'unpaid') as SessionRsvp['paidStatus'],
    paidMethod: str(data.paidMethod, 'pending'),
    ownerId: str(data.ownerId, ''),
  };
}

/**
 * The rsvp fields a manager write may change in a ledger transaction. Every value is
 * clamped to the rules' caps so a bad number can never make the whole write fail.
 */
export function buildRsvpLedgerUpdate(rsvp: SessionRsvp): Record<string, unknown> {
  const ledger = getRsvpWalletLedger(rsvp);
  return {
    attendanceOutcome: rsvp.attendanceOutcome,
    penaltyPercentApplied: Math.min(100, Math.max(0, Number(rsvp.penaltyPercentApplied) || 0)),
    feeShare: clampMoney(rsvp.feeShare),
    grossFeeShare: clampMoney(ledger.grossFeeShare),
    walletCreditApplied: clampMoney(ledger.walletCreditApplied),
    walletPassApplied: Boolean(ledger.walletPassApplied),
    walletWaiverApplied: Boolean(ledger.walletWaiverApplied),
    ...(typeof rsvp.cashPaidAmount === 'number' && Number.isFinite(rsvp.cashPaidAmount)
      ? { cashPaidAmount: clampMoney(rsvp.cashPaidAmount) }
      : {}),
    paidStatus: rsvp.paidStatus,
    paidMethod: String(rsvp.paidMethod || 'pending').slice(0, 40),
  };
}

export function rsvpLedgerChanged(before: SessionRsvp, after: SessionRsvp): boolean {
  const a = buildRsvpLedgerUpdate(before);
  const b = buildRsvpLedgerUpdate(after);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (a[key] !== b[key]) return true;
  }
  return clampMoney(getRsvpCashPaid(before)) !== clampMoney(getRsvpCashPaid(after));
}

/**
 * False only for rows that provably carry no money and cannot gain any share (out / zero
 * penalty late-out with an all-zero, unpaid ledger); they need no ledger transaction.
 */
export function rowNeedsLedgerWork(row: SessionRsvp): boolean {
  const ledger = getRsvpWalletLedger(row);
  if (
    row.feeShare > 0 ||
    ledger.grossFeeShare > 0 ||
    ledger.walletCreditApplied > 0 ||
    ledger.walletPassApplied ||
    ledger.walletWaiverApplied ||
    getRsvpCashPaid(row) > 0 ||
    row.paidStatus !== 'unpaid'
  ) {
    return true;
  }
  return row.status === 'going' || (row.status === 'late_out' && row.penaltyPercentApplied > 0);
}

export interface PairComputation {
  rsvp: SessionRsvp;
  wallet: PlayerBenefitWallet;
  rsvpChanged: boolean;
  walletChanged: boolean;
}

/**
 * One RSVP + wallet pair, computed on the documents as the SERVER holds them.
 * `mutate` lets the caller edit the server row first (e.g. the attendance change).
 */
export function computeRsvpWalletPair(input: {
  serverRsvp: SessionRsvp;
  serverWallet: PlayerBenefitWallet;
  mutate?: (rsvp: SessionRsvp) => SessionRsvp;
  /** When omitted the row's own recorded gross share is kept (wallet top-up path). */
  grossFeeShare?: number;
  penaltyPercentApplied?: number;
  finalizeSplit: boolean;
  clubOwnerPlayerId?: string;
  excludeOwnerFromBilling?: boolean;
  /** What the organiser chose to spend on a bill that is already out (see applyWalletToSingleRsvp). */
  use?: WalletBenefitChoice;
}): PairComputation {
  const baseRsvp = input.mutate ? input.mutate(input.serverRsvp) : input.serverRsvp;
  const wallet = normalizeWallet(input.serverWallet);
  const { updatedRsvp, updatedWallet } = applyWalletToSingleRsvp({
    rsvp: baseRsvp,
    grossFeeShare:
      input.grossFeeShare !== undefined
        ? input.grossFeeShare
        : getRsvpWalletLedger(baseRsvp).grossFeeShare,
    penaltyPercentApplied:
      input.penaltyPercentApplied !== undefined
        ? input.penaltyPercentApplied
        : baseRsvp.penaltyPercentApplied,
    wallet,
    finalizeSplit: input.finalizeSplit,
    clubOwnerPlayerId: input.clubOwnerPlayerId,
    excludeOwnerFromBilling: input.excludeOwnerFromBilling,
    use: input.use,
  });
  const nextWallet = normalizeWallet(updatedWallet);
  return {
    rsvp: updatedRsvp,
    wallet: nextWallet,
    rsvpChanged: rsvpLedgerChanged(input.serverRsvp, updatedRsvp),
    walletChanged: !walletsEqual(wallet, nextWallet),
  };
}

/**
 * Gives back everything this RSVP consumed from the wallet (credit and a pass; a VIP waiver
 * cost nothing), however the row was later settled. Used before the RSVP disappears (session
 * delete) or is waived by the organiser, so credit is never destroyed along with the row.
 */
export function computeFullWalletRefund(input: {
  serverRsvp: SessionRsvp;
  serverWallet: PlayerBenefitWallet;
}): PairComputation {
  const ledger = getRsvpWalletLedger(input.serverRsvp);
  const wallet = normalizeWallet(input.serverWallet);
  const nextWallet = normalizeWallet({
    creditBalance: clampMoney(wallet.creditBalance + ledger.walletCreditApplied),
    freeSessionPasses: wallet.freeSessionPasses + (ledger.walletPassApplied ? 1 : 0),
    waiveAllFees: wallet.waiveAllFees,
  });
  const rsvp: SessionRsvp = {
    ...input.serverRsvp,
    walletCreditApplied: 0,
    walletPassApplied: false,
    walletWaiverApplied: false,
  };
  return {
    rsvp,
    wallet: nextWallet,
    rsvpChanged: rsvpLedgerChanged(input.serverRsvp, rsvp),
    walletChanged: !walletsEqual(wallet, nextWallet),
  };
}

/**
 * The organiser waives a row's fee: anything the wallet already paid goes back first, then
 * the row owes nothing and is marked paid as 'Fee Waived'.
 */
export function computeManualWaiver(input: {
  serverRsvp: SessionRsvp;
  serverWallet: PlayerBenefitWallet;
  paidMethod?: string;
}): PairComputation {
  const refund = computeFullWalletRefund(input);
  const rsvp: SessionRsvp = {
    ...refund.rsvp,
    feeShare: 0,
    ...(typeof input.serverRsvp.cashPaidAmount === 'number' ? { cashPaidAmount: 0 } : {}),
    paidStatus: 'paid',
    paidMethod: (input.paidMethod || 'Fee Waived').slice(0, 40),
  };
  return {
    rsvp,
    wallet: refund.wallet,
    rsvpChanged: rsvpLedgerChanged(input.serverRsvp, rsvp),
    walletChanged: refund.walletChanged,
  };
}

/**
 * Records a confirmed partial OR full cash/transfer payment on the server RSVP row.
 * Accumulates onto `cashPaidAmount`, reduces remaining `feeShare`, and transitions to `'paid'`
 * once remaining balance reaches 0 (storing total cash collected in both `feeShare` and `cashPaidAmount`).
 */
export function computePartialOrFullCashPayment(input: {
  serverRsvp: SessionRsvp;
  serverWallet: PlayerBenefitWallet;
  /** Optional partial amount paid now. Omit to confirm the full remaining balance. */
  amountPaid?: number;
  paidMethod?: string;
}): PairComputation {
  const r = input.serverRsvp;
  const wallet = normalizeWallet(input.serverWallet);
  const ledger = getRsvpWalletLedger(r);

  if (r.paidStatus === 'paid') {
    return {
      rsvp: r,
      wallet,
      rsvpChanged: false,
      walletChanged: false,
    };
  }

  const prevCashPaid = getRsvpCashPaid(r);
  const remaining = clampMoney(r.feeShare);
  if (remaining <= 0) {
    const cleanMethod = (input.paidMethod || '').trim().slice(0, 40);
    const settledRsvp: SessionRsvp = {
      ...r,
      feeShare: prevCashPaid,
      ...(typeof r.cashPaidAmount === 'number' || prevCashPaid > 0
        ? { cashPaidAmount: prevCashPaid }
        : {}),
      paidStatus: 'paid',
      paidMethod: cleanMethod || (r.paidMethod && r.paidMethod !== 'pending' ? r.paidMethod : 'Received'),
    };
    return {
      rsvp: settledRsvp,
      wallet,
      rsvpChanged: rsvpLedgerChanged(r, settledRsvp),
      walletChanged: false,
    };
  }

  const requestedPay =
    input.amountPaid !== undefined
      ? clampMoney(input.amountPaid)
      : remaining;
  const payNow = Math.min(remaining, Math.max(0, requestedPay));
  if (payNow <= 0.004) {
    return {
      rsvp: r,
      wallet,
      rsvpChanged: false,
      walletChanged: false,
    };
  }

  const nextCashPaid = clampMoney(prevCashPaid + payNow);
  const nextRemaining = clampMoney(remaining - payNow);
  const settled = nextRemaining <= 0.004;
  const baseGross =
    ledger.grossFeeShare > 0
      ? ledger.grossFeeShare
      : clampMoney(prevCashPaid + remaining + ledger.walletCreditApplied);

  const methodArg = (input.paidMethod || '').trim();
  const isPlayerReportedLabel =
    !methodArg ||
    methodArg === 'Submitted' ||
    methodArg === 'Reported Paid' ||
    /^Partial\s*\(/i.test(methodArg);
  const nextMethod = settled
    ? (methodArg && !/^Partial\s*\(/i.test(methodArg)
        ? methodArg
        : r.paidStatus === 'pending_approval' &&
          r.paidMethod &&
          !['pending', 'Rejected', 'Submitted', 'Reported Paid'].includes(r.paidMethod) &&
          !/^Partial\s*\(/i.test(r.paidMethod)
        ? r.paidMethod
        : 'Received')
    : !isPlayerReportedLabel
    ? methodArg
    : 'Partial Paid';

  const nextRsvp: SessionRsvp = {
    ...r,
    grossFeeShare: baseGross,
    feeShare: settled ? nextCashPaid : nextRemaining,
    ...(typeof r.cashPaidAmount === 'number' || !settled || prevCashPaid > 0
      ? { cashPaidAmount: nextCashPaid }
      : {}),
    walletCreditApplied: ledger.walletCreditApplied,
    walletPassApplied: ledger.walletPassApplied,
    walletWaiverApplied: ledger.walletWaiverApplied,
    paidStatus: settled ? 'paid' : 'unpaid',
    paidMethod: nextMethod.slice(0, 40),
  };

  return {
    rsvp: nextRsvp,
    wallet,
    rsvpChanged: rsvpLedgerChanged(r, nextRsvp),
    walletChanged: false,
  };
}

/**
 * Lets a club owner / admin edit how much a member owes for an RSVP (remaining unpaid amount,
 * and optionally the already-confirmed cash paid amount). Updates `grossFeeShare`, `feeShare`,
 * `cashPaidAmount`, and `paidStatus` atomically while conserving any consumed club wallet benefits.
 */
export function computeEditOweAmount(input: {
  serverRsvp: SessionRsvp;
  serverWallet: PlayerBenefitWallet;
  remainingOwed: number;
  cashPaidAmount?: number;
  paidMethod?: string;
}): PairComputation {
  const r = input.serverRsvp;
  const wallet = normalizeWallet(input.serverWallet);
  const ledger = getRsvpWalletLedger(r);

  const nextRemaining = clampMoney(input.remainingOwed);
  const nextCashPaid =
    input.cashPaidAmount !== undefined
      ? clampMoney(input.cashPaidAmount)
      : getRsvpCashPaid(r);

  let nextWallet = wallet;
  let passApplied = ledger.walletPassApplied;
  let waiverApplied = ledger.walletWaiverApplied;
  const creditApplied = ledger.walletCreditApplied;
  const guestCount = getRsvpGuestCount(r);

  // If the host sets a manual charge on a VIP-waived or guestless Free-Pass row, lift the
  // non-cash coverage (returning any single-player pass back to the wallet) so math stays exact.
  if (waiverApplied && (nextRemaining > 0.004 || nextCashPaid > 0.004)) {
    waiverApplied = false;
  }
  if (passApplied && guestCount === 0 && (nextRemaining > 0.004 || nextCashPaid > 0.004)) {
    nextWallet = normalizeWallet({
      ...nextWallet,
      freeSessionPasses: nextWallet.freeSessionPasses + 1,
    });
    passApplied = false;
  }

  const targetPayable = clampMoney(nextCashPaid + creditApplied + nextRemaining);
  let nextGross: number;
  if (waiverApplied) {
    nextGross = ledger.grossFeeShare;
  } else if (passApplied && guestCount > 0) {
    // Invert splitPartyShareForPass(gross, guestCount).guestShare so recalculation stays close.
    const roughGross = clampMoney((targetPayable * (guestCount + 1)) / guestCount);
    const checkGuest = splitPartyShareForPass(roughGross, guestCount).guestShare;
    nextGross =
      Math.abs(checkGuest - targetPayable) <= 0.01
        ? roughGross
        : clampMoney(roughGross + (targetPayable - checkGuest));
  } else {
    nextGross = targetPayable;
  }

  const settled = nextRemaining <= 0.004;
  const preserveMethod =
    r.paidMethod &&
    !['pending', 'N/A', 'Rejected', 'Partial Paid', 'Adjusted'].includes(r.paidMethod) &&
    !/^Partial\s*\(/i.test(r.paidMethod)
      ? r.paidMethod
      : '';
  const customMethod = (input.paidMethod || '').trim();
  const nextPaidMethod = customMethod
    ? customMethod
    : !settled
    ? nextCashPaid > 0
      ? 'Partial Paid'
      : 'Adjusted'
    : nextCashPaid > 0
    ? preserveMethod || 'Received'
    : waiverApplied
    ? 'Fee Waived (VIP)'
    : passApplied
    ? 'Free Session Pass'
    : creditApplied > 0
    ? `Credit ($${creditApplied.toFixed(2)})`
    : 'Adjusted';

  const shouldPersistCashField =
    typeof r.cashPaidAmount === 'number' || nextCashPaid > 0.004;

  const nextRsvp: SessionRsvp = {
    ...r,
    grossFeeShare: nextGross,
    feeShare: settled ? nextCashPaid : nextRemaining,
    ...(shouldPersistCashField ? { cashPaidAmount: nextCashPaid } : {}),
    walletCreditApplied: creditApplied,
    walletPassApplied: passApplied,
    walletWaiverApplied: waiverApplied,
    paidStatus: settled ? 'paid' : 'unpaid',
    paidMethod: nextPaidMethod.slice(0, 40),
  };

  return {
    rsvp: nextRsvp,
    wallet: nextWallet,
    rsvpChanged: rsvpLedgerChanged(r, nextRsvp),
    walletChanged: !walletsEqual(wallet, nextWallet),
  };
}
