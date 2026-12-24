import { useMemo } from 'react';
import type { Club, OutstandingDebtItem, Player, PlayerBenefitWallet, Session, SessionRsvp } from '../../types';
import { getPlayerClubWallet, getRsvpCashPaid } from '../../utils/badmintonLogic';

interface PerClubPlayerStats {
  received: number;
  pending: number;
  unpaid: number;
  paidCount: number;
  pendingCount: number;
  unpaidCount: number;
  attendedCount: number;
  debts: OutstandingDebtItem[];
  settledBills: OutstandingDebtItem[];
}

/** One member's money and benefits in the club being managed. */
export interface ClubMemberSummary {
  player: Player;
  isClubOwner: boolean;
  clubWallet: PlayerBenefitWallet;
  hasClubPerks: boolean;
  totalReceived: number;
  totalPending: number;
  totalUnpaid: number;
  paidSessionsCount: number;
  pendingCount: number;
  unpaidCount: number;
  sessionsAttendedCount: number;
  debts: OutstandingDebtItem[];
  settledBills: OutstandingDebtItem[];
}

interface UseClubLedgerInput {
  /** Only ever a club the signed-in person owns: nobody sees balances of a club that is not theirs. */
  club: Club | null;
  members: Player[];
  sessions: Session[];
  rsvps: SessionRsvp[];
  walletsMap?: Record<string, PlayerBenefitWallet>;
}

export function useClubLedger({ club, members, sessions, rsvps, walletsMap }: UseClubLedgerInput) {
  // Single-pass O(S + R) financial calculation strictly for the one club this person owns
  // Admin never computes or aggregates financial balances for clubs they don't own!
  const ledger = useMemo(() => {
    const emptyStatsMap = new Map<string, PerClubPlayerStats>();
    if (!club) {
      return {
        clubReceivedTotal: 0,
        clubPendingTotal: 0,
        clubUnpaidTotal: 0,
        clubSettledSharesCount: 0,
        statsByPlayerId: emptyStatsMap,
      };
    }

    const targetClubId = club.id;
    const clubOwnerPlayerId = club.clubOwnerPlayerId;

    // Index finalized completed sessions for this owned club in O(S)
    const finalizedSessionById = new Map<string, Session>();
    for (let i = 0; i < sessions.length; i++) {
      const s = sessions[i];
      if (
        s.clubId === targetClubId &&
        s.bookingStatus === 'completed' &&
        s.feeSplitFinalized
      ) {
        finalizedSessionById.set(s.id, s);
      }
    }

    let clubReceivedTotal = 0;
    let clubPendingTotal = 0;
    let clubUnpaidTotal = 0;
    let clubSettledSharesCount = 0;

    for (let i = 0; i < rsvps.length; i++) {
      const r = rsvps[i];
      if (r.clubId !== targetClubId) continue;
      const session = finalizedSessionById.get(r.sessionId);
      if (!session) continue;

      let pStats = emptyStatsMap.get(r.playerId);
      if (!pStats) {
        pStats = {
          received: 0,
          pending: 0,
          unpaid: 0,
          paidCount: 0,
          pendingCount: 0,
          unpaidCount: 0,
          attendedCount: 0,
          debts: [],
          settledBills: [],
        };
        emptyStatsMap.set(r.playerId, pStats);
      }

      if (r.status === 'going' && r.attendanceOutcome === 'present') {
        pStats.attendedCount += 1;
      }

      const confirmedCash = getRsvpCashPaid(r);
      const hadChargeableShare =
        r.feeShare > 0 ||
        confirmedCash > 0 ||
        (r.grossFeeShare ?? 0) > 0 ||
        (r.walletCreditApplied ?? 0) > 0 ||
        Boolean(r.walletPassApplied) ||
        Boolean(r.walletWaiverApplied);
      if (!hadChargeableShare) continue;

      const isOwnerSelf = Boolean(
        clubOwnerPlayerId && r.playerId === clubOwnerPlayerId
      );

      if (isOwnerSelf) {
        pStats.received += r.feeShare;
        pStats.paidCount += 1;
        clubReceivedTotal += r.feeShare;
        clubSettledSharesCount += 1;
      } else if (r.paidStatus === 'paid') {
        pStats.received += confirmedCash;
        pStats.paidCount += 1;
        pStats.settledBills.push({ rsvp: r, session });
        clubReceivedTotal += confirmedCash;
        clubSettledSharesCount += 1;
      } else if (r.paidStatus === 'pending_approval') {
        if (confirmedCash > 0) {
          pStats.received += confirmedCash;
          clubReceivedTotal += confirmedCash;
        }
        pStats.pending += r.feeShare;
        pStats.pendingCount += 1;
        pStats.debts.push({ rsvp: r, session });
        clubPendingTotal += r.feeShare;
      } else if (r.paidStatus === 'unpaid') {
        if (confirmedCash > 0) {
          pStats.received += confirmedCash;
          clubReceivedTotal += confirmedCash;
        }
        pStats.unpaid += r.feeShare;
        pStats.unpaidCount += 1;
        pStats.debts.push({ rsvp: r, session });
        clubUnpaidTotal += r.feeShare;
      }
    }

    // Sort each player's debts and settled bills newest session first
    emptyStatsMap.forEach((stat) => {
      if (stat.debts.length > 1) {
        stat.debts.sort((a, b) =>
          b.session.sessionDate.localeCompare(a.session.sessionDate)
        );
      }
      if (stat.settledBills.length > 1) {
        stat.settledBills.sort((a, b) =>
          b.session.sessionDate.localeCompare(a.session.sessionDate)
        );
      }
    });

    return {
      clubReceivedTotal,
      clubPendingTotal,
      clubUnpaidTotal,
      clubSettledSharesCount,
      statsByPlayerId: emptyStatsMap,
    };
  }, [club, sessions, rsvps]);

  const summaries = useMemo(() => {
    if (!club) return [];
    const clubId = club.id;
    return members.map((player) => {
      const cStats = ledger.statsByPlayerId.get(player.id);
      const clubWallet = getPlayerClubWallet(player, clubId, walletsMap);
      const hasClubPerks =
        Boolean(clubWallet.waiveAllFees) ||
        clubWallet.freeSessionPasses > 0 ||
        clubWallet.creditBalance > 0;

      return {
        player,
        isClubOwner: club.clubOwnerPlayerId === player.id,
        clubWallet,
        hasClubPerks,
        totalReceived: cStats ? cStats.received : 0,
        totalPending: cStats ? cStats.pending : 0,
        totalUnpaid: cStats ? cStats.unpaid : 0,
        paidSessionsCount: cStats ? cStats.paidCount : 0,
        pendingCount: cStats ? cStats.pendingCount : 0,
        unpaidCount: cStats ? cStats.unpaidCount : 0,
        sessionsAttendedCount: cStats ? cStats.attendedCount : 0,
        debts: cStats ? cStats.debts : [],
        settledBills: cStats ? cStats.settledBills : [],
      };
    });
  }, [club, members, ledger, walletsMap]);

  const summaryByPlayerId = useMemo(() => new Map(summaries.map((s) => [s.player.id, s])), [summaries]);

  const counts = useMemo(() => {
    let owingOrPending = 0;
    let owingOnly = 0;
    let pendingOnly = 0;
    let perks = 0;
    for (const s of summaries) {
      if (s.totalUnpaid > 0 || s.totalPending > 0) owingOrPending += 1;
      if (s.totalUnpaid > 0) owingOnly += 1;
      if (s.totalPending > 0) pendingOnly += 1;
      if (s.hasClubPerks) perks += 1;
    }
    return { owingOrPending, owingOnly, pendingOnly, perks };
  }, [summaries]);

  return { ledger, summaries, summaryByPlayerId, counts };
}
