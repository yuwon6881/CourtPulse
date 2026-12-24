import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Banknote, CalendarDays, Clock, CreditCard, Pencil, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AttendanceOutcome,
  BadmintonMatch,
  BookingStatus,
  Club,
  ClubPaymentDetails,
  MatchFormat,
  PermissionTier,
  Player,
  PlayerBenefitWallet,
  RankedPlayer,
  RsvpStatus,
  Session,
  SessionRsvp,
} from '../types';
import {
  checkSessionFeeInputs,
  computePlayerLeaderboardAndTiers,
  computeSessionSplitDetails,
  summarizeSplit,
  evaluateFinalizeReadiness,
  evaluateJoinWindow,
  evaluateTapOutWindow,
  formatClubCurrency,
  getPlayerClubWallet,
  getRsvpAdjustment,
  getRsvpCashPaid,
  getRsvpGuestCount,
  getRsvpPartySize,
  getRsvpWalletLedger,
  getSessionDateDisplay,
  getSessionGoingHeadcount,
  isPlayerInMatch,
  isSessionCompletedOrPast,
  parseClubPaymentDetails,
  sortMatchesNewestFirst,
  splitPartyShareForPass,
  TapRsvpResult,
  validateBadmintonMatchScores,
} from '../utils/badmintonLogic';
import { copyTextReliable } from '../utils/shortInvite';
import type { ActionResult } from '../utils/walletLedger';
import { getTimeZoneShortLabel, resolveClubTimeZone } from '../utils/clubTime';
import { countCourts, normalizeExtendableToCourts } from '../utils/courtAdvice';
import {
  assignPlayerToMatchSlot,
  buildSessionCostDraft,
  canDeleteSessionWithPermission,
  computeSessionCollectionSummary,
  computeSessionCostDisplayTotals,
  computeSessionMatchCounts,
  isClubMatchHistoryAndStandingsEnabled,
  MatchSlotKey,
  pickBalancedMatchLineup,
  type SessionCostDraft,
} from '../utils/sessionFlowHelpers';
import {
  buildSessionMatchResultsSnippet,
  computeSessionPlayerRecords,
  filterSessionRosterRows,
  getSessionProximityBadge,
  pickRotateNextLineup,
} from '../utils/sessionQoLHelpers';
import { normalizePaymentTiming } from '../utils/paymentTiming';
import {
  countEarlierQueuedSessions,
  listEarlierQueuedSessions,
  previewWalletCoverage,
  type WalletCoverage,
} from '../utils/walletPreview';
import { estimateShuttlesFromHistory } from '../utils/sessionDefaults';
import type { PersistedMatchDraft } from '../utils/navigationPersistence';
import { AddPlayerModal } from './AddPlayerModal';
import { EditOweAmountModal, PartialPaymentModal } from './PaymentActionModals';
import { CostPanel, MyShareCard } from './session/CostPanel';
import { EditSessionDialog, type SessionEdits } from './session/EditSessionDialog';
import { MatchLogger } from './session/MatchLogger';
import { PaymentInfoDialog } from './session/PaymentInfoDialog';
import { describeRosterRow, type RosterRowView } from './session/rosterRow';
import { RsvpPanel } from './session/RsvpPanel';
import { useLatestSave } from './session/useLatestSave';
import {
  DeleteMatchConfirm,
  DeleteSessionConfirm,
  FinalizeConfirm,
  LeaveConfirm,
  ReopenConfirm,
  RosterConfirmDialog,
  type RosterConfirm,
} from './session/SessionConfirms';
import { SessionHero } from './session/SessionHero';
import { SessionMatches, SessionStandings } from './session/SessionMatches';
import { CoverageNote, MySettlement, Notice } from './session/SessionNotices';
import { type PaymentFilter, type RosterActions, SessionRoster } from './session/SessionRoster';
import { SessionToolbar } from './session/SessionToolbar';
import { ShareSessionDialog } from './session/ShareSessionDialog';
import type { ActionMenuItem } from './ui/ActionMenu';
import { BadmintonMatchIcon } from './ui/BadmintonIcons';
import { Button } from './ui/Button';
import { EmptyState } from './ui/EmptyState';
import { SegmentedControl } from './ui/FormControls';
import { EASE_OUT, hapticTap } from './ui/motion';
import { Skeleton } from './ui/Skeleton';
import { Toast } from './ui/Toast';

interface WantedGuests {
  sessionId: string;
  guests: number;
}

interface TapRsvpPortalProps {
  activeClub: Club;
  sessions: Session[];
  selectedSessionId: string;
  onSelectSession: (id: string) => void;
  rsvps: SessionRsvp[];
  players: Player[];
  activePlayer: Player | null;
  walletsMap?: Record<string, PlayerBenefitWallet>;
  isAdmin: boolean;
  permissionTier?: PermissionTier;
  canManageClub?: boolean;
  isActualClubOwner?: boolean;
  initialOpenPayInfo?: boolean;
  onConsumeInitialOpenPayInfo?: () => void;
  onTapRsvp: (
    sessionId: string,
    player: Player,
    status: RsvpStatus,
    penaltyPercent?: number,
    guestCount?: number,
    expectedPolicy?: { status: RsvpStatus; penaltyPercent: number },
    allowCapacityOverride?: boolean
  ) => Promise<TapRsvpResult>;
  onMarkAttendanceOutcome: (
    rsvpId: string,
    outcome: AttendanceOutcome
  ) => Promise<ActionResult>;
  /** Organiser: take a player off the roster before the split is finalized. */
  onRemoveRsvp?: (rsvpId: string) => Promise<ActionResult>;
  onUpdateSessionBooking?: (
    sessionId: string,
    updates: {
      bookingStatus: BookingStatus;
      courtFee: number;
      courtNumbers: string;
      maxPlayers: number;
      extendableToCourts?: number;
    }
  ) => Promise<ActionResult>;
  onEditSessionDetails?: (sessionId: string, updates: SessionEdits) => Promise<ActionResult>;
  onReopenSessionSplit?: (sessionId: string) => Promise<ActionResult>;
  /** Owner marks an adjustment (extra collected / refund handed back) as settled. */
  onSettleRsvpAdjustment?: (rsvpId: string) => Promise<ActionResult>;
  onDeleteSession?: (sessionId: string) => Promise<ActionResult | void>;
  onUpdateClubPaymentDetails?: (
    clubId: string,
    details: ClubPaymentDetails
  ) => Promise<void>;
  onFinalizeSessionShuttleAndSplit?: (
    sessionId: string,
    bookingStatus: BookingStatus,
    courtFee: number,
    shuttlesUsed: number,
    shuttleUnitCost: number,
    courtNumbers: string,
    finalizeSplit: boolean,
    options?: { acknowledgeUnallocated?: boolean }
  ) => Promise<ActionResult>;
  onNotifyPaymentSentForRsvp?: (
    rsvpId: string,
    method?: string
  ) => Promise<boolean>;
  onAcceptOrClearSingleRsvp?: (
    rsvpId: string,
    method?: string
  ) => Promise<boolean>;
  /** Several players' payments for one session, saved side by side. */
  onAcceptRsvps?: (rsvpIds: string[], method: string) => Promise<boolean>;
  onRejectPaymentForRsvp?: (rsvpId: string) => Promise<boolean>;
  onRecordPartialPaymentForRsvp?: (
    rsvpId: string,
    amountPaid: number,
    method?: string
  ) => Promise<ActionResult>;
  onUpdateRsvpOweAmount?: (
    rsvpId: string,
    updates: { remainingOwed: number; cashPaidAmount?: number; paidMethod?: string }
  ) => Promise<ActionResult>;
  onBackToSessions?: () => void;
  matches?: BadmintonMatch[];
  rankedPlayers?: (Player | RankedPlayer)[];
  onRecordMatch?: (matchData: {
    sessionId: string;
    matchFormat: MatchFormat;
    teamAPlayer1: Player;
    teamAPlayer2: Player | null;
    teamBPlayer1: Player;
    teamBPlayer2: Player | null;
    scoreTeamA: number;
    scoreTeamB: number;
    setScoresText: string;
    /** Game target picked in the form (11-30); scores are validated against it. */
    targetPoints?: number;
  }) => Promise<void>;
  onDeleteMatch?: (matchId: string) => Promise<void>;
  onOpenProfileView?: (playerId?: string) => void;
  initialSessionSubTab?: 'roster' | 'matches';
  initialShowLogMatchDrawer?: boolean;
  restoredMatchDraft?: PersistedMatchDraft | null;
  clubDataReady?: boolean;
  onSessionMatchUiChange?: (state: {
    sessionSubTab: 'roster' | 'matches';
    showLogMatchDrawer: boolean;
    matchDraft: PersistedMatchDraft;
  }) => void;
  onConsumeInitialSessionSubTab?: () => void;
}

interface TapRsvpSessionContentProps extends TapRsvpPortalProps {
  session: Session;
}

const TapRsvpSessionContent: React.FC<TapRsvpSessionContentProps> = ({
  session,
  activeClub,
  sessions,
  selectedSessionId,
  onSelectSession,
  rsvps,
  players = [],
  activePlayer,
  walletsMap,
  isAdmin,
  permissionTier = 'user',
  canManageClub: canManageClubProp,
  isActualClubOwner: isActualClubOwnerProp,
  initialOpenPayInfo = false,
  onConsumeInitialOpenPayInfo,
  onTapRsvp,
  onMarkAttendanceOutcome,
  onRemoveRsvp,
  onUpdateSessionBooking,
  onEditSessionDetails,
  onReopenSessionSplit,
  onSettleRsvpAdjustment,
  onDeleteSession,
  onUpdateClubPaymentDetails,
  onFinalizeSessionShuttleAndSplit,
  onNotifyPaymentSentForRsvp,
  onAcceptOrClearSingleRsvp,
  onAcceptRsvps,
  onRejectPaymentForRsvp,
  onRecordPartialPaymentForRsvp,
  onUpdateRsvpOweAmount,
  onBackToSessions,
  matches = [],
  rankedPlayers: rankedPlayersProp,
  onRecordMatch,
  onDeleteMatch,
  onOpenProfileView,
  initialSessionSubTab,
  initialShowLogMatchDrawer,
  restoredMatchDraft = null,
  clubDataReady = true,
  onSessionMatchUiChange,
  onConsumeInitialSessionSubTab,
}) => {
  const canManageClub =
    canManageClubProp !== undefined
      ? canManageClubProp
      : Boolean(
          isAdmin ||
            (activePlayer && activeClub.clubOwnerPlayerId === activePlayer.id)
        );
  const canApproveClubPayments =
    isActualClubOwnerProp !== undefined
      ? isActualClubOwnerProp
      : Boolean(
          activePlayer && activeClub.clubOwnerPlayerId === activePlayer.id
        );

  const initialDraftForSelectedSession =
    restoredMatchDraft &&
    restoredMatchDraft.sessionId === (selectedSessionId || sessions[0]?.id)
      ? restoredMatchDraft
      : null;

  const matchHistoryEnabled = isClubMatchHistoryAndStandingsEnabled(activeClub);
  const [sessionSubTab, setSessionSubTab] = useState<'roster' | 'matches'>(
    matchHistoryEnabled && initialSessionSubTab === 'matches' ? 'matches' : 'roster'
  );
  const [showLogMatchDrawer, setShowLogMatchDrawer] = useState(
    Boolean(
      matchHistoryEnabled &&
        (initialShowLogMatchDrawer !== undefined
          ? initialShowLogMatchDrawer
          : initialSessionSubTab === 'matches')
    )
  );
  const [matchFormat, setMatchFormat] = useState<MatchFormat>(
    initialDraftForSelectedSession?.matchFormat || 'doubles'
  );
  const [teamA1Id, setTeamA1Id] = useState<string>(
    initialDraftForSelectedSession?.teamA1Id || ''
  );
  const [teamA2Id, setTeamA2Id] = useState<string>(
    initialDraftForSelectedSession?.teamA2Id || ''
  );
  const [teamB1Id, setTeamB1Id] = useState<string>(
    initialDraftForSelectedSession?.teamB1Id || ''
  );
  const [teamB2Id, setTeamB2Id] = useState<string>(
    initialDraftForSelectedSession?.teamB2Id || ''
  );
  const clubTargetPoints = activeClub.defaultMatchTargetPoints ?? 21;
  const [matchTargetPoints, setMatchTargetPoints] = useState<number>(
    initialDraftForSelectedSession?.matchTargetPoints ?? clubTargetPoints
  );
  const [finalScoreA, setFinalScoreA] = useState<string>(
    initialDraftForSelectedSession?.finalScoreA ?? String(clubTargetPoints)
  );
  const [finalScoreB, setFinalScoreB] = useState<string>(
    initialDraftForSelectedSession?.finalScoreB ??
      String(Math.max(0, clubTargetPoints - 4))
  );
  const [isSavingMatch, setIsSavingMatch] = useState(false);
  const [savedMatchNotice, setSavedMatchNotice] = useState<string | null>(null);
  const [matchScoreError, setMatchScoreError] = useState<string | null>(null);
  const [matchFilter, setMatchFilter] = useState<'all' | 'mine'>('all');
  const [pendingDeleteMatch, setPendingDeleteMatch] =
    useState<BadmintonMatch | null>(null);
  const [deleteMatchError, setDeleteMatchError] = useState<string | null>(null);

  const [copiedMatchResults, setCopiedMatchResults] = useState(false);
  const [confirmTapOutOpen, setConfirmTapOutOpen] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showPaymentInfoModal, setShowPaymentInfoModal] = useState<boolean>(
    Boolean(initialOpenPayInfo)
  );
  const [payingTargetRsvpId, setPayingTargetRsvpId] = useState<string | null>(
    null
  );
  const [partialPayTarget, setPartialPayTarget] = useState<SessionRsvp | null>(
    null
  );
  const [editOweTarget, setEditOweTarget] = useState<SessionRsvp | null>(null);
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterPaymentFilter, setRosterPaymentFilter] = useState<PaymentFilter>('all');
  const [selectedMatchPlayerFilterId, setSelectedMatchPlayerFilterId] = useState<
    string | null
  >(null);
  const [isBatchApproving, setIsBatchApproving] = useState(false);
  const [activeMatchSlot, setActiveMatchSlot] = useState<MatchSlotKey>('teamA1Id');
  const [confirmFinalizeOpen, setConfirmFinalizeOpen] = useState(false);
  const [confirmReopenSplitOpen, setConfirmReopenSplitOpen] = useState(false);
  const [confirmDeleteSessionOpen, setConfirmDeleteSessionOpen] =
    useState(false);
  const [deleteSessionError, setDeleteSessionError] = useState<string | null>(
    null
  );
  const [showEditSessionModal, setShowEditSessionModal] = useState(false);
  const [showAddPlayerModal, setShowAddPlayerModal] = useState<boolean>(false);
  const [pendingAnswers, setPendingAnswers] = useState(0);
  const isSubmittingRsvp = pendingAnswers > 0;
  const answerQueue = useRef<Promise<unknown>>(Promise.resolve());
  const latestTapRsvp = useRef(onTapRsvp);
  latestTapRsvp.current = onTapRsvp;
  const saveGuests = useRef<(wanted: WantedGuests) => Promise<{ ok: boolean }>>(() =>
    Promise.resolve({ ok: false })
  );
  const guestSaver = useLatestSave(
    (wanted: WantedGuests) => saveGuests.current(wanted),
    (a, b) => a.sessionId === b.sessionId && a.guests === b.guests
  );
  const latestRsvps = useRef(rsvps);
  latestRsvps.current = rsvps;
  const [rosterConfirm, setRosterConfirm] = useState<RosterConfirm | null>(null);
  const [rosterError, setRosterError] = useState<string | null>(null);
  // Ticks every 30s so the cancellation policy / join window shown is never stale
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const [tapActionError, setTapActionError] = useState<string | null>(null);
  const [finalizeError, setFinalizeError] = useState<string | null>(null);
  const [isSavingEstimate, setIsSavingEstimate] = useState(false);
  const [estimateNotice, setEstimateNotice] = useState<
    { kind: 'ok' | 'error'; text: string } | null
  >(null);
  // The notice describes an open session: drop it when another session is shown or the split
  // is finalized / reopened, so it never claims "nobody has been billed" on a billed session.
  const selectedSessionFinalized = Boolean(
    sessions.find((s) => s.id === selectedSessionId)?.feeSplitFinalized
  );
  useEffect(() => {
    setEstimateNotice(null);
    setRosterPaymentFilter('all');
    setRosterSearch('');
    setSelectedMatchPlayerFilterId(null);
  }, [selectedSessionId, selectedSessionFinalized]);
  const [finalizeAckUnallocated, setFinalizeAckUnallocated] = useState(false);
  const [adjustmentBusyId, setAdjustmentBusyId] = useState<string | null>(null);

  const resolvedDetails = useMemo(
    () =>
      activeClub.paymentDetails ||
      parseClubPaymentDetails(
        activeClub.paymentInfo,
        activeClub.clubOwnerName || 'Club owner'
      ),
    [activeClub]
  );

  useEffect(() => {
    if (initialOpenPayInfo) {
      setShowPaymentInfoModal(true);
      onConsumeInitialOpenPayInfo?.();
    }
  }, [initialOpenPayInfo, onConsumeInitialOpenPayInfo]);

  const prevClubDefaultsRef = useRef({
    clubId: activeClub.id,
    targetPoints: clubTargetPoints,
  });
  const appliedDraftRef = useRef<PersistedMatchDraft | null>(
    initialDraftForSelectedSession
  );

  useEffect(() => {
    const prev = prevClubDefaultsRef.current;
    if (prev.clubId === activeClub.id && prev.targetPoints === clubTargetPoints) {
      return;
    }
    const wasPlaceholder = prev.clubId === 'club_empty_placeholder';
    prevClubDefaultsRef.current = {
      clubId: activeClub.id,
      targetPoints: clubTargetPoints,
    };
    // Preserve an actively restored draft when the club document finishes hydrating.
    if (wasPlaceholder && appliedDraftRef.current) {
      return;
    }
    const nextTarget = activeClub.defaultMatchTargetPoints ?? 21;
    setMatchTargetPoints(nextTarget);
    setFinalScoreA(String(nextTarget));
    setFinalScoreB(String(Math.max(0, nextTarget - 4)));
  }, [activeClub.id, activeClub.defaultMatchTargetPoints, clubTargetPoints]);

  useEffect(() => {
    if (!matchHistoryEnabled) {
      if (sessionSubTab === 'matches') setSessionSubTab('roster');
      if (showLogMatchDrawer) setShowLogMatchDrawer(false);
      return;
    }
    if (initialSessionSubTab !== undefined || initialShowLogMatchDrawer !== undefined) {
      if (initialSessionSubTab) {
        setSessionSubTab(initialSessionSubTab);
      }
      if (initialShowLogMatchDrawer !== undefined) {
        setShowLogMatchDrawer(initialShowLogMatchDrawer);
      } else if (initialSessionSubTab === 'matches') {
        setShowLogMatchDrawer(true);
      }
      onConsumeInitialSessionSubTab?.();
    }
  }, [
    matchHistoryEnabled,
    sessionSubTab,
    showLogMatchDrawer,
    initialSessionSubTab,
    initialShowLogMatchDrawer,
    onConsumeInitialSessionSubTab,
  ]);

  const [drafts, setDrafts] = useState<Record<string, SessionCostDraft>>({});

  const playerById = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of players) {
      map.set(p.id, p);
    }
    return map;
  }, [players]);

  const rankedPlayers = useMemo<RankedPlayer[]>(() => {
    const source =
      rankedPlayersProp && rankedPlayersProp.length > 0
        ? rankedPlayersProp
        : players;
    const first = source[0] as RankedPlayer | undefined;
    if (
      first &&
      typeof first.tier === 'string' &&
      typeof first.rank === 'number'
    ) {
      return source as RankedPlayer[];
    }
    return computePlayerLeaderboardAndTiers(players, matches, sessions);
  }, [rankedPlayersProp, players, matches, sessions]);

  // Oldest first, so the left arrow always goes to an earlier session and the right arrow to a later one
  const navSessions = [...sessions].sort(
    (x, y) =>
      x.sessionDate.localeCompare(y.sessionDate) ||
      x.startTime.localeCompare(y.startTime)
  );

  useEffect(() => {
    if (
      !restoredMatchDraft ||
      !session ||
      restoredMatchDraft.sessionId !== session.id ||
      appliedDraftRef.current === restoredMatchDraft
    ) {
      return;
    }
    appliedDraftRef.current = restoredMatchDraft;
    setMatchFormat(restoredMatchDraft.matchFormat);
    setTeamA1Id(restoredMatchDraft.teamA1Id);
    setTeamA2Id(restoredMatchDraft.teamA2Id);
    setTeamB1Id(restoredMatchDraft.teamB1Id);
    setTeamB2Id(restoredMatchDraft.teamB2Id);
    setMatchTargetPoints(restoredMatchDraft.matchTargetPoints);
    if (restoredMatchDraft.finalScoreA !== '') {
      setFinalScoreA(restoredMatchDraft.finalScoreA);
    }
    if (restoredMatchDraft.finalScoreB !== '') {
      setFinalScoreB(restoredMatchDraft.finalScoreB);
    }
  }, [restoredMatchDraft, session?.id]);

  // Keep default player selections synced with the current session's going roster
  useEffect(() => {
    if (!session || !clubDataReady) return;
    const goingIds = new Set(
      rsvps
        .filter((r) => r.sessionId === session.id && r.status === 'going')
        .map((r) => r.playerId)
    );
    if (goingIds.size === 0) return;
    const pool = rankedPlayers.filter((p) => goingIds.has(p.id));
    const pickDistinct = (prev: string, taken: Set<string>): string => {
      if (prev && goingIds.has(prev) && !taken.has(prev)) {
        taken.add(prev);
        return prev;
      }
      const next = pool.find((p) => !taken.has(p.id))?.id || '';
      if (next) taken.add(next);
      return next;
    };
    const taken = new Set<string>();
    const nextA1 = pickDistinct(teamA1Id, taken);
    const nextB1 = pickDistinct(teamB1Id, taken);
    const nextA2 = pickDistinct(teamA2Id, taken);
    const nextB2 = pickDistinct(teamB2Id, taken);
    if (nextA1 !== teamA1Id) setTeamA1Id(nextA1);
    if (nextB1 !== teamB1Id) setTeamB1Id(nextB1);
    if (nextA2 !== teamA2Id) setTeamA2Id(nextA2);
    if (nextB2 !== teamB2Id) setTeamB2Id(nextB2);
  }, [session?.id, clubDataReady, rankedPlayers, rsvps]);

  const onSessionMatchUiChangeRef = useRef(onSessionMatchUiChange);
  onSessionMatchUiChangeRef.current = onSessionMatchUiChange;
  useEffect(() => {
    if (!session || !clubDataReady) return;
    onSessionMatchUiChangeRef.current?.({
      sessionSubTab,
      showLogMatchDrawer,
      matchDraft: {
        sessionId: session.id,
        matchFormat,
        teamA1Id,
        teamA2Id,
        teamB1Id,
        teamB2Id,
        matchTargetPoints,
        finalScoreA,
        finalScoreB,
      },
    });
  }, [
    clubDataReady,
    session?.id,
    sessionSubTab,
    showLogMatchDrawer,
    matchFormat,
    teamA1Id,
    teamA2Id,
    teamB1Id,
    teamB2Id,
    matchTargetPoints,
    finalScoreA,
    finalScoreB,
  ]);


  const money = (amount: number, decimals = 2) =>
    formatClubCurrency(amount, activeClub, decimals);

  // Estimate only until the organizer enters their own count (or the session is finalized).
  const estimatedShuttlesFor = (s: Session) =>
    s.feeSplitFinalized || s.shuttlesUsed > 0
      ? 0
      : estimateShuttlesFromHistory(sessions, s.clubId, s.id);

  const getDraft = (s: Session): SessionCostDraft => {
    return (
      drafts[s.id] || buildSessionCostDraft(s, estimatedShuttlesFor(s))
    );
  };

  const clearDraft = (sessionId: string) => {
    setDrafts((prev) => {
      if (!(sessionId in prev)) return prev;
      const next = { ...prev };
      delete next[sessionId];
      return next;
    });
  };

  const updateDraft = (
    s: Session,
    patch: Partial<ReturnType<typeof getDraft>>
  ) => {
    const current = getDraft(s);
    setDrafts((prev) => ({
      ...prev,
      [s.id]: {
        ...current,
        ...prev[s.id],
        ...patch,
      },
    }));
  };

  const draft = getDraft(session);

  // Stores the cost inputs on the still-open session WITHOUT finalizing: players see the updated
  // estimate, nobody is billed, no wallet credit or pass is used.
  const handleSaveEstimate = async () => {
    if (!onFinalizeSessionShuttleAndSplit || isSavingEstimate) return;
    setIsSavingEstimate(true);
    setEstimateNotice(null);
    try {
      const result = await onFinalizeSessionShuttleAndSplit(
        session.id,
        session.bookingStatus,
        draft.courtFee,
        draft.shuttlesUsed,
        draft.shuttleUnitCost,
        draft.courtNumbers,
        false
      );
      if (result.ok) clearDraft(session.id);
      setEstimateNotice(
        result.ok
          ? { kind: 'ok', text: 'Estimate saved. Nobody has been billed yet.' }
          : { kind: 'error', text: result.reason }
      );
    } catch (err) {
      setEstimateNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not save the estimate.',
      });
    } finally {
      setIsSavingEstimate(false);
    }
  };
  const estimateDirty =
    draft.courtFee !== session.courtFee ||
    draft.shuttlesUsed !== session.shuttlesUsed ||
    draft.shuttleUnitCost !== session.shuttleUnitCost ||
    draft.courtNumbers !== session.courtNumbers;
  const sessionRsvps = rsvps.filter((r) => r.sessionId === session.id);
  const goingRsvps = sessionRsvps.filter((r) => r.status === 'going');
  const lateOutRsvps = sessionRsvps.filter((r) => r.status === 'late_out');
  const outRsvps = sessionRsvps.filter((r) => r.status === 'out');
  const chargeableRsvps = sessionRsvps.filter(
    (r) =>
      r.status === 'going' ||
      (r.status === 'late_out' && r.penaltyPercentApplied > 0)
  );

  // Roster rows to display:
  // Going players + Late Out players with penalty share
  const rosterParticipantRows = [
    ...goingRsvps,
    ...lateOutRsvps.filter((r) => r.penaltyPercentApplied > 0),
  ];

  const isCompleted =
    session.bookingStatus === 'completed' && session.feeSplitFinalized;
  const isPastOrCompleted = session.bookingStatus === 'completed';
  const isProposedUnbooked =
    !isPastOrCompleted && session.bookingStatus === 'pending';
  // nowMs ticks every 30s so the cancellation terms shown are never stale
  // Windows are measured from the stored startsAt and read in the CLUB's zone, never the device's.
  const clubTimeZone = resolveClubTimeZone(activeClub.timezone);
  const clubZoneLabel = getTimeZoneShortLabel(clubTimeZone, nowMs);
  const isSessionTimePast = isSessionCompletedOrPast(session, nowMs, clubTimeZone);
  const collectionSummary = computeSessionCollectionSummary(
    session,
    sessionRsvps,
    activeClub
  );
  const policy = evaluateTapOutWindow(session, activeClub, nowMs, clubTimeZone);
  const joinWindow = evaluateJoinWindow(session, nowMs, clubTimeZone);
  // Billing starts only once the courts are booked and the session has started
  const finalizeReadiness = evaluateFinalizeReadiness(session, nowMs, clubTimeZone);
  // Completed or past sessions in history can only be removed by Site Admins
  const canDeleteCurrentSession = Boolean(
    onDeleteSession &&
      canDeleteSessionWithPermission({
        session,
        permissionTier,
        canManageClub,
        clubTimeZone,
        nowMs,
      })
  );
  // A +1 guest can only be removed while a free cancel is still possible.
  const canRemoveGuest = canManageClub || policy.canFreeCancel;

  const currentRsvp = activePlayer
    ? sessionRsvps.find((r) => r.playerId === activePlayer.id)
    : undefined;
  // Members cannot join / edit guests once the session has started or its start time is
  // unreadable; organisers can always correct the roster. Someone who cancelled, late or not,
  // can sign up again until the start (the late fee only applies while they stay out).
  const canJoinOrEditGuests = canManageClub || joinWindow.canJoin;

  const {
    summaryCourtFee: displayCourtFee,
    summaryShuttleFee: computedShuttleFee,
    summaryTotalFee: totalSessionFee,
    draftCourtFee,
    draftShuttleFee,
    draftTotalFee: draftTotalSessionFee,
  } = computeSessionCostDisplayTotals(session, draft);

  const splitDetails = computeSessionSplitDetails(
    displayCourtFee,
    computedShuttleFee,
    sessionRsvps,
    activeClub.noShowFeePercent,
    {
      clubOwnerPlayerId: activeClub.clubOwnerPlayerId,
      excludeOwnerFromBilling: activeClub.excludeOwnerFromBilling,
    }
  );
  const previewSplits = splitDetails.splits;

  const goingHeadcount = getSessionGoingHeadcount(sessionRsvps);
  const totalGuestsCount = goingRsvps.reduce(
    (sum, r) => sum + getRsvpGuestCount(r),
    0
  );
  const myGuestCount = getRsvpGuestCount(currentRsvp);

  const myShareAmount = currentRsvp
    ? activeClub.excludeOwnerFromBilling &&
      currentRsvp.playerId === activeClub.clubOwnerPlayerId &&
      myGuestCount === 0
      ? 0
      : isCompleted
      ? currentRsvp.feeShare
      : previewSplits.get(currentRsvp.id)?.feeShare || 0
    : 0;

  // What the club wallet will do to a share once the host finalizes: shown up front so nobody
  // is told to pay money a pass or credit is about to cover.
  const walletClubId = session.clubId || activeClub.id;
  const coverageFor = (
    player: Player | null | undefined,
    gross: number,
    guestCount = 0
  ): WalletCoverage =>
    previewWalletCoverage({
      gross,
      guestCount,
      wallet: getPlayerClubWallet(player, walletClubId, walletsMap),
      earlierQueued: player
        ? countEarlierQueuedSessions({
            session,
            sessions,
            rsvps,
            playerId: player.id,
            timeZone: clubTimeZone,
          })
        : 0,
    });
  const isMyOwnerExcludedRow =
    Boolean(currentRsvp) &&
    Boolean(activeClub.excludeOwnerFromBilling) &&
    currentRsvp?.playerId === activeClub.clubOwnerPlayerId &&
    myGuestCount === 0;
  const myCoverage: WalletCoverage | null =
    !activePlayer || isCompleted || isMyOwnerExcludedRow
      ? null
      : coverageFor(
          activePlayer,
          currentRsvp?.status === 'going' ? myShareAmount : 1,
          myGuestCount
        );
  const myCoveredInFull =
    myCoverage !== null &&
    currentRsvp?.status === 'going' &&
    (myCoverage.kind === 'waiver' ||
      myCoverage.kind === 'pass' ||
      myCoverage.kind === 'credit_full');
  const myShareShown =
    myCoverage && currentRsvp?.status === 'going' && myCoverage.kind !== 'none'
      ? myCoverage.youPay
      : myShareAmount;

  const billedNow = summarizeSplit(previewSplits, sessionRsvps, {
    clubOwnerPlayerId: activeClub.clubOwnerPlayerId,
    excludeOwnerFromBilling: activeClub.excludeOwnerFromBilling,
  });
  // Before any cost is entered nobody has a share yet: say who will pay.
  const splitBasis =
    billedNow.players > 0
      ? billedNow
      : {
          players: chargeableRsvps.length,
          spots: chargeableRsvps.reduce((sum, r) => sum + getRsvpPartySize(r), 0),
          perSpot: 0,
        };

  const adjustmentRows = isCompleted
    ? sessionRsvps
        .map((r) => ({ rsvp: r, adjustment: getRsvpAdjustment(r) }))
        .filter((x) => x.adjustment.kind !== null)
    : [];
  const adjustmentDueTotal = Number(
    adjustmentRows
      .filter((x) => x.adjustment.kind === 'due')
      .reduce((sum, x) => sum + x.adjustment.amount, 0)
      .toFixed(2)
  );
  const adjustmentRefundTotal = Number(
    adjustmentRows
      .filter((x) => x.adjustment.kind === 'refund')
      .reduce((sum, x) => sum + x.adjustment.amount, 0)
      .toFixed(2)
  );

  // "Collected" includes settled cash/PayNow payments AND any confirmed partial cash already
  // recorded on still-open bills. Covered rows (pass/waiver/full credit/owner) count in benefits.
  const sessionCollectedTotal = isCompleted
    ? Number(
        chargeableRsvps
          .reduce((sum, r) => sum + getRsvpCashPaid(r), 0)
          .toFixed(2)
      )
    : 0;
  const sessionCoveredByBenefitsTotal = isCompleted
    ? Number(
        chargeableRsvps
          .reduce((sum, r) => {
            const ledger = getRsvpWalletLedger(r);
            if (ledger.walletWaiverApplied) return sum + ledger.grossFeeShare;
            if (ledger.walletPassApplied) {
              // The pass covers the player's seat; credit may also have met the guests' share
              return (
                sum +
                splitPartyShareForPass(ledger.grossFeeShare, getRsvpGuestCount(r)).playerShare +
                ledger.walletCreditApplied
              );
            }
            return sum + ledger.walletCreditApplied;
          }, 0)
          .toFixed(2)
      )
    : 0;
  const sessionUnpaidTotal = isCompleted
    ? Number(
        chargeableRsvps
          .filter((r) => r.paidStatus !== 'paid')
          .reduce((sum, r) => sum + r.feeShare, 0)
          .toFixed(2)
      )
    : 0;
  const sessionPaidCount = isCompleted
    ? chargeableRsvps.filter((r) => r.paidStatus === 'paid').length
    : 0;

  const spotsOpen = Math.max(0, session.maxPlayers - goingHeadcount);
  const targetRsvpForPayment = payingTargetRsvpId
    ? rsvps.find((r) => r.id === payingTargetRsvpId) || null
    : currentRsvp &&
      currentRsvp.paidStatus === 'unpaid' &&
      currentRsvp.feeShare > 0
    ? currentRsvp
    : null;

  // Join / guest edits report back instead of silently doing nothing
  const runTapRsvp = async (
    sessionId: string,
    player: Player,
    status: RsvpStatus,
    penaltyPercent?: number,
    guestCount?: number,
    expectedPolicy?: { status: RsvpStatus; penaltyPercent: number },
    allowCapacityOverride = false,
    /** Checked when its turn comes; an answer that no longer applies is dropped without a word. */
    stillApplies: () => boolean = () => true
  ): Promise<TapRsvpResult> => {
    setTapActionError(null);
    setPendingAnswers((n) => n + 1);
    // One at a time: an answer given while another is being saved waits its turn, then starts from
    // the saved row (hence the pause that lets it render).
    const run = answerQueue.current.then((): Promise<TapRsvpResult> | TapRsvpResult =>
      stillApplies()
        ? latestTapRsvp.current(
            sessionId,
            player,
            status,
            penaltyPercent,
            guestCount,
            expectedPolicy,
            allowCapacityOverride
          )
        : { ok: false, reason: '' }
    );
    answerQueue.current = run
      .catch(() => undefined)
      .then(() => new Promise((resolve) => setTimeout(resolve, 0)));
    try {
      const result = await run;
      if (!result.ok && result.reason) setTapActionError(result.reason);
      return result;
    } finally {
      setPendingAnswers((n) => n - 1);
    }
  };
  saveGuests.current = ({ sessionId, guests }) =>
    activePlayer
      ? // Saving guests for someone who is no longer going would sign them up again.
        runTapRsvp(sessionId, activePlayer, 'going', 100, guests, undefined, false, () =>
          latestRsvps.current.some(
            (r) => r.sessionId === sessionId && r.playerId === activePlayer.id && r.status === 'going'
          )
        )
      : Promise.resolve({ ok: false });
  // The count follows the finger; a guest still being saved already takes their spot.
  const shownGuests =
    guestSaver.wanted?.sessionId === session.id ? guestSaver.wanted.guests : myGuestCount;

  const handleDirectAddPlayer = async (
    player: Player,
    guestCount: number,
    allowCapacityOverride = false
  ): Promise<{ ok: boolean; reason?: string }> => {
    const result = await runTapRsvp(
      session.id,
      player,
      'going',
      0,
      guestCount,
      undefined,
      allowCapacityOverride
    );
    return {
      ok: result.ok,
      reason: result.ok ? undefined : result.reason,
    };
  };

  const handleChangeSession = (nextId: string) => {
    onSelectSession(nextId);
    setPayingTargetRsvpId(null);
  };

  const handleOpenPaymentModalForRsvp = (rsvpId: string) => {
    setPayingTargetRsvpId(rsvpId);
    setShowPaymentInfoModal(true);
  };

  const handleBatchApproveAllPending = async () => {
    if (
      !canApproveClubPayments ||
      !onAcceptRsvps ||
      isBatchApproving ||
      collectionSummary.pendingRsvpIds.length === 0
    )
      return;
    setIsBatchApproving(true);
    try {
      await onAcceptRsvps(collectionSummary.pendingRsvpIds, 'Received');
    } finally {
      setIsBatchApproving(false);
    }
  };

  // Session-scoped matches and player pools (sorted newest-first)
  const sessionMatches = sortMatchesNewestFirst(
    matches.filter((m) => m.sessionId === session.id),
    sessions
  );

  const filteredSessionMatches = sessionMatches.filter((m) => {
    if (selectedMatchPlayerFilterId) {
      return isPlayerInMatch(m, selectedMatchPlayerFilterId);
    }
    if (matchFilter === 'all' || !activePlayer) return true;
    return isPlayerInMatch(m, activePlayer.id);
  });

  const handleCopyMatchResults = async () => {
    if (sessionMatches.length === 0) return;
    const text = buildSessionMatchResultsSnippet({
      club: activeClub,
      session,
      matches: sessionMatches,
    });
    const ok = await copyTextReliable(text);
    if (ok) {
      setCopiedMatchResults(true);
      setTimeout(() => setCopiedMatchResults(false), 1800);
    }
  };

  const goingPlayerIdSet = new Set(goingRsvps.map((r) => r.playerId));
  const rankedById = new Map<string, RankedPlayer>(
    rankedPlayers.map((p) => [p.id, p])
  );
  const sessionGoingPlayers: RankedPlayer[] = [
    ...rankedPlayers.filter((p) => goingPlayerIdSet.has(p.id)),
    ...goingRsvps
      .filter((r) => !rankedById.has(r.playerId))
      .map(
        (r, idx): RankedPlayer => ({
          id: r.playerId,
          name: r.playerName,
          playerTag: `#${r.playerId.slice(-4).toUpperCase()}`,
          joinedClubIdsCsv: session.clubId,
          wins: 0,
          losses: 0,
          gamesPlayed: 0,
          pointsScored: 0,
          pointsConceded: 0,
          singlesWins: 0,
          singlesLosses: 0,
          doublesWins: 0,
          doublesLosses: 0,
          ratingScore: 1200,
          ownerId: r.ownerId,
          winRate: 0,
          pointDiff: 0,
          avgPointDiff: 0,
          pointsShare: 0,
          tier: 'C',
          tierTitle: 'Rising Shuttle',
          rank: rankedPlayers.length + idx + 1,
          recentForm: [],
        })
      ),
  ];
  // Only players who joined (RSVP'd going to) this session can be logged in its matches.
  const allMatchPlayerOptions = sessionGoingPlayers;
  const requiredMatchPlayers = matchFormat === 'doubles' ? 4 : 2;
  const hasEnoughMatchPlayers =
    allMatchPlayerOptions.length >= requiredMatchPlayers;

  const teamA1 =
    allMatchPlayerOptions.find((p) => p.id === teamA1Id) ||
    allMatchPlayerOptions[0];
  const teamA2 =
    matchFormat === 'doubles'
      ? allMatchPlayerOptions.find(
          (p) => p.id === teamA2Id && p.id !== teamA1?.id
        ) ||
        allMatchPlayerOptions.find(
          (p) => p.id !== teamA1?.id && p.id !== teamB1Id && p.id !== teamB2Id
        ) ||
        allMatchPlayerOptions.find((p) => p.id !== teamA1?.id) ||
        null
      : null;
  const teamB1 =
    allMatchPlayerOptions.find((p) => p.id === teamB1Id) ||
    allMatchPlayerOptions.find(
      (p) => p.id !== teamA1?.id && p.id !== teamA2?.id
    ) ||
    allMatchPlayerOptions[1] ||
    allMatchPlayerOptions[0];
  const teamB2 =
    matchFormat === 'doubles'
      ? allMatchPlayerOptions.find(
          (p) => p.id === teamB2Id && p.id !== teamB1?.id
        ) ||
        allMatchPlayerOptions.find(
          (p) => p.id !== teamB1?.id && p.id !== teamA1?.id && p.id !== teamA2?.id
        ) ||
        allMatchPlayerOptions.find((p) => p.id !== teamB1?.id) ||
        null
      : null;

  const selectedMatchPlayerIds = [teamA1, teamA2, teamB1, teamB2]
    .filter((p): p is RankedPlayer => Boolean(p))
    .map((p) => p.id);
  const hasDuplicateMatchPlayers =
    new Set(selectedMatchPlayerIds).size !== selectedMatchPlayerIds.length;

  // Auto-switch from doubles to singles if fewer than 4 players joined but >= 2 joined
  useEffect(() => {
    if (
      matchFormat === 'doubles' &&
      allMatchPlayerOptions.length >= 2 &&
      allMatchPlayerOptions.length < 4
    ) {
      setMatchFormat('singles');
    }
  }, [session.id, allMatchPlayerOptions.length, matchFormat]);

  const sessionMatchCounts = useMemo(
    () => computeSessionMatchCounts(sessionMatches),
    [sessionMatches]
  );

  const sessionPlayerRecords = useMemo(
    () => computeSessionPlayerRecords(sessionMatches, sessionGoingPlayers),
    [sessionMatches, sessionGoingPlayers]
  );

  const currentMatchSlots = {
    teamA1Id: teamA1?.id || '',
    teamA2Id: teamA2?.id || '',
    teamB1Id: teamB1?.id || '',
    teamB2Id: teamB2?.id || '',
  };

  const handleSelectMatchPlayer = (slot: MatchSlotKey, nextPlayerId: string) => {
    const next = assignPlayerToMatchSlot(
      currentMatchSlots,
      slot,
      nextPlayerId,
      matchFormat
    );
    setTeamA1Id(next.teamA1Id);
    setTeamA2Id(next.teamA2Id);
    setTeamB1Id(next.teamB1Id);
    setTeamB2Id(next.teamB2Id);
  };

  const handleQuickTapRosterPlayer = (playerId: string) => {
    const slotOrder: MatchSlotKey[] =
      matchFormat === 'doubles'
        ? ['teamA1Id', 'teamA2Id', 'teamB1Id', 'teamB2Id']
        : ['teamA1Id', 'teamB1Id'];
    const targetSlot = slotOrder.includes(activeMatchSlot)
      ? activeMatchSlot
      : slotOrder[0];
    handleSelectMatchPlayer(targetSlot, playerId);
    const nextIdx = (slotOrder.indexOf(targetSlot) + 1) % slotOrder.length;
    setActiveMatchSlot(slotOrder[nextIdx]);
  };

  const handleAutoBalanceTeams = () => {
    const balanced = pickBalancedMatchLineup(
      allMatchPlayerOptions,
      sessionMatchCounts,
      matchFormat
    );
    if (!balanced) return;
    setTeamA1Id(balanced.teamA1Id);
    setTeamA2Id(balanced.teamA2Id);
    setTeamB1Id(balanced.teamB1Id);
    setTeamB2Id(balanced.teamB2Id);
  };

  const handleRotateNextTeams = () => {
    const rotated = pickRotateNextLineup(
      allMatchPlayerOptions,
      sessionMatchCounts,
      sessionMatches[0],
      matchFormat
    );
    if (!rotated) return;
    setTeamA1Id(rotated.teamA1Id);
    setTeamA2Id(rotated.teamA2Id);
    setTeamB1Id(rotated.teamB1Id);
    setTeamB2Id(rotated.teamB2Id);
  };

  const handleLoadRematch = (match: BadmintonMatch) => {
    setMatchFormat(match.matchFormat);
    setTeamA1Id(match.teamAPlayer1Id);
    setTeamA2Id(match.matchFormat === 'doubles' ? match.teamAPlayer2Id : '');
    setTeamB1Id(match.teamBPlayer1Id);
    setTeamB2Id(match.matchFormat === 'doubles' ? match.teamBPlayer2Id : '');
    setFinalScoreA(String(matchTargetPoints));
    setFinalScoreB(String(Math.max(0, matchTargetPoints - 4)));
    setMatchScoreError(null);
    setShowLogMatchDrawer(true);
  };

  const handleSwapMatchSides = () => {
    const prevA1 = teamA1?.id || teamA1Id;
    const prevA2 = teamA2?.id || teamA2Id;
    const prevB1 = teamB1?.id || teamB1Id;
    const prevB2 = teamB2?.id || teamB2Id;
    setTeamA1Id(prevB1);
    setTeamA2Id(prevB2);
    setTeamB1Id(prevA1);
    setTeamB2Id(prevA2);
    const prevScoreA = finalScoreA;
    setFinalScoreA(finalScoreB);
    setFinalScoreB(prevScoreA);
  };

  const handleApplyTargetPreset = (pts: number) => {
    setMatchTargetPoints(pts);
    const curA = parseInt(finalScoreA, 10) || 0;
    const curB = parseInt(finalScoreB, 10) || 0;
    if (curB > curA) {
      setFinalScoreB(String(pts));
      setFinalScoreA(String(Math.min(Math.max(0, pts - 4), curA)));
    } else {
      setFinalScoreA(String(pts));
      setFinalScoreB(String(Math.min(Math.max(0, pts - 4), curB)));
    }
    if (matchScoreError) setMatchScoreError(null);
  };

  const handleSubmitSessionMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matchHistoryEnabled || !canManageClub || !onRecordMatch || !teamA1 || !teamB1) return;
    if (!hasEnoughMatchPlayers || hasDuplicateMatchPlayers) return;

    const rawA = Number(finalScoreA);
    const rawB = Number(finalScoreB);
    if (
      finalScoreA.trim() === '' ||
      finalScoreB.trim() === '' ||
      Number.isNaN(rawA) ||
      Number.isNaN(rawB)
    ) {
      setMatchScoreError('Scores must be valid whole numbers.');
      return;
    }
    const parsedA = Math.round(rawA);
    const parsedB = Math.round(rawB);
    const scoreErr = validateBadmintonMatchScores(
      parsedA,
      parsedB,
      matchTargetPoints
    );
    if (scoreErr) {
      setMatchScoreError(scoreErr);
      return;
    }
    setMatchScoreError(null);

    setIsSavingMatch(true);
    try {
      await onRecordMatch({
        sessionId: session.id,
        matchFormat,
        teamAPlayer1: teamA1,
        teamAPlayer2: matchFormat === 'doubles' ? teamA2 : null,
        teamBPlayer1: teamB1,
        teamBPlayer2: matchFormat === 'doubles' ? teamB2 : null,
        scoreTeamA: parsedA,
        scoreTeamB: parsedB,
        setScoresText: `${parsedA}-${parsedB}`,
        targetPoints: matchTargetPoints,
      });
      setSavedMatchNotice(`${parsedA}–${parsedB} saved. Standings are up to date.`);
      setTimeout(() => setSavedMatchNotice(null), 2500);
    } catch (err) {
      setMatchScoreError(
        err instanceof Error
          ? err.message
          : 'Failed to save match. Please check participant profiles and try again.'
      );
    } finally {
      setIsSavingMatch(false);
    }
  };

  // Play has begun: attendance matters now, and so does the money.
  const proximity =
    isCompleted || isPastOrCompleted ? null : getSessionProximityBadge(session, nowMs, clubTimeZone);
  const hasStarted = isSessionTimePast || proximity?.kind === 'live';
  const isUpcoming = !isPastOrCompleted && !isSessionTimePast;
  const canShareSplit = canManageClub && isCompleted;
  const canLogMatches = matchHistoryEnabled && canManageClub && Boolean(onRecordMatch);
  const loggerOpen = canLogMatches && (showLogMatchDrawer || sessionMatches.length === 0);

  const heroMenu: ActionMenuItem[] = [];
  if (canManageClub && onEditSessionDetails) {
    heroMenu.push({ label: 'Edit session', icon: <Pencil />, onSelect: () => setShowEditSessionModal(true) });
  }
  heroMenu.push({
    label: 'Payment details',
    icon: <CreditCard />,
    onSelect: () => setShowPaymentInfoModal(true),
  });
  if (canLogMatches) {
    heroMenu.push({
      label: 'Log a match',
      icon: <BadmintonMatchIcon />,
      onSelect: () => {
        setSessionSubTab('matches');
        setShowLogMatchDrawer(true);
      },
    });
  }
  if (canDeleteCurrentSession) {
    heroMenu.push({
      label: hasStarted || isPastOrCompleted ? 'Remove from history' : 'Delete session',
      icon: <Trash2 />,
      tone: 'danger',
      onSelect: () => {
        setDeleteSessionError(null);
        setConfirmDeleteSessionOpen(true);
      },
    });
  }

  const extendTo = normalizeExtendableToCourts(session.extendableToCourts);
  const canExtend =
    session.bookingStatus === 'booked' && !isCompleted && extendTo > (countCourts(session.courtNumbers) ?? 1);

  const rosterViews = rosterParticipantRows.map((rsvp) => {
    const player = playerById.get(rsvp.playerId);
    return describeRosterRow({
      rsvp,
      club: activeClub,
      wallet: getPlayerClubWallet(player, walletClubId, walletsMap),
      estimatedShare: previewSplits.get(rsvp.id)?.feeShare || 0,
      coverageFor: (gross, guests) => coverageFor(player, gross, guests),
      isSelf: rsvp.playerId === activePlayer?.id,
      isCompleted,
      canManage: canManageClub,
      money,
    });
  });
  const foundIds = new Set(filterSessionRosterRows(rosterParticipantRows, rosterSearch).map((r) => r.id));
  const visibleRosterViews = rosterViews.filter((view) => {
    if (!foundIds.has(view.rsvp.id)) return false;
    if (!canShareSplit || rosterPaymentFilter === 'all') return true;
    return (view.rsvp.feeShare <= 0 ? 'paid' : view.paidStatus) === rosterPaymentFilter;
  });

  const setGuestsFor = async (rsvp: SessionRsvp, player: Player, guests: number) => {
    const result = await runTapRsvp(session.id, player, 'going', 100, guests, undefined, true);
    if (!result.ok) {
      // The host is looking at the roster, not at their own answer in the header.
      setTapActionError(null);
      setRosterError(result.reason);
    }
  };

  const rosterActionsFor = (view: RosterRowView): RosterActions => {
    const { rsvp, isOwner, isSelf, adjustment, paidStatus } = view;
    const actions: RosterActions = {};
    if (!isCompleted) {
      if (!canManageClub) return actions;
      const player = playerById.get(rsvp.playerId);
      if (rsvp.status === 'going') {
        actions.onMarkAttendance = (target, outcome) => {
          if (outcome === 'no_show') setRosterConfirm({ kind: 'no_show', rsvp: target });
          else void onMarkAttendanceOutcome(target.id, outcome);
        };
        if (player && !session.feeSplitFinalized) {
          actions.onSetGuests = (target, guests) => void setGuestsFor(target, player, guests);
        }
      }
      if (onRemoveRsvp && !isSelf && !isOwner && rsvp.paidStatus === 'unpaid' && rsvp.feeShare === 0) {
        actions.onRemove = (target) => setRosterConfirm({ kind: 'remove', rsvp: target });
      }
      return actions;
    }

    if (canApproveClubPayments && onAcceptOrClearSingleRsvp && !isOwner && paidStatus !== 'paid') {
      actions.onReceived = (target) =>
        void onAcceptOrClearSingleRsvp(
          target.id,
          target.paidStatus === 'pending_approval' ? target.paidMethod || 'Received' : 'Received'
        );
      actions.onWaive = (target) => setRosterConfirm({ kind: 'waive', rsvp: target });
      if (onRejectPaymentForRsvp) {
        actions.onNotReceived = (target) => setRosterConfirm({ kind: 'not_received', rsvp: target });
      }
      if (onRecordPartialPaymentForRsvp) actions.onPartPayment = setPartialPayTarget;
    }
    if (canManageClub && !isOwner && onUpdateRsvpOweAmount) actions.onEditAmount = setEditOweTarget;
    if (canManageClub && onSettleRsvpAdjustment && adjustment?.kind) {
      actions.onSettleAdjustment = async (target) => {
        setAdjustmentBusyId(target.id);
        try {
          await onSettleRsvpAdjustment(target.id);
        } finally {
          setAdjustmentBusyId(null);
        }
      };
    }
    return actions;
  };

  const handleRosterConfirm = async ({ kind, rsvp }: RosterConfirm) => {
    setRosterConfirm(null);
    if (kind === 'no_show') await onMarkAttendanceOutcome(rsvp.id, 'no_show');
    else if (kind === 'remove') await onRemoveRsvp?.(rsvp.id);
    else if (kind === 'waive') await onAcceptOrClearSingleRsvp?.(rsvp.id, 'Fee Waived');
    else await onRejectPaymentForRsvp?.(rsvp.id);
  };

  const myWallet = getPlayerClubWallet(activePlayer, walletClubId, walletsMap);
  const showCoverage =
    isUpcoming &&
    activePlayer !== null &&
    myCoverage !== null &&
    currentRsvp?.status !== 'late_out' &&
    (myWallet.waiveAllFees || myWallet.freeSessionPasses > 0 || myWallet.creditBalance > 0);

  // My own bill, with its pay button, above everything else.
  const showsSettlement =
    isCompleted && activePlayer !== null && (currentRsvp?.status === 'going' || currentRsvp?.status === 'late_out');
  const costFirst = !canManageClub || hasStarted || isPastOrCompleted;
  const moneyRail =
    canManageClub && onFinalizeSessionShuttleAndSplit ? (
      <CostPanel
        key={session.id}
        session={session}
        club={activeClub}
        history={sessions}
        rsvps={sessionRsvps}
        draft={draft}
        onDraft={(patch) => updateDraft(session, patch)}
        courtFee={draftCourtFee}
        shuttleFee={draftShuttleFee}
        total={draftTotalSessionFee}
        shuttlesAreEstimate={!drafts[session.id] && estimatedShuttlesFor(session) > 0}
        basis={splitBasis}
        isCompleted={isCompleted}
        totals={
          isCompleted
            ? {
                collected: sessionCollectedTotal,
                paidCount: sessionPaidCount,
                billedCount: chargeableRsvps.length,
                covered: sessionCoveredByBenefitsTotal,
                stillDue: sessionUnpaidTotal,
                extraDue: adjustmentDueTotal,
                toRefund: adjustmentRefundTotal,
              }
            : null
        }
        finalize={finalizeReadiness}
        onFinalize={() => {
          setFinalizeError(null);
          setFinalizeAckUnallocated(false);
          setConfirmFinalizeOpen(true);
        }}
        onReopen={
          onReopenSessionSplit
            ? () => {
                setFinalizeError(null);
                setConfirmReopenSplitOpen(true);
              }
            : undefined
        }
        estimateDirty={estimateDirty}
        savingEstimate={isSavingEstimate}
        notice={estimateNotice}
        onSaveEstimate={() => void handleSaveEstimate()}
        onBookCourts={
          onUpdateSessionBooking
            ? async (courtNumbers, courtFee) => {
                const result = await onUpdateSessionBooking(session.id, {
                  bookingStatus: session.bookingStatus,
                  courtFee,
                  courtNumbers,
                  maxPlayers: session.maxPlayers,
                  extendableToCourts: session.extendableToCourts,
                });
                if (result.ok) {
                  updateDraft(session, { courtNumbers, courtFee });
                  setEstimateNotice({ kind: 'ok', text: `Booking updated to ${courtNumbers}.` });
                }
                return result;
              }
            : undefined
        }
      />
    ) : (
      <MyShareCard
        total={totalSessionFee}
        share={myShareShown}
        joined={currentRsvp?.status === 'going' || (currentRsvp?.status === 'late_out' && myShareShown > 0)}
        isCompleted={isCompleted}
        after={
          !myCoverage || currentRsvp?.status !== 'going' || myCoverage.kind === 'none'
            ? null
            : myCoverage.kind === 'pass' || myCoverage.kind === 'pass_guest'
            ? 'After your free pass'
            : myCoverage.kind === 'waiver'
            ? 'Your fee is waived'
            : 'After your credit'
        }
        money={money}
        onPaymentDetails={showsSettlement ? undefined : () => setShowPaymentInfoModal(true)}
      />
    );

  const standings = sessionPlayerRecords.filter((record) => record.games > 0);

  return (
    <div className="space-y-5 sm:space-y-6">
      <SessionToolbar
        session={session}
        sessions={navSessions}
        onSelect={handleChangeSession}
        onBack={onBackToSessions}
      />

      <SessionHero
        key={session.id}
        session={session}
        status={
          isCompleted
            ? collectionSummary.isAllSettled
              ? 'All settled'
              : 'Split final'
            : isPastOrCompleted || isSessionTimePast
            ? 'Waiting for the split'
            : isProposedUnbooked
            ? 'Court not booked'
            : null
        }
        proximity={proximity}
        zoneLabel={clubZoneLabel}
        zoneName={clubTimeZone.replace(/_/g, ' ')}
        extendTo={canExtend ? extendTo : 0}
        hostName={session.organizerName && session.organizerName !== activePlayer?.name ? session.organizerName : null}
        people={goingRsvps.map((r) => ({ id: r.playerId, name: r.playerName }))}
        headcount={goingHeadcount}
        guestCount={totalGuestsCount}
        ended={isPastOrCompleted || isSessionTimePast}
        settled={
          isCompleted && collectionSummary.totalBillable > 0
            ? { paid: collectionSummary.paidCount, total: collectionSummary.totalBillable }
            : null
        }
        shareLabel={canShareSplit ? 'Share the split' : 'Invite players'}
        onShare={() => setShowInviteModal(true)}
        menu={heroMenu}
      >
        {isUpcoming && activePlayer && (
          <RsvpPanel
            status={currentRsvp?.status}
            guests={shownGuests}
            spotsLeft={Math.max(0, spotsOpen + myGuestCount - shownGuests)}
            busy={isSubmittingRsvp}
            canAnswer={canJoinOrEditGuests}
            canRemoveGuest={canRemoveGuest}
            joinWindow={joinWindow}
            policy={policy}
            error={confirmTapOutOpen ? null : tapActionError}
            onGoing={(guests) => {
              hapticTap();
              if (currentRsvp?.status === 'going') {
                void guestSaver.request({ sessionId: session.id, guests });
              } else {
                void runTapRsvp(session.id, activePlayer, 'going', 100, guests);
              }
            }}
            onLeave={() => {
              setTapActionError(null);
              setNowMs(Date.now());
              setConfirmTapOutOpen(true);
            }}
          />
        )}
      </SessionHero>

      {showsSettlement && currentRsvp && (
        <MySettlement
          rsvp={currentRsvp}
          notBilled={isMyOwnerExcludedRow}
          recipientName={resolvedDetails.recipientName}
          money={money}
          onPay={() => handleOpenPaymentModalForRsvp(currentRsvp.id)}
          onViewDetails={() => setShowPaymentInfoModal(true)}
        />
      )}

      {!isCompleted && isSessionTimePast && !canManageClub && activePlayer && (
        <Notice icon={<Clock />} title="Waiting for the final split">
          {session.organizerName} still has to enter the shuttles used.
          {currentRsvp?.status === 'going' && ` Your share is about ${money(myShareShown)}.`}
        </Notice>
      )}

      {normalizePaymentTiming(session.paymentTiming) === 'before' && !isPastOrCompleted && (
        <Notice
          tone="warning"
          icon={<Banknote />}
          title="Paid before the match"
          action={<Button onClick={() => setShowPaymentInfoModal(true)}>How to pay</Button>}
        >
          {canManageClub
            ? 'Players see their estimated share and pay you before play. Save an estimate so the amount is right, then finalize after the match; any difference is settled with each player.'
            : currentRsvp?.status === 'going' && myCoveredInFull
            ? 'Nothing to pay up front: your pass, credit or waiver covers this session.'
            : currentRsvp?.status === 'going'
            ? `Send about ${money(myShareShown)} to the host before play. The exact share is worked out after the match.`
            : 'Everyone who joins pays an estimated share before play. The exact share is worked out after the match.'}
        </Notice>
      )}

      {showCoverage && myCoverage && (
        <CoverageNote
          coverage={myCoverage}
          joined={currentRsvp?.status === 'going'}
          guests={myGuestCount}
          passes={myWallet.freeSessionPasses}
          creditBalance={myWallet.creditBalance}
          clubName={activeClub.name}
          earlierSessions={listEarlierQueuedSessions({
            session,
            sessions,
            rsvps,
            playerId: activePlayer?.id ?? '',
            timeZone: clubTimeZone,
          })
            .map((e) => getSessionDateDisplay(e.sessionDate).compactLabel)
            .join(', ')}
          money={money}
        />
      )}

      {matchHistoryEnabled && (
        <SegmentedControl
          fullWidth
          className="sm:w-fit"
          options={[
            { value: 'roster', label: 'Players and split' },
            { value: 'matches', label: 'Matches', count: sessionMatches.length },
          ]}
          value={sessionSubTab}
          onChange={setSessionSubTab}
        />
      )}

      <AnimatePresence mode="wait" initial={false}>
        {sessionSubTab === 'roster' ? (
          <motion.div
            key="roster"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.24, ease: EASE_OUT }}
            className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] items-start"
          >
            <div className={`lg:col-start-2 lg:row-start-1 ${costFirst ? '' : 'max-lg:order-last'}`}>{moneyRail}</div>
            <div className="min-w-0 lg:col-start-1 lg:row-start-1">
              <SessionRoster
                rows={rosterViews}
                visibleRows={visibleRosterViews}
                actionsFor={rosterActionsFor}
                isRowBusy={(view) => isSubmittingRsvp || adjustmentBusyId === view.rsvp.id}
                showAttendance={canManageClub && !isCompleted && hasStarted}
                spotsLeft={spotsOpen}
                hint={
                  canManageClub && !isCompleted && hasStarted
                    ? 'Mark anyone who did not turn up, then finalize the split.'
                    : undefined
                }
                notComing={outRsvps.map((r) => r.playerName)}
                search={rosterSearch}
                onSearch={setRosterSearch}
                paymentFilter={rosterPaymentFilter}
                paymentCounts={
                  canShareSplit
                    ? {
                        pending: collectionSummary.pendingCount,
                        unpaid: collectionSummary.unpaidCount,
                        paid: collectionSummary.paidCount,
                      }
                    : null
                }
                onPaymentFilter={setRosterPaymentFilter}
                onAddPlayer={canManageClub && !isCompleted ? () => setShowAddPlayerModal(true) : undefined}
                onConfirmAll={
                  canApproveClubPayments && isCompleted && onAcceptRsvps
                    ? () => void handleBatchApproveAllPending()
                    : undefined
                }
                confirmAllCount={collectionSummary.pendingRsvpIds.length}
                confirmingAll={isBatchApproving}
              />
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="matches"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.24, ease: EASE_OUT }}
            className={`grid gap-6 items-start ${
              standings.length > 0 ? 'lg:grid-cols-[minmax(0,1fr)_21rem]' : ''
            }`}
          >
            <div className="min-w-0 space-y-6">
              <AnimatePresence initial={false}>
                {loggerOpen && (
                  <motion.div
                    key="logger"
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8, transition: { duration: 0.14 } }}
                    transition={{ duration: 0.26, ease: EASE_OUT }}
                  >
                    <MatchLogger
                      roster={allMatchPlayerOptions}
                      gamesPlayed={sessionMatchCounts}
                      format={matchFormat}
                      onFormat={setMatchFormat}
                      lineup={{ a1: teamA1, a2: teamA2, b1: teamB1, b2: teamB2 }}
                      activeSlot={activeMatchSlot}
                      onActiveSlot={setActiveMatchSlot}
                      onPick={handleSelectMatchPlayer}
                      onQuickPick={handleQuickTapRosterPlayer}
                      onBalance={handleAutoBalanceTeams}
                      onRotate={sessionMatches.length > 0 ? handleRotateNextTeams : undefined}
                      onSwap={handleSwapMatchSides}
                      scoreA={finalScoreA}
                      scoreB={finalScoreB}
                      onScoreA={(value) => {
                        setFinalScoreA(value);
                        setMatchScoreError(null);
                      }}
                      onScoreB={(value) => {
                        setFinalScoreB(value);
                        setMatchScoreError(null);
                      }}
                      target={matchTargetPoints}
                      clubTarget={clubTargetPoints}
                      onTarget={handleApplyTargetPreset}
                      error={matchScoreError}
                      onClearError={() => setMatchScoreError(null)}
                      saving={isSavingMatch}
                      blockedReason={
                        !hasEnoughMatchPlayers
                          ? `${matchFormat === 'doubles' ? 'Doubles' : 'Singles'} needs ${requiredMatchPlayers} players; ${allMatchPlayerOptions.length} joined.`
                          : hasDuplicateMatchPlayers
                          ? 'Each player can only be picked once.'
                          : null
                      }
                      onSubmit={handleSubmitSessionMatch}
                      onClose={sessionMatches.length > 0 ? () => setShowLogMatchDrawer(false) : undefined}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
              <SessionMatches
                matches={sessionMatches}
                visibleMatches={filteredSessionMatches}
                activePlayer={activePlayer}
                filter={matchFilter}
                onFilter={(value) => {
                  setMatchFilter(value);
                  setSelectedMatchPlayerFilterId(null);
                }}
                filteredPlayerName={
                  standings.find((record) => record.playerId === selectedMatchPlayerFilterId)?.name ?? null
                }
                onClearPlayerFilter={() => setSelectedMatchPlayerFilterId(null)}
                copied={copiedMatchResults}
                onCopyResults={() => void handleCopyMatchResults()}
                onToggleLogger={canLogMatches ? () => setShowLogMatchDrawer(true) : undefined}
                loggerOpen={loggerOpen}
                onRematch={canLogMatches ? handleLoadRematch : undefined}
                onDelete={
                  canManageClub && onDeleteMatch
                    ? (match) => {
                        setDeleteMatchError(null);
                        setPendingDeleteMatch(match);
                      }
                    : undefined
                }
                onOpenProfile={onOpenProfileView}
              />
            </div>
            {standings.length > 0 && (
              <SessionStandings
                records={standings}
                selectedId={selectedMatchPlayerFilterId}
                onSelect={setSelectedMatchPlayerFilterId}
              />
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <ShareSessionDialog
        open={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        session={session}
        club={activeClub}
        rsvps={sessionRsvps}
        paymentDetails={resolvedDetails}
        canShareSplit={canShareSplit}
      />

      <PaymentInfoDialog
        open={showPaymentInfoModal}
        onClose={() => setShowPaymentInfoModal(false)}
        session={session}
        club={activeClub}
        details={resolvedDetails}
        activePlayer={activePlayer}
        bill={targetRsvpForPayment}
        onSaveDetails={
          canManageClub && onUpdateClubPaymentDetails
            ? (details) => onUpdateClubPaymentDetails(activeClub.id, details)
            : undefined
        }
        onReportPaid={onNotifyPaymentSentForRsvp}
      />

      {onEditSessionDetails && (
        <EditSessionDialog
          open={showEditSessionModal && canManageClub}
          onClose={() => setShowEditSessionModal(false)}
          session={session}
          club={activeClub}
          onSave={(edits) => onEditSessionDetails(session.id, edits)}
        />
      )}

      {canManageClub && !isCompleted && (
        <AddPlayerModal
          isOpen={showAddPlayerModal}
          onClose={() => setShowAddPlayerModal(false)}
          session={session}
          players={players}
          sessionRsvps={sessionRsvps}
          rankedPlayers={rankedPlayers}
          onAddPlayer={handleDirectAddPlayer}
        />
      )}

      {onRecordPartialPaymentForRsvp && (
        <PartialPaymentModal
          rsvp={partialPayTarget}
          club={activeClub}
          sessionTitle={session.title}
          onClose={() => setPartialPayTarget(null)}
          onConfirm={onRecordPartialPaymentForRsvp}
        />
      )}
      {onUpdateRsvpOweAmount && (
        <EditOweAmountModal
          rsvp={editOweTarget}
          club={activeClub}
          sessionTitle={session.title}
          onClose={() => setEditOweTarget(null)}
          onConfirm={onUpdateRsvpOweAmount}
        />
      )}

      <RosterConfirmDialog
        pending={rosterConfirm}
        session={session}
        club={activeClub}
        onCancel={() => setRosterConfirm(null)}
        onConfirm={handleRosterConfirm}
      />

      {activePlayer && (
        <LeaveConfirm
          open={confirmTapOutOpen}
          session={session}
          policy={policy}
          clubTimeZone={clubTimeZone}
          error={tapActionError}
          onCancel={() => {
            setConfirmTapOutOpen(false);
            setTapActionError(null);
          }}
          onConfirm={async () => {
            guestSaver.cancel();
            // Send what this dialog showed; App compares it with the policy in force right
            // now and refuses (policy_changed) instead of silently applying other terms.
            const shown = {
              status: (policy.isPenaltyWindow ? 'late_out' : 'out') as RsvpStatus,
              penaltyPercent: policy.penaltyPercent,
            };
            const result = await runTapRsvp(
              session.id,
              activePlayer,
              shown.status,
              shown.penaltyPercent,
              undefined,
              shown
            );
            if (!result.ok && result.code === 'policy_changed') {
              // Stay open and refresh the terms so the player re-confirms the new ones
              setNowMs(Date.now());
            } else {
              setConfirmTapOutOpen(false);
            }
          }}
        />
      )}

      {onFinalizeSessionShuttleAndSplit && (
        <FinalizeConfirm
          open={confirmFinalizeOpen}
          session={session}
          club={activeClub}
          rsvps={sessionRsvps}
          draft={draft}
          isCompleted={isCompleted}
          acknowledged={finalizeAckUnallocated}
          onAcknowledge={setFinalizeAckUnallocated}
          error={finalizeError}
          onCancel={() => {
            setConfirmFinalizeOpen(false);
            setFinalizeError(null);
            setFinalizeAckUnallocated(false);
          }}
          onConfirm={async () => {
            setFinalizeError(null);
            const confirmFeeCheck = checkSessionFeeInputs(
              draft.courtFee,
              draft.shuttlesUsed,
              draft.shuttleUnitCost
            );
            if (!confirmFeeCheck.ok) {
              setFinalizeError(confirmFeeCheck.error);
              return;
            }
            const confirmDetails = computeSessionSplitDetails(
              confirmFeeCheck.courtFee,
              confirmFeeCheck.shuttleFee,
              sessionRsvps,
              activeClub.noShowFeePercent,
              {
                clubOwnerPlayerId: activeClub.clubOwnerPlayerId,
                excludeOwnerFromBilling: activeClub.excludeOwnerFromBilling,
              }
            );
            if (confirmDetails.hasUnallocated && !finalizeAckUnallocated) {
              setFinalizeError('Part of the cost is not charged to anyone. Tick the box above to finalize anyway.');
              return;
            }
            const result = await onFinalizeSessionShuttleAndSplit(
              session.id,
              'completed',
              draft.courtFee,
              draft.shuttlesUsed,
              draft.shuttleUnitCost,
              draft.courtNumbers,
              true,
              { acknowledgeUnallocated: finalizeAckUnallocated }
            );
            if (result.ok) {
              clearDraft(session.id);
              setConfirmFinalizeOpen(false);
              setFinalizeAckUnallocated(false);
            } else {
              setFinalizeError(result.reason);
            }
          }}
        />
      )}

      {onReopenSessionSplit && (
        <ReopenConfirm
          open={confirmReopenSplitOpen}
          session={session}
          error={finalizeError}
          onCancel={() => {
            setConfirmReopenSplitOpen(false);
            setFinalizeError(null);
          }}
          onConfirm={async () => {
            setFinalizeError(null);
            const result = await onReopenSessionSplit(session.id);
            if (result.ok) setConfirmReopenSplitOpen(false);
            else setFinalizeError(result.reason);
          }}
        />
      )}

      {canDeleteCurrentSession && onDeleteSession && (
        <DeleteSessionConfirm
          open={confirmDeleteSessionOpen}
          session={session}
          past={isPastOrCompleted || isSessionTimePast}
          error={deleteSessionError}
          onCancel={() => {
            setConfirmDeleteSessionOpen(false);
            setDeleteSessionError(null);
          }}
          onConfirm={async () => {
            setDeleteSessionError(null);
            const result = await onDeleteSession(session.id);
            if (result && !result.ok) setDeleteSessionError(result.reason);
            else setConfirmDeleteSessionOpen(false);
          }}
        />
      )}

      {onDeleteMatch && (
        <DeleteMatchConfirm
          match={pendingDeleteMatch}
          error={deleteMatchError}
          onCancel={() => {
            setPendingDeleteMatch(null);
            setDeleteMatchError(null);
          }}
          onConfirm={async () => {
            if (!pendingDeleteMatch) return;
            setDeleteMatchError(null);
            try {
              await onDeleteMatch(pendingDeleteMatch.id);
              // Close only once the delete (and the stat rollback) really succeeded
              setPendingDeleteMatch(null);
            } catch (err) {
              setDeleteMatchError(
                err instanceof Error && err.message && !err.message.startsWith('{')
                  ? err.message
                  : 'Could not delete the match. Refresh and try again.'
              );
            }
          }}
        />
      )}

      <Toast
        message={rosterError ?? savedMatchNotice}
        tone={rosterError ? 'error' : 'success'}
        onDismiss={() => {
          setRosterError(null);
          setSavedMatchNotice(null);
        }}
      />
    </div>
  );
};

export const TapRsvpPortal: React.FC<TapRsvpPortalProps> = (props) => {
  const { sessions, selectedSessionId, activeClub, clubDataReady = true, onBackToSessions } = props;
  const session = sessions.find((s) => s.id === selectedSessionId) || sessions[0] || null;

  if (!session) {
    if (!clubDataReady) {
      return (
        <div role="status" aria-label="Loading session" className="space-y-5">
          <Skeleton className="h-10 w-28" />
          <Skeleton className="h-80 rounded-3xl" />
          <Skeleton className="h-64 rounded-2xl" />
        </div>
      );
    }
    return (
      <EmptyState
        icon={<CalendarDays />}
        title="No sessions yet"
        action={
          onBackToSessions && (
            <Button icon={<ArrowLeft />} onClick={onBackToSessions}>
              Back to sessions
            </Button>
          )
        }
      >
        {activeClub.name} has nothing scheduled.
      </EmptyState>
    );
  }

  return <TapRsvpSessionContent {...props} session={session} />;
};
