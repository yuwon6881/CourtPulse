import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Edit3,
  Gift,
  Lock,
  Minus,
  Phone,
  Plus,
  RotateCw,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  Wallet,
  Trash2,
  User,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AttendanceOutcome,
  BadmintonMatch,
  BookingStatus,
  Club,
  ClubPaymentDetails,
  MatchFormat,
  PaymentTiming,
  PermissionTier,
  Player,
  PlayerBenefitWallet,
  RankedPlayer,
  RsvpStatus,
  Session,
  SessionRsvp,
} from '../types';
import {
  buildGroupChatSnippet,
  buildShareableClubAndSessionUrl,
  checkSessionFeeInputs,
  computePlayerLeaderboardAndTiers,
  computeSessionSplitDetails,
  evaluateFinalizeReadiness,
  evaluateJoinWindow,
  evaluateTapOutWindow,
  filterAvailableTeammatePlayers,
  formatMatchSideLabel,
  formatPartialPaidMethod,
  getPlayerClubWallet,
  PASS_GUEST_DUE_METHOD,
  splitPartyShareForPass,
  getRsvpAdjustment,
  getRsvpCashPaid,
  getRsvpGuestCount,
  getRsvpPartySize,
  getRsvpWalletLedger,
  getSessionDateDisplay,
  getSessionGoingHeadcount,
  isPlayerInMatch,
  isCoveredRsvp,
  isSessionCompletedOrPast,
  parseClubPaymentDetails,
  parseReportedPartialAmount,
  sortMatchesNewestFirst,
  TapRsvpResult,
  validateBadmintonMatchScores,
  formatClubCurrency,
  getClubCurrencySymbol,
} from '../utils/badmintonLogic';
import {
  copyTextReliable,
  createOrReuseShortInviteUrl,
  getCachedShortInviteUrl,
} from '../utils/shortInvite';
import type { ActionResult } from '../utils/walletLedger';
import {
  formatClubInstant,
  getTimeZoneShortLabel,
  resolveClubTimeZone,
} from '../utils/clubTime';
import {
  countCourts,
  evaluateCourtBookingAdvice,
  evaluateCourtExpansion,
  formatCourtCount,
  normalizeExtendableToCourts,
  suggestExpandedMaxPlayers,
} from '../utils/courtAdvice';
import {
  assignPlayerToMatchSlot,
  buildSessionCostDraft,
  buildSessionPaymentReference,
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
  buildSessionSettlementSnippet,
  computeSessionPlayerRecords,
  filterSessionRosterRows,
  getSessionProximityBadge,
  pickRotateNextLineup,
} from '../utils/sessionQoLHelpers';
import { CourtSuggestion } from './CourtSuggestion';
import { AddPlayerModal } from './AddPlayerModal';
import { EditOweAmountModal, PartialPaymentModal } from './PaymentActionModals';
import { Button } from './ui/Button';
import { BadmintonMatchIcon } from './ui/BadmintonIcons';
import { ScorePickerInput } from './ui/ScorePickerInput';
import {
  ConfirmModal,
  FormAlertBanner,
  SegmentedControl,
  StyledInput,
  StyledSelect,
  StyledTimePicker,
} from './ui/FormControls';
import { backdropClose } from '../utils/backdropClose';
import {
  describePaymentTiming,
  normalizePaymentTiming,
  PAYMENT_TIMING_OPTIONS,
} from '../utils/paymentTiming';
import {
  countEarlierQueuedSessions,
  listEarlierQueuedSessions,
  describeWalletPaidMethod,
  previewWalletCoverage,
  type WalletCoverage,
} from '../utils/walletPreview';
import { estimateShuttlesFromHistory } from '../utils/sessionDefaults';
import type { PersistedMatchDraft } from '../utils/navigationPersistence';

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
  onEditSessionDetails?: (
    sessionId: string,
    updates: {
      title: string;
      venue: string;
      courtNumbers: string;
      sessionDate: string;
      startTime: string;
      endTime: string;
      bookingStatus: BookingStatus;
      courtFee: number;
      maxPlayers: number;
      extendableToCourts?: number;
      paymentTiming?: PaymentTiming;
    }
  ) => Promise<ActionResult>;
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
  ) => Promise<void>;
  onRejectPaymentForRsvp?: (rsvpId: string) => Promise<void>;
  onRecordPartialPaymentForRsvp?: (
    rsvpId: string,
    amountPaid: number,
    method?: string
  ) => Promise<ActionResult>;
  onUpdateRsvpOweAmount?: (
    rsvpId: string,
    updates: { remainingOwed: number; cashPaidAmount?: number; paidMethod?: string }
  ) => Promise<ActionResult>;
  onOpenMatchScorerForSession?: (sessionId: string) => void;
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
  onRejectPaymentForRsvp,
  onRecordPartialPaymentForRsvp,
  onUpdateRsvpOweAmount,
  onOpenMatchScorerForSession,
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
  const [showCostEditor, setShowCostEditor] = useState(false);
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

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedChat, setCopiedChat] = useState(false);
  const [copiedMatchResults, setCopiedMatchResults] = useState(false);
  const [shareModalTab, setShareModalTab] = useState<'invite' | 'settlement'>(
    'invite'
  );
  const [confirmTapOutOpen, setConfirmTapOutOpen] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [sharePreviewOpen, setSharePreviewOpen] = useState(false);
  const sharePreviewId = useId();
  const [sessionActionsOpen, setSessionActionsOpen] = useState(false);
  const sessionActionsId = useId();
  const [openPaymentActionsId, setOpenPaymentActionsId] = useState<string | null>(null);
  const [showPaymentInfoModal, setShowPaymentInfoModal] = useState<boolean>(
    Boolean(initialOpenPayInfo)
  );
  const [payingTargetRsvpId, setPayingTargetRsvpId] = useState<string | null>(
    null
  );
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [paymentSubmittedBanner, setPaymentSubmittedBanner] = useState<
    string | null
  >(null);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [playerPayMode, setPlayerPayMode] = useState<'full' | 'partial'>('full');
  const [playerPartialInput, setPlayerPartialInput] = useState('');
  const [playerPartialError, setPlayerPartialError] = useState<string | null>(
    null
  );
  const [partialPayTarget, setPartialPayTarget] = useState<SessionRsvp | null>(
    null
  );
  const [editOweTarget, setEditOweTarget] = useState<SessionRsvp | null>(null);
  const [rosterSearch, setRosterSearch] = useState('');
  const [rosterPaymentFilter, setRosterPaymentFilter] = useState<
    'all' | 'pending_approval' | 'unpaid' | 'paid'
  >('all');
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
  const [editSessTitle, setEditSessTitle] = useState('');
  const [editSessVenue, setEditSessVenue] = useState('');
  const [editSessCourts, setEditSessCourts] = useState('');
  const [editSessDate, setEditSessDate] = useState('');
  const [editSessStartTime, setEditSessStartTime] = useState('20:00');
  const [editSessEndTime, setEditSessEndTime] = useState('22:00');
  const [editSessStatus, setEditSessStatus] =
    useState<BookingStatus>('booked');
  const [editSessCourtFee, setEditSessCourtFee] = useState<number>(60);
  const [editSessMaxPlayers, setEditSessMaxPlayers] = useState<number>(8);
  const [editSessExtendableToCourts, setEditSessExtendableToCourts] =
    useState<number>(0);
  const [editSessPaymentTiming, setEditSessPaymentTiming] =
    useState<PaymentTiming>('after');
  const [expandCourtsOpen, setExpandCourtsOpen] = useState(false);
  const [expandCourtsLabel, setExpandCourtsLabel] = useState('');
  const [expandCourtsFee, setExpandCourtsFee] = useState<number>(0);
  const [isSavingExpandCourts, setIsSavingExpandCourts] = useState(false);
  const [expandCourtsError, setExpandCourtsError] = useState<string | null>(
    null
  );
  const [editSessionError, setEditSessionError] = useState<string | null>(null);
  const [isSavingSessionEdit, setIsSavingSessionEdit] = useState(false);
  const [isSubmittingRsvp, setIsSubmittingRsvp] = useState(false);
  const [pendingRejectRsvp, setPendingRejectRsvp] =
    useState<SessionRsvp | null>(null);
  const [pendingWaiveRsvp, setPendingWaiveRsvp] =
    useState<SessionRsvp | null>(null);
  const [pendingNoShowRsvp, setPendingNoShowRsvp] =
    useState<SessionRsvp | null>(null);
  const [pendingRemoveRsvp, setPendingRemoveRsvp] =
    useState<SessionRsvp | null>(null);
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

  const [editingPaymentConfig, setEditingPaymentConfig] =
    useState<boolean>(false);
  const [editRecipient, setEditRecipient] = useState<string>(
    resolvedDetails.recipientName
  );
  const [editPhone, setEditPhone] = useState<string>(
    resolvedDetails.phoneNumber
  );
  const [editBankName, setEditBankName] = useState<string>(
    resolvedDetails.bankName
  );
  const [editBankAccount, setEditBankAccount] = useState<string>(
    resolvedDetails.bankAccountNumber
  );
  const [editPaymentNotes, setEditPaymentNotes] = useState<string>(
    resolvedDetails.paymentNotes
  );
  const [paymentConfigErrors, setPaymentConfigErrors] = useState<{
    recipient?: string;
    phone?: string;
    bankName?: string;
    bankAccount?: string;
  }>({});
  const [savedPaymentConfigNotice, setSavedPaymentConfigNotice] =
    useState<boolean>(false);

  const paymentInfoRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setEditRecipient(resolvedDetails.recipientName);
    setEditPhone(resolvedDetails.phoneNumber);
    setEditBankName(resolvedDetails.bankName);
    setEditBankAccount(resolvedDetails.bankAccountNumber);
    setEditPaymentNotes(resolvedDetails.paymentNotes);
  }, [resolvedDetails]);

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
  const activeSessionIndex = session
    ? navSessions.findIndex((s) => s.id === session.id)
    : -1;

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
  const currencySymbol = getClubCurrencySymbol(activeClub);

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

  const presentSample = sessionRsvps.find(
    (r) =>
      r.status === 'going' &&
      r.attendanceOutcome === 'present' &&
      (!activeClub.excludeOwnerFromBilling ||
        r.playerId !== activeClub.clubOwnerPlayerId)
  );
  const samplePresentShare = presentSample
    ? Number(
        (
          (previewSplits.get(presentSample.id)?.feeShare || 0) /
          Math.max(1, getRsvpPartySize(presentSample))
        ).toFixed(2)
      )
    : 0;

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

  const dateLabel = getSessionDateDisplay(session.sessionDate).fullLabel;
  const fallbackShareUrl = buildShareableClubAndSessionUrl(
    activeClub.id,
    session,
    activeClub
  );
  const [shortShareUrl, setShortShareUrl] = useState<string | null>(() =>
    getCachedShortInviteUrl(activeClub.id, session.id)
  );

  useEffect(() => {
    setShortShareUrl(getCachedShortInviteUrl(activeClub.id, session.id));
  }, [activeClub.id, session.id]);

  useEffect(() => {
    if (!showInviteModal) return;
    let cancelled = false;
    createOrReuseShortInviteUrl({
      clubId: activeClub.id,
      session,
      club: activeClub,
    }).then((resolved) => {
      if (!cancelled) setShortShareUrl(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [
    showInviteModal,
    activeClub.id,
    activeClub.name,
    activeClub.currency,
    activeClub.freeCancelHours,
    activeClub.lockCancelHours,
    activeClub.lateCancelFeePercent,
    activeClub.noShowFeePercent,
    session.id,
    session.title,
    session.venue,
    session.courtNumbers,
    session.sessionDate,
    session.startTime,
    session.endTime,
    session.bookingStatus,
    session.courtFee,
    session.maxPlayers,
    session.organizerName,
  ]);

  const shareUrl = shortShareUrl || fallbackShareUrl;
  const groupChatText = buildGroupChatSnippet(
    activeClub,
    session,
    sessionRsvps,
    shareUrl
  );

  const spotsOpen = Math.max(0, session.maxPlayers - goingHeadcount);
  const isRosterFull = spotsOpen <= 0;
  const fillPct = Math.min(
    100,
    Math.round((goingHeadcount / Math.max(1, session.maxPlayers)) * 100)
  );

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
    allowCapacityOverride = false
  ): Promise<TapRsvpResult> => {
    if (isSubmittingRsvp) {
      return { ok: false, reason: 'RSVP update in progress. Please wait.' };
    }
    setTapActionError(null);
    setIsSubmittingRsvp(true);
    try {
      const result = await onTapRsvp(
        sessionId,
        player,
        status,
        penaltyPercent,
        guestCount,
        expectedPolicy,
        allowCapacityOverride
      );
      if (!result.ok) setTapActionError(result.reason);
      return result;
    } finally {
      setIsSubmittingRsvp(false);
    }
  };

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
    setSessionActionsOpen(false);
    setOpenPaymentActionsId(null);
    onSelectSession(nextId);
    setPayingTargetRsvpId(null);
    setPaymentSubmittedBanner(null);
  };

  const handleOpenPaymentModalForRsvp = (rsvpId: string) => {
    setPayingTargetRsvpId(rsvpId);
    setShowPaymentInfoModal(true);
    setPaymentSubmittedBanner(null);
    setPlayerPayMode('full');
    setPlayerPartialInput('');
    setPlayerPartialError(null);
  };

  const handleCopyField = async (key: string, val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleSavePaymentConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageClub || !onUpdateClubPaymentDetails) return;
    const nextErrors: typeof paymentConfigErrors = {};
    if (!editRecipient.trim()) {
      nextErrors.recipient = 'Please enter the recipient / account holder name.';
    }
    if (!editPhone.trim()) {
      nextErrors.phone = 'Please enter a PayNow or mobile transfer number.';
    }
    if (!editBankName.trim()) {
      nextErrors.bankName = 'Please enter a bank name.';
    }
    if (!editBankAccount.trim()) {
      nextErrors.bankAccount = 'Please enter a bank account number.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setPaymentConfigErrors(nextErrors);
      return;
    }
    setPaymentConfigErrors({});
    await onUpdateClubPaymentDetails(activeClub.id, {
      recipientName: editRecipient.trim(),
      phoneNumber: editPhone.trim(),
      bankName: editBankName.trim(),
      bankAccountNumber: editBankAccount.trim(),
      paymentNotes:
        editPaymentNotes.trim() ||
        'Include your name & session date in transfer reference',
    });
    setEditingPaymentConfig(false);
    setSavedPaymentConfigNotice(true);
    setTimeout(() => setSavedPaymentConfigNotice(false), 2000);
  };

  const handleConfirmUserPaymentSent = async () => {
    if (!targetRsvpForPayment || !onNotifyPaymentSentForRsvp || isSubmittingPayment)
      return;
    let method = 'Submitted';
    let submittedAmount = targetRsvpForPayment.feeShare;
    if (playerPayMode === 'partial') {
      const parsed = Number(playerPartialInput);
      if (
        !playerPartialInput.trim() ||
        !Number.isFinite(parsed) ||
        parsed <= 0 ||
        parsed > targetRsvpForPayment.feeShare + 0.004
      ) {
        setPlayerPartialError(
          `Enter an amount between 0.01 and ${money(targetRsvpForPayment.feeShare)}.`
        );
        return;
      }
      submittedAmount = Number(parsed.toFixed(2));
      method =
        submittedAmount >= targetRsvpForPayment.feeShare - 0.004
          ? 'Submitted'
          : formatPartialPaidMethod(submittedAmount, activeClub);
    }
    setPlayerPartialError(null);
    setIsSubmittingPayment(true);
    try {
      if (!(await onNotifyPaymentSentForRsvp(targetRsvpForPayment.id, method)))
        return;
      setPaymentSubmittedBanner(
        playerPayMode === 'partial' && submittedAmount < targetRsvpForPayment.feeShare - 0.004
          ? `Reported partial payment of ${money(submittedAmount)} (toward ${money(targetRsvpForPayment.feeShare)} due). Waiting for host confirmation.`
          : `Submitted ${money(targetRsvpForPayment.feeShare)} for this session. Waiting for Admin / Club Owner confirmation.`
      );
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  const handleBatchApproveAllPending = async () => {
    if (
      !canApproveClubPayments ||
      !onAcceptOrClearSingleRsvp ||
      isBatchApproving ||
      collectionSummary.pendingRsvpIds.length === 0
    )
      return;
    setIsBatchApproving(true);
    try {
      for (const rsvpId of collectionSummary.pendingRsvpIds) {
        await onAcceptOrClearSingleRsvp(rsvpId, 'Received');
      }
    } finally {
      setIsBatchApproving(false);
    }
  };

  const handleCopyUrl = async () => {
    const urlToCopy = shortShareUrl
      ? shortShareUrl
      : createOrReuseShortInviteUrl({
          clubId: activeClub.id,
          session,
          club: activeClub,
        }).then((resolved) => {
          setShortShareUrl(resolved);
          return resolved;
        });
    const ok = await copyTextReliable(urlToCopy);
    if (ok) {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    }
  };

  const handleCopyChat = async () => {
    const textToCopy = shortShareUrl
      ? groupChatText
      : createOrReuseShortInviteUrl({
          clubId: activeClub.id,
          session,
          club: activeClub,
        }).then((resolved) => {
          setShortShareUrl(resolved);
          return buildGroupChatSnippet(activeClub, session, sessionRsvps, resolved);
        });
    const ok = await copyTextReliable(textToCopy);
    if (ok) {
      setCopiedChat(true);
      setTimeout(() => setCopiedChat(false), 1800);
    }
  };

  const settlementSummaryText = useMemo(
    () =>
      buildSessionSettlementSnippet({
        club: activeClub,
        session,
        rsvps: sessionRsvps,
        paymentDetails: resolvedDetails,
        shareUrl,
        formatCurrency: (n) => formatClubCurrency(n, activeClub),
      }),
    [activeClub, session, sessionRsvps, resolvedDetails, shareUrl]
  );

  const handleCopySettlementSummary = async () => {
    const textToCopy = shortShareUrl
      ? settlementSummaryText
      : createOrReuseShortInviteUrl({
          clubId: activeClub.id,
          session,
          club: activeClub,
        }).then((resolved) => {
          setShortShareUrl(resolved);
          return buildSessionSettlementSnippet({
            club: activeClub,
            session,
            rsvps: sessionRsvps,
            paymentDetails: resolvedDetails,
            shareUrl: resolved,
            formatCurrency: (n) => formatClubCurrency(n, activeClub),
          });
        });
    const ok = await copyTextReliable(textToCopy);
    if (ok) {
      setCopiedChat(true);
      setTimeout(() => setCopiedChat(false), 1800);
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

  const numScoreA = parseInt(finalScoreA, 10) || 0;
  const numScoreB = parseInt(finalScoreB, 10) || 0;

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
      setSavedMatchNotice(`Logged ${parsedA}–${parsedB} · Standings updated`);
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

  const renderPlayerOptions = (excludeIds: string[] = []) => {
    return (
      <>
        {filterAvailableTeammatePlayers(allMatchPlayerOptions, excludeIds).map(
          (p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.ratingScore})
            </option>
          )
        )}
      </>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Session Dedicated Header — Structured 2-Tier Responsive Layout for All Screen Widths */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-5 space-y-3.5 shadow-2xs">
        {/* Tier 1: Back Navigation, Status Context & Session Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            {onBackToSessions && (
              <button
                type="button"
                onClick={onBackToSessions}
                className="h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer shadow-2xs transition-colors"
                aria-label="Back to sessions"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>All Sessions</span>
              </button>
            )}

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-bold ${
                  isCompleted
                    ? collectionSummary.isAllSettled
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-blue-700 dark:text-blue-400'
                    : isPastOrCompleted || isSessionTimePast
                    ? 'text-amber-700 dark:text-amber-400'
                    : isProposedUnbooked
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {isCompleted ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : isPastOrCompleted || isSessionTimePast ? (
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                ) : null}
                <span>
                  {isCompleted
                    ? collectionSummary.isAllSettled
                      ? 'Finalized · All Settled'
                      : `Finalized · ${collectionSummary.paidCount}/${collectionSummary.totalBillable} Paid`
                    : isPastOrCompleted || isSessionTimePast
                    ? 'Past · Pending Split'
                    : isProposedUnbooked
                    ? 'Proposed'
                    : 'Upcoming'}
                </span>
              </span>

              {(() => {
                const proximity = getSessionProximityBadge(
                  session,
                  nowMs,
                  clubTimeZone
                );
                if (isCompleted || isPastOrCompleted || !proximity) return null;
                return (
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold tracking-tight border shrink-0 ${
                      proximity.kind === 'live'
                        ? 'bg-emerald-50 dark:bg-emerald-950/70 border-emerald-300/90 dark:border-emerald-700/80 text-emerald-800 dark:text-emerald-300'
                        : proximity.kind === 'soon'
                        ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300/90 dark:border-amber-700/80 text-amber-800 dark:text-amber-300'
                        : 'bg-slate-100/85 dark:bg-slate-800/80 border-slate-200/90 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {proximity.kind === 'live' && (
                      <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-600 dark:bg-emerald-400" />
                      </span>
                    )}
                    <span>{proximity.label}</span>
                  </span>
                );
              })()}

              {navSessions.length > 1 && activeSessionIndex >= 0 && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400 font-medium">
                    {activeSessionIndex + 1}/{navSessions.length}
                  </span>
                </>
              )}
            </div>
          </div>

          {navSessions.length > 1 && (
            <div className="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
              <button
                type="button"
                disabled={activeSessionIndex <= 0}
                onClick={() => {
                  if (activeSessionIndex > 0) {
                    handleChangeSession(navSessions[activeSessionIndex - 1].id);
                  }
                }}
                className="hidden sm:flex h-9 w-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer shrink-0 shadow-2xs"
                aria-label="Previous session"
                title="Previous session"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="flex-1 sm:w-60 md:w-64 min-w-0">
                <StyledSelect
                  aria-label="Switch session"
                  value={session.id}
                  onChange={(e) => handleChangeSession(e.target.value)}
                  className="h-11 sm:h-9 text-xs"
                >
                  {navSessions.map((s) => {
                    const d = getSessionDateDisplay(s.sessionDate);
                    return (
                      <option key={s.id} value={s.id}>
                        {d.compactLabel} · {s.title}
                      </option>
                    );
                  })}
                </StyledSelect>
              </div>
              <button
                type="button"
                disabled={
                  activeSessionIndex < 0 ||
                  activeSessionIndex >= navSessions.length - 1
                }
                onClick={() => {
                  if (
                    activeSessionIndex >= 0 &&
                    activeSessionIndex < navSessions.length - 1
                  ) {
                    handleChangeSession(navSessions[activeSessionIndex + 1].id);
                  }
                }}
                className="hidden sm:flex h-9 w-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 items-center justify-center text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer shrink-0 shadow-2xs"
                aria-label="Next session"
                title="Next session"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Tier 2: Session Title, Date/Time/Venue Metadata & Primary Action Toolbar */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3.5">
          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight break-words font-display leading-snug">
              {session.title}
            </h1>
            <div className="space-y-0.5 text-xs text-slate-600 dark:text-slate-400">
              <p className="flex flex-wrap items-center gap-x-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200">{dateLabel}</span>
                <span className="inline-flex items-center gap-2 whitespace-nowrap">
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                    ·
                  </span>
                  <span
                    className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200"
                    title={`Times are in the club timezone (${clubTimeZone.replace(/_/g, ' ')})`}
                  >
                    {session.startTime}–{session.endTime}{' '}
                    <span className="font-sans text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                      {clubZoneLabel}
                    </span>
                  </span>
                </span>
              </p>
              <p className="break-words flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  {session.venue}
                  {session.courtNumbers ? ` (${session.courtNumbers})` : ''}
                </span>
                {(() => {
                  const ext = normalizeExtendableToCourts(
                    session.extendableToCourts
                  );
                  const bookedNow = countCourts(session.courtNumbers) ?? 1;
                  if (
                    session.bookingStatus !== 'booked' ||
                    isCompleted ||
                    ext <= bookedNow
                  ) {
                    return null;
                  }
                  return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/90 dark:border-emerald-800/80 text-emerald-800 dark:text-emerald-300 shrink-0">
                      <Plus className="w-2.5 h-2.5 shrink-0" />
                      <span>Extendable to {formatCourtCount(ext)}</span>
                    </span>
                  );
                })()}
              </p>
              {session.organizerName && session.organizerName !== activePlayer?.name && (
                <p>Hosted by {session.organizerName}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap max-sm:justify-end items-center gap-2 shrink-0 w-full md:w-auto">
            {Boolean(canManageClub && onEditSessionDetails) &&
              permissionTier === 'admin' &&
              (isPastOrCompleted || isSessionTimePast) &&
              canDeleteCurrentSession && (
              <Button
                size="lg"
                className="sm:hidden"
                aria-expanded={sessionActionsOpen}
                aria-controls={sessionActionsId}
                onClick={() => setSessionActionsOpen((open) => !open)}
              >
                More
                <ChevronDown aria-hidden="true" className={`h-4 w-4 ${sessionActionsOpen ? 'rotate-180' : ''}`} />
              </Button>
            )}
            <div
              id={sessionActionsId}
              className={
                Boolean(canManageClub && onEditSessionDetails) &&
                permissionTier === 'admin' &&
                (isPastOrCompleted || isSessionTimePast) &&
                canDeleteCurrentSession
                  ? `order-last w-full justify-end gap-2 sm:contents ${sessionActionsOpen ? 'flex flex-wrap' : 'hidden'}`
                  : 'contents'
              }
            >
              {canManageClub && onEditSessionDetails && (
                <button
                  type="button"
                  onClick={() => {
                    setEditSessTitle(session.title);
                    setEditSessVenue(session.venue);
                    setEditSessCourts(session.courtNumbers);
                    setEditSessDate(session.sessionDate);
                    setEditSessStartTime(session.startTime);
                    setEditSessEndTime(session.endTime);
                    setEditSessStatus(session.bookingStatus);
                    setEditSessCourtFee(session.courtFee);
                    setEditSessMaxPlayers(session.maxPlayers);
                    setEditSessExtendableToCourts(
                      normalizeExtendableToCourts(session.extendableToCourts)
                    );
                    setEditSessPaymentTiming(normalizePaymentTiming(session.paymentTiming));
                    setEditSessionError(null);
                    setShowEditSessionModal(true);
                  }}
                  aria-label="Edit session"
                  className="h-11 sm:h-9 px-3 sm:px-3.5 text-xs font-semibold rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs"
                >
                  <Edit3 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                  <span>Edit</span>
                </button>
              )}

              {permissionTier === 'admin' &&
                (isPastOrCompleted || isSessionTimePast) &&
                canDeleteCurrentSession && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteSessionError(null);
                      setConfirmDeleteSessionOpen(true);
                    }}
                    className="h-11 sm:h-9 px-3 sm:px-3.5 text-xs font-semibold rounded-xl bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 hover:bg-rose-100 dark:hover:bg-rose-950/80 text-rose-700 dark:text-rose-400 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Remove</span>
                  </button>
                )}
            </div>

            <button
              type="button"
              onClick={() => {
                setShareModalTab(canManageClub && isCompleted ? 'settlement' : 'invite');
                setCopiedChat(false);
                setSharePreviewOpen(false);
                setShowInviteModal(true);
              }}
              aria-label={canManageClub && isCompleted ? 'Share settlement summary' : 'Share session invite'}
              className="h-11 max-sm:w-11 sm:h-9 px-3 sm:px-3.5 text-xs font-semibold rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs"
            >
              <Share2 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
              <span className="hidden sm:inline">{canManageClub && isCompleted ? 'Share & Split' : 'Share Invite'}</span>
            </button>

            {matchHistoryEnabled && (
              <button
                type="button"
                onClick={() => {
                  if (onRecordMatch) {
                    setSessionSubTab('matches');
                    setShowLogMatchDrawer(true);
                  } else if (onOpenMatchScorerForSession) {
                    onOpenMatchScorerForSession(session.id);
                  }
                }}
                className={`hidden sm:inline-flex h-10 sm:h-9 px-3 sm:px-3.5 text-xs font-semibold rounded-xl border items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs ${
                  sessionSubTab === 'matches'
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-300'
                    : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200'
                }`}
              >
                <BadmintonMatchIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  {canManageClub && onRecordMatch
                    ? `Log Match (${sessionMatches.length})`
                    : `Matches (${sessionMatches.length})`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowPaymentInfoModal(true)}
              className={`h-11 sm:h-9 px-3.5 sm:px-4 text-xs font-semibold rounded-xl max-sm:bg-white max-sm:text-slate-800 max-sm:border-slate-300 max-sm:dark:bg-slate-800 max-sm:dark:text-slate-200 max-sm:dark:border-slate-700 bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 text-white border border-emerald-700/20 dark:border-emerald-500/40 inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-[0_1px_2px_rgba(6,78,59,0.22),inset_0_1px_0_rgba(255,255,255,0.16)] dark:shadow-xs ${
                !(canManageClub && onEditSessionDetails) ? 'col-span-2 sm:col-span-1' : ''
              }`}
            >
              <CreditCard className="w-3.5 h-3.5 shrink-0" />
              <span><span className="sm:hidden">Payment</span><span className="hidden sm:inline">Payment Info</span></span>
            </button>
          </div>
        </div>
      </div>

      {/* Top Personal Settlement Callout Card on Finalized Sessions */}
      {isCompleted &&
        activePlayer &&
        currentRsvp &&
        (currentRsvp.status === 'going' || currentRsvp.status === 'late_out') && (() => {
          const myEffectivePaid = isMyOwnerExcludedRow ? 'paid' : currentRsvp.paidStatus;
          const myLedger = getRsvpWalletLedger(currentRsvp);
          const isMyRejected =
            myEffectivePaid === 'unpaid' && currentRsvp.paidMethod === 'Rejected';

          if (myEffectivePaid === 'unpaid' && currentRsvp.feeShare > 0) {
            return (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className={`rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 ${
                  isMyRejected
                    ? 'bg-rose-50/80 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800'
                    : 'bg-amber-50/85 dark:bg-amber-950/40 border-amber-300/90 dark:border-amber-800'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`font-bold ${
                        isMyRejected
                          ? 'text-rose-800 dark:text-rose-300'
                          : 'text-amber-900 dark:text-amber-200'
                      }`}
                    >
                      {isMyRejected
                        ? 'Payment Not Received — Please Verify'
                        : 'Your Session Share Is Ready'}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                      ·
                    </span>
                    <span className="font-mono tabular-nums font-bold text-sm text-slate-950 dark:text-white">
                      {money(currentRsvp.feeShare)} due
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    {getRsvpCashPaid(currentRsvp) > 0
                      ? `Confirmed ${money(getRsvpCashPaid(currentRsvp))} paid · ${money(currentRsvp.feeShare)} remaining due. `
                      : ''}
                    {myLedger.walletCreditApplied > 0
                      ? `Original share ${money(myLedger.grossFeeShare)} minus ${money(myLedger.walletCreditApplied)} club credit. `
                      : ''}
                    Transfer to{' '}
                    <strong className="font-semibold text-slate-900 dark:text-white">
                      {resolvedDetails.recipientName}
                    </strong>{' '}
                    and confirm once sent.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenPaymentModalForRsvp(currentRsvp.id)}
                  className="w-full sm:w-auto h-10 sm:h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
                >
                  <CreditCard className="w-4 h-4 shrink-0" />
                  <span>Pay {money(currentRsvp.feeShare)}</span>
                </button>
              </motion.div>
            );
          }

          if (myEffectivePaid === 'pending_approval') {
            return (
              <div className="rounded-2xl border border-blue-200 dark:border-blue-800/80 bg-blue-50/75 dark:bg-blue-950/35 px-4 py-3 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Clock className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                  <p className="text-blue-950 dark:text-blue-200">
                    <strong className="font-bold">Payment submitted</strong> (
                    <span className="font-mono tabular-nums font-semibold">
                      {money(currentRsvp.feeShare)}
                    </span>
                    ) — awaiting {resolvedDetails.recipientName}&apos;s verification.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPaymentInfoModal(true)}
                  className="text-xs font-semibold text-blue-800 dark:text-blue-300 hover:underline self-start sm:self-center shrink-0 cursor-pointer"
                >
                  View transfer details
                </button>
              </div>
            );
          }

          return (
            <div className="rounded-2xl border border-emerald-200/90 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/25 px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="font-semibold">
                  Your share is settled (
                  <span className="font-mono tabular-nums">
                    {money(isMyOwnerExcludedRow ? 0 : currentRsvp.feeShare)}
                  </span>
                  )
                </span>
              </div>
              <span className="text-[11px] font-medium text-emerald-800/90 dark:text-emerald-300/90">
                {isMyOwnerExcludedRow
                  ? 'Owner Exempt'
                  : describeWalletPaidMethod(
                      currentRsvp.paidMethod || 'Received',
                      (n) => money(n)
                    )}
              </span>
            </div>
          );
        })()}

      {/* Calm Past-Unfinalized Notice for Normal Members */}
      {!isCompleted && isSessionTimePast && !canManageClub && activePlayer && (
        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/70 bg-amber-50/60 dark:bg-amber-950/25 px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-950 dark:text-amber-200">
            <Clock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
            <span>
              <strong className="font-semibold">Session ended.</strong> Waiting for{' '}
              {session.organizerName} to finalize shuttle counts and split the fee.
            </span>
          </div>
          {currentRsvp?.status === 'going' && (
            <span className="font-mono tabular-nums font-semibold text-amber-900 dark:text-amber-300">
              Est. {money(myShareShown)}
            </span>
          )}
        </div>
      )}

      {/* Prominent Instant RSVP & +1 Guest Action Card (Join / +1 Guest / Out inside the dedicated session view for upcoming sessions only) */}
      {!isPastOrCompleted && !isSessionTimePast && activePlayer && (
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className={`rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 flex flex-col gap-3.5 ${
            currentRsvp?.status === 'going'
              ? 'bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/45 dark:from-emerald-950/40 dark:via-emerald-950/30 dark:to-emerald-950/20 border-emerald-200/95 dark:border-emerald-800/80 shadow-xs'
              : currentRsvp?.status === 'out' ||
                currentRsvp?.status === 'late_out'
              ? 'bg-slate-50/90 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 shadow-2xs'
              : 'bg-white dark:bg-slate-900 border-slate-200/95 dark:border-slate-700 shadow-xs'
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`font-bold inline-flex items-center gap-1 ${
                  currentRsvp?.status === 'going'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : currentRsvp?.status === 'out' ||
                      currentRsvp?.status === 'late_out'
                    ? 'text-slate-600 dark:text-slate-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                {currentRsvp?.status === 'going' && (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                )}
                {currentRsvp?.status === 'going'
                  ? myGuestCount > 0
                    ? `Going (+${myGuestCount} ${myGuestCount === 1 ? 'Guest' : 'Guests'})`
                    : 'You Are Going'
                  : currentRsvp?.status === 'out' ||
                    currentRsvp?.status === 'late_out'
                  ? 'Not Going'
                  : 'RSVP Open'}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                {goingHeadcount}/{session.maxPlayers} going
                {totalGuestsCount > 0
                  ? ` (incl. ${totalGuestsCount} ${
                      totalGuestsCount === 1 ? 'guest' : 'guests'
                    })`
                  : ''}{' '}
                · {spotsOpen} left
              </span>
              {/* The waiting-for-start-time notice is shown once, in the line below */}
              {!(policy.phase === 'unavailable' && joinWindow.reason === policy.policySummary) && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 hidden sm:inline">
                    ·
                  </span>
                  <span className="text-slate-600 dark:text-slate-400">{policy.policySummary}</span>
                </>
              )}
            </div>

            {!canJoinOrEditGuests && joinWindow.reason && (
              <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                {joinWindow.reason}
              </p>
            )}
            {currentRsvp?.status === 'late_out' && canJoinOrEditGuests && (
              <p className="text-xs text-amber-800 dark:text-amber-300 font-medium">
                Cancelled late. Rejoin before start to waive the late fee.
              </p>
            )}
            {tapActionError && (
              <p role="alert" className="text-xs text-rose-700 dark:text-rose-400 font-semibold">
                {tapActionError}
              </p>
            )}

            {currentRsvp?.status === 'going' && myGuestCount > 0 && (
              <p className="text-xs text-emerald-800 dark:text-emerald-300 font-medium">
                +{myGuestCount} {myGuestCount === 1 ? 'guest' : 'guests'} billed to your share.
              </p>
            )}

          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 w-full lg:w-auto">
            {currentRsvp?.status !== 'going' ? (
              <>
                <button
                  type="button"
                  disabled={
                    isSubmittingRsvp ||
                    spotsOpen < 1 || !canJoinOrEditGuests
                  }
                  onClick={() =>
                    void runTapRsvp(session.id, activePlayer, 'going', 100, 0)
                  }
                  className="h-11 sm:h-9 px-4 rounded-xl font-semibold text-xs transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs flex-1 sm:flex-initial"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {!canJoinOrEditGuests
                      ? 'Sign-ups Closed'
                      : isRosterFull
                      ? 'Session Full'
                      : 'Join Session'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={
                    isSubmittingRsvp ||
                    spotsOpen < 2 || !canJoinOrEditGuests
                  }
                  onClick={() =>
                    void runTapRsvp(session.id, activePlayer, 'going', 100, 1)
                  }
                  className="h-11 sm:h-9 px-3.5 rounded-xl font-semibold text-xs transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-white dark:bg-slate-800 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 shadow-2xs flex-1 sm:flex-initial"
                  title="Join and bring +1 guest (no account needed; guest share billed to you)"
                >
                  <UserPlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>Join +1 Guest</span>
                </button>
              </>
            ) : (
              <>
                {/* +1 Guest Toggle / Stepper Control (Billed to Host Player) */}
                {myGuestCount === 0 ? (
                  <button
                    type="button"
                    disabled={isSubmittingRsvp || isRosterFull || !canJoinOrEditGuests}
                    onClick={() =>
                      void runTapRsvp(session.id, activePlayer, 'going', 100, 1)
                    }
                    className="h-11 sm:h-9 px-3.5 rounded-xl font-semibold text-xs transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-white dark:bg-slate-800 text-emerald-800 dark:text-emerald-300 border border-emerald-200/95 dark:border-emerald-700 hover:bg-emerald-50/80 dark:hover:bg-emerald-950/60 hover:border-emerald-300 shadow-2xs flex-1 sm:flex-initial"
                    title="Bring a +1 guest without an account (guest fee billed to you)"
                  >
                    <UserPlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>+1 Guest</span>
                  </button>
                ) : (
                  <div className="min-h-11 sm:min-h-0 sm:h-9 p-1 sm:py-0 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-emerald-300 dark:border-emerald-700 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 shadow-2xs">
                    <UserPlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>
                      +{myGuestCount} {myGuestCount === 1 ? 'Guest' : 'Guests'}
                    </span>
                    <button
                      type="button"
                      disabled={isSubmittingRsvp || !canRemoveGuest}
                      onClick={() =>
                        void runTapRsvp(
                          session.id,
                          activePlayer,
                          'going',
                          100,
                          Math.max(0, myGuestCount - 1)
                        )
                      }
                      className="h-11 w-11 sm:h-6 sm:w-6 shrink-0 rounded-lg bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                      aria-label="Remove 1 guest"
                      title={
                        canRemoveGuest
                          ? 'Remove 1 guest'
                          : 'Guests can only be removed during the free-cancel window'
                      }
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={
                        isSubmittingRsvp ||
                        spotsOpen <= 0 ||
                        myGuestCount >= 4 ||
                        !canJoinOrEditGuests
                      }
                      onClick={() =>
                        void runTapRsvp(
                          session.id,
                          activePlayer,
                          'going',
                          100,
                          Math.min(4, myGuestCount + 1)
                        )
                      }
                      className="h-11 w-11 sm:h-6 sm:w-6 shrink-0 rounded-lg bg-emerald-50 dark:bg-emerald-950/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/80 disabled:opacity-40 flex items-center justify-center text-emerald-800 dark:text-emerald-300 cursor-pointer"
                      aria-label="Add another guest"
                      title="Add another guest"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={isSubmittingRsvp || !policy.canTapOut}
                  title={policy.canTapOut ? undefined : policy.policySummary}
                  onClick={() => {
                    setTapActionError(null);
                    setNowMs(Date.now());
                    setConfirmTapOutOpen(true);
                  }}
                  className={`h-11 sm:h-9 px-3.5 rounded-xl font-semibold text-xs transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:cursor-not-allowed flex-1 sm:flex-initial ${
                    !policy.canTapOut
                      ? 'bg-slate-100/90 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 border border-slate-200/90 dark:border-slate-700/80 opacity-85'
                      : policy.isPenaltyWindow
                      ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300/90 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/70 disabled:opacity-50'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300/90 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs disabled:opacity-50'
                  }`}
                >
                  {policy.canTapOut && policy.isPenaltyWindow && (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                  )}
                  {!policy.canTapOut && (
                    <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                  )}
                  <span>
                    {!policy.canTapOut
                      ? 'Cancellation Locked'
                      : policy.isPenaltyWindow
                      ? `Leave (${policy.penaltyPercent}% Late Fee)`
                      : <><span className="sm:hidden">Leave session</span><span className="hidden sm:inline">Leave Session (Out)</span></>}
                  </span>
                </button>
              </>
            )}
          </div>
          </div>
            {(() => {
              if (isCompleted || !activePlayer || !myCoverage) return null;
              if (currentRsvp?.status === 'late_out') return null;
              const myClubWallet = getPlayerClubWallet(
                activePlayer,
                walletClubId,
                walletsMap
              );
              if (
                !myClubWallet.waiveAllFees &&
                myClubWallet.freeSessionPasses <= 0 &&
                myClubWallet.creditBalance <= 0
              ) {
                return null;
              }
              const joined = currentRsvp?.status === 'going';
              const passes = myClubWallet.freeSessionPasses;
              const passLabel = `${passes} Free Session ${passes === 1 ? 'Pass' : 'Passes'}`;
              const guestWord = `guest${myGuestCount === 1 ? '' : 's'}`;
              const earlierNames = listEarlierQueuedSessions({
                session,
                sessions,
                rsvps,
                playerId: activePlayer.id,
                timeZone: clubTimeZone,
              })
                .map((e) => getSessionDateDisplay(e.sessionDate).compactLabel)
                .join(', ');
              let tone: 'purple' | 'emerald' | 'sky' | 'slate' = 'slate';
              let title = '';
              let body = '';
              if (myCoverage.kind === 'waiver') {
                tone = 'purple';
                title = joined
                  ? 'Your fee is waived for this session'
                  : `Your ${activeClub.name} fee is waived (VIP)`;
                body = joined
                  ? "You won't be charged anything."
                  : "Join and you won't be charged anything.";
              } else if (myCoverage.kind === 'pass') {
                tone = 'emerald';
                title = joined
                  ? 'A Free Session Pass covers this session'
                  : 'Join and a Free Session Pass covers it';
                body = joined
                  ? `You owe nothing for this one${myGuestCount > 0 ? `, including your +${myGuestCount} ${guestWord} (your credit covers their share)` : ''}. The pass is used automatically when the host finalizes the split, and comes back to you if you cancel in time.`
                  : `Nothing to pay for your own spot: the pass is used automatically after the match. A pass covers one player, so any +1 guest you bring is still billed to you. You have ${passLabel}.`;
              } else if (myCoverage.kind === 'pass_guest') {
                tone = 'emerald';
                title = 'A Free Session Pass covers your spot';
                body = `A pass covers one player, so your +${myGuestCount} ${guestWord} ${myGuestCount === 1 ? 'is' : 'are'} still billed to you: about ${money(myCoverage.youPay)}. The pass is used automatically when the host finalizes the split, and comes back to you if you cancel in time.`;
              } else if (
                myCoverage.kind === 'credit_full' ||
                myCoverage.kind === 'credit_partial'
              ) {
                tone = 'sky';
                if (!joined) {
                  title = `You have ${money(myClubWallet.creditBalance)} credit`;
                  body =
                    'It is taken off your share automatically when the host finalizes the split, so you only pay what is left.';
                } else if (myCoverage.kind === 'credit_full') {
                  title = 'Your credit covers this session';
                  body = `About ${money(myCoverage.creditUsed)} of your ${money(myClubWallet.creditBalance)} credit is used automatically after the match. Nothing to pay.`;
                } else {
                  title = 'Your credit covers part of your share';
                  body = `${money(myCoverage.creditUsed)} credit is applied automatically after the match. You would pay about ${money(myCoverage.youPay)} to the host.`;
                }
              } else {
                // Benefits exist but are reserved for the player's earlier sessions.
                title = 'Your benefits go to your earlier sessions first';
                body =
                  passes > 0
                    ? `Your ${passLabel} ${passes === 1 ? 'is' : 'are'} used on your earlier open sessions first (${earlierNames}). Ask the host to finalize those, or you can cancel them, to free it up.`
                    : `Your ${money(myClubWallet.creditBalance)} credit is used on your earlier open sessions first (${earlierNames}).`;
              }
              const toneClasses = {
                purple: 'bg-purple-50/80 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800 text-purple-900 dark:text-purple-200',
                emerald: 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200',
                sky: 'bg-sky-50/80 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200',
                slate: 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200',
              }[tone];
              const Icon =
                myCoverage.kind === 'waiver'
                  ? Sparkles
                  : myCoverage.kind === 'pass' ||
                    myCoverage.kind === 'pass_guest' ||
                    tone === 'slate'
                  ? Ticket
                  : Wallet;
              return (
                <div
                  className={`rounded-xl border px-3 py-2.5 flex items-start gap-2.5 text-xs w-full ${toneClasses}`}
                >
                  <Icon className="w-4 h-4 shrink-0 mt-px" />
                  <p className="min-w-0 leading-relaxed">
                    <span className="font-bold">{title}.</span>{' '}
                    <span className="opacity-90">{body}</span>
                  </p>
                </div>
              );
            })()}
        </motion.div>
      )}

      {/* Unified Session Card: Clean Tabbed Organization (Roster & Fee Split | Session Matches) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-4 sm:p-6 space-y-4 shadow-2xs">
        {/* Session Workspace Header: Sub-Tab Switcher + Compact KPI Summary */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 pb-3.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            {matchHistoryEnabled ? (
              <SegmentedControl
                size="sm"
                options={[
                  {
                    value: 'roster',
                    label: `Players & Split (${goingHeadcount}/${session.maxPlayers})`,
                  },
                  {
                    value: 'matches',
                    label: <><span className="sm:hidden">{`Matches (${sessionMatches.length})`}</span><span className="hidden sm:inline">{`Session Matches (${sessionMatches.length})`}</span></>,
                  },
                ]}
                value={sessionSubTab}
                onChange={(val) => setSessionSubTab(val)}
              />
            ) : (
              <span className="text-sm font-bold text-slate-900 dark:text-white font-display">
                Players &amp; Split ({goingHeadcount}/{session.maxPlayers})
              </span>
            )}
            <div className="hidden sm:flex items-center gap-2">
              {isCompleted ? (
                <>
                  <div className="w-24 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <motion.div
                      initial={false}
                      animate={{ width: `${collectionSummary.collectionPercent}%` }}
                      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                      className={`h-full rounded-full ${
                        collectionSummary.isAllSettled
                          ? 'bg-emerald-600'
                          : 'bg-blue-600'
                      }`}
                    />
                  </div>
                  <span className="text-[11px] font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-300">
                    {collectionSummary.paidCount}/{collectionSummary.totalBillable} settled
                  </span>
                </>
              ) : (
                <>
                  <div className="w-24 h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <motion.div
                      initial={false}
                      animate={{ width: `${fillPct}%` }}
                      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                      className={`h-full rounded-full ${
                        spotsOpen === 0 ? 'bg-amber-600' : 'bg-emerald-600'
                      }`}
                    />
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {spotsOpen === 0 ? 'Full' : `${spotsOpen} open`}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-x-4 gap-y-2 sm:gap-6 font-mono tabular-nums text-xs">
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                Pool:
              </span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {money(totalSessionFee)}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                {canManageClub ? 'Est./Player:' : 'Your Share:'}
              </span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {money(canManageClub ? samplePresentShare : myShareShown)}
              </span>
              {!canManageClub &&
                myCoverage &&
                currentRsvp?.status === 'going' &&
                myCoverage.kind !== 'none' && (
                  <span className="text-[11px] font-sans font-semibold text-emerald-700 dark:text-emerald-400">
                    {myCoverage.kind === 'pass' || myCoverage.kind === 'pass_guest'
                      ? 'after pass'
                      : myCoverage.kind === 'waiver'
                      ? 'VIP waived'
                      : 'after credit'}
                  </span>
                )}
            </div>
            {canManageClub && isCompleted && (
              <>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                    Collected ({sessionPaidCount}/{chargeableRsvps.length}):
                  </span>
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400">
                    {money(sessionCollectedTotal)}
                  </span>
                </div>
                {sessionCoveredByBenefitsTotal > 0 && (
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                      Benefits:
                    </span>
                    <span className="text-sm font-bold text-indigo-700 dark:text-indigo-400">
                      {money(sessionCoveredByBenefitsTotal)}
                    </span>
                  </div>
                )}
                {sessionUnpaidTotal > 0 && (
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                      Due:
                    </span>
                    <span className="text-sm font-bold text-amber-700 dark:text-amber-400">
                      {money(sessionUnpaidTotal)}
                    </span>
                  </div>
                )}
                {adjustmentDueTotal > 0 && (
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                      Extra to collect:
                    </span>
                    <span className="text-sm font-bold text-amber-700 dark:text-amber-400">
                      {money(adjustmentDueTotal)}
                    </span>
                  </div>
                )}
                {adjustmentRefundTotal > 0 && (
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                      To refund:
                    </span>
                    <span className="text-sm font-bold text-rose-700 dark:text-rose-400">
                      {money(adjustmentRefundTotal)}
                    </span>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {normalizePaymentTiming(session.paymentTiming) === 'before' &&
          !isPastOrCompleted && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/40 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-bold text-amber-950 dark:text-amber-200">
                  Payment is collected before the match
                </p>
                <p className="text-[11px] text-amber-900/90 dark:text-amber-300/90 leading-relaxed">
                  {canManageClub
                    ? 'Players are asked to pay their estimated share to you before play. Save an estimate so they see the right amount. After the match, finalize the split and mark each player who already paid as received; any difference is settled with them directly.'
                    : currentRsvp?.status === 'going' && myCoveredInFull
                    ? 'Nothing to pay up front: your pass, credit or fee waiver covers this session. The exact split is calculated after the match.'
                    : currentRsvp?.status === 'going'
                    ? `Please pay your estimated share (about ${money(myShareShown)}) to the host before play. After the match the exact split is calculated and the host marks you as paid; any difference is settled with the host.`
                    : 'Players who join pay their estimated share before play. The exact amount is settled after the match.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPaymentInfoModal(true)}
                className="h-8 px-3 rounded-lg bg-white dark:bg-slate-900 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-300 dark:border-amber-700 text-amber-950 dark:text-amber-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Payment Details</span>
              </button>
            </div>
          )}

        <AnimatePresence mode="wait" initial={false}>
        {sessionSubTab === 'roster' ? (
          <motion.div
            key="session-tab-roster"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4"
          >
            {/* Compact, Lightweight Court & Shuttlecock Split Bar (Expandable on demand) */}
            {canManageClub && onFinalizeSessionShuttleAndSplit && (
              <div className="rounded-xl bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 px-3.5 py-2.5 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                  {/* Left: Scannable 1-line cost formula + quick inline shuttle stepper */}
                  <div className="flex-1 min-w-0 space-y-1.5 text-slate-700 dark:text-slate-300">
                    <div className="flex items-center justify-between gap-3">
                      <span>Court fee</span>
                      <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {money(draftCourtFee)}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <span className="font-sans mr-1">Shuttles</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft(session, {
                            shuttlesUsed: Math.max(0, draft.shuttlesUsed - 1),
                          })
                        }
                        className="h-9 w-9 sm:h-6 sm:w-6 rounded-lg sm:rounded-md bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                        title="Decrease shuttles by 1"
                      >
                        <Minus className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                      </button>
                      <strong className="text-slate-900 dark:text-white px-1">
                        {draft.shuttlesUsed}
                      </strong>
                      {!drafts[session.id] && estimatedShuttlesFor(session) > 0 && (
                        <span
                          className="text-[10px] font-sans font-semibold text-amber-700 dark:text-amber-400"
                          title="Estimated from this club's recent finalized sessions. Adjust to the actual count before finalizing."
                        >
                          est.
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft(session, {
                            shuttlesUsed: draft.shuttlesUsed + 1,
                          })
                        }
                        className="h-9 w-9 sm:h-6 sm:w-6 rounded-lg sm:rounded-md bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
                        title="Increase shuttles by 1"
                      >
                        <Plus className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
                      </button>
                      <span className="text-slate-500 dark:text-slate-400">
                        × {money(draft.shuttleUnitCost)}
                      </span>
                    </span>
                      <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                        {money(draftShuttleFee)}
                      </strong>
                    </div>
                    <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-slate-200/80 dark:border-slate-800 font-semibold text-slate-900 dark:text-white">
                      <span>
                        Total{' '}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          · {chargeableRsvps.length} paying
                        </span>
                      </span>
                      <span className="font-mono tabular-nums">
                        {money(draftTotalSessionFee)}
                      </span>
                    </div>
                  </div>

                  {/* Right: Compact Edit Costs Toggle + Reopen / Finalize Split Buttons */}
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setShowCostEditor((prev) => !prev)}
                      className={`h-11 sm:h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                        showCostEditor
                          ? 'bg-slate-200/80 dark:bg-slate-700 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                      <span>{showCostEditor ? 'Hide Inputs' : 'Edit Costs'}</span>
                      <ChevronDown
                        className={`w-3 h-3 transition-transform ${
                          showCostEditor ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isCompleted && onReopenSessionSplit && (
                      <button
                        type="button"
                        onClick={() => {
                          setFinalizeError(null);
                          setConfirmReopenSplitOpen(true);
                        }}
                        className="h-11 sm:h-8 px-2.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/70 text-amber-900 dark:text-amber-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        title="Reopen session split and restore consumed wallet passes/credits"
                      >
                        <span>Reopen Split</span>
                      </button>
                    )}

                    {!isCompleted && (
                      <button
                        type="button"
                        onClick={() => void handleSaveEstimate()}
                        disabled={!estimateDirty || isSavingEstimate}
                        title="Save these costs as the session estimate without finalizing the split or billing anyone"
                        className="h-11 sm:h-8 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center"
                      >
                        {isSavingEstimate ? 'Saving…' : 'Save Estimate'}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={!finalizeReadiness.canFinalize}
                      title={finalizeReadiness.reason ?? undefined}
                      onClick={() => {
                        setFinalizeError(null);
                        setFinalizeAckUnallocated(false);
                        setConfirmFinalizeOpen(true);
                      }}
                      className="col-span-2 sm:col-span-1 h-11 sm:h-8 px-3.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-emerald-600 inline-flex items-center justify-center"
                    >
                      {isCompleted
                        ? `Recalculate (${money(draftTotalSessionFee)})`
                        : `Finalize Split (${money(draftTotalSessionFee)})`}
                    </button>
                  </div>
                </div>

                {!finalizeReadiness.canFinalize && (
                  <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    {finalizeReadiness.reason}
                  </p>
                )}

                <AnimatePresence initial={false}>
                  {estimateNotice && (
                    <motion.p
                      key={estimateNotice.text}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.14 }}
                      role="status"
                      className={`text-[11px] font-semibold ${
                        estimateNotice.kind === 'ok'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {estimateNotice.text}
                    </motion.p>
                  )}
                </AnimatePresence>

                {/* Expandable Compact 4-Column Inputs Row */}
                <AnimatePresence initial={false}>
                  {showCostEditor && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end">
                        <StyledInput
                          label="Court Fee"
                          prefixText={currencySymbol}
                          type="number"
                          min={0}
                          step={1}
                          value={draft.courtFee}
                          onChange={(e) =>
                            updateDraft(session, {
                              courtFee: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="font-mono tabular-nums h-8 text-xs"
                        />

                        <StyledInput
                          label="Courts"
                          type="text"
                          maxLength={60}
                          placeholder="e.g. Court 3 & 4"
                          value={draft.courtNumbers}
                          onChange={(e) =>
                            updateDraft(session, {
                              courtNumbers: e.target.value,
                            })
                          }
                          className="h-8 text-xs"
                        />

                        <StyledInput
                          label="Shuttles Used"
                          suffixText="pcs"
                          type="number"
                          min={0}
                          max={200}
                          step={1}
                          value={draft.shuttlesUsed}
                          onChange={(e) =>
                            updateDraft(session, {
                              shuttlesUsed: parseInt(e.target.value, 10) || 0,
                            })
                          }
                          className="font-mono tabular-nums font-bold h-8 text-xs"
                        />

                        <StyledInput
                          label="Shuttle Price"
                          prefixText={currencySymbol}
                          type="number"
                          min={0}
                          step={0.5}
                          value={draft.shuttleUnitCost}
                          onChange={(e) =>
                            updateDraft(session, {
                              shuttleUnitCost: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="font-mono tabular-nums h-8 text-xs"
                        />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Ultra-Compact Single-Line Court Suggestion (when proposed/pending) */}
                {session.bookingStatus === 'pending' &&
                  (() => {
                    const advice = evaluateCourtBookingAdvice(
                      {
                        ...session,
                        courtFee: draft.courtFee,
                        courtNumbers: draft.courtNumbers,
                      },
                      sessionRsvps,
                      activeClub,
                      { history: sessions }
                    );
                    return (
                      <CourtSuggestion
                        advice={advice}
                        club={activeClub}
                        currentFee={draft.courtFee}
                        applied={
                          advice.totalCost === draft.courtFee &&
                          countCourts(draft.courtNumbers) ===
                            advice.recommendedCourts
                        }
                        onApply={(courts, totalCost) =>
                          updateDraft(session, {
                            courtFee: totalCost,
                            courtNumbers:
                              countCourts(draft.courtNumbers) === courts
                                ? draft.courtNumbers
                                : formatCourtCount(courts),
                          })
                        }
                      />
                    );
                  })()}
                {/* Expandable Courts Banner (when booked and configured to extend up to X courts) */}
                {session.bookingStatus === 'booked' &&
                  !isCompleted &&
                  (() => {
                    const expansion = evaluateCourtExpansion(
                      {
                        ...session,
                        courtFee: draft.courtFee,
                        courtNumbers: draft.courtNumbers,
                      },
                      sessionRsvps,
                      activeClub,
                      { history: sessions }
                    );
                    if (!expansion.isExtendable) return null;
                    return (
                      <div
                        className={`rounded-lg border px-3 py-2 text-xs space-y-2 ${
                          expansion.needsExpansion
                            ? 'bg-amber-50/70 dark:bg-amber-950/35 border-amber-300/80 dark:border-amber-800/80'
                            : 'bg-emerald-50/50 dark:bg-emerald-950/25 border-emerald-200/80 dark:border-emerald-800/70'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-800 dark:text-slate-200 min-w-0">
                            <span
                              className={`font-semibold ${
                                expansion.needsExpansion
                                  ? 'text-amber-950 dark:text-amber-200'
                                  : 'text-emerald-900 dark:text-emerald-200'
                              }`}
                            >
                              {expansion.needsExpansion
                                ? `Ready to extend (${expansion.goingCount} going on ${formatCourtCount(expansion.bookedCourts)})`
                                : `${expansion.bookedCourts} of ${formatCourtCount(expansion.maxExtendableCourts)} booked`}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              ·{' '}
                              {expansion.needsExpansion
                                ? `Suggested: ${formatCourtCount(expansion.nextCourtCount)} (${money(expansion.suggestedCourtFee)})`
                                : `Can add up to ${expansion.remainingCourts} more ${expansion.remainingCourts === 1 ? 'court' : 'courts'} as players join`}
                            </span>
                          </div>

                          {!expandCourtsOpen && onUpdateSessionBooking && (
                            <button
                              type="button"
                              onClick={() => {
                                setExpandCourtsLabel(
                                  formatCourtCount(expansion.nextCourtCount)
                                );
                                setExpandCourtsFee(expansion.suggestedCourtFee);
                                setExpandCourtsError(null);
                                setExpandCourtsOpen(true);
                              }}
                              className={`h-9 sm:h-6 px-3 sm:px-2.5 rounded-lg sm:rounded-md text-xs sm:text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer whitespace-nowrap shadow-2xs ${
                                expansion.needsExpansion
                                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              }`}
                            >
                              <Plus className="w-3 h-3 shrink-0" />
                              <span>
                                Book{' '}
                                {expansion.nextCourtCount ===
                                expansion.bookedCourts + 1
                                  ? '+1 Court'
                                  : formatCourtCount(expansion.nextCourtCount)}
                              </span>
                            </button>
                          )}
                        </div>

                        {expandCourtsOpen && (
                          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                              <div className="sm:col-span-5">
                                <StyledInput
                                  label="Updated Courts"
                                  type="text"
                                  maxLength={60}
                                  placeholder={`e.g. ${formatCourtCount(expansion.nextCourtCount)}`}
                                  value={expandCourtsLabel}
                                  onChange={(e) =>
                                    setExpandCourtsLabel(e.target.value)
                                  }
                                  className="h-8 text-xs"
                                />
                              </div>
                              <div className="sm:col-span-4">
                                <StyledInput
                                  label="New Total Court Fee"
                                  prefixText={currencySymbol}
                                  type="number"
                                  min={0}
                                  step={1}
                                  value={expandCourtsFee}
                                  onChange={(e) =>
                                    setExpandCourtsFee(
                                      parseFloat(e.target.value) || 0
                                    )
                                  }
                                  className="font-mono tabular-nums h-8 text-xs"
                                />
                              </div>
                              <div className="sm:col-span-3 flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={isSavingExpandCourts}
                                  onClick={() => {
                                    setExpandCourtsOpen(false);
                                    setExpandCourtsError(null);
                                  }}
                                  className="h-9 sm:h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    isSavingExpandCourts ||
                                    !expandCourtsLabel.trim()
                                  }
                                  onClick={async () => {
                                    const nextLabel = expandCourtsLabel.trim();
                                    if (!nextLabel || !onUpdateSessionBooking) return;
                                    const nextFee = Math.max(
                                      0,
                                      Number(expandCourtsFee) || 0
                                    );
                                    setIsSavingExpandCourts(true);
                                    setExpandCourtsError(null);
                                    try {
                                      const res = await onUpdateSessionBooking(
                                        session.id,
                                        {
                                          bookingStatus: session.bookingStatus,
                                          courtFee: nextFee,
                                          courtNumbers: nextLabel,
                                          maxPlayers: session.maxPlayers,
                                          extendableToCourts:
                                            session.extendableToCourts,
                                        }
                                      );
                                      if (!res.ok) {
                                        setExpandCourtsError(
                                          res.reason ||
                                            'Unable to update booked courts.'
                                        );
                                        return;
                                      }
                                      updateDraft(session, {
                                        courtNumbers: nextLabel,
                                        courtFee: nextFee,
                                      });
                                      setExpandCourtsOpen(false);
                                      setEstimateNotice({
                                        kind: 'ok',
                                        text: `Booked courts updated to ${nextLabel}.`,
                                      });
                                    } finally {
                                      setIsSavingExpandCourts(false);
                                    }
                                  }}
                                  className="h-9 sm:h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {isSavingExpandCourts ? 'Saving…' : 'Save'}
                                </button>
                              </div>
                            </div>
                            {expandCourtsError && (
                              <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                                {expandCourtsError}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
              </div>
            )}

            {/* Unified Roster & Fee Split Table */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    Players ({rosterParticipantRows.length})
                  </h3>
                  {canManageClub && !isCompleted && (
                    <span className="hidden sm:inline text-xs text-slate-400 dark:text-slate-500 font-normal">
                      · Mark any no-shows before finalizing split
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {rosterParticipantRows.length >= 6 && (
                    <div className="w-full sm:w-48">
                      <StyledInput
                        icon={<Search className="w-3.5 h-3.5" />}
                        placeholder="Filter roster..."
                        aria-label="Filter session roster"
                        value={rosterSearch}
                        onChange={(e) => setRosterSearch(e.target.value)}
                        onClear={() => setRosterSearch('')}
                        className="h-8 text-xs"
                      />
                    </div>
                  )}
                  {canManageClub && isCompleted && (
                    <div className="w-full sm:w-auto">
                    <SegmentedControl
                      size="sm"
                      className="max-sm:flex max-sm:w-full"
                      options={[
                        { value: 'all', label: 'All', count: rosterParticipantRows.length },
                        {
                          value: 'pending_approval',
                          label: 'Pending',
                          count: collectionSummary.pendingCount,
                        },
                        {
                          value: 'unpaid',
                          label: 'Unpaid',
                          count: collectionSummary.unpaidCount,
                        },
                        {
                          value: 'paid',
                          label: 'Settled',
                          count: collectionSummary.paidCount,
                        },
                      ]}
                      value={rosterPaymentFilter}
                      onChange={(v) =>
                        setRosterPaymentFilter(
                          v as 'all' | 'pending_approval' | 'unpaid' | 'paid'
                        )
                      }
                    />
                    </div>
                  )}

                  {canApproveClubPayments &&
                    isCompleted &&
                    collectionSummary.pendingRsvpIds.length > 0 &&
                    onAcceptOrClearSingleRsvp && (
                      <button
                        type="button"
                        disabled={isBatchApproving}
                        onClick={() => void handleBatchApproveAllPending()}
                        className="h-8 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-2xs"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isBatchApproving
                            ? 'Approving…'
                            : `Approve All Pending (${collectionSummary.pendingRsvpIds.length})`}
                        </span>
                      </button>
                    )}

                  {canManageClub && !isCompleted && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setShowAddPlayerModal(true)}
                      className="border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-950 hover:border-emerald-400 dark:hover:border-emerald-700 shadow-2xs shrink-0"
                      title="Add an existing club member directly into this session"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Add Player</span>
                    </Button>
                  )}
                </div>
              </div>

              {(() => {
                const statusFilteredRows =
                  isCompleted && canManageClub && rosterPaymentFilter !== 'all'
                    ? rosterParticipantRows.filter((r) => {
                        const isOwnerExcl =
                          Boolean(activeClub.clubOwnerPlayerId) &&
                          r.playerId === activeClub.clubOwnerPlayerId &&
                          Boolean(activeClub.excludeOwnerFromBilling) &&
                          getRsvpGuestCount(r) === 0;
                        const eff = isOwnerExcl
                          ? 'paid'
                          : r.feeShare <= 0
                          ? 'paid'
                          : r.paidStatus;
                        return eff === rosterPaymentFilter;
                      })
                    : rosterParticipantRows;

                const filteredRosterRows = filterSessionRosterRows(
                  statusFilteredRows,
                  rosterSearch
                );

                if (rosterParticipantRows.length === 0) {
                  return (
                    <div className="p-8 text-center rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 text-xs text-slate-600 dark:text-slate-400">
                      No confirmed players yet. Use the Join Session button above to
                      reserve the first spot.
                    </div>
                  );
                }

                if (filteredRosterRows.length === 0) {
                  return (
                    <div className="p-6 text-center rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 text-xs text-slate-600 dark:text-slate-400 space-y-2">
                      <p>
                        {rosterSearch.trim()
                          ? 'No participants match your filter.'
                          : 'No participants match this payment filter.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setRosterPaymentFilter('all');
                          setRosterSearch('');
                        }}
                        className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                      >
                        Show all participants
                      </button>
                    </div>
                  );
                }

                return (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                  {/* Desktop Column Alignment Header */}
                  <div className="hidden sm:flex items-center justify-between gap-3 px-4 py-2 bg-slate-50/90 dark:bg-slate-950/60 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <span className="flex-1 min-w-0">
                      Participant &amp; Attendance
                    </span>
                    <div className="flex items-center justify-end gap-3 shrink-0">
                      <span className="text-right">Actions</span>
                      <span className="w-40 pl-3.5 border-l border-slate-200/70 dark:border-slate-800 text-left">
                        {isCompleted ? 'Payment Status' : 'Split Status'}
                      </span>
                      <span className="w-20 text-right">Share</span>
                    </div>
                  </div>

              {filteredRosterRows.map((rsvp, idx) => {
                const isSelf = rsvp.playerId === activePlayer?.id;
                const guestCount = getRsvpGuestCount(rsvp);
                const partySize = getRsvpPartySize(rsvp);
                const isClubOwnerRow =
                  Boolean(activeClub.clubOwnerPlayerId) &&
                  rsvp.playerId === activeClub.clubOwnerPlayerId;
                const isOwnerExcluded =
                  isClubOwnerRow &&
                  Boolean(activeClub.excludeOwnerFromBilling) &&
                  guestCount === 0;
                const rsvpPlayer = playerById.get(rsvp.playerId);
                const rsvpClubWallet = getPlayerClubWallet(
                  rsvpPlayer,
                  session.clubId || activeClub.id,
                  walletsMap
                );
                const displayShare = isOwnerExcluded
                  ? 0
                  : isCompleted
                  ? rsvp.feeShare
                  : previewSplits.get(rsvp.id)?.feeShare || 0;
                const effectivePaidStatus = isOwnerExcluded
                  ? 'paid'
                  : rsvp.paidStatus;
                const isRejected =
                  effectivePaidStatus === 'unpaid' &&
                  rsvp.paidMethod === 'Rejected';
                // Covered = settled by credit / pass / waiver / owner rules, not by cash
                const isCoveredRow =
                  effectivePaidStatus === 'paid' &&
                  (isOwnerExcluded || isCoveredRsvp(rsvp));
                // A share recalculated after the player already paid (extra due / refund)
                const adjustment = isCompleted ? getRsvpAdjustment(rsvp) : null;
                const cashPaid =
                  isCompleted && !isOwnerExcluded ? getRsvpCashPaid(rsvp) : 0;
                const reportedPartial =
                  effectivePaidStatus === 'pending_approval'
                    ? parseReportedPartialAmount(rsvp.paidMethod)
                    : null;

                // Normal users see their own payment status and share, or preview shares;
                // Admins / Club Owners see everyone's payment status and controls.
                const canInspectFinancials = canManageClub || isSelf;
                // Wallet effect on this row's estimate (only for those who may see the wallet)
                const rowCoverage =
                  !isCompleted &&
                  canInspectFinancials &&
                  !isOwnerExcluded &&
                  rsvp.status === 'going'
                    ? coverageFor(rsvpPlayer, displayShare, guestCount)
                    : null;
                const rowCovered =
                  rowCoverage !== null && rowCoverage.kind !== 'none';
                const shownShare = rowCovered ? rowCoverage.youPay : displayShare;
                const showPaymentDisclosure = isCompleted && canApproveClubPayments &&
                  onAcceptOrClearSingleRsvp && !isClubOwnerRow && effectivePaidStatus !== 'paid';
                const paymentActionsOpen = openPaymentActionsId === rsvp.id;
                const secondaryPaymentVisibility = showPaymentDisclosure && !paymentActionsOpen ? 'max-sm:hidden' : '';
                const compactPreview = !isCompleted && !rowCovered && !isOwnerExcluded && guestCount === 0;

                const paidSubtitle = isOwnerExcluded
                  ? 'Owner Excluded'
                  : isClubOwnerRow && guestCount === 0
                  ? 'Club Owner'
                  : rsvp.paidMethod &&
                    (rsvp.paidMethod.startsWith('Fee Waived') ||
                      rsvp.paidMethod.startsWith('Free Session') ||
                      rsvp.paidMethod.startsWith('Credit'))
                  ? describeWalletPaidMethod(rsvp.paidMethod, (n) => money(n))
                  : guestCount > 0
                  ? `Includes +${guestCount} Guest`
                  : null;

                return (
                  <div
                    key={rsvp.id}
                    className="px-4 py-3.5 bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    {/* Left: Player Name & Attendance / Perks */}
                    <div className="flex items-start sm:items-center justify-between sm:justify-start gap-2 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
                        <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500 font-medium w-5 shrink-0">
                          {idx + 1}.
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white break-words">
                          {rsvp.playerName}
                        </span>
                        {isSelf && (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                            · You
                          </span>
                        )}
                        {guestCount > 0 && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/90 dark:border-emerald-800/80 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 shrink-0">
                            <UserPlus className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>
                              +{guestCount} {guestCount === 1 ? 'Guest' : 'Guests'} ({partySize} spots)
                            </span>
                          </span>
                        )}
                        {isClubOwnerRow && (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                            ·{' '}
                            {isOwnerExcluded
                              ? 'Owner · not billed'
                              : 'Owner'}
                          </span>
                        )}
                        {rsvp.attendanceOutcome === 'no_show' ? (
                          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                            · No-Show ({activeClub.noShowFeePercent}%)
                          </span>
                        ) : rsvp.status === 'late_out' ? (
                          <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 shrink-0">
                            · Late Out ({rsvp.penaltyPercentApplied}%)
                          </span>
                        ) : null}
                        {canInspectFinancials && rsvpClubWallet.waiveAllFees && (
                          <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                            · VIP Fee Waived
                          </span>
                        )}
                        {canInspectFinancials &&
                          !rsvpClubWallet.waiveAllFees &&
                          rsvpClubWallet.freeSessionPasses > 0 && (
                            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                              · {rsvpClubWallet.freeSessionPasses} Free Pass
                              {rsvpClubWallet.freeSessionPasses === 1 ? '' : 'es'}
                            </span>
                          )}
                        {canInspectFinancials &&
                          !rsvpClubWallet.waiveAllFees &&
                          rsvpClubWallet.creditBalance > 0 && (
                            <span className="text-[11px] font-mono font-semibold text-sky-700 dark:text-sky-400 shrink-0">
                              · {money(rsvpClubWallet.creditBalance)}{' '}
                              Credit
                            </span>
                          )}
                      </div>

                      {/* Mobile Share Amount */}
                      <span className="sm:hidden font-mono tabular-nums text-slate-900 dark:text-white font-bold text-sm shrink-0">
                        {money(shownShare)}
                      </span>
                    </div>

                    {/* Right: Actions + Payment Status + Share */}
                    <div className={`flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-2.5 sm:gap-3 shrink-0 pt-2 sm:pt-0 border-t border-slate-100 dark:border-slate-800 sm:border-t-0 ${
                      compactPreview && !canManageClub ? 'max-sm:hidden' : ''
                    }`}>
                      {/* COLUMN 1: Interactive Action Controls */}
                      <div className="flex flex-wrap items-center justify-start sm:justify-end gap-1.5 order-2 sm:order-1 max-sm:min-w-0 max-sm:max-w-full">
                        {canManageClub &&
                          !isCompleted &&
                          rsvp.status === 'going' && (
                            <SegmentedControl
                              size="sm"
                              options={[
                                { value: 'present', label: 'Present' },
                                { value: 'no_show', label: 'No-Show' },
                              ]}
                              value={
                                rsvp.attendanceOutcome === 'no_show'
                                  ? 'no_show'
                                  : 'present'
                              }
                              onChange={(val) => {
                                if (
                                  val === 'no_show' &&
                                  rsvp.attendanceOutcome !== 'no_show'
                                ) {
                                  setPendingNoShowRsvp(rsvp);
                                } else {
                                  void onMarkAttendanceOutcome(rsvp.id, val);
                                }
                              }}
                            />
                          )}

                        {/* Organiser: adjust this player's +1..+4 guest count before finalizing the split */}
                        {canManageClub &&
                          !isCompleted &&
                          !session.feeSplitFinalized &&
                          rsvp.status === 'going' &&
                          rsvpPlayer &&
                          (guestCount === 0 ? (
                            <button
                              type="button"
                              disabled={isSubmittingRsvp}
                              onClick={() =>
                                void runTapRsvp(
                                  session.id,
                                  rsvpPlayer,
                                  'going',
                                  100,
                                  1,
                                  undefined,
                                  true
                                )
                              }
                              className="h-8 px-2.5 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1 transition-all whitespace-nowrap shrink-0 cursor-pointer select-none shadow-2xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 disabled:opacity-50 disabled:cursor-not-allowed"
                              title={`Add a guest for ${rsvp.playerName}`}
                              aria-label={`Add a guest for ${rsvp.playerName}`}
                            >
                              <UserPlus className="w-3.5 h-3.5 shrink-0" />
                              <span>+1 Guest</span>
                            </button>
                          ) : (
                            <div
                              className="h-8 rounded-xl inline-flex items-center bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-2xs overflow-hidden shrink-0"
                              role="group"
                              aria-label={`Adjust guests for ${rsvp.playerName}`}
                            >
                              <button
                                type="button"
                                disabled={isSubmittingRsvp}
                                onClick={() =>
                                  void runTapRsvp(
                                    session.id,
                                    rsvpPlayer,
                                    'going',
                                    100,
                                    Math.max(0, guestCount - 1),
                                    undefined,
                                    true
                                  )
                                }
                                className="h-full px-2 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 inline-flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                title={`Remove 1 guest from ${rsvp.playerName}`}
                                aria-label={`Remove 1 guest from ${rsvp.playerName}`}
                              >
                                <Minus className="w-3.5 h-3.5 shrink-0" />
                              </button>
                              <span className="px-1.5 text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-300 select-none">
                                +{guestCount}
                              </span>
                              <button
                                type="button"
                                disabled={isSubmittingRsvp || guestCount >= 4}
                                onClick={() =>
                                  void runTapRsvp(
                                    session.id,
                                    rsvpPlayer,
                                    'going',
                                    100,
                                    Math.min(4, guestCount + 1),
                                    undefined,
                                    true
                                  )
                                }
                                className="h-full px-2 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 inline-flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                                title={
                                  guestCount >= 4
                                    ? 'Maximum 4 guests per player'
                                    : `Add 1 guest for ${rsvp.playerName}`
                                }
                                aria-label={`Add 1 guest for ${rsvp.playerName}`}
                              >
                                <Plus className="w-3.5 h-3.5 shrink-0" />
                              </button>
                            </div>
                          ))}
                        {/* Organiser: take this player off the roster (before the split is finalized) */}
                        {canManageClub &&
                          onRemoveRsvp &&
                          !isCompleted &&
                          !isSelf &&
                          !isClubOwnerRow &&
                          rsvp.paidStatus === 'unpaid' &&
                          rsvp.feeShare === 0 && (
                            <button
                              type="button"
                              onClick={() => setPendingRemoveRsvp(rsvp)}
                              className="h-8 px-3 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer select-none shadow-2xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-950 border border-rose-200 dark:border-rose-800/80"
                              title={`Remove ${rsvp.playerName} from this session`}
                              aria-label={`Remove ${rsvp.playerName} from this session`}
                            >
                              <UserMinus className="w-3.5 h-3.5 shrink-0" />
                              <span>Remove</span>
                            </button>
                          )}

                        {/* Owner: an adjustment (extra collected / refund returned) is settled */}
                        {isCompleted &&
                          canManageClub &&
                          onSettleRsvpAdjustment &&
                          adjustment?.kind && (
                            <button
                              type="button"
                              disabled={adjustmentBusyId === rsvp.id}
                              onClick={async () => {
                                setAdjustmentBusyId(rsvp.id);
                                try {
                                  await onSettleRsvpAdjustment(rsvp.id);
                                } finally {
                                  setAdjustmentBusyId(null);
                                }
                              }}
                              className="h-8 px-3 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 cursor-pointer select-none shadow-2xs text-amber-900 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-950 border border-amber-200 dark:border-amber-800/80 disabled:opacity-50"
                              title={
                                adjustment.kind === 'due'
                                  ? 'Mark the extra amount as collected'
                                  : 'Mark the refund as handed back'
                              }
                            >
                              <Check className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {adjustment.kind === 'due'
                                  ? 'Extra Collected'
                                  : 'Refunded'}
                              </span>
                            </button>
                          )}

                        {/* Club Owner Action Buttons when settled */}
                        {isCompleted &&
                          canApproveClubPayments &&
                          onAcceptOrClearSingleRsvp &&
                          !isClubOwnerRow &&
                          effectivePaidStatus !== 'paid' && (
                            <>
                              <Button
                                size="lg"
                                className="sm:hidden order-1"
                                aria-label={`More payment actions for ${rsvp.playerName}`}
                                aria-expanded={paymentActionsOpen}
                                onClick={() => setOpenPaymentActionsId(paymentActionsOpen ? null : rsvp.id)}
                              >
                                More
                                <ChevronDown aria-hidden="true" className={`w-3.5 h-3.5 ${paymentActionsOpen ? 'rotate-180' : ''}`} />
                              </Button>
                              {effectivePaidStatus === 'pending_approval' ? (
                                <div className="contents sm:inline-flex sm:flex-wrap sm:items-center sm:gap-1.5 sm:shrink-0">
                                  {onRecordPartialPaymentForRsvp && (
                                    <button
                                      type="button"
                                      onClick={() => setPartialPayTarget(rsvp)}
                                      className={`h-11 sm:h-8 px-2.5 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1 transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer select-none shadow-2xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-950 border border-amber-200 dark:border-amber-800/80 max-sm:order-2 ${secondaryPaymentVisibility}`}
                                      title="Record a partial payment received"
                                    >
                                      <Coins className="w-3.5 h-3.5 shrink-0" />
                                      <span>Partial</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onAcceptOrClearSingleRsvp(
                                        rsvp.id,
                                        rsvp.paidMethod || 'Received'
                                      )
                                    }
                                    className="h-11 sm:h-8 max-sm:order-first px-3 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer select-none shadow-2xs text-white bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500"
                                  >
                                    <Check className="w-3.5 h-3.5 shrink-0" />
                                    <span>Received</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingRejectRsvp(rsvp)}
                                    className={`h-11 sm:h-8 px-3 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer select-none shadow-2xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-700 dark:hover:text-rose-300 max-sm:order-2 ${secondaryPaymentVisibility}`}
                                  >
                                    <X className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                                    <span>Not Received</span>
                                  </button>
                                </div>
                              ) : (
                                <div className="contents sm:inline-flex sm:flex-wrap sm:items-center sm:gap-1.5 sm:shrink-0">
                                  {onRecordPartialPaymentForRsvp && (
                                    <button
                                      type="button"
                                      onClick={() => setPartialPayTarget(rsvp)}
                                      className={`h-11 sm:h-8 px-2.5 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1 transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer select-none shadow-2xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-950 border border-amber-200 dark:border-amber-800/80 max-sm:order-2 ${secondaryPaymentVisibility}`}
                                      title="Record a partial payment received"
                                    >
                                      <Coins className="w-3.5 h-3.5 shrink-0" />
                                      <span>Partial</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onAcceptOrClearSingleRsvp(
                                        rsvp.id,
                                        'Received'
                                      )
                                    }
                                    className="h-11 sm:h-8 max-sm:order-first px-3 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer select-none shadow-2xs text-white dark:text-slate-900 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-200"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                    <span>Received</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPendingWaiveRsvp(rsvp)}
                                    className={`h-11 sm:h-8 px-3 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer select-none shadow-2xs text-emerald-900 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-950 border border-emerald-200 dark:border-emerald-800/80 max-sm:order-2 ${secondaryPaymentVisibility}`}
                                    title="Waive this session fee completely"
                                  >
                                    <Gift className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                                    <span>Waive</span>
                                  </button>
                                </div>
                              )}
                            </>
                          )}

                        {/* Host/Admin: Edit Owe Amount on finalized member bills */}
                        {isCompleted &&
                          canManageClub &&
                          onUpdateRsvpOweAmount &&
                          !isClubOwnerRow && (
                            <button
                              type="button"
                              onClick={() => setEditOweTarget(rsvp)}
                              className={`h-11 sm:h-8 px-2.5 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1 transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer select-none shadow-2xs text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 max-sm:order-2 ${secondaryPaymentVisibility}`}
                              title="Edit amount owed or cash paid"
                            >
                              <Edit3 className="w-3.5 h-3.5 shrink-0" />
                              <span><span className="sm:hidden">Edit</span><span className="hidden sm:inline">Edit Owe</span></span>
                            </button>
                          )}

                        {/* Normal User: Pay Share for This Session */}
                        {isCompleted &&
                          !canManageClub &&
                          !isClubOwnerRow &&
                          isSelf &&
                          effectivePaidStatus === 'unpaid' && (
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenPaymentModalForRsvp(rsvp.id)
                              }
                              className="h-8 px-3 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer select-none shadow-2xs text-white bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500"
                            >
                              <CreditCard className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {isRejected ? 'Pay Again' : 'Pay Share'}
                              </span>
                            </button>
                          )}
                      </div>

                      {/* COLUMN 2: Vertically Aligned Payment Status Column */}
                      <div className={`order-1 sm:order-2 sm:w-40 sm:pl-3.5 sm:border-l sm:border-slate-100 dark:sm:border-slate-800 flex flex-col items-start justify-center font-sans shrink-0 ${
                        compactPreview ? 'max-sm:hidden' : ''
                      }`}>
                        {!isCompleted ? (
                          <>
                            <span
                              className={`font-semibold whitespace-nowrap ${
                                rowCovered ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {rowCovered && rowCoverage
                                ? rowCoverage.kind === 'pass'
                                  ? 'Pass covers'
                                  : rowCoverage.kind === 'pass_guest'
                                  ? 'Pass covers player'
                                  : rowCoverage.kind === 'waiver'
                                  ? 'VIP waived'
                                  : rowCoverage.kind === 'credit_full'
                                  ? 'Credit covers'
                                  : 'Credit applied'
                                : guestCount > 0
                                ? `${partySize}× Split`
                                : 'Est. Split'}
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-full">
                              {isOwnerExcluded
                                ? 'Owner Excluded'
                                : rowCovered && rowCoverage
                                ? rowCoverage.kind === 'pass_guest'
                                  ? `Guest share ${money(rowCoverage.youPay)} due`
                                  : `Share ${money(rowCoverage.gross)} · auto`
                                : guestCount > 0
                                ? `Player + ${guestCount} Guest`
                                : 'Preview share'}
                            </span>
                          </>
                        ) : !canInspectFinancials ? (
                          <span className="text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap">
                            Settled
                          </span>
                        ) : effectivePaidStatus === 'paid' ? (
                          <>
                            <span
                              className={`${
                                isCoveredRow ? 'text-sky-700 dark:text-sky-400' : 'text-emerald-700 dark:text-emerald-400'
                              } font-semibold inline-flex items-center gap-1.5 whitespace-nowrap`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>{isCoveredRow ? 'Covered' : 'Received'}</span>
                            </span>
                            {paidSubtitle && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate max-w-full">
                                {paidSubtitle}
                              </span>
                            )}
                            {adjustment?.kind && (
                              <span
                                className={`text-[11px] font-semibold max-w-full ${
                                  adjustment.kind === 'due'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-rose-700 dark:text-rose-400'
                                }`}
                              >
                                {adjustment.kind === 'due'
                                  ? `Share changed: collect ${money(adjustment.amount)} more`
                                  : `Share changed: refund ${money(adjustment.amount)}`}
                              </span>
                            )}
                          </>
                        ) : effectivePaidStatus === 'pending_approval' ? (
                          <>
                            <span className="text-blue-700 dark:text-blue-400 font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {reportedPartial !== null
                                  ? `Pending (${money(reportedPartial)})`
                                  : 'Pending'}
                              </span>
                            </span>
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-full">
                              {cashPaid > 0
                                ? `Paid ${money(cashPaid)} · awaiting balance`
                                : 'Awaiting verification'}
                            </span>
                            {adjustment?.kind && (
                              <span
                                className={`text-[11px] font-semibold max-w-full ${
                                  adjustment.kind === 'due'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-rose-700 dark:text-rose-400'
                                }`}
                              >
                                {adjustment.kind === 'due'
                                  ? `Share changed: ${money(adjustment.amount)} more due`
                                  : `Share changed: ${money(adjustment.amount)} over-paid`}
                              </span>
                            )}
                          </>
                        ) : isRejected ? (
                          <>
                            <span className="text-red-600 dark:text-red-400 font-semibold inline-flex items-center gap-1.5 whitespace-nowrap">
                              <X className="w-3.5 h-3.5 shrink-0" />
                              <span>Not Received</span>
                            </span>
                            <span className="text-[11px] text-red-500 dark:text-red-400 truncate max-w-full">
                              {cashPaid > 0
                                ? `Paid ${money(cashPaid)} · verify balance`
                                : 'Please verify transfer'}
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="text-amber-700 dark:text-amber-400 font-semibold whitespace-nowrap">
                              {cashPaid > 0 ? 'Part Paid' : 'Unpaid'}
                            </span>
                            {cashPaid > 0 && (
                              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium font-mono tabular-nums truncate max-w-full">
                                Paid {money(cashPaid)} · {money(shownShare)} left
                              </span>
                            )}
                            {rsvp.paidMethod === PASS_GUEST_DUE_METHOD && (
                              <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium truncate max-w-full">
                                Pass covers player; guest owes
                              </span>
                            )}
                            {rsvp.paidMethod?.startsWith('Credit -') && (
                              <span className="text-[11px] text-sky-700 dark:text-sky-400 font-medium truncate max-w-full">
                                {describeWalletPaidMethod(rsvp.paidMethod, (n) => money(n))}
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      {/* COLUMN 3: Vertically Aligned Share Amount Column */}
                      <span className="hidden sm:inline-block sm:order-3 w-20 text-right font-mono tabular-nums text-slate-900 dark:text-white font-bold text-sm shrink-0">
                        {money(shownShare)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
                );
              })()}

          {outRsvps.length > 0 && (
            <p className="text-xs text-slate-600 dark:text-slate-400 pt-1">
              Tapped out (no charge):{' '}
              {outRsvps.map((r) => r.playerName).join(', ')}
            </p>
          )}

          {/* Compact Footer Link to Session Matches */}
          {matchHistoryEnabled && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <BadmintonMatchIcon className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>
                  {sessionMatches.length === 0
                    ? 'No matches logged for this session yet.'
                    : `${sessionMatches.length} ${
                        sessionMatches.length === 1 ? 'match' : 'matches'
                      } recorded in this session.`}
                </span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setSessionSubTab('matches');
                  if (sessionMatches.length === 0 && canManageClub) {
                    setShowLogMatchDrawer(true);
                  }
                }}
                className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-800 dark:hover:text-emerald-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>
                  {canManageClub
                    ? 'Log or View Session Matches →'
                    : 'View Session Matches →'}
                </span>
              </button>
            </div>
          )}
        </div>
          </motion.div>
        ) : (
          /* SESSION MATCHES & COMPACT SCORE LOGGER VIEW */
          <motion.div
            key="session-tab-matches"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4"
          >
            {/* Matches Sub-Toolbar: Filter + Log Match Toggle */}
            <div className={`flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 ${sessionMatches.length === 0 ? 'max-sm:hidden' : ''}`}>
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto">
                <SegmentedControl
                  size="sm"
                  fullWidth
                  className="sm:w-auto"
                  options={[
                    {
                      value: 'all',
                      label: 'All Matches',
                      count: sessionMatches.length,
                    },
                    { value: 'mine', label: 'My Matches' },
                  ]}
                  value={matchFilter}
                  onChange={(val) => {
                    setMatchFilter(val);
                    setSelectedMatchPlayerFilterId(null);
                  }}
                />
                <AnimatePresence initial={false}>
                  {savedMatchNotice && (
                    <motion.span
                      key={savedMatchNotice}
                      initial={{ opacity: 0, scale: 0.96 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ duration: 0.14 }}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{savedMatchNotice}</span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {sessionMatches.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleCopyMatchResults()}
                    className="flex-1 sm:flex-initial h-11 sm:h-8 px-3 sm:px-2.5 rounded-xl sm:rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                    title="Copy match scores for group chat"
                  >
                    {copiedMatchResults ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="text-emerald-700 dark:text-emerald-400">Results Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                        <span>Copy Results</span>
                      </>
                    )}
                  </button>
                )}

                {canManageClub && onRecordMatch && (
                  <button
                    type="button"
                    onClick={() => setShowLogMatchDrawer((prev) => !prev)}
                    aria-expanded={showLogMatchDrawer || sessionMatches.length === 0}
                    className={`flex-1 sm:flex-initial h-11 sm:h-8 px-3.5 rounded-xl sm:rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      showLogMatchDrawer
                        ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                    }`}
                  >
                    <Plus
                      className={`w-3.5 h-3.5 transition-transform ${
                        showLogMatchDrawer ? 'rotate-45' : ''
                      }`}
                    />
                    <span>
                      <span className="sm:hidden">{showLogMatchDrawer ? 'Hide logger' : 'Log match'}</span>
                      <span className="hidden sm:inline">{showLogMatchDrawer ? 'Close Logger' : 'Log Match Score'}</span>
                    </span>
                  </button>
                )}
              </div>
            </div>

            {/* Clean, Compact Horizontal Scoreboard Match Logger (Pre-bound to this session) */}
            <AnimatePresence initial={false}>
              {canManageClub &&
                onRecordMatch &&
                (showLogMatchDrawer || sessionMatches.length === 0) && (
                  <motion.form
                    noValidate
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    onSubmit={handleSubmitSessionMatch}
                    className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/90 dark:border-slate-800 p-3.5 sm:p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs min-w-0">
                        <BadmintonMatchIcon className="hidden sm:block w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          <span className="sm:hidden">Log match</span>
                          <span className="hidden sm:inline">Log Match · {session.title}</span>
                        </span>
                        <span className="text-slate-500 dark:text-slate-400 hidden sm:inline shrink-0">
                          ({sessionGoingPlayers.length} joined{' '}
                          {sessionGoingPlayers.length === 1 ? 'player' : 'players'})
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {hasEnoughMatchPlayers && sessionMatches.length > 0 && (
                          <button
                            type="button"
                            onClick={handleRotateNextTeams}
                            className="h-8 sm:h-7 px-2.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/70 border border-sky-200 dark:border-sky-800 text-[11px] font-semibold text-sky-800 dark:text-sky-300 inline-flex items-center gap-1 transition-colors cursor-pointer shadow-2xs"
                            title="Keep last winners on Side A and rotate in least-played waiting players on Side B"
                          >
                            <RotateCw className="w-3 h-3 shrink-0" />
                            <span>Rotate Next</span>
                          </button>
                        )}
                        {hasEnoughMatchPlayers && (
                          <button
                            type="button"
                            onClick={handleAutoBalanceTeams}
                            className="h-8 sm:h-7 px-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/70 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1 transition-colors cursor-pointer shadow-2xs"
                            title="Pick least-played players and balance teams by rating"
                          >
                            <Sparkles className="w-3 h-3 shrink-0" />
                            <span>Auto-Balance</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleSwapMatchSides}
                          className="h-8 sm:h-7 px-2.5 rounded-lg bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition-colors cursor-pointer shadow-2xs"
                          title="Swap Side A and Side B"
                        >
                          <ArrowLeftRight className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                          <span>Swap</span>
                        </button>
                        <SegmentedControl
                          size="sm"
                          options={[
                            { value: 'doubles', label: 'Doubles' },
                            { value: 'singles', label: 'Singles' },
                          ]}
                          value={matchFormat}
                          onChange={setMatchFormat}
                        />
                      </div>
                    </div>

                    {/* Quick-Tap Roster Bar for 1-tap court assignment & rotation fairness */}
                    {allMatchPlayerOptions.length >= 2 && (
                      <div className="rounded-lg bg-white dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 px-3 py-2 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-slate-600 dark:text-slate-400">
                            Quick-tap roster to fill:{' '}
                            <span className="text-slate-900 dark:text-white font-bold">
                              {activeMatchSlot === 'teamA1Id'
                                ? 'Side A1'
                                : activeMatchSlot === 'teamA2Id'
                                ? 'Side A2'
                                : activeMatchSlot === 'teamB1Id'
                                ? 'Side B1'
                                : 'Side B2'}
                            </span>
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              Side A
                            </span>{' '}
                            ·{' '}
                            <span className="text-sky-700 dark:text-sky-400 font-semibold">
                              Side B
                            </span>{' '}
                            · games played today
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {allMatchPlayerOptions.map((p) => {
                            const isOnA =
                              p.id === teamA1?.id ||
                              (matchFormat === 'doubles' && p.id === teamA2?.id);
                            const isOnB =
                              p.id === teamB1?.id ||
                              (matchFormat === 'doubles' && p.id === teamB2?.id);
                            const playedCount = sessionMatchCounts.get(p.id) || 0;
                            return (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => handleQuickTapRosterPlayer(p.id)}
                                className={`h-8 sm:h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                                  isOnA
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                                    : isOnB
                                    ? 'bg-sky-50 dark:bg-sky-950/60 border-sky-300 dark:border-sky-700 text-sky-900 dark:text-sky-200'
                                    : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                                }`}
                                title={`Tap to assign ${p.name} (${playedCount} games in this session)`}
                              >
                                <span className="truncate max-w-[115px]">
                                  {p.name}
                                </span>
                                <span className="font-mono tabular-nums text-[10px] opacity-75">
                                  {playedCount}g
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Compact Scoreboard Grid: Side A | Score A vs Score B | Side B */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
                      {/* Side A Players */}
                      <div className="lg:col-span-4 space-y-1.5">
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 block">
                          Side A {numScoreA > numScoreB ? '· Winner' : ''}
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 sm:gap-1.5">
                          <StyledSelect
                            aria-label="Side A Player 1"
                            value={teamA1?.id || ''}
                            onFocus={() => setActiveMatchSlot('teamA1Id')}
                            onChange={(e) =>
                              handleSelectMatchPlayer('teamA1Id', e.target.value)
                            }
                            className="h-9 sm:h-8 text-xs"
                          >
                            {renderPlayerOptions(
                              matchFormat === 'doubles' && teamA2?.id
                                ? [teamA2.id]
                                : []
                            )}
                          </StyledSelect>
                          {matchFormat === 'doubles' && (
                            <StyledSelect
                              aria-label="Side A Player 2"
                              value={teamA2?.id || ''}
                              onFocus={() => setActiveMatchSlot('teamA2Id')}
                              onChange={(e) =>
                                handleSelectMatchPlayer('teamA2Id', e.target.value)
                              }
                              className="h-9 sm:h-8 text-xs"
                            >
                              {renderPlayerOptions(
                                teamA1?.id ? [teamA1.id] : []
                              )}
                            </StyledSelect>
                          )}
                        </div>
                      </div>

                      {/* Center Score Steppers & Target Point Presets */}
                      <div className="lg:col-span-4 flex flex-col items-center justify-center gap-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 px-3 py-3 sm:py-2.5 shadow-2xs">
                        {/* Quick 1-Tap Winner Presets */}
                        <div className="grid grid-cols-2 gap-1.5 w-full">
                          <button
                            type="button"
                            onClick={() => {
                              setFinalScoreA(String(matchTargetPoints));
                              if (numScoreB >= matchTargetPoints - 1) {
                                setFinalScoreB(
                                  String(Math.max(0, matchTargetPoints - 2))
                                );
                              }
                              if (matchScoreError) setMatchScoreError(null);
                            }}
                            className={`h-7 px-2 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                              numScoreA === matchTargetPoints &&
                              numScoreA > numScoreB
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:border-emerald-300'
                            }`}
                          >
                            A Wins ({matchTargetPoints})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFinalScoreB(String(matchTargetPoints));
                              if (numScoreA >= matchTargetPoints - 1) {
                                setFinalScoreA(
                                  String(Math.max(0, matchTargetPoints - 2))
                                );
                              }
                              if (matchScoreError) setMatchScoreError(null);
                            }}
                            className={`h-7 px-2 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                              numScoreB === matchTargetPoints &&
                              numScoreB > numScoreA
                                ? 'bg-sky-600 border-sky-600 text-white'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-sky-950/50 hover:border-sky-300'
                            }`}
                          >
                            B Wins ({matchTargetPoints})
                          </button>
                        </div>

                        <div className="flex items-center justify-center gap-3">
                          <ScorePickerInput
                            ariaLabel="Side A score"
                            headerLabel="Side A Score"
                            value={finalScoreA}
                            min={0}
                            max={
                              matchTargetPoints >= 21
                                ? Math.min(500, matchTargetPoints + 9)
                                : 30
                            }
                            targetPoints={matchTargetPoints}
                            accent="emerald"
                            hasError={Boolean(matchScoreError)}
                            isWinning={numScoreA > numScoreB}
                            onChange={(next) => {
                              setFinalScoreA(next);
                              if (matchScoreError) setMatchScoreError(null);
                            }}
                          />

                          <span
                            aria-hidden="true"
                            className="text-base font-bold text-slate-400 dark:text-slate-500 select-none"
                          >
                            :
                          </span>

                          <ScorePickerInput
                            ariaLabel="Side B score"
                            headerLabel="Side B Score"
                            value={finalScoreB}
                            min={0}
                            max={
                              matchTargetPoints >= 21
                                ? Math.min(500, matchTargetPoints + 9)
                                : 30
                            }
                            targetPoints={matchTargetPoints}
                            accent="sky"
                            hasError={Boolean(matchScoreError)}
                            isWinning={numScoreB > numScoreA}
                            onChange={(next) => {
                              setFinalScoreB(next);
                              if (matchScoreError) setMatchScoreError(null);
                            }}
                          />
                        </div>

                        {/* Quick Game Point Target Selector (11 / 15 / 21 / 30 or Custom < 21) */}
                        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-1 pt-1.5 sm:pt-1 border-t border-slate-100 dark:border-slate-800 w-full">
                          <span className="text-[11px] sm:text-[10px] font-semibold text-slate-500 dark:text-slate-400 mr-0.5">
                            Game to:
                          </span>
                          {Array.from(
                            new Set([11, 15, 21, 30, clubTargetPoints])
                          )
                            .sort((a, b) => a - b)
                            .map((pts) => {
                              const isActivePreset =
                                matchTargetPoints === pts &&
                                (numScoreA === pts || numScoreB === pts);
                              return (
                                <button
                                  key={pts}
                                  type="button"
                                  onClick={() => handleApplyTargetPreset(pts)}
                                  className={`h-7 sm:h-5 px-2 sm:px-1.5 rounded-md sm:rounded text-[11px] sm:text-[10px] font-mono font-semibold transition-colors cursor-pointer ${
                                    isActivePreset
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                                  }`}
                                  title={`Play to ${pts} points (win by 2, up to ${
                                    pts >= 21 ? Math.min(500, pts + 9) : 30
                                  })`}
                                >
                                  {pts}pt
                                </button>
                              );
                            })}
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 ml-0.5">
                            (win by 2, max{' '}
                            {matchTargetPoints >= 21
                              ? Math.min(500, matchTargetPoints + 9)
                              : 30}
                            )
                          </span>
                        </div>
                      </div>

                      {/* Side B Players */}
                      <div className="lg:col-span-4 space-y-1.5">
                        <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-400 block">
                          Side B {numScoreB > numScoreA ? '· Winner' : ''}
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 sm:gap-1.5">
                          <StyledSelect
                            aria-label="Side B Player 1"
                            value={teamB1?.id || ''}
                            onFocus={() => setActiveMatchSlot('teamB1Id')}
                            onChange={(e) =>
                              handleSelectMatchPlayer('teamB1Id', e.target.value)
                            }
                            className="h-9 sm:h-8 text-xs"
                          >
                            {renderPlayerOptions(
                              matchFormat === 'doubles' && teamB2?.id
                                ? [teamB2.id]
                                : []
                            )}
                          </StyledSelect>
                          {matchFormat === 'doubles' && (
                            <StyledSelect
                              aria-label="Side B Player 2"
                              value={teamB2?.id || ''}
                              onFocus={() => setActiveMatchSlot('teamB2Id')}
                              onChange={(e) =>
                                handleSelectMatchPlayer('teamB2Id', e.target.value)
                              }
                              className="h-9 sm:h-8 text-xs"
                            >
                              {renderPlayerOptions(
                                teamB1?.id ? [teamB1.id] : []
                              )}
                            </StyledSelect>
                          )}
                        </div>
                      </div>
                    </div>

                    <FormAlertBanner
                      message={matchScoreError}
                      variant="error"
                      onDismiss={() => setMatchScoreError(null)}
                    />

                    <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-end gap-2 pt-1">
                      {!hasEnoughMatchPlayers ? (
                        <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 sm:mr-auto">
                          {matchFormat === 'doubles' ? 'Doubles' : 'Singles'}{' '}
                          needs at least {requiredMatchPlayers} players who
                          joined this session ({allMatchPlayerOptions.length}{' '}
                          joined so far).
                        </span>
                      ) : hasDuplicateMatchPlayers ? (
                        <span className="text-[11px] font-medium text-amber-700 dark:text-amber-400 sm:mr-auto">
                          Each player can only appear once in a match.
                        </span>
                      ) : null}
                      <button
                        type="submit"
                        disabled={
                          isSavingMatch ||
                          !hasEnoughMatchPlayers ||
                          hasDuplicateMatchPlayers
                        }
                        className="w-full sm:w-auto h-10 sm:h-8 px-4 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 dark:disabled:text-slate-500 disabled:cursor-not-allowed rounded-xl sm:rounded-lg transition-colors cursor-pointer shadow-2xs"
                      >
                        {isSavingMatch ? 'Saving...' : 'Save Match Result'}
                      </button>
                    </div>
                  </motion.form>
                )}
            </AnimatePresence>

            {/* Session Court Standings & Rotation Fairness Strip */}
            {sessionMatches.length > 0 && sessionPlayerRecords.some((r) => r.games > 0) && (
              <div className="rounded-xl bg-slate-50/80 dark:bg-slate-950/55 border border-slate-200/80 dark:border-slate-800 px-3 py-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Session Standings (tap player to filter)
                  </span>
                  {selectedMatchPlayerFilterId && (
                    <button
                      type="button"
                      onClick={() => setSelectedMatchPlayerFilterId(null)}
                      className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Show all ({sessionMatches.length})
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {sessionPlayerRecords
                    .filter((r) => r.games > 0)
                    .map((rec) => {
                      const isSelected = selectedMatchPlayerFilterId === rec.playerId;
                      return (
                        <button
                          key={rec.playerId}
                          type="button"
                          onClick={() =>
                            setSelectedMatchPlayerFilterId((prev) =>
                              prev === rec.playerId ? null : rec.playerId
                            )
                          }
                          className={`h-7 px-2.5 rounded-lg border text-[11px] inline-flex items-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                            isSelected
                              ? 'bg-emerald-600 border-emerald-600 text-white shadow-2xs'
                              : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          <span className="font-semibold truncate max-w-[105px]">
                            {rec.name}
                          </span>
                          <span
                            className={`font-mono tabular-nums text-[10px] font-bold ${
                              isSelected
                                ? 'text-emerald-100'
                                : rec.wins > rec.losses
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {rec.wins}W–{rec.losses}L
                          </span>
                          <span
                            className={`font-mono tabular-nums text-[10px] ${
                              isSelected
                                ? 'text-emerald-100'
                                : rec.pointDiff > 0
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : rec.pointDiff < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {rec.pointDiff > 0 ? `+${rec.pointDiff}` : rec.pointDiff}
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Recorded Matches List for This Session */}
            {filteredSessionMatches.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 text-xs text-slate-600 dark:text-slate-400">
                {sessionMatches.length === 0
                  ? 'No matches recorded for this session yet.'
                  : 'No matches found for this filter.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                {filteredSessionMatches.map((m) => {
                  const sideANames = formatMatchSideLabel(m, 'A');
                  const sideBNames = formatMatchSideLabel(m, 'B');

                  const isUserInMatch = Boolean(
                    activePlayer && isPlayerInMatch(m, activePlayer.id)
                  );

                  return (
                    <div
                      key={m.id}
                      className="px-4 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                          <span className="font-mono tabular-nums">
                            #{sessionMatches.length - sessionMatches.findIndex((sm) => sm.id === m.id)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize font-medium text-slate-600 dark:text-slate-300">
                            {m.matchFormat}
                          </span>
                          {isUserInMatch && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                You
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                          <span
                            className={`break-words ${
                              m.winnerSide === 'A'
                                ? 'font-bold text-slate-900 dark:text-white'
                                : 'text-slate-600 dark:text-slate-400 font-medium'
                            }`}
                          >
                            {onOpenProfileView ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenProfileView(m.teamAPlayer1Id)
                                  }
                                  className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  {m.teamAPlayer1Name}
                                </button>
                                {m.matchFormat === 'doubles' &&
                                  m.teamAPlayer2Id &&
                                  m.teamAPlayer2Id !== 'NONE' && (
                                    <>
                                      <span> &amp; </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenProfileView(m.teamAPlayer2Id)
                                        }
                                        className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline cursor-pointer"
                                      >
                                        {m.teamAPlayer2Name}
                                      </button>
                                    </>
                                  )}
                              </>
                            ) : (
                              sideANames
                            )}
                          </span>
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 font-medium">
                            vs
                          </span>
                          <span
                            className={`break-words ${
                              m.winnerSide === 'B'
                                ? 'font-bold text-slate-900 dark:text-white'
                                : 'text-slate-600 dark:text-slate-400 font-medium'
                            }`}
                          >
                            {onOpenProfileView ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenProfileView(m.teamBPlayer1Id)
                                  }
                                  className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  {m.teamBPlayer1Name}
                                </button>
                                {m.matchFormat === 'doubles' &&
                                  m.teamBPlayer2Id &&
                                  m.teamBPlayer2Id !== 'NONE' && (
                                    <>
                                      <span> &amp; </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onOpenProfileView(m.teamBPlayer2Id)
                                        }
                                        className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline cursor-pointer"
                                      >
                                        {m.teamBPlayer2Name}
                                      </button>
                                    </>
                                  )}
                              </>
                            ) : (
                              sideBNames
                            )}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 font-mono tabular-nums font-bold text-slate-900 dark:text-white text-xs whitespace-nowrap">
                          <span
                            className={
                              m.winnerSide === 'A'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-600 dark:text-slate-400 font-semibold'
                            }
                          >
                            {m.scoreTeamA}
                          </span>
                          <span className="mx-1 text-slate-400 dark:text-slate-500">–</span>
                          <span
                            className={
                              m.winnerSide === 'B'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-600 dark:text-slate-400 font-semibold'
                            }
                          >
                            {m.scoreTeamB}
                          </span>
                        </div>

                        {canManageClub && onRecordMatch && (
                          <button
                            type="button"
                            onClick={() => handleLoadRematch(m)}
                            className="h-7 w-7 flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 rounded-lg transition-colors cursor-pointer"
                            aria-label="Load rematch in scorer"
                            title="Load same players for a rematch"
                          >
                            <RotateCw className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {canManageClub && onDeleteMatch && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteMatchError(null);
                              setPendingDeleteMatch(m);
                            }}
                            className="h-7 w-7 flex items-center justify-center text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-lg transition-colors cursor-pointer"
                            aria-label="Delete match"
                            title="Delete match"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
        </AnimatePresence>
      </div>

      {/* SHARE INVITE & GROUP CHAT MODAL */}
      <AnimatePresence>
        {showInviteModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={canManageClub && isCompleted ? 'Share Invite & Split Summary' : 'Share Session Invite'}
            {...backdropClose(() => setShowInviteModal(false))}
          >
            <motion.section
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16, transition: { duration: 0.12, ease: 'easeIn' } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full sm:max-w-lg max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="sm:hidden pt-2.5 flex justify-center shrink-0">
                <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>
              <div className="shrink-0 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white font-display leading-snug">
                    {canManageClub && isCompleted
                      ? 'Share Invite & Split Summary'
                      : 'Share Session Invite'}
                  </h3>
                  <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {canManageClub && isCompleted
                      ? 'Direct link, invite snippet, or finalized payment reminder'
                      : 'Direct link & group chat snippet'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  aria-label="Close invite dialog"
                  className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                {canManageClub && isCompleted && (
                  <SegmentedControl
                    size="sm"
                    fullWidth
                    options={[
                      { value: 'settlement', label: 'Split & Payment Summary' },
                      { value: 'invite', label: 'Session Invite' },
                    ]}
                    value={shareModalTab}
                    onChange={(val) => {
                      setShareModalTab(val);
                      setCopiedChat(false);
                    }}
                  />
                )}

                <div className="flex items-center gap-2">
                  <StyledInput
                    aria-label="Session invite link"
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="max-sm:h-11 font-mono text-xs text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800"
                    containerClassName="flex-1 min-w-0"
                  />
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className={`h-11 sm:h-10 max-sm:min-w-[6.25rem] px-3.5 text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      copiedLink
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                        : 'text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {copiedLink ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{copiedLink ? 'Copied!' : <><span className="sm:hidden">Copy link</span><span className="hidden sm:inline">Copy URL</span></>}</span>
                  </button>
                </div>

                <button
                  type="button"
                  className="sm:hidden min-h-11 flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  aria-expanded={sharePreviewOpen}
                  aria-controls={sharePreviewId}
                  onClick={() => setSharePreviewOpen((open) => !open)}
                >
                  {sharePreviewOpen ? 'Hide message' : 'Preview message'}
                  <ChevronDown className={`w-3.5 h-3.5 ${sharePreviewOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                <pre id={sharePreviewId} className={`p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-200 text-xs font-mono whitespace-pre-wrap break-words leading-relaxed overflow-hidden ${sharePreviewOpen ? '' : 'max-sm:hidden'}`}>
                  {canManageClub && isCompleted && shareModalTab === 'settlement'
                    ? settlementSummaryText
                    : groupChatText}
                </pre>
              </div>

              <div className="shrink-0 px-4 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:pb-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
                <button
                  type="button"
                  onClick={
                    canManageClub && isCompleted && shareModalTab === 'settlement'
                      ? handleCopySettlementSummary
                      : handleCopyChat
                  }
                  className="h-11 sm:h-10 w-full px-4 text-xs font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-200 rounded-xl inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  {copiedChat ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-400 dark:text-emerald-600" />
                      <span>
                        {canManageClub && isCompleted && shareModalTab === 'settlement'
                          ? 'Copied Split Summary!'
                          : 'Copied Group Chat Snippet!'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>
                        {canManageClub && isCompleted && shareModalTab === 'settlement'
                          ? <><span className="sm:hidden">Copy split summary</span><span className="hidden sm:inline">Copy Split &amp; Payment Summary</span></>
                          : <><span className="sm:hidden">Copy message</span><span className="hidden sm:inline">Copy Group Chat Snippet</span></>}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* PAYMENT METHOD INFO MODAL */}
      <AnimatePresence>
        {showPaymentInfoModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Payment Info"
            {...backdropClose(() => setShowPaymentInfoModal(false))}
          >
            <motion.section
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16, transition: { duration: 0.12, ease: 'easeIn' } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              ref={paymentInfoRef}
              aria-label="Payment Method Information"
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full sm:max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="sm:hidden pt-2.5 flex justify-center shrink-0">
                <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>
              <div className="shrink-0 px-4 sm:px-7 py-3.5 sm:py-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base sm:text-lg font-bold text-slate-950 dark:text-white font-display leading-snug">
                        Payment Info
                      </h2>
                      {savedPaymentConfigNotice && (
                        <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          Saved
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {activeClub.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPaymentInfoModal(false)}
                    aria-label="Close payment info dialog"
                    className="sm:hidden w-11 h-11 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canManageClub && onUpdateClubPaymentDetails && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingPaymentConfig(!editingPaymentConfig)
                      }
                      className="flex-1 sm:flex-initial h-11 sm:h-9 px-3.5 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {editingPaymentConfig ? 'Cancel Edit' : 'Edit Details'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowPaymentInfoModal(false)}
                    className="hidden sm:inline-flex h-9 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200/80 dark:border-slate-700 rounded-xl items-center justify-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4 shrink-0" />
                    <span>Close</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-7 space-y-4 sm:space-y-5">
              {canManageClub && editingPaymentConfig ? (
                <form
                  noValidate
                  onSubmit={handleSavePaymentConfig}
                  className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <StyledInput
                      label="Recipient / Account Holder"
                      maxLength={60}
                      value={editRecipient}
                      error={paymentConfigErrors.recipient}
                      onChange={(e) => {
                        setEditRecipient(e.target.value);
                        if (paymentConfigErrors.recipient)
                          setPaymentConfigErrors((prev) => ({
                            ...prev,
                            recipient: undefined,
                          }));
                      }}
                      placeholder="e.g. Alex Tan"
                    />
                    <StyledInput
                      label="Phone Number (PayNow / Mobile)"
                      maxLength={40}
                      value={editPhone}
                      error={paymentConfigErrors.phone}
                      onChange={(e) => {
                        setEditPhone(e.target.value);
                        if (paymentConfigErrors.phone)
                          setPaymentConfigErrors((prev) => ({
                            ...prev,
                            phone: undefined,
                          }));
                      }}
                      placeholder="e.g. +65 9123 4567"
                      className="font-mono tabular-nums"
                    />
                    <StyledInput
                      label="Bank Name"
                      maxLength={40}
                      value={editBankName}
                      error={paymentConfigErrors.bankName}
                      onChange={(e) => {
                        setEditBankName(e.target.value);
                        if (paymentConfigErrors.bankName)
                          setPaymentConfigErrors((prev) => ({
                            ...prev,
                            bankName: undefined,
                          }));
                      }}
                      placeholder="e.g. DBS Bank / OCBC"
                    />
                    <StyledInput
                      label="Bank Account Number"
                      maxLength={40}
                      value={editBankAccount}
                      error={paymentConfigErrors.bankAccount}
                      onChange={(e) => {
                        setEditBankAccount(e.target.value);
                        if (paymentConfigErrors.bankAccount)
                          setPaymentConfigErrors((prev) => ({
                            ...prev,
                            bankAccount: undefined,
                          }));
                      }}
                      placeholder="e.g. 018-902341-2"
                      className="font-mono tabular-nums"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="flex-1">
                      <StyledInput
                        label="Transfer Reference / Instructions"
                        maxLength={80}
                        value={editPaymentNotes}
                        onChange={(e) => setEditPaymentNotes(e.target.value)}
                        placeholder="e.g. Include player name and session date"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full sm:w-auto h-11 sm:h-10 px-4 text-xs font-semibold text-white dark:text-slate-900 bg-slate-900 dark:bg-white hover:bg-slate-800 dark:hover:bg-slate-200 rounded-xl inline-flex items-center justify-center whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      Save Payment Info
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  {/* Quick 1-Tap Copy Helpers for Exact Amount & Transfer Reference */}
                  {activePlayer && targetRsvpForPayment && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block">
                            Exact Amount
                          </span>
                          <span className="font-mono tabular-nums text-lg font-extrabold text-slate-950 dark:text-white">
                            {money(targetRsvpForPayment.feeShare)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyField(
                              'amount',
                              targetRsvpForPayment.feeShare.toFixed(2)
                            )
                          }
                          className="h-11 sm:h-8 max-sm:min-w-20 px-3 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-2xs"
                        >
                          {copiedField === 'amount' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
                            Suggested Reference
                          </span>
                          <span className="font-mono text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate block">
                            {buildSessionPaymentReference(
                              activePlayer.name,
                              session
                            )}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyField(
                              'reference',
                              buildSessionPaymentReference(
                                activePlayer.name,
                                session
                              )
                            )
                          }
                          className="h-11 sm:h-8 max-sm:min-w-20 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-2xs"
                        >
                          {copiedField === 'reference' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {resolvedDetails.phoneNumber?.trim() && (
                    <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 min-w-0">
                          <Phone className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                          <span className="truncate">
                            <span className="sm:hidden">PayNow / Mobile</span>
                            <span className="hidden sm:inline">Phone (PayNow / Mobile)</span>
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyField('phone', resolvedDetails.phoneNumber)
                          }
                          className="h-11 sm:h-8 max-sm:min-w-20 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-2xs"
                        >
                          {copiedField === 'phone' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="space-y-1">
                        <p className="font-mono tabular-nums text-lg sm:text-xl font-bold text-slate-950 dark:text-white tracking-tight break-all">
                          {resolvedDetails.phoneNumber}
                        </p>
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-400 break-words">
                          Recipient:{' '}
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {resolvedDetails.recipientName}
                          </span>
                        </p>
                      </div>
                    </div>
                    )}

                    {(resolvedDetails.bankName?.trim() ||
                      resolvedDetails.bankAccountNumber?.trim()) && (
                    <div className="p-4 sm:p-5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 min-w-0">
                          <Building2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                          <span className="truncate">
                            {resolvedDetails.bankName?.trim()
                              ? `Bank (${resolvedDetails.bankName.trim()})`
                              : 'Bank Account'}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyField(
                              'bank',
                              resolvedDetails.bankAccountNumber
                            )
                          }
                          className="h-11 sm:h-8 max-sm:min-w-20 px-3 text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-2xs"
                        >
                          {copiedField === 'bank' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="space-y-1">
                        <p className="font-mono tabular-nums text-lg sm:text-xl font-bold text-slate-950 dark:text-white tracking-tight break-all">
                          {resolvedDetails.bankAccountNumber}
                        </p>
                        <p className="text-xs font-medium text-slate-700 dark:text-slate-400 break-words">
                          Account Holder:{' '}
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {resolvedDetails.recipientName}
                          </span>
                        </p>
                      </div>
                    </div>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-1">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                        <User className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        <span>Transfer Instructions &amp; Reference</span>
                      </span>
                      <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                        Pay to{' '}
                        <span className="font-bold text-slate-950 dark:text-white">
                          {resolvedDetails.recipientName}
                        </span>{' '}
                        · {resolvedDetails.paymentNotes}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {activePlayer && targetRsvpForPayment && (
                <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="space-y-0.5">
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block">
                        Paying Session Share ({money(targetRsvpForPayment.feeShare)})
                      </span>
                      {getRsvpCashPaid(targetRsvpForPayment) > 0 && (
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 block">
                          Already confirmed {money(getRsvpCashPaid(targetRsvpForPayment))} paid · {money(targetRsvpForPayment.feeShare)} remaining
                        </span>
                      )}
                    </div>
                    {!paymentSubmittedBanner && (
                      <SegmentedControl
                        size="sm"
                        options={[
                          { value: 'full', label: `Full (${money(targetRsvpForPayment.feeShare)})` },
                          { value: 'partial', label: 'Partial Amount' },
                        ]}
                        value={playerPayMode}
                        onChange={(val) => {
                          setPlayerPayMode(val);
                          setPlayerPartialError(null);
                        }}
                      />
                    )}
                  </div>

                  {playerPayMode === 'partial' && !paymentSubmittedBanner && (
                    <StyledInput
                      id="tap-portal-partial-amount"
                      label="Amount Transferred"
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0.01"
                      max={targetRsvpForPayment.feeShare}
                      prefixText={currencySymbol}
                      className={`font-mono tabular-nums font-semibold ${
                        currencySymbol.length > 2
                          ? 'pl-12'
                          : currencySymbol.length > 1
                          ? 'pl-10'
                          : ''
                      }`}
                      placeholder={
                        targetRsvpForPayment.feeShare > 2
                          ? Math.max(1, Math.floor(targetRsvpForPayment.feeShare - 2)).toFixed(2)
                          : targetRsvpForPayment.feeShare.toFixed(2)
                      }
                      value={playerPartialInput}
                      onChange={(e) => {
                        setPlayerPartialInput(e.target.value);
                        if (playerPartialError) setPlayerPartialError(null);
                      }}
                      error={playerPartialError || undefined}
                      helperText={`Let the organizer know how much of ${money(targetRsvpForPayment.feeShare)} you transferred.`}
                    />
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Once you have transferred the amount via Phone or Bank
                        Account, submit below so the Admin/Owner can confirm
                        receipt.
                      </p>
                      {paymentSubmittedBanner && (
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 pt-1">
                          {paymentSubmittedBanner}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-end gap-2.5 shrink-0 w-full sm:w-auto">
                      <button
                        type="button"
                        disabled={isSubmittingPayment || Boolean(paymentSubmittedBanner)}
                        onClick={handleConfirmUserPaymentSent}
                        className="w-full sm:w-auto min-h-[42px] sm:min-h-0 sm:h-10 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed rounded-xl inline-flex items-center justify-center gap-1.5 text-center transition-colors cursor-pointer shadow-xs"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>
                          {isSubmittingPayment
                            ? 'Submitting…'
                            : paymentSubmittedBanner
                            ? 'Payment Submitted ✓'
                            : playerPayMode === 'partial'
                            ? 'Report Partial Payment'
                            : `I Have Paid (${money(targetRsvpForPayment.feeShare)})`}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirmation Modal: Withdraw / Unjoin from Session */}
      {activePlayer && (
        <ConfirmModal
          open={confirmTapOutOpen}
          title={
            policy.isPenaltyWindow
              ? `Late Withdrawal (${policy.penaltyPercent}% Fee Applies)`
              : 'Withdraw from Session?'
          }
          description={
            <div className="space-y-1.5">
              <p>
                Are you sure you want to withdraw from{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {session.title}
                </strong>{' '}
                ({getSessionDateDisplay(session.sessionDate).compactLabel} · {session.startTime}–{session.endTime}{' '}
                {clubZoneLabel})?
              </p>
              {policy.isPenaltyWindow ? (
                <p className="text-amber-800 dark:text-amber-300 font-medium">
                  This session is within the late withdrawal window. You will
                  still be billed {policy.penaltyPercent}% of your share when
                  the session split is finalized. A late withdrawal cannot be
                  undone.
                  {policy.lockDeadlineMs !== null &&
                    ` Cancelling closes ${formatClubInstant(policy.lockDeadlineMs, clubTimeZone)}.`}
                </p>
              ) : (
                <p className="text-slate-600 dark:text-slate-400">
                  Your confirmed court spot will be released immediately at no
                  charge.
                  {policy.freeDeadlineMs !== null &&
                    ` Free cancellation ends ${formatClubInstant(
                      Math.min(
                        policy.freeDeadlineMs,
                        policy.lockDeadlineMs ?? policy.freeDeadlineMs
                      ),
                      clubTimeZone
                    )}.`}
                </p>
              )}
              {tapActionError && (
                <p role="alert" className="text-rose-700 dark:text-rose-400 font-semibold">
                  {tapActionError}
                </p>
              )}
            </div>
          }
          confirmLabel={
            policy.isPenaltyWindow
              ? `Confirm Late Out (${policy.penaltyPercent}%)`
              : 'Confirm Withdraw'
          }
          variant={policy.isPenaltyWindow ? 'warning' : 'danger'}
          onCancel={() => {
            setConfirmTapOutOpen(false);
            setTapActionError(null);
          }}
          onConfirm={async () => {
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
            if (result.ok) {
              setConfirmTapOutOpen(false);
            } else if (result.code === 'policy_changed') {
              // Stay open and refresh the terms so the player re-confirms the new ones
              setNowMs(Date.now());
            } else {
              setConfirmTapOutOpen(false);
            }
          }}
        />
      )}

      {/* Confirmation Modal: Finalize or Recalculate Session Split */}
      {onFinalizeSessionShuttleAndSplit && (
        <ConfirmModal
          open={confirmFinalizeOpen}
          title={
            isCompleted
              ? 'Recalculate Session Fee Split?'
              : 'Finalize Session Fee Split?'
          }
          description={(() => {
            const modalFeeCheck = checkSessionFeeInputs(
              draft.courtFee,
              draft.shuttlesUsed,
              draft.shuttleUnitCost
            );
            const shuttleTotal = modalFeeCheck.shuttleFee;
            const poolTotal = Number(
              (modalFeeCheck.courtFee + shuttleTotal).toFixed(2)
            );
            // Cost nobody would be charged for (e.g. nobody marked present) is flagged,
            // never finalized silently.
            const modalDetails = computeSessionSplitDetails(
              modalFeeCheck.courtFee,
              shuttleTotal,
              sessionRsvps,
              activeClub.noShowFeePercent,
              {
                clubOwnerPlayerId: activeClub.clubOwnerPlayerId,
                excludeOwnerFromBilling: activeClub.excludeOwnerFromBilling,
              }
            );
            return (
              <div className="space-y-1.5">
                <p>
                  {isCompleted
                    ? 'Update the finalized court and shuttle costs for '
                    : 'Lock attendance and calculate individual fee shares for '}
                  <strong className="font-semibold text-slate-900 dark:text-white">
                    {session.title}
                  </strong>{' '}
                  ({getSessionDateDisplay(session.sessionDate).compactLabel})?
                </p>
                <p className="font-mono tabular-nums text-slate-800 dark:text-slate-200 font-semibold">
                  Court {money(modalFeeCheck.courtFee)} + Shuttles{' '}
                  {money(shuttleTotal)} ({modalFeeCheck.shuttlesUsed} pcs) = Total{' '}
                  {money(poolTotal)}
                </p>
                {(() => {
                  const chargedEntries = Array.from(modalDetails.splits.values())
                    .map((entry) => entry.feeShare)
                    .filter((amt) => amt > 0);
                  const sampleShare =
                    chargedEntries.length > 0 ? chargedEntries[0] : 0;
                  return (
                    <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 rounded-lg px-2.5 py-1.5 font-mono tabular-nums">
                      {chargedEntries.length}{' '}
                      {chargedEntries.length === 1
                        ? 'participant'
                        : 'participants'}{' '}
                      billed
                      {chargedEntries.length > 0
                        ? ` · est. ${money(sampleShare)}/player`
                        : ''}
                    </p>
                  );
                })()}
                <p className="text-slate-600 dark:text-slate-400">
                  Eligible VIP waivers, free session passes, and prepaid club
                  credits will be applied automatically.
                </p>
                {isCompleted && (
                  <p className="text-slate-600 dark:text-slate-400">
                    Players who already paid keep their payment; if their share
                    changes you will see an extra amount to collect or refund.
                  </p>
                )}
                {modalFeeCheck.notice && (
                  <p className="text-amber-800 dark:text-amber-300 font-medium">
                    {modalFeeCheck.notice}
                  </p>
                )}
                {!modalFeeCheck.ok && (
                  <p role="alert" className="text-rose-700 dark:text-rose-400 font-semibold">
                    {modalFeeCheck.error}
                  </p>
                )}
                {modalFeeCheck.ok && modalDetails.hasUnallocated && (
                  <label className="flex items-start gap-2 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 px-3 py-2 text-amber-900 dark:text-amber-200 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={finalizeAckUnallocated}
                      onChange={(e) => setFinalizeAckUnallocated(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span>
                      {money(modalDetails.unallocatedAmount)} of this cost
                      will not be charged to anyone (nobody is marked present
                      or billable). Tick to finalize anyway.
                    </span>
                  </label>
                )}
                {finalizeError && (
                  <p role="alert" className="text-rose-700 dark:text-rose-400 font-semibold">
                    {finalizeError}
                  </p>
                )}
              </div>
            );
          })()}
          confirmLabel={
            isCompleted ? 'Confirm Recalculate' : 'Finalize Split'
          }
          variant="primary"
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
              setFinalizeError(
                'Part of the cost is not charged to anyone. Tick the box above to finalize anyway.'
              );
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

      {/* Confirmation Modal: Reject Pending Payment */}
      {onRejectPaymentForRsvp && (
        <ConfirmModal
          open={Boolean(pendingRejectRsvp)}
          title="Mark Payment as Not Received?"
          description={
            pendingRejectRsvp ? (
              <p>
                Return{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {pendingRejectRsvp.playerName}
                </strong>
                &rsquo;s{' '}
                <strong className="font-mono font-semibold text-slate-900 dark:text-white">
                  {money(pendingRejectRsvp.feeShare)}
                </strong>{' '}
                session share to Unpaid status? They will be notified to submit
                payment again.
              </p>
            ) : null
          }
          confirmLabel="Mark Not Received"
          variant="danger"
          onCancel={() => setPendingRejectRsvp(null)}
          onConfirm={async () => {
            if (!pendingRejectRsvp) return;
            const target = pendingRejectRsvp;
            setPendingRejectRsvp(null);
            await onRejectPaymentForRsvp(target.id);
          }}
        />
      )}

      {/* Confirmation Modal: Waive Session Fee */}
      {onAcceptOrClearSingleRsvp && (
        <ConfirmModal
          open={Boolean(pendingWaiveRsvp)}
          title="Waive Session Fee Share?"
          description={
            pendingWaiveRsvp ? (
              <p>
                Waive{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {pendingWaiveRsvp.playerName}
                </strong>
                &rsquo;s{' '}
                <strong className="font-mono font-semibold text-slate-900 dark:text-white">
                  {money(pendingWaiveRsvp.feeShare)}
                </strong>{' '}
                fee share for this session and mark it as settled?
              </p>
            ) : null
          }
          confirmLabel="Confirm Waive Fee"
          variant="warning"
          onCancel={() => setPendingWaiveRsvp(null)}
          onConfirm={async () => {
            if (!pendingWaiveRsvp) return;
            const target = pendingWaiveRsvp;
            setPendingWaiveRsvp(null);
            await onAcceptOrClearSingleRsvp(target.id, 'Fee Waived');
          }}
        />
      )}

      {/* Confirmation Modal: Mark Player as No-Show */}
      <ConfirmModal
        open={Boolean(pendingNoShowRsvp)}
        title="Mark Player as No-Show?"
        description={
          pendingNoShowRsvp ? (
            <p>
              Mark{' '}
              <strong className="font-semibold text-slate-900 dark:text-white">
                {pendingNoShowRsvp.playerName}
              </strong>{' '}
              as a No-Show for{' '}
              <strong className="font-semibold text-slate-900 dark:text-white">
                {session.title}
              </strong>
              ? Under club policy, No-Show players are billed{' '}
              <strong className="font-semibold text-slate-900 dark:text-white">
                {activeClub.noShowFeePercent}%
              </strong>{' '}
              of a court share.
            </p>
          ) : null
        }
        confirmLabel="Confirm No-Show"
        variant="warning"
        onCancel={() => setPendingNoShowRsvp(null)}
        onConfirm={async () => {
          if (!pendingNoShowRsvp) return;
          const target = pendingNoShowRsvp;
          setPendingNoShowRsvp(null);
          await onMarkAttendanceOutcome(target.id, 'no_show');
        }}
      />

      {/* Confirmation Modal: Remove a player from the session */}
      {onRemoveRsvp && (
        <ConfirmModal
          open={Boolean(pendingRemoveRsvp)}
          title="Remove Player From Session?"
          description={
            pendingRemoveRsvp ? (
              <p>
                Take{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {pendingRemoveRsvp.playerName}
                </strong>
                {getRsvpGuestCount(pendingRemoveRsvp) > 0
                  ? ` and their ${getRsvpGuestCount(pendingRemoveRsvp)} guest${
                      getRsvpGuestCount(pendingRemoveRsvp) === 1 ? '' : 's'
                    }`
                  : ''}{' '}
                off{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {session.title}
                </strong>
                ? They are not charged, including any late fee, and the spot
                opens up. They can sign up again while the session is still
                open.
              </p>
            ) : null
          }
          confirmLabel="Remove Player"
          variant="warning"
          onCancel={() => setPendingRemoveRsvp(null)}
          onConfirm={async () => {
            if (!pendingRemoveRsvp) return;
            const target = pendingRemoveRsvp;
            setPendingRemoveRsvp(null);
            await onRemoveRsvp(target.id);
          }}
        />
      )}

      {/* EDIT SESSION DETAILS MODAL */}
      <AnimatePresence>
        {showEditSessionModal && canManageClub && onEditSessionDetails && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Edit Session"
            {...backdropClose(() => setShowEditSessionModal(false))}
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16, transition: { duration: 0.12, ease: 'easeIn' } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              noValidate
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                if (!editSessVenue.trim()) {
                  setEditSessionError('Please enter a venue name.');
                  return;
                }
                if (!editSessDate) {
                  setEditSessionError('Please select a session date.');
                  return;
                }
                setEditSessionError(null);
                setIsSavingSessionEdit(true);
                try {
                  const editResult = await onEditSessionDetails(session.id, {
                    title: editSessTitle.trim() || 'Club Session',
                    venue: editSessVenue.trim(),
                    courtNumbers:
                      editSessStatus === 'pending'
                        ? editSessCourts.trim() || 'TBD'
                        : editSessCourts.trim() || 'Court 1',
                    sessionDate: editSessDate,
                    startTime: editSessStartTime || '20:00',
                    endTime: editSessEndTime || '22:00',
                    bookingStatus: editSessStatus,
                    courtFee: Math.max(0, Number(editSessCourtFee) || 0),
                    maxPlayers: Math.max(
                      2,
                      Math.min(64, Math.round(Number(editSessMaxPlayers) || 8))
                    ),
                    extendableToCourts:
                      editSessStatus === 'booked'
                        ? editSessExtendableToCourts
                        : 0,
                    paymentTiming: editSessPaymentTiming,
                  });
                  if (!editResult.ok) {
                    setEditSessionError(editResult.reason);
                    return;
                  }
                  setShowEditSessionModal(false);
                } catch (err) {
                  setEditSessionError(
                    err instanceof Error
                      ? err.message
                      : 'Unable to update session details.'
                  );
                } finally {
                  setIsSavingSessionEdit(false);
                }
              }}
              className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full sm:max-w-xl max-h-[90dvh] flex flex-col overflow-hidden"
            >
              <div className="sm:hidden pt-2.5 flex justify-center shrink-0">
                <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
              </div>
              <div className="shrink-0 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white font-display leading-snug">
                    Edit Session
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {session.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEditSessionModal(false)}
                  aria-label="Close edit session dialog"
                  className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 space-y-4">
                {editSessionError && (
                  <FormAlertBanner
                    variant="error"
                    message={editSessionError}
                    onDismiss={() => setEditSessionError(null)}
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <StyledInput
                    label="Session Title"
                    type="text"
                    maxLength={120}
                    value={editSessTitle}
                    onChange={(e) => setEditSessTitle(e.target.value)}
                  />
                  <StyledInput
                    label="Venue"
                    type="text"
                    maxLength={120}
                    value={editSessVenue}
                    onChange={(e) => setEditSessVenue(e.target.value)}
                  />
                  <StyledInput
                    label="Date"
                    type="date"
                    value={editSessDate}
                    onChange={(e) => setEditSessDate(e.target.value)}
                    className="font-mono"
                  />
                  <StyledInput
                    label="Court Numbers"
                    type="text"
                    maxLength={60}
                    value={editSessCourts}
                    onChange={(e) => setEditSessCourts(e.target.value)}
                    placeholder="e.g. Court 3 & 4"
                  />
                  <div className="grid grid-cols-2 gap-2.5 sm:contents">
                    <StyledTimePicker
                      label="Start Time"
                      value={editSessStartTime}
                      onChange={(e) => setEditSessStartTime(e.target.value)}
                    />
                    <StyledTimePicker
                      label="End Time"
                      value={editSessEndTime}
                      onChange={(e) => setEditSessEndTime(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:contents">
                    <StyledInput
                      label={`Court Fee (${currencySymbol})`}
                      type="number"
                      min={0}
                      step={1}
                      value={editSessCourtFee}
                      disabled={session.feeSplitFinalized}
                      onChange={(e) =>
                        setEditSessCourtFee(parseFloat(e.target.value) || 0)
                      }
                      className="font-mono tabular-nums"
                    />
                    <StyledInput
                      label="Max Players"
                      type="number"
                      min={2}
                      max={64}
                      step={1}
                      value={editSessMaxPlayers}
                      onChange={(e) =>
                        setEditSessMaxPlayers(parseInt(e.target.value, 10) || 8)
                      }
                      className="font-mono tabular-nums"
                    />
                  </div>
                </div>

                {editSessStatus === 'booked' &&
                  !session.feeSplitFinalized &&
                  (() => {
                    const bookedNow = countCourts(editSessCourts) ?? 1;
                    const options = [0, 2, 3, 4, 5, 6].filter(
                      (n) => n === 0 || n > bookedNow
                    );
                    return (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                            Court Extension
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {editSessExtendableToCourts > bookedNow
                              ? `Booked ${bookedNow}, free to extend up to ${editSessExtendableToCourts}`
                              : 'Fixed court count'}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {options.map((target) => {
                            const isSelected =
                              target === 0
                                ? editSessExtendableToCourts <= bookedNow
                                : editSessExtendableToCourts === target;
                            return (
                              <button
                                key={target}
                                type="button"
                                onClick={() => {
                                  setEditSessExtendableToCourts(target);
                                  if (target > bookedNow) {
                                    const suggested = suggestExpandedMaxPlayers(
                                      bookedNow,
                                      target,
                                      editSessMaxPlayers
                                    );
                                    if (suggested > editSessMaxPlayers) {
                                      setEditSessMaxPlayers(suggested);
                                    }
                                  }
                                }}
                                className={`h-9 sm:h-7 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-emerald-600 text-white shadow-2xs'
                                    : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {target === 0
                                  ? 'Fixed'
                                  : `Up to ${target} courts`}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Collect Payment
                  </label>
                  <SegmentedControl
                    size="sm"
                    fullWidth
                    value={editSessPaymentTiming}
                    onChange={setEditSessPaymentTiming}
                    options={PAYMENT_TIMING_OPTIONS}
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {describePaymentTiming(editSessPaymentTiming)}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                    Booking Status
                  </label>
                  <div
                    aria-disabled={session.feeSplitFinalized}
                    className={
                      session.feeSplitFinalized
                        ? 'pointer-events-none opacity-60'
                        : undefined
                    }
                  >
                    <SegmentedControl
                      size="sm"
                      fullWidth
                      value={editSessStatus}
                      onChange={setEditSessStatus}
                      options={[
                        {
                          value: 'pending',
                          label: (
                            <>
                              <span className="sm:hidden">Proposed</span>
                              <span className="hidden sm:inline">Proposed (Unbooked)</span>
                            </>
                          ),
                        },
                        {
                          value: 'booked',
                          label: (
                            <>
                              <span className="sm:hidden">Booked</span>
                              <span className="hidden sm:inline">Confirmed (Booked)</span>
                            </>
                          ),
                        },
                        // A session only becomes completed by finalizing its split; offering it
                        // earlier would silently save "in play" instead.
                        ...(session.feeSplitFinalized || session.bookingStatus === 'completed'
                          ? [{ value: 'completed' as const, label: 'Completed' }]
                          : []),
                      ]}
                    />
                  </div>
                  {session.feeSplitFinalized && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Fees are finalized, so the court fee and status are locked. Use
                      Reopen Split or Recalculate to change them.
                    </p>
                  )}
                </div>
              </div>

              <div className="shrink-0 px-4 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:pb-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
                <div>
                  {canDeleteCurrentSession && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowEditSessionModal(false);
                        setDeleteSessionError(null);
                        setConfirmDeleteSessionOpen(true);
                      }}
                      className="h-11 sm:h-9 px-3 rounded-xl text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/60 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Session</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setShowEditSessionModal(false)}
                    className="hidden sm:inline-flex items-center h-10 sm:h-9 px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingSessionEdit}
                    className="h-11 sm:h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 dark:disabled:bg-slate-700 dark:disabled:text-slate-500 text-white text-xs font-semibold cursor-pointer shadow-xs"
                  >
                    {isSavingSessionEdit ? 'Saving...' : 'Save Session'}
                  </button>
                </div>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirmation Modal: Reopen Finalized Session Split */}
      {onReopenSessionSplit && (
        <ConfirmModal
          open={confirmReopenSplitOpen}
          title="Reopen Finalized Session Split?"
          description={
            <div className="space-y-1.5">
              <p>
                Unlock the finalized ledger for{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {session.title}
                </strong>{' '}
                ({getSessionDateDisplay(session.sessionDate).compactLabel}) so you can adjust attendance or court/shuttle costs?
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                Any free session passes or prepaid club credits that were consumed when finalizing this session will be automatically restored to members&apos; wallets until you finalize again.
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                Players who already paid (or reported paying) keep that payment; if
                their share changes when you finalize again, you will see an extra
                amount to collect or refund.
              </p>
              {finalizeError && (
                <p role="alert" className="text-rose-700 dark:text-rose-400 font-semibold">
                  {finalizeError}
                </p>
              )}
            </div>
          }
          confirmLabel="Reopen Split"
          variant="warning"
          onCancel={() => {
            setConfirmReopenSplitOpen(false);
            setFinalizeError(null);
          }}
          onConfirm={async () => {
            setFinalizeError(null);
            const result = await onReopenSessionSplit(session.id);
            if (result.ok) {
              setConfirmReopenSplitOpen(false);
            } else {
              setFinalizeError(result.reason);
            }
          }}
        />
      )}

      {/* Confirmation Modal: Delete Session */}
      {canDeleteCurrentSession && onDeleteSession && (
        <ConfirmModal
          open={confirmDeleteSessionOpen}
          title={
            isPastOrCompleted || isSessionTimePast
              ? 'Remove Session from History?'
              : 'Delete Session?'
          }
          description={
            <div className="space-y-1.5">
              <p>
                Are you sure you want to permanently{' '}
                {isPastOrCompleted || isSessionTimePast ? 'remove' : 'delete'}{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {session.title}
                </strong>{' '}
                ({getSessionDateDisplay(session.sessionDate).compactLabel})?
              </p>
              <p className="text-slate-600 dark:text-slate-400">
                All RSVPs and recorded matches for this session will be deleted, and any player ratings or wallet passes affected by this session will be rolled back automatically.
              </p>
              {deleteSessionError && (
                <p
                  role="alert"
                  className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 px-2.5 py-1.5 font-medium text-rose-700 dark:text-rose-300"
                >
                  {deleteSessionError}
                </p>
              )}
            </div>
          }
          confirmLabel={
            isPastOrCompleted || isSessionTimePast
              ? 'Remove Session'
              : 'Delete Session'
          }
          variant="danger"
          onCancel={() => {
            setConfirmDeleteSessionOpen(false);
            setDeleteSessionError(null);
          }}
          onConfirm={async () => {
            setDeleteSessionError(null);
            const result = await onDeleteSession(session.id);
            if (result && !result.ok) {
              setDeleteSessionError(result.reason);
              return;
            }
            setConfirmDeleteSessionOpen(false);
          }}
        />
      )}

      {/* Confirmation Modal: Delete Recorded Match */}
      {onDeleteMatch && (
        <ConfirmModal
          open={Boolean(pendingDeleteMatch)}
          title="Delete Recorded Match?"
          description={
            pendingDeleteMatch ? (
              <div className="space-y-1.5">
                <p>
                  Are you sure you want to permanently delete this match result?
                </p>
                <p className="font-semibold text-slate-900 dark:text-white">
                  {pendingDeleteMatch.matchFormat === 'doubles'
                    ? `${pendingDeleteMatch.teamAPlayer1Name} & ${pendingDeleteMatch.teamAPlayer2Name} vs ${pendingDeleteMatch.teamBPlayer1Name} & ${pendingDeleteMatch.teamBPlayer2Name}`
                    : `${pendingDeleteMatch.teamAPlayer1Name} vs ${pendingDeleteMatch.teamBPlayer1Name}`}{' '}
                  ({pendingDeleteMatch.scoreTeamA}–{pendingDeleteMatch.scoreTeamB})
                </p>
                <p className="text-slate-600 dark:text-slate-400">
                  This match will be taken out of each player's win/loss record,
                  points and rating.
                </p>
                {deleteMatchError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/60 px-2.5 py-1.5 font-medium text-rose-700 dark:text-rose-300"
                  >
                    {deleteMatchError}
                  </p>
                )}
              </div>
            ) : null
          }
          confirmLabel="Delete Match"
          variant="danger"
          onCancel={() => {
            setPendingDeleteMatch(null);
            setDeleteMatchError(null);
          }}
          onConfirm={async () => {
            if (!pendingDeleteMatch) return;
            const target = pendingDeleteMatch;
            setDeleteMatchError(null);
            try {
              await onDeleteMatch(target.id);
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

      {/* Direct Addition Modal: Add Club Member to Session */}
      {showAddPlayerModal && canManageClub && !isCompleted && (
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
    </div>
  );
};

export const TapRsvpPortal: React.FC<TapRsvpPortalProps> = (props) => {
  const {
    sessions,
    selectedSessionId,
    activeClub,
    clubDataReady = true,
    onBackToSessions,
  } = props;

  const session =
    sessions.find((s) => s.id === selectedSessionId) || sessions[0] || null;

  if (!session) {
    if (!clubDataReady) {
      return (
        <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Loading session details…
          </p>
        </div>
      );
    }
    return (
      <div className="p-10 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          No session scheduled for {activeClub.name}.
        </p>
        {onBackToSessions && (
          <button
            type="button"
            onClick={onBackToSessions}
            className="h-9 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Sessions</span>
          </button>
        )}
      </div>
    );
  }

  return <TapRsvpSessionContent {...props} session={session} />;
};
