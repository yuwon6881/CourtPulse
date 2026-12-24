import React, { useEffect, useMemo, useState } from 'react';
import { Briefcase } from 'lucide-react';
import { motion } from 'motion/react';
import {
  BadmintonMatch,
  Club,
  Player,
  PlayerBenefitWallet,
  RankedPlayer,
  RsvpStatus,
  Session,
  SessionRsvp,
} from '../types';
import {
  evaluateTapOutWindow,
  formatMatchSideLabel,
  getMatchSidePlayers,
  getPlayerClubWallet,
  getPlayerJoinedClubIds,
  getPlayerSideInMatch,
  getRsvpCashPaid,
  getRsvpGuestCount,
  getRsvpWalletLedger,
  isPlayerInMatch,
  isSessionCompletedOrPast,
  isCoveredRsvp,
  formatClubCurrency,
  formatMixedMoney,
  getClubCurrencySymbol,
  sortMatchesNewestFirst,
  TapRsvpResult,
} from '../utils/badmintonLogic';
import { resolveClubTimeZone } from '../utils/clubTime';
import { isClubMatchHistoryAndStandingsEnabled } from '../utils/sessionFlowHelpers';
import type { WalletUpdate } from '../utils/walletLedger';
import { EditProfileCard } from './profile/EditProfileCard';
import { FeeHistory } from './profile/FeeHistory';
import { HeadToHeadCard } from './profile/HeadToHeadCard';
import { OpponentRows, type PersonRecord } from './profile/OpponentRows';
import { LeaveSessionDialog, PaidAllDialog, WaiverDialog } from './profile/ProfileDialogs';
import { plural, signed } from './profile/profileFormat';
import { ProfileHero } from './profile/ProfileHero';
import {
  ProfileMatches,
  type MatchFormatFilter,
  type MatchOutcomeFilter,
} from './profile/ProfileMatches';
import { RecentMatches, RecentSessions } from './profile/ProfileOverview';
import { Stat, StatGrid } from './profile/StatGrid';
import { UpcomingSessions, type PendingLeave } from './profile/UpcomingSessions';
import { WalletBalance } from './profile/WalletBalance';
import { WalletPerks } from './profile/WalletPerks';
import { Button } from './ui/Button';
import { SegmentedControl } from './ui/FormControls';
import { EASE_OUT } from './ui/motion';
import { PageHeader } from './ui/PageHeader';

interface PlayerProfileAndHistoryViewProps {
  activePlayer: Player;
  inspectedPlayerId?: string | null;
  onSelectInspectedPlayer?: (playerId: string) => void;
  rankedPlayers: RankedPlayer[];
  allPlayers: Player[];
  clubs: Club[];
  activeClub: Club;
  sessions: Session[];
  rsvps: SessionRsvp[];
  matches: BadmintonMatch[];
  walletsMap?: Record<string, PlayerBenefitWallet>;
  canManageClub: boolean;
  /** Owner OR admin of that club (what firestore.rules allow for wallets). */
  canManageClubById?: (clubId?: string | null) => boolean;
  onUpdateOwnProfile: (updates: {
    name: string;
  }) => Promise<void>;
  onTapRsvp: (
    sessionId: string,
    player: Player,
    status: RsvpStatus,
    penaltyPercent?: number,
    guestCount?: number,
    expectedPolicy?: { status: RsvpStatus; penaltyPercent: number }
  ) => Promise<TapRsvpResult>;
  onNotifyPaymentSentForRsvp: (rsvpId: string, method?: string) => Promise<boolean>;
  onNotifyPaymentSentAllForPlayer: (
    playerId: string,
    method?: string,
    clubId?: string
  ) => Promise<boolean>;
  onUpdatePlayerWallet?: (
    playerId: string,
    updates: WalletUpdate,
    clubId?: string
  ) => void;
  onOpenGearLocker?: (playerId: string) => void;
  onOpenSessionDetail?: (sessionId: string, openPayInfo?: boolean) => void;
  /** Shown as a back arrow when this profile was opened from somewhere else. */
  onBack?: () => void;
}

type ProfileSectionTab = 'overview' | 'matches' | 'wallet' | 'settings';

interface PartnerRecord {
  partnerId: string;
  partnerName: string;
  partnerTag: string;
  partnerTier: string;
  gamesTogether: number;
  wins: number;
  losses: number;
  winRate: number;
  netPointDiff: number;
}

interface RivalRecord {
  opponentId: string;
  opponentName: string;
  opponentTag: string;
  opponentTier: string;
  gamesAgainst: number;
  winsAgainst: number;
  lossesAgainst: number;
  singlesWinsAgainst: number;
  singlesLossesAgainst: number;
  doublesWinsAgainst: number;
  doublesLossesAgainst: number;
  winRateAgainst: number;
  netPointDiff: number;
}

export const PlayerProfileAndHistoryView: React.FC<
  PlayerProfileAndHistoryViewProps
> = ({
  activePlayer,
  inspectedPlayerId,
  onSelectInspectedPlayer,
  rankedPlayers,
  allPlayers,
  clubs,
  activeClub,
  sessions,
  rsvps,
  matches,
  walletsMap,
  canManageClub,
  canManageClubById,
  onUpdateOwnProfile,
  onTapRsvp,
  onNotifyPaymentSentForRsvp,
  onNotifyPaymentSentAllForPlayer,
  onUpdatePlayerWallet,
  onOpenGearLocker,
  onOpenSessionDetail,
  onBack,
}) => {
  const targetId = inspectedPlayerId || activePlayer.id;

  const targetRankedPlayer = useMemo<RankedPlayer>(() => {
    const found = rankedPlayers.find((p) => p.id === targetId);
    if (found) return found;
    const raw =
      allPlayers.find((p) => p.id === targetId) || activePlayer;
    return {
      ...raw,
      rank: rankedPlayers.length + 1,
      winRate:
        raw.gamesPlayed > 0
          ? Math.round((raw.wins / raw.gamesPlayed) * 100)
          : 0,
      pointDiff: raw.pointsScored - raw.pointsConceded,
      avgPointDiff:
        raw.gamesPlayed > 0
          ? (raw.pointsScored - raw.pointsConceded) / raw.gamesPlayed
          : 0,
      pointsShare:
        raw.pointsScored + raw.pointsConceded > 0
          ? (raw.pointsScored / (raw.pointsScored + raw.pointsConceded)) * 100
          : 50,
      tier: 'B',
      tierTitle: 'Rally Tactician',
      recentForm: [],
    };
  }, [rankedPlayers, allPlayers, targetId, activePlayer]);

  const isSelf = targetRankedPlayer.id === activePlayer.id;
  const matchHistoryEnabled = isClubMatchHistoryAndStandingsEnabled(activeClub);

  const [sectionTab, setSectionTab] = useState<ProfileSectionTab>('overview');
  const [matchFormatFilter, setMatchFormatFilter] = useState<MatchFormatFilter>('all');
  const [matchOutcomeFilter, setMatchOutcomeFilter] = useState<MatchOutcomeFilter>('all');
  const [matchSearchQuery, setMatchSearchQuery] = useState('');

  const preferredPaymentMethod = 'Reported Paid';
  const [selectedWalletClubId, setSelectedWalletClubId] = useState<string>(
    activeClub.id
  );

  useEffect(() => {
    setSelectedWalletClubId(activeClub.id);
  }, [activeClub.id]);

  // Inline Profile & Preferences Editor State (for signed-in user)
  const [editName, setEditName] = useState(activePlayer.name);
  const [profileNameError, setProfileNameError] = useState<string | undefined>(
    undefined
  );
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [savedProfileToast, setSavedProfileToast] = useState(false);

  useEffect(() => {
    setEditName(activePlayer.name);
    setProfileNameError(undefined);
  }, [activePlayer.id]);

  // Confirmation modal states
  const [pendingTapOutSession, setPendingTapOutSession] = useState<PendingLeave | null>(null);
  // Ticks every 30s so "upcoming", the join window and the cancellation terms are never stale
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const [rsvpActionError, setRsvpActionError] = useState<string | null>(null);
  const [isSubmittingRsvp, setIsSubmittingRsvp] = useState(false);
  const [confirmMarkAllPaidOpen, setConfirmMarkAllPaidOpen] = useState(false);
  const [confirmToggleWaiverOpen, setConfirmToggleWaiverOpen] = useState(false);

  const handleSaveOwnProfileInline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) {
      setProfileNameError('Please enter your display name.');
      return;
    }
    setProfileNameError(undefined);
    setIsSavingProfile(true);
    try {
      await onUpdateOwnProfile({
        name: editName.trim(),
      });
      setSavedProfileToast(true);
      setTimeout(() => setSavedProfileToast(false), 2400);
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Map sessions and clubs by ID for fast lookup
  const sessionMap = useMemo(() => {
    const map = new Map<string, Session>();
    sessions.forEach((s) => map.set(s.id, s));
    return map;
  }, [sessions]);

  const clubMap = useMemo(() => {
    const map = new Map<string, Club>();
    clubs.forEach((c) => map.set(c.id, c));
    return map;
  }, [clubs]);

  const playerLookup = useMemo(() => {
    const map = new Map<string, RankedPlayer>();
    rankedPlayers.forEach((p) => map.set(p.id, p));
    return map;
  }, [rankedPlayers]);

  // All matches involving the inspected player (sorted newest first)
  const playerMatches = useMemo(() => {
    return sortMatchesNewestFirst(
      matches.filter((m) => isPlayerInMatch(m, targetRankedPlayer.id)),
      sessions
    );
  }, [matches, targetRankedPlayer.id, sessions]);

  // Current streak and recent form (last 5 games)
  const formSummary = useMemo(() => {
    const outcomes = playerMatches.map((m): 'W' | 'L' => {
      const side = getPlayerSideInMatch(m, targetRankedPlayer.id);
      const inA = side === 'A';
      const won =
        (inA && m.winnerSide === 'A') || (!inA && m.winnerSide === 'B');
      return won ? 'W' : 'L';
    });

    let streakCount = 0;
    const firstOutcome = outcomes[0];
    if (firstOutcome) {
      for (const o of outcomes) {
        if (o === firstOutcome) streakCount += 1;
        else break;
      }
    }

    const streakLine =
      streakCount === 0
        ? 'No matches yet'
        : streakCount === 1
        ? firstOutcome === 'W'
          ? 'Won the last match'
          : 'Lost the last match'
        : firstOutcome === 'W'
        ? `Won the last ${streakCount}`
        : `Lost the last ${streakCount}`;

    return {
      // Oldest first, so the latest result reads last
      recentFive: outcomes.slice(0, 5).reverse(),
      streakLine,
    };
  }, [playerMatches, targetRankedPlayer.id]);

  // Compute Singles vs. Doubles format-specific performance stats
  const formatBreakdown = useMemo(() => {
    const singlesWins = targetRankedPlayer.singlesWins || 0;
    const singlesLosses = targetRankedPlayer.singlesLosses || 0;
    const singlesGames = singlesWins + singlesLosses;
    const singlesWinRate =
      singlesGames > 0 ? Math.round((singlesWins / singlesGames) * 100) : 0;

    const doublesWins = targetRankedPlayer.doublesWins || 0;
    const doublesLosses = targetRankedPlayer.doublesLosses || 0;
    const doublesGames = doublesWins + doublesLosses;
    const doublesWinRate =
      doublesGames > 0 ? Math.round((doublesWins / doublesGames) * 100) : 0;

    let singlesPtsFor = targetRankedPlayer.singlesPointsScored ?? 0;
    let singlesPtsAgainst = targetRankedPlayer.singlesPointsConceded ?? 0;
    let doublesPtsFor = targetRankedPlayer.doublesPointsScored ?? 0;
    let doublesPtsAgainst = targetRankedPlayer.doublesPointsConceded ?? 0;

    if (
      singlesPtsFor + singlesPtsAgainst + doublesPtsFor + doublesPtsAgainst ===
        0 &&
      playerMatches.length > 0
    ) {
      playerMatches.forEach((m) => {
        const inA = getPlayerSideInMatch(m, targetRankedPlayer.id) === 'A';
        const myScore = inA ? m.scoreTeamA : m.scoreTeamB;
        const oppScore = inA ? m.scoreTeamB : m.scoreTeamA;
        if (m.matchFormat === 'doubles') {
          doublesPtsFor += myScore;
          doublesPtsAgainst += oppScore;
        } else {
          singlesPtsFor += myScore;
          singlesPtsAgainst += oppScore;
        }
      });
    }

    return {
      singlesGames,
      singlesWins,
      singlesLosses,
      singlesWinRate,
      singlesDiff: singlesPtsFor - singlesPtsAgainst,
      doublesGames,
      doublesWins,
      doublesLosses,
      doublesWinRate,
      doublesDiff: doublesPtsFor - doublesPtsAgainst,
    };
  }, [targetRankedPlayer, playerMatches]);

  // Compute Doubles Partner Chemistry & Head-to-Head Rivalries (accounting for both Singles & Doubles)
  const { partnerRecords, rivalRecords, headToHeadVsActive } = useMemo(() => {
    const partners = new Map<string, PartnerRecord>();
    const rivals = new Map<string, RivalRecord>();

    let togetherWins = 0;
    let togetherLosses = 0;
    let vsWins = 0;
    let vsLosses = 0;
    let singlesVsWins = 0;
    let singlesVsLosses = 0;
    let doublesVsWins = 0;
    let doublesVsLosses = 0;

    playerMatches.forEach((m) => {
      const mySide = getPlayerSideInMatch(m, targetRankedPlayer.id);
      if (!mySide) return;
      const inA = mySide === 'A';
      const oppSide: 'A' | 'B' = inA ? 'B' : 'A';
      const won =
        (inA && m.winnerSide === 'A') || (!inA && m.winnerSide === 'B');
      const myScore = inA ? m.scoreTeamA : m.scoreTeamB;
      const oppScore = inA ? m.scoreTeamB : m.scoreTeamA;
      const diff = myScore - oppScore;
      const isDoubles = m.matchFormat === 'doubles';

      // Partner tracking strictly for doubles matches using validated side players
      if (isDoubles) {
        const mySidePlayers = getMatchSidePlayers(m, mySide);
        const partner = mySidePlayers.find(
          (p) => p.id !== targetRankedPlayer.id
        );

        if (partner) {
          const pInfo = playerLookup.get(partner.id);
          const existing = partners.get(partner.id) || {
            partnerId: partner.id,
            partnerName: pInfo?.name || partner.name,
            partnerTag: pInfo?.playerTag || '',
            partnerTier: pInfo?.tier || 'B',
            gamesTogether: 0,
            wins: 0,
            losses: 0,
            winRate: 0,
            netPointDiff: 0,
          };
          existing.gamesTogether += 1;
          if (won) existing.wins += 1;
          else existing.losses += 1;
          existing.netPointDiff += diff;
          existing.winRate = Math.round(
            (existing.wins / existing.gamesTogether) * 100
          );
          partners.set(partner.id, existing);

          if (!isSelf && partner.id === activePlayer.id) {
            if (won) togetherWins += 1;
            else togetherLosses += 1;
          }
        }
      }

      // Opponent tracking for both singles (1 opponent) and doubles (2 opponents), never 'NONE'
      const opponents = getMatchSidePlayers(m, oppSide);

      opponents.forEach((opp) => {
        const oInfo = playerLookup.get(opp.id);
        const existing = rivals.get(opp.id) || {
          opponentId: opp.id,
          opponentName: oInfo?.name || opp.name,
          opponentTag: oInfo?.playerTag || '',
          opponentTier: oInfo?.tier || 'B',
          gamesAgainst: 0,
          winsAgainst: 0,
          lossesAgainst: 0,
          singlesWinsAgainst: 0,
          singlesLossesAgainst: 0,
          doublesWinsAgainst: 0,
          doublesLossesAgainst: 0,
          winRateAgainst: 0,
          netPointDiff: 0,
        };
        existing.gamesAgainst += 1;
        if (won) {
          existing.winsAgainst += 1;
          if (isDoubles) existing.doublesWinsAgainst += 1;
          else existing.singlesWinsAgainst += 1;
        } else {
          existing.lossesAgainst += 1;
          if (isDoubles) existing.doublesLossesAgainst += 1;
          else existing.singlesLossesAgainst += 1;
        }
        existing.netPointDiff += diff;
        existing.winRateAgainst = Math.round(
          (existing.winsAgainst / existing.gamesAgainst) * 100
        );
        rivals.set(opp.id, existing);

        if (!isSelf && opp.id === activePlayer.id) {
          if (won) {
            vsWins += 1;
            if (isDoubles) doublesVsWins += 1;
            else singlesVsWins += 1;
          } else {
            vsLosses += 1;
            if (isDoubles) doublesVsLosses += 1;
            else singlesVsLosses += 1;
          }
        }
      });
    });

    const sortedPartners = Array.from(partners.values()).sort((a, b) => {
      if (b.gamesTogether !== a.gamesTogether)
        return b.gamesTogether - a.gamesTogether;
      return b.winRate - a.winRate;
    });

    const sortedRivals = Array.from(rivals.values()).sort((a, b) => {
      if (b.gamesAgainst !== a.gamesAgainst)
        return b.gamesAgainst - a.gamesAgainst;
      return b.winsAgainst - a.winsAgainst;
    });

    return {
      partnerRecords: sortedPartners,
      rivalRecords: sortedRivals,
      headToHeadVsActive: {
        togetherWins,
        togetherLosses,
        vsWins,
        vsLosses,
        singlesVsWins,
        singlesVsLosses,
        doublesVsWins,
        doublesVsLosses,
      },
    };
  }, [playerMatches, targetRankedPlayer.id, playerLookup, isSelf, activePlayer.id]);

  // Filtered match list for Match History tab
  const filteredPlayerMatches = useMemo(() => {
    return playerMatches.filter((m) => {
      if (matchFormatFilter !== 'all' && m.matchFormat !== matchFormatFilter) {
        return false;
      }
      const inA = getPlayerSideInMatch(m, targetRankedPlayer.id) === 'A';
      const won =
        (inA && m.winnerSide === 'A') || (!inA && m.winnerSide === 'B');
      if (matchOutcomeFilter === 'won' && !won) return false;
      if (matchOutcomeFilter === 'lost' && won) return false;

      if (matchSearchQuery.trim()) {
        const q = matchSearchQuery.trim().toLowerCase();
        const sess = sessionMap.get(m.sessionId);
        const text = [
          formatMatchSideLabel(m, 'A'),
          formatMatchSideLabel(m, 'B'),
          m.matchFormat,
          sess?.title,
          sess?.venue,
          sess?.sessionDate,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [
    playerMatches,
    matchFormatFilter,
    matchOutcomeFilter,
    matchSearchQuery,
    targetRankedPlayer.id,
    sessionMap,
  ]);

  // Session Attendance & RSVP History for this player
  const {
    upcomingSessionsWithRsvp,
    pastSessionRecords,
    attendanceStats,
    financialStats,
  } = useMemo(() => {
    const playerRsvpBySession = new Map<string, SessionRsvp>();
    rsvps
      .filter((r) => r.playerId === targetRankedPlayer.id)
      .forEach((r) => playerRsvpBySession.set(r.sessionId, r));

    const sortedSessions = [...sessions].sort((a, b) =>
      b.sessionDate.localeCompare(a.sessionDate)
    );

    const upcoming = sortedSessions
      // Sessions whose end time has passed are no longer upcoming (nothing to join or leave)
      .filter(
        (s) =>
          !isSessionCompletedOrPast(
            s,
            nowMs,
            resolveClubTimeZone(clubMap.get(s.clubId)?.timezone)
          )
      )
      .sort((a, b) => a.sessionDate.localeCompare(b.sessionDate))
      .map((s) => ({
        session: s,
        rsvp: playerRsvpBySession.get(s.id) || null,
      }));

    const pastSessions = sortedSessions.filter(
      (s) =>
        s.bookingStatus === 'completed' ||
        isSessionCompletedOrPast(
          s,
          nowMs,
          resolveClubTimeZone(clubMap.get(s.clubId)?.timezone)
        )
    );

    const pastRecords = pastSessions
      .map((s) => ({
        session: s,
        rsvp: playerRsvpBySession.get(s.id) || null,
      }))
      .filter(
        (item) =>
          item.rsvp !== null ||
          playerMatches.some((m) => m.sessionId === item.session.id)
      );

    let attendedCount = 0;
    let lateOutCount = 0;
    let noShowCount = 0;
    let totalPaidAmount = 0;
    let totalUnpaidAmount = 0;
    let totalPendingAmount = 0;
    let paidCount = 0;
    let unpaidCount = 0;
    let pendingCount = 0;
    let waivedOrPassSessionsCount = 0;

    pastRecords.forEach(({ session, rsvp }) => {
      if (!rsvp) {
        attendedCount += 1;
        return;
      }
      if (rsvp.status === 'going' && rsvp.attendanceOutcome === 'present') {
        attendedCount += 1;
      } else if (rsvp.status === 'late_out') {
        lateOutCount += 1;
      } else if (rsvp.attendanceOutcome === 'no_show') {
        noShowCount += 1;
      }

      const sessionClub = clubMap.get(session.clubId);
      const isClubOwner =
        sessionClub?.clubOwnerPlayerId === targetRankedPlayer.id;
      const isOwnerExcluded =
        isClubOwner &&
        Boolean(sessionClub?.excludeOwnerFromBilling) &&
        getRsvpGuestCount(rsvp) === 0;

      const ledger = getRsvpWalletLedger(rsvp);
      const confirmedCash = isOwnerExcluded ? 0 : getRsvpCashPaid(rsvp);
      const hadChargeableShare =
        rsvp.feeShare > 0 ||
        confirmedCash > 0 ||
        ledger.grossFeeShare > 0 ||
        ledger.walletCreditApplied > 0 ||
        ledger.walletPassApplied ||
        ledger.walletWaiverApplied;

      if (session.feeSplitFinalized && (hadChargeableShare || isOwnerExcluded)) {
        if (isOwnerExcluded || rsvp.paidStatus === 'paid') {
          paidCount += 1;
          // Ledger fields decide what was covered by a wallet benefit; no paidMethod text parsing
          if (isOwnerExcluded || isCoveredRsvp(rsvp)) {
            waivedOrPassSessionsCount += 1;
          } else {
            totalPaidAmount += confirmedCash;
            if (ledger.walletCreditApplied > 0 && rsvp.feeShare === 0) {
              waivedOrPassSessionsCount += 1;
            }
          }
        } else if (rsvp.paidStatus === 'pending_approval') {
          if (confirmedCash > 0) totalPaidAmount += confirmedCash;
          pendingCount += 1;
          totalPendingAmount += rsvp.feeShare;
        } else {
          if (confirmedCash > 0) totalPaidAmount += confirmedCash;
          unpaidCount += 1;
          totalUnpaidAmount += rsvp.feeShare;
        }
      }
    });

    const totalCommitted = attendedCount + lateOutCount + noShowCount;
    const reliabilityRate =
      totalCommitted > 0
        ? Math.round((attendedCount / totalCommitted) * 100)
        : 100;

    return {
      upcomingSessionsWithRsvp: upcoming,
      pastSessionRecords: pastRecords,
      attendanceStats: {
        attendedCount,
        lateOutCount,
        noShowCount,
        reliabilityRate,
      },
      financialStats: {
        totalPaidAmount,
        totalUnpaidAmount,
        totalPendingAmount,
        paidCount,
        unpaidCount,
        pendingCount,
        waivedOrPassSessionsCount,
      },
    };
  }, [sessions, rsvps, targetRankedPlayer.id, playerMatches, clubMap, nowMs]);

  const playerJoinedClubs = useMemo(() => {
    const joinedSet = new Set(getPlayerJoinedClubIds(targetRankedPlayer));
    if (walletsMap) {
      const prefix = `${targetRankedPlayer.id}::`;
      Object.keys(walletsMap).forEach((key) => {
        if (key.startsWith(prefix)) {
          const cid = key.slice(prefix.length);
          if (cid) joinedSet.add(cid);
        }
      });
    }
    rsvps.forEach((r) => {
      if (r.playerId === targetRankedPlayer.id) {
        const s = sessionMap.get(r.sessionId);
        if (s?.clubId) joinedSet.add(s.clubId);
      }
    });
    const list = clubs.filter(
      (c) =>
        joinedSet.has(c.id) || c.clubOwnerPlayerId === targetRankedPlayer.id
    );
    return list.length > 0 ? list : [activeClub];
  }, [targetRankedPlayer, walletsMap, rsvps, sessionMap, clubs, activeClub]);

  const joinedClubNames = useMemo(
    () => playerJoinedClubs.map((c) => c.name),
    [playerJoinedClubs]
  );

  const selectedWalletClub = useMemo(
    () =>
      playerJoinedClubs.find((c) => c.id === selectedWalletClubId) ||
      playerJoinedClubs.find((c) => c.id === activeClub.id) ||
      playerJoinedClubs[0] ||
      activeClub,
    [playerJoinedClubs, selectedWalletClubId, activeClub]
  );

  // Wallet grant/adjust follows firestore.rules: owner OR admin of that club may write wallets
  // (isOwnerOfClubById would wrongly lock out a site admin who is not the club owner)
  const canManageSelectedWalletClub = canManageClubById
    ? canManageClubById(selectedWalletClub.id)
    : canManageClub && selectedWalletClub.id === activeClub.id;

  const activeClubWallet = getPlayerClubWallet(
    targetRankedPlayer,
    selectedWalletClub.id,
    walletsMap
  );
  const creditBal = Math.max(0, Number(activeClubWallet.creditBalance || 0));
  const freePasses = Math.max(
    0,
    Math.floor(Number(activeClubWallet.freeSessionPasses || 0))
  );
  const isWaived = Boolean(activeClubWallet.waiveAllFees);
  // Amounts follow the currency of the club they belong to; totals across clubs show a symbol only
  // when every club uses the same currency.
  const walletMoney = (n: number) => formatClubCurrency(n, selectedWalletClub);
  const allClubsMoney = (n: number) => formatMixedMoney(n, playerJoinedClubs);
  const moneyForClub = (clubId: string | undefined, n: number) =>
    formatClubCurrency(n, (clubId && clubMap.get(clubId)) || selectedWalletClub);

  const selectedClubUnpaidRecords = useMemo(
    () =>
      pastSessionRecords.filter(({ session, rsvp }) => {
        if (!rsvp || session.clubId !== selectedWalletClub.id) return false;
        const sessionClub = clubMap.get(session.clubId);
        const isClubOwner =
          sessionClub?.clubOwnerPlayerId === targetRankedPlayer.id;
        const isOwnerExcluded =
          isClubOwner &&
          Boolean(sessionClub?.excludeOwnerFromBilling) &&
          getRsvpGuestCount(rsvp) === 0;
        return (
          session.feeSplitFinalized &&
          !isOwnerExcluded &&
          rsvp.paidStatus === 'unpaid' &&
          rsvp.feeShare > 0
        );
      }),
    [pastSessionRecords, selectedWalletClub.id, clubMap, targetRankedPlayer.id]
  );

  const selectedClubUnpaidAmount = useMemo(
    () =>
      selectedClubUnpaidRecords.reduce(
        (sum, item) => sum + (item.rsvp?.feeShare || 0),
        0
      ),
    [selectedClubUnpaidRecords]
  );

  // Scoped metrics, sessions, and ledger records for the selected club in Fees, Wallet & Sessions tab
  const {
    selectedClubUpcomingSessions,
    selectedClubPastSessionRecords,
    selectedClubAttendanceStats,
    selectedClubFinancialStats,
    perClubSummaryMap,
  } = useMemo(() => {
    const computeForClub = (clubId: string) => {
      const clubUpcoming = upcomingSessionsWithRsvp.filter(
        ({ session }) => session.clubId === clubId
      );
      const clubPast = pastSessionRecords.filter(
        ({ session }) => session.clubId === clubId
      );

      let attendedCount = 0;
      let lateOutCount = 0;
      let noShowCount = 0;
      let totalPaidAmount = 0;
      let totalUnpaidAmount = 0;
      let totalPendingAmount = 0;
      let paidCount = 0;
      let unpaidCount = 0;
      let pendingCount = 0;
      let waivedOrPassSessionsCount = 0;

      clubPast.forEach(({ session, rsvp }) => {
        if (!rsvp) {
          attendedCount += 1;
          return;
        }
        if (rsvp.status === 'going' && rsvp.attendanceOutcome === 'present') {
          attendedCount += 1;
        } else if (rsvp.status === 'late_out') {
          lateOutCount += 1;
        } else if (rsvp.attendanceOutcome === 'no_show') {
          noShowCount += 1;
        }

        const sessionClub = clubMap.get(session.clubId);
        const isClubOwner =
          sessionClub?.clubOwnerPlayerId === targetRankedPlayer.id;
        const isOwnerExcluded =
          isClubOwner &&
          Boolean(sessionClub?.excludeOwnerFromBilling) &&
          getRsvpGuestCount(rsvp) === 0;

        const ledger = getRsvpWalletLedger(rsvp);
        const confirmedCash = isOwnerExcluded ? 0 : getRsvpCashPaid(rsvp);
        const hadChargeableShare =
          rsvp.feeShare > 0 ||
          confirmedCash > 0 ||
          ledger.grossFeeShare > 0 ||
          ledger.walletCreditApplied > 0 ||
          ledger.walletPassApplied ||
          ledger.walletWaiverApplied;

        if (session.feeSplitFinalized && (hadChargeableShare || isOwnerExcluded)) {
          if (isOwnerExcluded || rsvp.paidStatus === 'paid') {
            paidCount += 1;
            if (isOwnerExcluded || isCoveredRsvp(rsvp)) {
              waivedOrPassSessionsCount += 1;
            } else {
              totalPaidAmount += confirmedCash;
              if (ledger.walletCreditApplied > 0 && rsvp.feeShare === 0) {
                waivedOrPassSessionsCount += 1;
              }
            }
          } else if (rsvp.paidStatus === 'pending_approval') {
            if (confirmedCash > 0) totalPaidAmount += confirmedCash;
            pendingCount += 1;
            totalPendingAmount += rsvp.feeShare;
          } else {
            if (confirmedCash > 0) totalPaidAmount += confirmedCash;
            unpaidCount += 1;
            totalUnpaidAmount += rsvp.feeShare;
          }
        }
      });

      const totalCommitted = attendedCount + lateOutCount + noShowCount;
      const reliabilityRate =
        totalCommitted > 0
          ? Math.round((attendedCount / totalCommitted) * 100)
          : 100;

      return {
        clubUpcoming,
        clubPast,
        attendanceStats: {
          attendedCount,
          lateOutCount,
          noShowCount,
          reliabilityRate,
        },
        financialStats: {
          totalPaidAmount,
          totalUnpaidAmount,
          totalPendingAmount,
          paidCount,
          unpaidCount,
          pendingCount,
          waivedOrPassSessionsCount,
        },
      };
    };

    const summaryMap = new Map<
      string,
      ReturnType<typeof computeForClub>
    >();
    playerJoinedClubs.forEach((c) => {
      summaryMap.set(c.id, computeForClub(c.id));
    });

    const current =
      summaryMap.get(selectedWalletClub.id) ||
      computeForClub(selectedWalletClub.id);

    return {
      selectedClubUpcomingSessions: current.clubUpcoming,
      selectedClubPastSessionRecords: current.clubPast,
      selectedClubAttendanceStats: current.attendanceStats,
      selectedClubFinancialStats: current.financialStats,
      perClubSummaryMap: summaryMap,
    };
  }, [
    upcomingSessionsWithRsvp,
    pastSessionRecords,
    clubMap,
    targetRankedPlayer.id,
    playerJoinedClubs,
    selectedWalletClub.id,
  ]);

  // Only the player themselves or an authorized club owner/admin can view/manage member balances & wallets
  const canViewWalletAndLedger =
    isSelf || canManageClub || canManageSelectedWalletClub;

  const activeSection: ProfileSectionTab =
    (!isSelf && sectionTab === 'settings') ||
    (!canViewWalletAndLedger && sectionTab === 'wallet') ||
    (!matchHistoryEnabled && sectionTab === 'matches')
      ? 'overview'
      : sectionTab;

  const player = targetRankedPlayer;
  const openPlayer =
    onSelectInspectedPlayer &&
    ((playerId: string) => {
      setSectionTab('overview');
      onSelectInspectedPlayer(playerId);
    });

  const perks = canViewWalletAndLedger
    ? [
        isWaived && 'Fees waived',
        freePasses > 0 && plural(freePasses, 'free session'),
        creditBal > 0 && `${walletMoney(creditBal)} credit`,
      ].filter((perk): perk is string => Boolean(perk))
    : [];

  const partnerRows: PersonRecord[] = partnerRecords.map((pr, i) => ({
    id: pr.partnerId,
    name: pr.partnerName,
    wins: pr.wins,
    losses: pr.losses,
    detail: `${plural(pr.gamesTogether, 'match', 'matches')}, ${signed(pr.netPointDiff)} points`,
    note: i === 0 && pr.winRate >= 50 ? { text: 'Best pair', tone: 'brand' } : undefined,
  }));

  const rivalRows: PersonRecord[] = rivalRecords.map((rr) => {
    const singles = rr.singlesWinsAgainst + rr.singlesLossesAgainst;
    const doubles = rr.doublesWinsAgainst + rr.doublesLossesAgainst;
    const played =
      singles > 0
        ? plural(singles, 'singles match', 'singles matches')
        : plural(doubles, 'doubles match', 'doubles matches');
    return {
      id: rr.opponentId,
      name: rr.opponentName,
      wins: rr.winsAgainst,
      losses: rr.lossesAgainst,
      detail:
        singles > 0 && doubles > 0
          ? `Singles ${rr.singlesWinsAgainst}–${rr.singlesLossesAgainst}, doubles ${rr.doublesWinsAgainst}–${rr.doublesLossesAgainst}`
          : `${played}, ${signed(rr.netPointDiff)} points`,
      note:
        rr.gamesAgainst < 2
          ? undefined
          : rr.winRateAgainst < 50
          ? { text: 'Tough rival', tone: 'warning' }
          : rr.winRateAgainst >= 65
          ? { text: 'Good matchup', tone: 'brand' }
          : undefined,
    };
  });

  const formatStat = (label: string, wins: number, losses: number, winRate: number, diff: number) => (
    <Stat
      label={label}
      value={wins + losses > 0 ? `${wins}–${losses}` : '–'}
      detail={wins + losses > 0 ? `${winRate}% won, ${signed(diff)} points` : 'Not played yet'}
    />
  );

  // Someone who has not played yet gets one line saying so, not a page of empty panels
  const hasMatches = matchHistoryEnabled && playerMatches.length > 0;

  const owed = financialStats.totalUnpaidAmount;
  const otherClubsOwed = owed - selectedClubFinancialStats.totalUnpaidAmount;

  const handleJoin = async (session: Session) => {
    if (isSubmittingRsvp) return;
    setIsSubmittingRsvp(true);
    setRsvpActionError(null);
    try {
      const result = await onTapRsvp(session.id, activePlayer, 'going', 100);
      if (!result.ok) setRsvpActionError(result.reason);
    } finally {
      setIsSubmittingRsvp(false);
    }
  };

  const handleConfirmLeave = async () => {
    if (!pendingTapOutSession || isSubmittingRsvp) return;
    setIsSubmittingRsvp(true);
    setRsvpActionError(null);
    try {
      // Send the terms this dialog showed; if the policy moved on (e.g. the free window
      // just ended) App refuses and we re-open with the current terms instead of
      // silently charging something the player did not agree to.
      const result = await onTapRsvp(
        pendingTapOutSession.session.id,
        activePlayer,
        pendingTapOutSession.status,
        pendingTapOutSession.penaltyPercent,
        undefined,
        {
          status: pendingTapOutSession.status,
          penaltyPercent: pendingTapOutSession.penaltyPercent,
        }
      );
      if (!result.ok && result.code === 'policy_changed') {
        const club = clubMap.get(pendingTapOutSession.session.clubId) || selectedWalletClub;
        const fresh = evaluateTapOutWindow(
          pendingTapOutSession.session,
          club,
          Date.now(),
          resolveClubTimeZone(club.timezone)
        );
        setNowMs(Date.now());
        setRsvpActionError(result.reason);
        if (fresh.canTapOut) {
          setPendingTapOutSession({
            session: pendingTapOutSession.session,
            status: fresh.isPenaltyWindow ? 'late_out' : 'out',
            penaltyPercent: fresh.penaltyPercent,
            isPenaltyWindow: fresh.isPenaltyWindow,
          });
          return;
        }
      } else if (!result.ok) {
        setRsvpActionError(result.reason);
      }
      setPendingTapOutSession(null);
    } finally {
      setIsSubmittingRsvp(false);
    }
  };

  const canAdjustWallet = canManageSelectedWalletClub && Boolean(onUpdatePlayerWallet);

  return (
    <div className="space-y-6">
      <PageHeader
        title={isSelf ? 'Your profile' : 'Player profile'}
        subtitle={!isSelf && activeSection !== 'overview' ? player.name : undefined}
        onBack={onBack}
        actions={
          isSelf &&
          onOpenGearLocker && (
            <Button icon={<Briefcase />} onClick={() => onOpenGearLocker(player.id)}>
              Gear locker
            </Button>
          )
        }
      >
        <SegmentedControl<ProfileSectionTab>
          fullWidth
          className="md:w-auto! md:inline-flex"
          options={[
            { value: 'overview', label: 'Overview' },
            ...(matchHistoryEnabled ? [{ value: 'matches' as const, label: 'Matches' }] : []),
            ...(canViewWalletAndLedger ? [{ value: 'wallet' as const, label: 'Wallet' }] : []),
            ...(isSelf ? [{ value: 'settings' as const, label: 'Edit' }] : []),
          ]}
          value={activeSection}
          onChange={setSectionTab}
        />
      </PageHeader>

      <motion.div
        key={`${player.id}-${activeSection}`}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: EASE_OUT }}
        className="space-y-5 sm:space-y-6"
      >
        {activeSection === 'overview' && (
          <>
            <ProfileHero
              player={player}
              totalPlayers={rankedPlayers.length}
              clubNames={joinedClubNames}
              perks={perks}
              form={formSummary.recentFive}
              streakLine={formSummary.streakLine}
              showStanding={matchHistoryEnabled}
            />

            {!isSelf && matchHistoryEnabled && (
              <HeadToHeadCard viewer={activePlayer} other={player} record={headToHeadVsActive} />
            )}

            <section aria-label="In figures" className="surface p-4 sm:p-6">
              <StatGrid
                label={`${player.name} in figures`}
                className={hasMatches ? 'sm:grid-cols-3 xl:grid-cols-6' : ''}
              >
                {hasMatches && (
                  <>
                    <Stat
                      label="Win rate"
                      value={player.gamesPlayed > 0 ? `${player.winRate.toFixed(0)}%` : '–'}
                      detail={
                        player.gamesPlayed > 0 ? `${player.wins} won, ${player.losses} lost` : 'Not played yet'
                      }
                    />
                    <Stat
                      label="Points a game"
                      value={player.gamesPlayed > 0 ? signed(player.avgPointDiff, 1) : '–'}
                      detail={
                        player.gamesPlayed > 0
                          ? `${player.pointsScored} for, ${player.pointsConceded} against`
                          : 'Not played yet'
                      }
                    />
                    {formatStat(
                      'Singles',
                      formatBreakdown.singlesWins,
                      formatBreakdown.singlesLosses,
                      formatBreakdown.singlesWinRate,
                      formatBreakdown.singlesDiff
                    )}
                    {formatStat(
                      'Doubles',
                      formatBreakdown.doublesWins,
                      formatBreakdown.doublesLosses,
                      formatBreakdown.doublesWinRate,
                      formatBreakdown.doublesDiff
                    )}
                  </>
                )}
                <Stat
                  label="Sessions"
                  value={attendanceStats.attendedCount}
                  detail={`Showed up ${attendanceStats.reliabilityRate}%`}
                />
                <Stat
                  label={owed > 0 ? (isSelf ? 'You owe' : 'Owes') : creditBal > 0 ? 'Credit' : 'Fees'}
                  value={
                    owed > 0 ? allClubsMoney(owed) : creditBal > 0 ? walletMoney(creditBal) : 'All paid'
                  }
                  tone={owed > 0 ? 'owed' : 'default'}
                  detail={
                    freePasses > 0
                      ? `${plural(freePasses, 'free session')} left`
                      : isWaived
                      ? 'Fees waived'
                      : `${allClubsMoney(financialStats.totalPaidAmount)} paid so far`
                  }
                />
              </StatGrid>
            </section>

            <div className={`grid grid-cols-1 gap-5 sm:gap-6 items-start ${matchHistoryEnabled ? 'lg:grid-cols-2' : ''}`}>
              {matchHistoryEnabled && (
                <RecentMatches
                  matches={playerMatches}
                  playerId={player.id}
                  playerName={player.name}
                  sessionById={sessionMap}
                  onSeeAll={() => setSectionTab('matches')}
                />
              )}
              <RecentSessions
                records={pastSessionRecords}
                moneyForClub={moneyForClub}
                onOpenSession={onOpenSessionDetail && ((id) => onOpenSessionDetail(id))}
              />
              {hasMatches && (
                <>
                  <OpponentRows
                    title="Doubles partners"
                    description="Won and lost together"
                    people={partnerRows}
                    emptyText={`Partners appear here once ${player.name} plays a doubles match.`}
                    onSelectPlayer={openPlayer}
                  />
                  <OpponentRows
                    title="Head to head"
                    description="Won and lost against each player"
                    people={rivalRows}
                    emptyText={`Opponents appear here once ${player.name} plays a match.`}
                    onSelectPlayer={openPlayer}
                  />
                </>
              )}
            </div>
          </>
        )}

        {activeSection === 'matches' && (
          <ProfileMatches
            playerId={player.id}
            playerName={player.name}
            totalCount={playerMatches.length}
            matches={filteredPlayerMatches}
            sessionById={sessionMap}
            search={matchSearchQuery}
            onSearch={setMatchSearchQuery}
            format={matchFormatFilter}
            onFormat={setMatchFormatFilter}
            outcome={matchOutcomeFilter}
            onOutcome={setMatchOutcomeFilter}
          />
        )}

        {activeSection === 'wallet' && (
          <>
            <WalletBalance
              club={selectedWalletClub}
              clubOptions={playerJoinedClubs.map((c) => {
                const stats = perClubSummaryMap.get(c.id);
                const unpaid = stats?.financialStats.totalUnpaidAmount || 0;
                const upcomingCount = stats?.clubUpcoming.length || 0;
                const notes = [
                  unpaid > 0 && `${formatClubCurrency(unpaid, c)} due`,
                  upcomingCount > 0 && `${upcomingCount} coming up`,
                ].filter(Boolean);
                return { id: c.id, label: notes.length > 0 ? `${c.name} (${notes.join(', ')})` : c.name };
              })}
              onSelectClub={setSelectedWalletClubId}
              isSelf={isSelf}
              playerFirstName={player.name.split(' ')[0]}
              money={walletMoney}
              unpaid={{
                amount: selectedClubFinancialStats.totalUnpaidAmount,
                count: selectedClubFinancialStats.unpaidCount,
              }}
              paid={{
                amount: selectedClubFinancialStats.totalPaidAmount,
                count: selectedClubFinancialStats.paidCount,
              }}
              pending={{
                amount: selectedClubFinancialStats.totalPendingAmount,
                count: selectedClubFinancialStats.pendingCount,
              }}
              attendance={{
                attended: selectedClubAttendanceStats.attendedCount,
                reliabilityRate: selectedClubAttendanceStats.reliabilityRate,
                noShows: selectedClubAttendanceStats.noShowCount,
                lateOuts: selectedClubAttendanceStats.lateOutCount,
              }}
              otherClubsUnpaid={
                otherClubsOwed > 0 ? `Plus ${allClubsMoney(otherClubsOwed)} in other clubs` : null
              }
              payAll={
                isSelf && selectedClubUnpaidAmount > 0
                  ? { amount: selectedClubUnpaidAmount, onPress: () => setConfirmMarkAllPaidOpen(true) }
                  : undefined
              }
            />
            <div className="grid grid-cols-1 gap-5 sm:gap-6 items-start lg:grid-cols-2">
              <div className="space-y-5 sm:space-y-6 min-w-0">
                <UpcomingSessions
                  clubName={selectedWalletClub.name}
                  items={selectedClubUpcomingSessions}
                  rsvps={rsvps}
                  clubFor={(clubId) => clubMap.get(clubId) || selectedWalletClub}
                  nowMs={nowMs}
                  isSelf={isSelf}
                  isManagerOf={(clubId) => Boolean(canManageClubById?.(clubId))}
                  busy={isSubmittingRsvp}
                  error={rsvpActionError}
                  moneyForClub={moneyForClub}
                  onJoin={handleJoin}
                  onLeave={setPendingTapOutSession}
                  onOpenSession={onOpenSessionDetail && ((id) => onOpenSessionDetail(id))}
                />
                <WalletPerks
                  clubName={selectedWalletClub.name}
                  currencySymbol={getClubCurrencySymbol(selectedWalletClub)}
                  money={walletMoney}
                  credit={creditBal}
                  freePasses={freePasses}
                  feesWaived={isWaived}
                  onAdjust={
                    canAdjustWallet
                      ? (update) => onUpdatePlayerWallet?.(player.id, update, selectedWalletClub.id)
                      : undefined
                  }
                  onToggleWaiver={canAdjustWallet ? () => setConfirmToggleWaiverOpen(true) : undefined}
                />
              </div>
              <FeeHistory
                clubName={selectedWalletClub.name}
                playerId={player.id}
                records={selectedClubPastSessionRecords}
                clubById={clubMap}
                coveredCount={selectedClubFinancialStats.waivedOrPassSessionsCount}
                isSelf={isSelf}
                moneyForClub={moneyForClub}
                onReportPaid={(rsvpId) => onNotifyPaymentSentForRsvp(rsvpId, preferredPaymentMethod)}
                onOpenSession={onOpenSessionDetail && ((id) => onOpenSessionDetail(id))}
              />
            </div>
          </>
        )}

        {activeSection === 'settings' && (
          <EditProfileCard
            playerId={activePlayer.id}
            playerTag={activePlayer.playerTag}
            name={editName}
            error={profileNameError}
            saving={isSavingProfile}
            saved={savedProfileToast}
            onChangeName={(name) => {
              setEditName(name);
              if (profileNameError) setProfileNameError(undefined);
            }}
            onSubmit={handleSaveOwnProfileInline}
          />
        )}
      </motion.div>

      <LeaveSessionDialog
        pending={pendingTapOutSession}
        onCancel={() => setPendingTapOutSession(null)}
        onConfirm={handleConfirmLeave}
      />
      <PaidAllDialog
        open={confirmMarkAllPaidOpen}
        clubName={selectedWalletClub.name}
        amount={walletMoney(selectedClubUnpaidAmount)}
        sessionCount={selectedClubUnpaidRecords.length}
        onCancel={() => setConfirmMarkAllPaidOpen(false)}
        onConfirm={async () => {
          const sent = await onNotifyPaymentSentAllForPlayer(
            activePlayer.id,
            preferredPaymentMethod,
            selectedWalletClub.id
          );
          if (sent) setConfirmMarkAllPaidOpen(false);
        }}
      />
      <WaiverDialog
        open={confirmToggleWaiverOpen}
        isWaived={isWaived}
        playerName={player.name}
        clubName={selectedWalletClub.name}
        onCancel={() => setConfirmToggleWaiverOpen(false)}
        onConfirm={() => {
          onUpdatePlayerWallet?.(player.id, { waiveAllFees: !isWaived }, selectedWalletClub.id);
          setConfirmToggleWaiverOpen(false);
        }}
      />
    </div>
  );
};
