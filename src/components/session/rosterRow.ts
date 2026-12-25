import type { Club, PlayerBenefitWallet, SessionRsvp } from '../../types';
import {
  getRsvpAdjustment,
  getRsvpCashPaid,
  getRsvpGuestCount,
  getRsvpPartySize,
  getRsvpWalletLedger,
  isCoveredRsvp,
  isManualWaiverRsvp,
  parseReportedPartialAmount,
  PASS_GUEST_DUE_METHOD,
} from '../../utils/badmintonLogic';
import { describeWalletPaidMethod, type WalletCoverage } from '../../utils/walletPreview';

type Money = (amount: number) => string;

export type RowTone = 'neutral' | 'brand' | 'warning' | 'info' | 'danger';

/** What the host still has to do about a row, in the order the list shows it. */
export type RosterGroup = 'changed' | 'reported' | 'unpaid' | 'settled';

interface DescribeRowInput {
  rsvp: SessionRsvp;
  club: Club;
  wallet: PlayerBenefitWallet;
  /** The player's share while the split is still an estimate. */
  estimatedShare: number;
  /** What a pass, credit or waiver would do to that estimate. */
  coverageFor: (gross: number, guests: number) => WalletCoverage;
  isSelf: boolean;
  isCompleted: boolean;
  canManage: boolean;
  money: Money;
}

/** What each roster row says about one player: who they are, what they pay, and where that stands. */
export function describeRosterRow({
  rsvp,
  club,
  wallet,
  estimatedShare,
  coverageFor,
  isSelf,
  isCompleted,
  canManage,
  money,
}: DescribeRowInput) {
  const guests = getRsvpGuestCount(rsvp);
  const isOwner = Boolean(club.clubOwnerPlayerId) && rsvp.playerId === club.clubOwnerPlayerId;
  const notBilled = isOwner && Boolean(club.excludeOwnerFromBilling) && guests === 0;
  const share = notBilled ? 0 : isCompleted ? rsvp.feeShare : estimatedShare;
  const paidStatus = notBilled ? 'paid' : rsvp.paidStatus;
  // Players see their own money; organisers see everyone's.
  const canSeeMoney = canManage || isSelf;
  const adjustment = isCompleted ? getRsvpAdjustment(rsvp) : null;
  const cashPaid = isCompleted && !notBilled ? getRsvpCashPaid(rsvp) : 0;

  const coverage =
    !isCompleted && canSeeMoney && !notBilled && rsvp.status === 'going' ? coverageFor(share, guests) : null;
  const covered = coverage !== null && coverage.kind !== 'none' ? coverage : null;
  const shownShare = covered ? covered.youPay : share;

  const about: string[] = [];
  if (isOwner) about.push(notBilled ? 'Owner, not billed' : 'Owner');
  if (guests > 0) about.push(`+${guests} ${guests === 1 ? 'guest' : 'guests'}, ${getRsvpPartySize(rsvp)} shares`);
  if (canSeeMoney && !isCompleted) {
    if (wallet.waiveAllFees) about.push('VIP, no fees');
    else {
      if (wallet.freeSessionPasses > 0) {
        about.push(`${wallet.freeSessionPasses} free ${wallet.freeSessionPasses === 1 ? 'pass' : 'passes'}`);
      }
      if (wallet.creditBalance > 0) about.push(`${money(wallet.creditBalance)} credit`);
    }
  }

  let status: { label: string; tone: RowTone } | null = null;
  /** Said under the name on a finished session: how it was paid, or what is still open. */
  let detail: { label: string; tone: RowTone } | null = null;
  let group: RosterGroup = 'settled';
  let shownAmount = shownShare;

  if (!isCompleted) {
    if (covered) {
      status = {
        tone: 'brand',
        label:
          covered.kind === 'waiver'
            ? 'Fee waived'
            : covered.kind === 'pass'
            ? 'Pass covers it'
            : covered.kind === 'pass_guest'
            ? 'Guest share only'
            : covered.kind === 'credit_full'
            ? 'Credit covers it'
            : `After ${money(covered.creditUsed)} credit`,
      };
    }
  } else if (canSeeMoney) {
    const method = rsvp.paidMethod ?? '';
    const gross = getRsvpWalletLedger(rsvp).grossFeeShare;
    const received = cashPaid > 0 ? `${money(cashPaid)} already received` : '';

    if (adjustment?.kind) {
      const due = adjustment.kind === 'due';
      group = 'changed';
      shownAmount = adjustment.amount;
      status = due ? { label: 'To collect', tone: 'warning' } : { label: 'To refund', tone: 'danger' };
      detail = {
        label: `Paid ${money(adjustment.collected)}, share is now ${money(adjustment.expectedCash)}`,
        tone: 'neutral',
      };
    } else if (notBilled) {
      status = { label: 'Not billed', tone: 'neutral' };
    } else if (paidStatus === 'paid') {
      if (isManualWaiverRsvp(rsvp)) {
        status = { label: 'Waived', tone: 'neutral' };
        shownAmount = gross;
      } else if (isCoveredRsvp(rsvp) && !isOwner) {
        status = { label: 'Covered', tone: 'brand' };
        // What was covered: a column of zeros would hide what each share was
        shownAmount = gross;
        detail = { label: describeWalletPaidMethod(method, money), tone: 'neutral' };
      } else {
        status = { label: 'Paid', tone: 'brand' };
      }
    } else if (paidStatus === 'pending_approval') {
      group = 'reported';
      status = { label: 'Reported', tone: 'info' };
      const partial = parseReportedPartialAmount(method);
      const label = [partial !== null ? `Says they sent ${money(partial)}` : '', received].filter(Boolean).join(', ');
      if (label) detail = { label, tone: 'neutral' };
    } else if (share <= 0) {
      status = { label: 'No charge', tone: 'neutral' };
    } else {
      group = 'unpaid';
      status =
        method === 'Rejected'
          ? { label: 'Not received', tone: 'danger' }
          : { label: cashPaid > 0 ? 'Part paid' : 'Unpaid', tone: 'warning' };
      const why =
        received ||
        (method === PASS_GUEST_DUE_METHOD
          ? 'A pass covered the player; the guest share is due'
          : method.startsWith('Credit -')
          ? describeWalletPaidMethod(method, money)
          : '');
      if (why) detail = { label: why, tone: 'neutral' };
    }
  }

  return {
    rsvp,
    guests,
    isSelf,
    isOwner,
    shareLabel: money(shownAmount),
    /** Which part of a finished session's list it belongs to, for whoever collects. */
    group,
    paidStatus,
    adjustment,
    about: about.join(', '),
    status,
    detail,
    outcome:
      rsvp.attendanceOutcome === 'no_show'
        ? `No-show, ${isCompleted && rsvp.penaltyPercentApplied > 0 ? rsvp.penaltyPercentApplied : club.noShowFeePercent}%`
        : rsvp.status === 'late_out'
        ? `Late out, ${rsvp.penaltyPercentApplied}%`
        : null,
  };
}

export type RosterRowView = ReturnType<typeof describeRosterRow>;
