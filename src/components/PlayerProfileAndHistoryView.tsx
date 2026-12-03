import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronDown,
  Gift,
  Handshake,
  Search,
  Users,
} from 'lucide-react';
import { BadmintonMatchIcon } from './ui/BadmintonIcons';
import { AnimatePresence, motion } from 'motion/react';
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
  evaluateJoinWindow,
  getRsvpCashPaid,
  getRsvpGuestCount,
  getRsvpWalletLedger,
  getSessionGoingHeadcount,
  isPlayerInMatch,
  isSessionCompletedOrPast,
  isCoveredRsvp,
  formatClubCurrency,
  formatMixedMoney,
  getClubCurrencySymbol,
  sortMatchesNewestFirst,
  TapRsvpResult,
} from '../utils/badmintonLogic';
import { describeWalletPaidMethod } from '../utils/walletPreview';
import {
  getTimeZoneShortLabel,
  resolveClubTimeZone,
} from '../utils/clubTime';
import { isClubMatchHistoryAndStandingsEnabled } from '../utils/sessionFlowHelpers';
import type { WalletUpdate } from '../utils/walletLedger';
import {
  ConfirmModal,
  SegmentedControl,
  StyledInput,
  StyledSelect,
} from './ui/FormControls';
import { Button } from './ui/Button';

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
  const [matchFormatFilter, setMatchFormatFilter] = useState<
    'all' | 'doubles' | 'singles'
  >('all');
  const [matchOutcomeFilter, setMatchOutcomeFilter] = useState<
    'all' | 'won' | 'lost'
  >('all');
  const [matchSearchQuery, setMatchSearchQuery] = useState('');

  const [adminTopUpInput, setAdminTopUpInput] = useState('20');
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
  const [pendingTapOutSession, setPendingTapOutSession] = useState<{
    session: Session;
    status: RsvpStatus;
    penaltyPercent: number;
    isPenaltyWindow: boolean;
  } | null>(null);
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

  // Compute current streak & recent form (last 5 games)
  const formSummary = useMemo(() => {
    const outcomes = playerMatches.map((m) => {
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

    const streakLabel =
      streakCount > 0 ? `${streakCount}${firstOutcome} Streak` : 'No games yet';

    return {
      recentFive: outcomes.slice(0, 5),
      streakLabel,
      isWinningStreak: firstOutcome === 'W' && streakCount > 0,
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

  // Next tier milestone progress
  const tierMilestone = useMemo(() => {
    const score = targetRankedPlayer.ratingScore;
    if (score >= 1400) {
      return {
        currentLabel: 'Tier S · Court Apex',
        nextLabel: 'Top Division Reached',
        pointsNeeded: 0,
        progressPct: 100,
      };
    }
    if (score >= 1290) {
      const pct = Math.round(((score - 1290) / (1400 - 1290)) * 100);
      return {
        currentLabel: 'Tier A · Smash Vanguard',
        nextLabel: 'Tier S (1400)',
        pointsNeeded: 1400 - score,
        progressPct: Math.min(100, Math.max(6, pct)),
      };
    }
    if (score >= 1160) {
      const pct = Math.round(((score - 1160) / (1290 - 1160)) * 100);
      return {
        currentLabel: 'Tier B · Rally Tactician',
        nextLabel: 'Tier A (1290)',
        pointsNeeded: 1290 - score,
        progressPct: Math.min(100, Math.max(6, pct)),
      };
    }
    const pct = Math.round(((score - 950) / (1160 - 950)) * 100);
    return {
      currentLabel: 'Tier C · Rising Shuttle',
      nextLabel: 'Tier B (1160)',
      pointsNeeded: 1160 - score,
      progressPct: Math.min(100, Math.max(8, pct)),
    };
  }, [targetRankedPlayer.ratingScore]);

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

  return (
    <div className="space-y-6">
      {/* Unified Competitive & Personal Dossier Header */}
      <div className="flex flex-col gap-3.5 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-display">
            {isSelf ? 'My Profile' : targetRankedPlayer.name}
          </h1>
        </div>

        {/* Clean Profile Section Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-full sm:w-auto pb-0.5 sm:pb-0">
            <SegmentedControl
              size="sm"
              options={[
                { value: 'overview', label: 'Overview' },
                ...(matchHistoryEnabled
                  ? [
                      {
                        value: 'matches' as const,
                        label: 'Matches',
                        count: playerMatches.length,
                      },
                    ]
                  : []),
                ...(canViewWalletAndLedger
                  ? [
                      {
                        value: 'wallet' as const,
                        label: <><span className="sm:hidden">Wallet</span><span className="hidden sm:inline">Wallet &amp; Fees</span></>,
                        count:
                          selectedClubUpcomingSessions.length +
                          selectedClubPastSessionRecords.length,
                      },
                    ]
                  : []),
                ...(isSelf
                  ? [{ value: 'settings' as const, label: 'Edit' }]
                  : []),
              ]}
              value={
                (!isSelf && sectionTab === 'settings') ||
                (!canViewWalletAndLedger && sectionTab === 'wallet') ||
                (!matchHistoryEnabled && sectionTab === 'matches')
                  ? 'overview'
                  : sectionTab
              }
              onChange={setSectionTab}
            />
          </div>
        </div>
      </div>

      {/* Hero Dossier Card */}
      <motion.section
        key={targetRankedPlayer.id}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-6 space-y-5 shadow-2xs ${sectionTab === 'overview' ? '' : 'max-sm:hidden'}`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          {/* Left: Avatar Badge, Name, Tag, PlayStyle, Handedness, Clubs */}
          <div className="flex items-start gap-4 min-w-0">
            {matchHistoryEnabled && (
              <div className="w-14 h-14 rounded-2xl bg-slate-900 dark:bg-slate-800 border border-slate-800 dark:border-slate-700 text-white font-display font-bold text-base flex flex-col items-center justify-center shrink-0 font-mono tabular-nums shadow-xs">
                <span className="text-[10px] font-sans text-slate-400 leading-none">
                  RANK
                </span>
                <span className="mt-0.5">#{targetRankedPlayer.rank}</span>
              </div>
            )}

            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white truncate font-display">
                  {targetRankedPlayer.name}
                </h2>
                <span className="text-xs font-mono text-slate-500 dark:text-slate-400 font-medium">
                  {targetRankedPlayer.playerTag}
                </span>
                {isSelf && (
                  <span className="hidden sm:inline text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    · Signed-In Profile
                  </span>
                )}
              </div>

              {/* Clean Unboxed Metadata Row */}
              {matchHistoryEnabled && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    Tier {targetRankedPlayer.tier} ({targetRankedPlayer.tierTitle})
                  </span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                  <span
                    className={`font-semibold ${
                      formSummary.isWinningStreak
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {formSummary.streakLabel}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span>
                  Clubs:{' '}
                  <strong className="font-medium text-slate-800 dark:text-slate-200">
                    {joinedClubNames.length > 0
                      ? joinedClubNames.join(', ')
                      : activeClub.name}
                  </strong>
                </span>
                {canViewWalletAndLedger &&
                  (isWaived || freePasses > 0 || creditBal > 0) && (
                    <>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                        ·
                      </span>
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {activeClub.name} Perks:{' '}
                        {[
                          isWaived ? 'VIP Fee Waiver' : null,
                          freePasses > 0
                            ? `${freePasses} Free ${
                                freePasses === 1 ? 'Session' : 'Sessions'
                              }`
                            : null,
                          creditBal > 0
                            ? `${walletMoney(creditBal)} Credit`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' + ')}
                      </span>
                    </>
                  )}
              </div>
            </div>
          </div>

          {/* Right: Recent 5 Form Sequence */}
          {(matchHistoryEnabled || (isSelf && onOpenGearLocker)) && (
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between lg:justify-end gap-4 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800 shrink-0">
              {matchHistoryEnabled && (
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block">
                    Recent Form (Last 5)
                  </span>
                  <div className="flex items-center gap-1.5 font-mono text-xs">
                    {formSummary.recentFive.length === 0 ? (
                      <span className="text-slate-600 dark:text-slate-400 text-xs font-sans">
                        No matches logged
                      </span>
                    ) : (
                      formSummary.recentFive.map((res, idx) => (
                        <span
                          key={idx}
                          className={`w-6 h-6 rounded-md font-bold flex items-center justify-center text-[11px] ${
                            res === 'W'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {res}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              )}

              {isSelf && onOpenGearLocker && (
                <Button
                  className="w-full sm:w-auto"
                  onClick={() => onOpenGearLocker(targetRankedPlayer.id)}
                >
                  <Briefcase className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  <span>Gear Locker</span>
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Direct Head-to-Head Callout when inspecting another club member */}
        {!isSelf && matchHistoryEnabled && (
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Handshake className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
              <span>
                Your Direct History with{' '}
                <strong className="text-slate-900 dark:text-white">
                  {targetRankedPlayer.name}
                </strong>
                :
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-slate-700 dark:text-slate-300">
              <span>
                As Doubles Partners:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {headToHeadVsActive.togetherWins}W–
                  {headToHeadVsActive.togetherLosses}L
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span>
                As Opponents (their record vs you):{' '}
                <strong className="text-slate-900 dark:text-white">
                  {headToHeadVsActive.vsWins}W–{headToHeadVsActive.vsLosses}L
                </strong>{' '}
                <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                  (S {headToHeadVsActive.singlesVsWins}–
                  {headToHeadVsActive.singlesVsLosses} · D{' '}
                  {headToHeadVsActive.doublesVsWins}–
                  {headToHeadVsActive.doublesVsLosses})
                </span>
              </span>
            </div>
          </div>
        )}

        {/* 4-Column Quantitative KPI Strip */}
        <div
          className={`grid ${
            matchHistoryEnabled
              ? 'grid-cols-2 lg:grid-cols-4'
              : 'grid-cols-1'
          } gap-2.5 sm:gap-3.5 pt-2 border-t border-slate-100 dark:border-slate-800`}
        >
          {matchHistoryEnabled && (
            <>
              {/* Metric 1: Rating & Next Division Progress */}
              <div className="bg-slate-50/70 dark:bg-slate-950/60 rounded-xl border border-slate-200/70 dark:border-slate-800 p-3 sm:p-3.5 space-y-2 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-400 font-semibold">Club Rating</span>
                  <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {tierMilestone.pointsNeeded > 0
                      ? `${tierMilestone.pointsNeeded} pts to ${tierMilestone.nextLabel}`
                      : tierMilestone.nextLabel}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1 font-mono tabular-nums">
                  <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    {targetRankedPlayer.ratingScore}
                  </span>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                    Tier {targetRankedPlayer.tier}
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-200/80 dark:bg-slate-800 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${tierMilestone.progressPct}%` }}
                    transition={{ duration: 0.4, ease: 'easeOut' }}
                    className="h-full bg-slate-900 dark:bg-emerald-500 rounded-full"
                  />
                </div>
              </div>

              {/* Metric 2: Career Win Rate & Format Split */}
              <div className="bg-slate-50/70 dark:bg-slate-950/60 rounded-xl border border-slate-200/70 dark:border-slate-800 p-3 sm:p-3.5 space-y-2 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-400 font-semibold">Career Record</span>
                  <span className="font-mono tabular-nums text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 font-semibold">
                    {targetRankedPlayer.gamesPlayed} Games
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1 font-mono tabular-nums">
                  <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                    {targetRankedPlayer.winRate.toFixed(0)}%
                  </span>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">
                    {targetRankedPlayer.wins}W–{targetRankedPlayer.losses}L
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums flex flex-wrap gap-x-2 gap-y-0.5">
                  <span>
                    <span className="sm:hidden">D</span>
                    <span className="hidden sm:inline">Doubles</span>{' '}
                    {targetRankedPlayer.doublesWins}–{targetRankedPlayer.doublesLosses}
                  </span>
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <span>
                    <span className="sm:hidden">S</span>
                    <span className="hidden sm:inline">Singles</span>{' '}
                    {targetRankedPlayer.singlesWins}–{targetRankedPlayer.singlesLosses}
                  </span>
                </p>
              </div>

              {/* Metric 3: Point Differential & Rally Efficiency */}
              <div className="bg-slate-50/70 dark:bg-slate-950/60 rounded-xl border border-slate-200/70 dark:border-slate-800 p-3 sm:p-3.5 space-y-2 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-2 text-xs">
                  <span className="text-slate-600 dark:text-slate-400 font-semibold">
                    <span className="sm:hidden">Avg Pt Diff</span>
                    <span className="hidden sm:inline">Avg Point Diff / Game</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 text-[11px]">
                    Net{' '}
                    {targetRankedPlayer.pointDiff >= 0
                      ? `+${targetRankedPlayer.pointDiff}`
                      : targetRankedPlayer.pointDiff}
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-1 font-mono tabular-nums">
                  <span
                    className={`text-xl sm:text-2xl font-bold ${
                      targetRankedPlayer.avgPointDiff >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {targetRankedPlayer.avgPointDiff >= 0
                      ? `+${targetRankedPlayer.avgPointDiff.toFixed(1)}`
                      : targetRankedPlayer.avgPointDiff.toFixed(1)}
                  </span>
                  <span className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-400 shrink-0">pts/g</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums flex flex-wrap gap-x-2 gap-y-0.5">
                  <span>{targetRankedPlayer.pointsScored} for</span>
                  <span aria-hidden="true" className="hidden sm:inline">·</span>
                  <span>{targetRankedPlayer.pointsConceded} agst</span>
                </p>
              </div>
            </>
          )}

          {/* Metric 4: Attendance & Wallet Balance Summary */}
          <div className="bg-slate-50/70 dark:bg-slate-950/60 rounded-xl border border-slate-200/70 dark:border-slate-800 p-3 sm:p-3.5 space-y-2 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-0.5 sm:gap-2 text-xs">
              <span className="text-slate-600 dark:text-slate-400 font-semibold">
                <span className="sm:hidden">Sessions</span>
                <span className="hidden sm:inline">Sessions &amp; Balance</span>
              </span>
              <span className="font-mono tabular-nums text-[11px] sm:text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                {attendanceStats.reliabilityRate}% Reliable
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-1 font-mono tabular-nums">
              <span className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {attendanceStats.attendedCount}
              </span>
              <span className="text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-300 truncate">
                {financialStats.totalUnpaidAmount > 0
                  ? `Owes ${allClubsMoney(financialStats.totalUnpaidAmount)}`
                  : creditBal > 0
                  ? `${walletMoney(creditBal)} Credit`
                  : `${allClubsMoney(0)} Owed`}
              </span>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums truncate">
              {freePasses > 0
                ? `${freePasses} Pass${freePasses > 1 ? 'es' : ''} · `
                : isWaived
                ? 'VIP Waiver · '
                : ''}
              Paid {allClubsMoney(financialStats.totalPaidAmount)}
            </p>
          </div>
        </div>
      </motion.section>

      <AnimatePresence mode="wait">
        {/* SECTION 1: OVERVIEW & PARTNER / RIVAL CHEMISTRY */}
        {sectionTab === 'overview' && (
          <motion.div
            key="overview"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="space-y-6"
          >
            {matchHistoryEnabled && (
            <>
            {/* Singles & Doubles Format Breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 flex items-center justify-between gap-4 shadow-2xs">
                <div className="space-y-0.5">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block font-display">
                    Singles Record
                  </span>
                  <span className="text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums block">
                    {formatBreakdown.singlesGames}{' '}
                    {formatBreakdown.singlesGames === 1 ? 'match' : 'matches'} ·
                    Net diff{' '}
                    {formatBreakdown.singlesDiff >= 0
                      ? `+${formatBreakdown.singlesDiff}`
                      : formatBreakdown.singlesDiff}
                  </span>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <span className="text-base font-bold text-slate-900 dark:text-white block">
                    {formatBreakdown.singlesWins}W–
                    {formatBreakdown.singlesLosses}L
                  </span>
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                    {formatBreakdown.singlesWinRate}% win rate
                  </span>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 flex items-center justify-between gap-4 shadow-2xs">
                <div className="space-y-0.5">
                  <span className="text-xs font-bold text-slate-900 dark:text-white block font-display">
                    Doubles Record
                  </span>
                  <span className="text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums block">
                    {formatBreakdown.doublesGames}{' '}
                    {formatBreakdown.doublesGames === 1 ? 'match' : 'matches'} ·
                    Net diff{' '}
                    {formatBreakdown.doublesDiff >= 0
                      ? `+${formatBreakdown.doublesDiff}`
                      : formatBreakdown.doublesDiff}
                  </span>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <span className="text-base font-bold text-slate-900 dark:text-white block">
                    {formatBreakdown.doublesWins}W–
                    {formatBreakdown.doublesLosses}L
                  </span>
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                    {formatBreakdown.doublesWinRate}% win rate
                  </span>
                </div>
              </div>
            </div>

            {/* 2-Column Partner Chemistry & Head-to-Head Rivalries */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              {/* Doubles Partner Chemistry Card */}
              <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 flex flex-col justify-between space-y-4 shadow-2xs">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 font-display">
                      <Users className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                      <span><span className="sm:hidden">Doubles partners</span><span className="hidden sm:inline">Doubles Partner Chemistry</span></span>
                    </h3>
                    <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 font-medium">
                      {partnerRecords.length}{' '}
                      {partnerRecords.length === 1 ? 'partner' : 'partners'}
                    </span>
                  </div>
                  <p className="hidden sm:block text-xs text-slate-600 dark:text-slate-400">
                    Historical doubles pairings ranked by games played together
                    and win rate.
                  </p>
                </div>

                {partnerRecords.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-600 dark:text-slate-400">
                    No doubles matches recorded for {targetRankedPlayer.name} yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {partnerRecords.map((pr, idx) => (
                      <div
                        key={pr.partnerId}
                        className="py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-slate-900 dark:text-white truncate">
                              {pr.partnerName}
                            </span>
                            <span className="font-mono text-slate-500 dark:text-slate-400 text-[11px]">
                              {pr.partnerTag}
                            </span>
                            {idx === 0 && pr.winRate >= 50 && (
                              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                · Top Synergy
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                            <span>Tier {pr.partnerTier}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {pr.gamesTogether}{' '}
                              {pr.gamesTogether === 1 ? 'match' : 'matches'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              Net diff{' '}
                              {pr.netPointDiff >= 0
                                ? `+${pr.netPointDiff}`
                                : pr.netPointDiff}
                            </span>
                          </div>
                        </div>

                        <div className="text-right font-mono tabular-nums shrink-0">
                          <span className="font-bold text-slate-900 dark:text-white block">
                            {pr.wins}W–{pr.losses}L ({pr.winRate}%)
                          </span>
                          <div className="w-20 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-1 ml-auto">
                            <div
                              className="h-full bg-slate-900 dark:bg-emerald-500 rounded-full"
                              style={{
                                width: `${Math.min(100, Math.max(6, pr.winRate))}%`,
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Head-to-Head Opponents & Rivals Card */}
              <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 flex flex-col justify-between space-y-4 shadow-2xs">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 font-display">
                      <BadmintonMatchIcon className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                      <span><span className="sm:hidden">Head-to-head</span><span className="hidden sm:inline">Head-to-Head Rivals &amp; Opponents</span></span>
                    </h3>
                    <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 font-medium">
                      {rivalRecords.length}{' '}
                      {rivalRecords.length === 1 ? 'rival' : 'rivals'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Win–loss record and point differential against singles and
                    doubles court opponents.
                  </p>
                </div>

                {rivalRecords.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-600 dark:text-slate-400">
                    No opponent history recorded for {targetRankedPlayer.name}{' '}
                    yet.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rivalRecords.slice(0, 6).map((rr) => {
                      const isNemesis =
                        rr.gamesAgainst >= 2 && rr.winRateAgainst < 50;
                      const isDominated =
                        rr.gamesAgainst >= 2 && rr.winRateAgainst >= 65;
                      const playedSingles =
                        rr.singlesWinsAgainst + rr.singlesLossesAgainst > 0;
                      const playedDoubles =
                        rr.doublesWinsAgainst + rr.doublesLossesAgainst > 0;
                      const formatSummaryText =
                        playedSingles && playedDoubles
                          ? `S ${rr.singlesWinsAgainst}–${rr.singlesLossesAgainst} · D ${rr.doublesWinsAgainst}–${rr.doublesLossesAgainst}`
                          : playedSingles
                          ? `Singles ${rr.singlesWinsAgainst}–${rr.singlesLossesAgainst}`
                          : `Doubles ${rr.doublesWinsAgainst}–${rr.doublesLossesAgainst}`;

                      return (
                        <div
                          key={rr.opponentId}
                          className="py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-slate-900 dark:text-white truncate">
                                vs {rr.opponentName}
                              </span>
                              <span className="font-mono text-slate-500 dark:text-slate-400 text-[11px]">
                                {rr.opponentTag}
                              </span>
                              {isNemesis && (
                                <span className="text-[11px] font-semibold text-amber-800 dark:text-amber-400">
                                  · Tough Rival
                                </span>
                              )}
                              {isDominated && (
                                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                  · Favorable Matchup
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                              <span>Tier {rr.opponentTier}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatSummaryText}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                Diff{' '}
                                {rr.netPointDiff >= 0
                                  ? `+${rr.netPointDiff}`
                                  : rr.netPointDiff}
                              </span>
                            </div>
                          </div>

                          <div className="text-right font-mono tabular-nums shrink-0">
                            <span className="font-bold text-slate-900 dark:text-white block">
                              {rr.winsAgainst}W–{rr.lossesAgainst}L (
                              {rr.winRateAgainst}%)
                            </span>
                            <div className="w-20 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-1 ml-auto">
                              <div
                                className="h-full bg-slate-900 dark:bg-emerald-500 rounded-full"
                                style={{
                                  width: `${Math.min(
                                    100,
                                    Math.max(6, rr.winRateAgainst)
                                  )}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
            </>
            )}

            {/* Combined Snapshot: Recent Matches + Recent Sessions & Fee Status */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Recent 5 Matches Preview */}
              {matchHistoryEnabled && (
              <section className="hidden sm:block lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 space-y-4 shadow-2xs">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                    Recent Match Results
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Latest court results logged across club sessions.
                  </p>
                </div>

                {playerMatches.length === 0 ? (
                  <p className="text-xs text-slate-600 dark:text-slate-400 py-4">
                    No matches recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {playerMatches.slice(0, 5).map((m) => {
                      const inA =
                        getPlayerSideInMatch(m, targetRankedPlayer.id) === 'A';
                      const won =
                        (inA && m.winnerSide === 'A') ||
                        (!inA && m.winnerSide === 'B');
                      const sess = sessionMap.get(m.sessionId);
                      const sideA = formatMatchSideLabel(m, 'A');
                      const sideB = formatMatchSideLabel(m, 'B');

                      return (
                        <div
                          key={m.id}
                          className="py-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`font-bold ${
                                  won
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {won ? 'Won' : 'Lost'}
                              </span>
                              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                                ·
                              </span>
                              <span className="font-medium text-slate-900 dark:text-white truncate">
                                {sideA} vs {sideB}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                              <span className="capitalize">{m.matchFormat}</span>
                              {sess && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {sess.sessionDate} ({sess.title})
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <span className="font-mono tabular-nums font-bold text-sm text-slate-900 dark:text-white shrink-0">
                            {m.scoreTeamA}–{m.scoreTeamB}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
              )}

              {/* Recent Session Attendance & Fee Ledger Preview */}
              <section
                className={`${
                  matchHistoryEnabled ? 'lg:col-span-5' : 'lg:col-span-12'
                } bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 space-y-4 shadow-2xs`}
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                    Session &amp; Fee History
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Attendance &amp; split status.
                  </p>
                </div>

                {pastSessionRecords.length === 0 ? (
                  <p className="text-xs text-slate-600 dark:text-slate-400 py-4">
                    No completed sessions recorded yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {pastSessionRecords.slice(0, 5).map(({ session, rsvp }) => (
                      <div
                        key={session.id}
                        className="py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          {onOpenSessionDetail ? (
                            <button
                              type="button"
                              onClick={() => onOpenSessionDetail(session.id)}
                              className="font-semibold text-slate-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline truncate block text-left max-w-full cursor-pointer"
                            >
                              {session.title}
                            </button>
                          ) : (
                            <p className="font-semibold text-slate-900 dark:text-white truncate">
                              {session.title}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                            {session.sessionDate} ·{' '}
                            {rsvp
                              ? rsvp.status === 'late_out'
                                ? `Late Out (${rsvp.penaltyPercentApplied}%)`
                                : rsvp.attendanceOutcome === 'no_show'
                                ? 'No-Show'
                                : 'Attended'
                              : 'Played'}
                          </p>
                        </div>

                        <div className="text-right font-mono tabular-nums shrink-0">
                          {rsvp && session.feeSplitFinalized ? (
                            <>
                              <span className="font-bold text-slate-900 dark:text-white block">
                                {moneyForClub(session.clubId, rsvp.feeShare)}
                              </span>
                              <span
                                className={`text-[11px] font-sans font-semibold ${
                                  rsvp.paidStatus === 'paid'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : rsvp.paidStatus === 'pending_approval'
                                    ? 'text-blue-700 dark:text-blue-400'
                                    : 'text-amber-800 dark:text-amber-400'
                                }`}
                              >
                                {rsvp.paidStatus === 'paid'
                                  ? rsvp.paidMethod || 'Paid'
                                  : rsvp.paidStatus === 'pending_approval'
                                  ? getRsvpCashPaid(rsvp) > 0
                                    ? `Pending (${moneyForClub(session.clubId, getRsvpCashPaid(rsvp))} paid)`
                                    : 'Pending Approval'
                                  : getRsvpCashPaid(rsvp) > 0
                                  ? `Part Paid (${moneyForClub(session.clubId, getRsvpCashPaid(rsvp))} paid)`
                                  : 'Unpaid'}
                              </span>
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-600 dark:text-slate-400 font-sans">
                              Unfinalized
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </motion.div>
        )}

        {/* SECTION 2: FULL PERSONAL MATCH HISTORY */}
        {matchHistoryEnabled && sectionTab === 'matches' && (
          <motion.section
            key="matches"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-2xs"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                  <span className="sm:hidden">Match history</span>
                  <span className="hidden sm:inline">Complete Match History</span> ({filteredPlayerMatches.length})
                </h3>
                <p className="hidden sm:block text-xs text-slate-600 dark:text-slate-400">
                  Every singles and doubles game recorded for{' '}
                  {targetRankedPlayer.name}.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto max-w-full min-w-0">
                <div className="w-full sm:w-52">
                  <StyledInput
                    icon={<Search className="w-3.5 h-3.5" />}
                    placeholder="Search partner, rival, session..."
                    value={matchSearchQuery}
                    onChange={(e) => setMatchSearchQuery(e.target.value)}
                    onClear={() => setMatchSearchQuery('')}
                  />
                </div>

                <div className="w-full sm:w-auto max-w-full min-w-0">
                  <SegmentedControl
                    size="sm"
                    fullWidth
                    className="sm:w-auto"
                    options={[
                      { value: 'all', label: 'All Formats' },
                      { value: 'doubles', label: 'Doubles' },
                      { value: 'singles', label: 'Singles' },
                    ]}
                    value={matchFormatFilter}
                    onChange={setMatchFormatFilter}
                  />
                </div>

                <div className="w-full sm:w-auto max-w-full min-w-0">
                  <SegmentedControl
                    size="sm"
                    fullWidth
                    className="sm:w-auto"
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'won', label: 'Wins' },
                      { value: 'lost', label: 'Losses' },
                    ]}
                    value={matchOutcomeFilter}
                    onChange={setMatchOutcomeFilter}
                  />
                </div>
              </div>
            </div>

            {filteredPlayerMatches.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-600 dark:text-slate-400 space-y-2.5">
                <p>No matches found matching your filter criteria.</p>
                {(matchSearchQuery.trim() ||
                  matchFormatFilter !== 'all' ||
                  matchOutcomeFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setMatchSearchQuery('');
                      setMatchFormatFilter('all');
                      setMatchOutcomeFilter('all');
                    }}
                    className="h-8 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredPlayerMatches.map((m) => {
                  const inA =
                    getPlayerSideInMatch(m, targetRankedPlayer.id) === 'A';
                  const won =
                    (inA && m.winnerSide === 'A') ||
                    (!inA && m.winnerSide === 'B');
                  const myScore = inA ? m.scoreTeamA : m.scoreTeamB;
                  const oppScore = inA ? m.scoreTeamB : m.scoreTeamA;
                  const diff = myScore - oppScore;
                  const sess = sessionMap.get(m.sessionId);

                  const myTeamLabel = formatMatchSideLabel(m, inA ? 'A' : 'B');
                  const oppTeamLabel = formatMatchSideLabel(m, inA ? 'B' : 'A');

                  return (
                    <div
                      key={m.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-bold ${
                              won
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            {won ? 'Victory' : 'Defeat'}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            ·
                          </span>
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {myTeamLabel}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">vs</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {oppTeamLabel}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                          <span className="capitalize">{m.matchFormat}</span>
                          {sess && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {sess.sessionDate}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {sess.title} ({sess.venue})
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-4 font-mono tabular-nums shrink-0">
                        <span
                          className={`text-xs font-semibold ${
                            diff >= 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          {diff >= 0 ? `+${diff}` : diff} diff
                        </span>
                        <span className="text-sm font-bold text-slate-900 dark:text-white">
                          {myScore}–{oppScore}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.section>
        )}

        {/* SECTION 3: PERSONAL FEES, WALLET & SESSIONS */}
        {sectionTab === 'wallet' && (
          <motion.div
            key="wallet"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="space-y-6"
          >
            {/* Inside-Section Club Selector Bar */}
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 shadow-2xs space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="hidden sm:block space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Club Ledger &amp; Session Scope
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Select a club to view its court fee balances, member benefit wallet, upcoming sessions, and attendance ledger.
                  </p>
                </div>

                <div className="flex flex-col sm:items-end gap-1.5 w-full sm:w-72 shrink-0">
                  <label
                    htmlFor="profile-section-club-dropdown"
                    className={`text-[11px] font-semibold text-slate-600 dark:text-slate-400 ${playerJoinedClubs.length <= 1 ? 'max-sm:hidden' : ''}`}
                  >
                    <span className="sm:hidden">Club</span>
                    <span className="hidden sm:inline">
                      Viewing Club ({playerJoinedClubs.length}{' '}
                      {playerJoinedClubs.length === 1 ? 'Club' : 'Clubs'} Joined)
                    </span>
                  </label>
                  {playerJoinedClubs.length <= 1 && (
                    <p className="sm:hidden text-sm font-semibold text-slate-900 dark:text-white break-words">
                      {selectedWalletClub.name}
                    </p>
                  )}
                  <div className={`w-full ${playerJoinedClubs.length <= 1 ? 'max-sm:hidden' : ''}`}>
                    <StyledSelect
                      id="profile-section-club-dropdown"
                      aria-label="Select Club for Fees, Wallet & Sessions"
                      value={selectedWalletClub.id}
                      onChange={(e) => setSelectedWalletClubId(e.target.value)}
                      className="text-xs sm:text-sm font-bold"
                    >
                      {playerJoinedClubs.map((clubItem) => {
                        const stats = perClubSummaryMap.get(clubItem.id);
                        const unpaid =
                          stats?.financialStats.totalUnpaidAmount || 0;
                        const upcomingCnt = stats?.clubUpcoming.length || 0;
                        const suffixParts: string[] = [];
                        if (unpaid > 0) {
                          suffixParts.push(`${formatClubCurrency(unpaid, clubItem)} due`);
                        }
                        if (upcomingCnt > 0) {
                          suffixParts.push(`${upcomingCnt} upcoming`);
                        }
                        const suffix =
                          suffixParts.length > 0
                            ? ` (${suffixParts.join(' · ')})`
                            : '';
                        return (
                          <option key={clubItem.id} value={clubItem.id}>
                            {clubItem.name}
                            {suffix}
                          </option>
                        );
                      })}
                    </StyledSelect>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <span>
                    Owner:{' '}
                    <strong className="font-semibold text-slate-800 dark:text-slate-200">
                      {selectedWalletClub.clubOwnerName || 'Club Organizer'}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Access:{' '}
                    <strong className="font-semibold text-slate-800 dark:text-slate-200">
                      {selectedWalletClub.visibility === 'private'
                        ? 'Private Club'
                        : 'Public Club'}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Withdrawal Policy:{' '}
                    <strong className="font-semibold text-slate-800 dark:text-slate-200">
                      Free &gt;{selectedWalletClub.freeCancelHours}h prior ·{' '}
                      {selectedWalletClub.lateCancelFeePercent}% fee &lt;
                      {selectedWalletClub.freeCancelHours}h · No-Show{' '}
                      {selectedWalletClub.noShowFeePercent}%
                    </strong>
                  </span>
                </div>

                {financialStats.totalUnpaidAmount >
                  selectedClubFinancialStats.totalUnpaidAmount && (
                  <span className="font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800 px-2.5 py-0.5 rounded-lg">
                    +
                    {allClubsMoney(
                      financialStats.totalUnpaidAmount -
                        selectedClubFinancialStats.totalUnpaidAmount
                    )}{' '}
                    unpaid in other clubs
                  </span>
                )}
              </div>
            </section>

            {/* Member Balance Summary Strip (Scoped to Selected Club) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 space-y-1 shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                  <span className="sm:hidden">Due</span>
                  <span className="hidden sm:inline">Unpaid / Due ({selectedWalletClub.name})</span>
                </span>
                <span
                  className={`font-mono tabular-nums text-lg font-bold block ${
                    selectedClubFinancialStats.totalUnpaidAmount > 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {walletMoney(selectedClubFinancialStats.totalUnpaidAmount)}
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-400 block">
                  {selectedClubFinancialStats.unpaidCount === 0
                    ? `All settled in ${selectedWalletClub.name}`
                    : `${selectedClubFinancialStats.unpaidCount} unpaid session${
                        selectedClubFinancialStats.unpaidCount === 1 ? '' : 's'
                      }`}
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 space-y-1 shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                  <span className="sm:hidden">Paid</span>
                  <span className="hidden sm:inline">Paid / Received ({selectedWalletClub.name})</span>
                </span>
                <span className="font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400 block">
                  {walletMoney(selectedClubFinancialStats.totalPaidAmount)}
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-400 block">
                  {selectedClubFinancialStats.paidCount} cleared session
                  {selectedClubFinancialStats.paidCount === 1 ? '' : 's'}
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 space-y-1 shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                  <span className="sm:hidden">Pending</span>
                  <span className="hidden sm:inline">Pending Confirmation</span>
                </span>
                <span className="font-mono tabular-nums text-lg font-bold text-blue-700 dark:text-blue-400 block">
                  {walletMoney(selectedClubFinancialStats.totalPendingAmount)}
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-400 block">
                  {selectedClubFinancialStats.pendingCount} awaiting check
                </span>
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 space-y-1 shadow-2xs">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 block">
                  <span className="sm:hidden">Attendance</span>
                  <span className="hidden sm:inline">Attendance &amp; Reliability</span>
                </span>
                <span className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white block">
                  {selectedClubAttendanceStats.attendedCount} Attended
                </span>
                <span className="text-[11px] text-slate-600 dark:text-slate-400 block">
                  {selectedClubAttendanceStats.reliabilityRate}% reliable ·{' '}
                  {selectedClubAttendanceStats.noShowCount} no-show
                </span>
              </div>
            </div>

            {/* Upcoming Club Sessions with Direct 1-Tap RSVP (Scoped to Selected Club) */}
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-2xs">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                  <span className="sm:hidden">Upcoming sessions</span>
                  <span className="hidden sm:inline">{selectedWalletClub.name} · Upcoming Sessions &amp; Active RSVPs</span>
                  {' ('}{selectedClubUpcomingSessions.length})
                </h3>
                <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
                  {isSelf
                    ? `Manage your upcoming ${selectedWalletClub.name} session attendance directly from your profile. Late withdrawals incur a ${selectedWalletClub.lateCancelFeePercent}% court fee penalty instead of a full ${selectedWalletClub.noShowFeePercent}% no-show charge.`
                    : `Upcoming ${selectedWalletClub.name} session schedule for ${targetRankedPlayer.name}.`}
                </p>
              </div>

              {rsvpActionError && (
                <p role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                  {rsvpActionError}
                </p>
              )}

              {selectedClubUpcomingSessions.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
                  No upcoming uncompleted sessions scheduled in{' '}
                  {selectedWalletClub.name}.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {selectedClubUpcomingSessions.map(({ session, rsvp }) => {
                    const sessionClub =
                      clubMap.get(session.clubId) || selectedWalletClub;
                    // Windows follow the stored startsAt and the CLUB's zone, not the device's
                    const sessionZone = resolveClubTimeZone(sessionClub.timezone);
                    const policy = evaluateTapOutWindow(
                      session,
                      sessionClub,
                      nowMs,
                      sessionZone
                    );
                    const isGoing = rsvp?.status === 'going';
                    const isLateOut = rsvp?.status === 'late_out';
                    const isOut = rsvp?.status === 'out' || isLateOut;
                    // Same gates as the session portal: no joining after the start (or with an
                    // unreadable start time), not when full, and a late cancellation is final.
                    // Capacity is advisory (rules cannot count rows).
                    const isManagerOfSession = Boolean(
                      canManageClubById?.(session.clubId)
                    );
                    const joinWindow = evaluateJoinWindow(session, nowMs, sessionZone);
                    const sessionHeadcount = getSessionGoingHeadcount(
                      rsvps.filter((r) => r.sessionId === session.id)
                    );
                    const isSessionFull = sessionHeadcount >= session.maxPlayers;
                    const joinBlocked =
                      !isGoing &&
                      ((!isManagerOfSession && !joinWindow.canJoin) ||
                        (!isManagerOfSession && isLateOut) ||
                        isSessionFull);
                    const joinBlockedLabel =
                      !isManagerOfSession && isLateOut
                        ? 'Locked'
                        : !isManagerOfSession && !joinWindow.canJoin
                        ? 'Closed'
                        : 'Full';

                    return (
                      <div
                        key={session.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            {onOpenSessionDetail ? (
                              <button
                                type="button"
                                onClick={() => onOpenSessionDetail(session.id)}
                                className="font-bold text-slate-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline text-left cursor-pointer"
                              >
                                {session.title}
                              </button>
                            ) : (
                              <span className="font-bold text-slate-900 dark:text-white">
                                {session.title}
                              </span>
                            )}
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                            <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                              {session.sessionDate} ({session.startTime}–
                              {session.endTime}{' '}
                              {getTimeZoneShortLabel(sessionZone, nowMs)})
                            </span>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                            <span
                              className={`font-semibold ${
                                isGoing
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : isLateOut
                                  ? 'text-amber-800 dark:text-amber-400'
                                  : isOut
                                  ? 'text-slate-500 dark:text-slate-400'
                                  : 'text-amber-800 dark:text-amber-400'
                              }`}
                            >
                              {isGoing
                                ? 'Going'
                                : isLateOut
                                ? `Tapped Out (${
                                    rsvp?.penaltyPercentApplied ??
                                    sessionClub.lateCancelFeePercent
                                  }% Penalty)`
                                : isOut
                                ? 'Tapped Out'
                                : 'Not Responded'}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {session.venue} ({session.courtNumbers}) · Court Fee{' '}
                            {moneyForClub(session.clubId, session.courtFee)} ·{' '}
                            <span
                              className={
                                policy.isPenaltyWindow
                                  ? 'text-amber-700 dark:text-amber-400 font-medium'
                                  : 'text-slate-500 dark:text-slate-400'
                              }
                            >
                              {policy.policySummary}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {isSelf && (
                            <>
                              {!isGoing ? (
                                <button
                                  type="button"
                                  disabled={isSubmittingRsvp || joinBlocked}
                                  title={
                                    joinBlocked
                                      ? isSessionFull
                                        ? 'This session is full'
                                        : joinWindow.reason ||
                                          'A late cancellation cannot be undone here'
                                      : undefined
                                  }
                                  onClick={async () => {
                                    if (isSubmittingRsvp) return;
                                    setIsSubmittingRsvp(true);
                                    setRsvpActionError(null);
                                    try {
                                      const result = await onTapRsvp(
                                        session.id,
                                        activePlayer,
                                        'going',
                                        100
                                      );
                                      if (!result.ok) setRsvpActionError(result.reason);
                                    } finally {
                                      setIsSubmittingRsvp(false);
                                    }
                                  }}
                                  className="h-8 px-3.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                  {joinBlocked ? joinBlockedLabel : 'Join'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isSubmittingRsvp || !policy.canTapOut}
                                  title={
                                    policy.canTapOut
                                      ? undefined
                                      : policy.policySummary
                                  }
                                  onClick={() =>
                                    setPendingTapOutSession({
                                      session,
                                      status: policy.isPenaltyWindow
                                        ? 'late_out'
                                        : 'out',
                                      penaltyPercent: policy.penaltyPercent,
                                      isPenaltyWindow: policy.isPenaltyWindow,
                                    })
                                  }
                                  className={`h-8 px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-2xs ${
                                    policy.isPenaltyWindow
                                      ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/70'
                                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                                  }`}
                                >
                                  {!policy.canTapOut
                                    ? 'Locked'
                                    : policy.isPenaltyWindow
                                    ? `Leave (${policy.penaltyPercent}% Penalty)`
                                    : 'Leave (Free)'}
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Active Member Wallet & Perks Card (Scoped per Joined Club) */}
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5 font-display">
                    <Gift className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="break-words">
                      {selectedWalletClub.name} · Member Credits, Free Passes &amp; Fee Waivers
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Each club maintains its own separate wallet and balance. Perks apply automatically when {selectedWalletClub.name} session splits are finalized.
                  </p>
                </div>

                {isSelf && selectedClubUnpaidAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmMarkAllPaidOpen(true)}
                    className="w-full sm:w-auto min-h-[38px] py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 text-center cursor-pointer shadow-xs shrink-0"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      Mark {selectedWalletClub.name} Unpaid Sent (
                      {walletMoney(selectedClubUnpaidAmount)})
                    </span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Card 1: Prepaid Club Credit */}
                <div className="bg-slate-50/70 dark:bg-slate-950/60 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400 font-medium">
                      {selectedWalletClub.name} Credit
                    </span>
                    <span className="font-mono tabular-nums text-lg font-bold text-sky-700 dark:text-sky-400">
                      {walletMoney(creditBal)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Deducts dollar-for-dollar against finalized court &amp;
                    shuttle fee splits in {selectedWalletClub.name}.
                  </p>
                  {canManageSelectedWalletClub && onUpdatePlayerWallet && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center gap-1.5">
                        {[10, 20, 50].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() =>
                              // Delta: applied to the server balance, never to a stale local one
                              onUpdatePlayerWallet(
                                targetRankedPlayer.id,
                                { creditDelta: amt },
                                selectedWalletClub.id
                              )
                            }
                            className="flex-1 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-sky-50 dark:hover:bg-sky-950/50 text-sky-800 dark:text-sky-300 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold cursor-pointer"
                          >
                            +{getClubCurrencySymbol(selectedWalletClub)}{amt}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="relative flex-1 min-w-0 flex items-center">
                          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-2.5 text-xs font-semibold font-mono text-slate-500 dark:text-slate-400">
                            {getClubCurrencySymbol(selectedWalletClub)}
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="0.5"
                            value={adminTopUpInput}
                            onChange={(e) => setAdminTopUpInput(e.target.value)}
                            aria-label="Custom credit top-up amount"
                            className="w-full h-8 pl-6 pr-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 text-xs text-slate-900 dark:text-white font-mono tabular-nums shadow-2xs transition-all focus:outline-none focus:border-emerald-600 focus:ring-3 focus:ring-emerald-500/15"
                            placeholder="Amount"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const val = Number(adminTopUpInput);
                            if (!Number.isFinite(val) || val <= 0) return;
                            onUpdatePlayerWallet(
                              targetRankedPlayer.id,
                              { creditDelta: Math.round(val * 100) / 100 },
                              selectedWalletClub.id
                            );
                          }}
                          className="px-3 h-8 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-semibold shrink-0 cursor-pointer"
                        >
                          Top Up
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Card 2: Free Session Passes */}
                <div className="bg-slate-50/70 dark:bg-slate-950/60 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 dark:text-slate-400 font-medium">
                      Free Session Passes
                    </span>
                    <span className="font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400">
                      {freePasses} {freePasses === 1 ? 'Pass' : 'Passes'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Each pass waives 1 full session fee share upon session
                    completion in {selectedWalletClub.name}.
                  </p>
                  {canManageSelectedWalletClub && onUpdatePlayerWallet && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePlayerWallet(
                            targetRankedPlayer.id,
                            { passDelta: -1 },
                            selectedWalletClub.id
                          )
                        }
                        disabled={freePasses === 0}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 disabled:opacity-40 text-[11px] font-semibold cursor-pointer"
                      >
                        -1
                      </button>
                      {[1, 3, 5].map((cnt) => (
                        <button
                          key={cnt}
                          type="button"
                          onClick={() =>
                            onUpdatePlayerWallet(
                              targetRankedPlayer.id,
                              { passDelta: cnt },
                              selectedWalletClub.id
                            )
                          }
                          className="flex-1 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          +{cnt} Free
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Card 3: Complete Fee Waiver */}
                <div className="bg-slate-50/70 dark:bg-slate-950/60 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col justify-between space-y-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400 font-medium">
                        VIP Complete Waiver
                      </span>
                      <span
                        className={`font-semibold ${
                          isWaived
                            ? 'text-purple-700 dark:text-purple-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {isWaived ? 'Active (Exempt)' : 'Standard Member'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Exempts member from all unpaid and future session fees in {selectedWalletClub.name}.
                    </p>
                  </div>

                  {canManageSelectedWalletClub && onUpdatePlayerWallet && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setConfirmToggleWaiverOpen(true)}
                        className={`w-full py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                          isWaived
                            ? 'bg-purple-600 text-white border-purple-600'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {isWaived
                          ? 'Disable VIP Fee Waiver'
                          : 'Enable Complete Fee Waiver'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Chronological Personal Fee & Settlement Ledger (Scoped to Selected Club) */}
            <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                    {selectedWalletClub.name} · Personal Session Fee &amp; Receipt Ledger ({selectedClubPastSessionRecords.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedWalletClub.name} Paid:{' '}
                    {walletMoney(selectedClubFinancialStats.totalPaidAmount)} ·
                    Waived/Pass Sessions:{' '}
                    {selectedClubFinancialStats.waivedOrPassSessionsCount} ·
                    Unpaid:{' '}
                    {walletMoney(selectedClubFinancialStats.totalUnpaidAmount)}
                  </p>
                </div>
              </div>

              {selectedClubPastSessionRecords.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-500 py-6 text-center">
                  No completed session fee records found in{' '}
                  {selectedWalletClub.name}.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {selectedClubPastSessionRecords.map(({ session, rsvp }) => {
                    if (!rsvp) return null;
                    const sessionClub = clubMap.get(session.clubId);
                    const isClubOwner =
                      sessionClub?.clubOwnerPlayerId === targetRankedPlayer.id;
                    const isOwnerExcluded =
                      isClubOwner &&
                      Boolean(sessionClub?.excludeOwnerFromBilling) &&
                      getRsvpGuestCount(rsvp) === 0;
                    const isPaid = isOwnerExcluded || rsvp.paidStatus === 'paid';
                    const isPending =
                      !isOwnerExcluded && rsvp.paidStatus === 'pending_approval';

                    return (
                      <div
                        key={rsvp.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            {onOpenSessionDetail ? (
                              <button
                                type="button"
                                onClick={() => onOpenSessionDetail(session.id)}
                                className="font-bold text-slate-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline text-left cursor-pointer transition-colors"
                              >
                                {session.title}
                              </button>
                            ) : (
                              <span className="font-bold text-slate-900 dark:text-white">
                                {session.title}
                              </span>
                            )}
                            {sessionClub && (
                              <>
                                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                                  ·
                                </span>
                                <span className="font-medium text-slate-600 dark:text-slate-300">
                                  {sessionClub.name}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              {session.sessionDate}
                            </span>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                              ·
                            </span>
                            <span className="text-slate-600 dark:text-slate-400">
                              {isOwnerExcluded
                                ? 'Owner Excluded (0%)'
                                : `Weight ${rsvp.penaltyPercentApplied}%`}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 dark:text-slate-500">
                            {session.venue} · Total Session Pool:{' '}
                            {moneyForClub(
                              session.clubId,
                              session.courtFee + session.shuttleFee
                            )}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-3 w-full sm:w-auto shrink-0 font-mono tabular-nums">
                          <div className="text-right min-w-[96px]">
                            <span className="text-sm font-bold text-slate-900 dark:text-white block">
                              {moneyForClub(session.clubId, rsvp.feeShare)}
                            </span>
                            <span
                              className={`text-[11px] font-sans font-semibold ${
                                isPaid
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : isPending
                                  ? 'text-blue-700 dark:text-blue-400'
                                  : 'text-amber-800 dark:text-amber-400'
                              }`}
                            >
                              {isOwnerExcluded
                                ? `Cleared · Owner (${moneyForClub(undefined, 0)})`
                                : isPaid
                                ? `Cleared · ${describeWalletPaidMethod(
                                    rsvp.paidMethod || 'Paid',
                                    (n) => formatClubCurrency(n, sessionClub)
                                  )}`
                                : isPending
                                ? `Pending · ${rsvp.paidMethod}`
                                : 'Unpaid'}
                            </span>
                          </div>

                          {isSelf &&
                            !isPaid &&
                            !isPending &&
                            rsvp.feeShare > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  onNotifyPaymentSentForRsvp(
                                    rsvp.id,
                                    preferredPaymentMethod
                                  )
                                }
                                className="h-9 sm:h-8 px-3.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-500/12 hover:bg-emerald-600 dark:hover:bg-emerald-600 text-emerald-700 dark:text-emerald-300 hover:text-white dark:hover:text-white border border-emerald-200/90 dark:border-emerald-500/35 hover:border-emerald-600 font-sans text-xs font-semibold cursor-pointer transition-all duration-150 active:scale-[0.97]"
                              >
                                Mark Paid
                              </button>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </motion.div>
        )}

        {/* SECTION 4: INLINE PERSONAL PROFILE & PREFERENCES EDITOR */}
        {isSelf && sectionTab === 'settings' && (
          <motion.section
            key="settings"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-5 sm:p-6 space-y-5 shadow-2xs"
          >
            <div className="pb-3.5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                  Personal Profile Identity
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Update your display name shown across rosters, matches, and standings.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 font-medium">
                Player ID: {activePlayer.playerTag}
              </span>
            </div>

            <form
              noValidate
              onSubmit={handleSaveOwnProfileInline}
              className="space-y-4"
            >
              <div className="max-w-md">
                <StyledInput
                  label="Display Name"
                  type="text"
                  maxLength={80}
                  value={editName}
                  error={profileNameError}
                  onChange={(e) => {
                    setEditName(e.target.value);
                    if (profileNameError) setProfileNameError(undefined);
                  }}
                />
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {savedProfileToast ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>Profile saved</span>
                  </span>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Changes sync immediately across rosters, matches, and standings
                  </span>
                )}
                <button
                  type="submit"
                  disabled={isSavingProfile}
                  className="w-full sm:w-auto h-10 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                >
                  {isSavingProfile ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Confirmation Modal: Leave / Tap Out of Joined Session */}
      <ConfirmModal
        open={Boolean(pendingTapOutSession)}
        title={
          pendingTapOutSession?.isPenaltyWindow
            ? `Confirm Late Withdrawal (${pendingTapOutSession.penaltyPercent}% Penalty)?`
            : 'Leave Joined Session?'
        }
        description={
          pendingTapOutSession ? (
            pendingTapOutSession.isPenaltyWindow ? (
              <span>
                You are withdrawing from{' '}
                <strong className="text-slate-900 dark:text-white">
                  {pendingTapOutSession.session.title}
                </strong>{' '}
                ({pendingTapOutSession.session.sessionDate}) inside the late
                cancellation window. A{' '}
                <strong className="text-amber-800 dark:text-amber-300">
                  {pendingTapOutSession.penaltyPercent}% court fee weight
                </strong>{' '}
                will still apply to your session split.
              </span>
            ) : (
              <span>
                Are you sure you want to withdraw from{' '}
                <strong className="text-slate-900 dark:text-white">
                  {pendingTapOutSession.session.title}
                </strong>{' '}
                on {pendingTapOutSession.session.sessionDate} (
                {pendingTapOutSession.session.startTime}–
                {pendingTapOutSession.session.endTime})? You are within the free
                cancellation window ($0 fee).
              </span>
            )
          ) : null
        }
        confirmLabel={
          pendingTapOutSession?.isPenaltyWindow
            ? `Withdraw (${pendingTapOutSession.penaltyPercent}% Fee)`
            : 'Confirm Withdrawal'
        }
        variant={pendingTapOutSession?.isPenaltyWindow ? 'warning' : 'danger'}
        onCancel={() => setPendingTapOutSession(null)}
        onConfirm={async () => {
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
              const club =
                clubMap.get(pendingTapOutSession.session.clubId) ||
                selectedWalletClub;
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
        }}
      />

      {/* Confirmation Modal: Mark All Unpaid Sent (Scoped to Selected Club) */}
      <ConfirmModal
        open={confirmMarkAllPaidOpen}
        title={`Mark ${selectedWalletClub.name} Unpaid Sessions as Paid?`}
        description={
          <span>
            Notify <strong className="text-slate-900 dark:text-white">{selectedWalletClub.name}</strong>&apos;s club owner that you have transferred{' '}
            <strong className="text-slate-900 dark:text-white font-mono">
              {walletMoney(selectedClubUnpaidAmount)}
            </strong>{' '}
            across {selectedClubUnpaidRecords.length} unpaid session
            {selectedClubUnpaidRecords.length === 1 ? '' : 's'} in{' '}
            <strong className="text-slate-900 dark:text-white">{selectedWalletClub.name}</strong>?
          </span>
        }
        confirmLabel={`Confirm Sent (${walletMoney(selectedClubUnpaidAmount)})`}
        variant="primary"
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

      {/* Confirmation Modal: Toggle VIP Fee Waiver */}
      <ConfirmModal
        open={confirmToggleWaiverOpen}
        title={
          isWaived
            ? `Disable VIP Complete Fee Waiver in ${selectedWalletClub.name}?`
            : `Enable VIP Complete Fee Waiver in ${selectedWalletClub.name}?`
        }
        description={
          isWaived ? (
            <span>
              Disable VIP fee exemption for{' '}
              <strong className="text-slate-900 dark:text-white">
                {targetRankedPlayer.name}
              </strong>{' '}
              in <strong className="text-slate-900 dark:text-white">{selectedWalletClub.name}</strong>
              ? Future finalized sessions in this club will be billed normally.
            </span>
          ) : (
            <span>
              Enable complete VIP fee exemption for{' '}
              <strong className="text-slate-900 dark:text-white">
                {targetRankedPlayer.name}
              </strong>{' '}
              in <strong className="text-slate-900 dark:text-white">{selectedWalletClub.name}</strong>
              ? All current unpaid and future session fees in this club will be waived at {walletMoney(0)}.
            </span>
          )
        }
        confirmLabel={isWaived ? 'Disable Waiver' : 'Enable Waiver'}
        variant={isWaived ? 'warning' : 'primary'}
        onCancel={() => setConfirmToggleWaiverOpen(false)}
        onConfirm={() => {
          if (onUpdatePlayerWallet) {
            onUpdatePlayerWallet(
              targetRankedPlayer.id,
              {
                waiveAllFees: !isWaived,
              },
              selectedWalletClub.id
            );
          }
          setConfirmToggleWaiverOpen(false);
        }}
      />
    </div>
  );
};
