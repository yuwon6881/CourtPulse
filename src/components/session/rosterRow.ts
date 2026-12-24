import type { Club, PlayerBenefitWallet, SessionRsvp } from '../../types';
import {
  getRsvpAdjustment,
  getRsvpCashPaid,
  getRsvpGuestCount,
  getRsvpPartySize,
  isCoveredRsvp,
  parseReportedPartialAmount,
  PASS_GUEST_DUE_METHOD,
} from '../../utils/badmintonLogic';
import { describeWalletPaidMethod, type WalletCoverage } from '../../utils/walletPreview';

type Money = (amount: number) => string;

export type RowTone = 'neutral' | 'brand' | 'warning' | 'info' | 'danger';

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
  let detail: { label: string; tone: RowTone } | null = null;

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
    const shareChanged =
      adjustment?.kind === 'due'
        ? `Share changed: ${money(adjustment.amount)} more to collect`
        : adjustment?.kind === 'refund'
        ? `Share changed: ${money(adjustment.amount)} to refund`
        : null;
    if (shareChanged) detail = { label: shareChanged, tone: adjustment?.kind === 'due' ? 'warning' : 'danger' };

    if (paidStatus === 'paid') {
      const byBenefit = notBilled || isCoveredRsvp(rsvp);
      const method = rsvp.paidMethod ?? '';
      status = { label: byBenefit ? 'Covered' : 'Received', tone: 'brand' };
      if (!detail && !notBilled && /^(Fee Waived|Free Session|Credit)/.test(method)) {
        detail = { label: describeWalletPaidMethod(method, money), tone: 'neutral' };
      }
    } else if (paidStatus === 'pending_approval') {
      const partial = parseReportedPartialAmount(rsvp.paidMethod);
      status = { label: partial !== null ? `Says ${money(partial)} sent` : 'Says it is sent', tone: 'info' };
      if (!detail && cashPaid > 0) detail = { label: `${money(cashPaid)} already received`, tone: 'neutral' };
    } else if (rsvp.paidMethod === 'Rejected') {
      status = { label: 'Not received', tone: 'danger' };
      if (!detail && cashPaid > 0) detail = { label: `${money(cashPaid)} already received`, tone: 'neutral' };
    } else {
      status = { label: cashPaid > 0 ? 'Part paid' : 'Unpaid', tone: 'warning' };
      if (!detail) {
        if (cashPaid > 0) detail = { label: `${money(cashPaid)} already received`, tone: 'neutral' };
        else if (rsvp.paidMethod === PASS_GUEST_DUE_METHOD) {
          detail = { label: 'A pass covered the player; the guest share is due', tone: 'neutral' };
        } else if (rsvp.paidMethod?.startsWith('Credit -')) {
          detail = { label: describeWalletPaidMethod(rsvp.paidMethod, money), tone: 'neutral' };
        }
      }
    }
  }

  return {
    rsvp,
    guests,
    isSelf,
    isOwner,
    shareLabel: money(shownShare),
    paidStatus,
    adjustment,
    about: about.join(', '),
    status,
    detail,
    outcome:
      rsvp.attendanceOutcome === 'no_show'
        ? `No-show, ${club.noShowFeePercent}%`
        : rsvp.status === 'late_out'
        ? `Late out, ${rsvp.penaltyPercentApplied}%`
        : null,
  };
}

export type RosterRowView = ReturnType<typeof describeRosterRow>;
