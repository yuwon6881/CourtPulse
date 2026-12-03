import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Clock,
  Copy,
  CreditCard,
  Eye,
  Gift,
  Globe,
  Lock,
  LogOut,
  Plus,
  Search,
  Settings,
  Sliders,
  Trash2,
  UserMinus,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import { BadmintonMatchIcon } from './ui/BadmintonIcons';
import { AnimatePresence, motion } from 'motion/react';
import {
  Club,
  ClubJoinRequest,
  ClubPaymentDetails,
  ClubVisibility,
  OutstandingDebtItem,
  PermissionTier,
  Player,
  PlayerBenefitWallet,
  Session,
} from '../types';
import {
  buildShareableClubAndSessionUrl,
  CLUB_CURRENCY_OPTIONS,
  formatClubCurrency,
  getClubCurrencyCode,
  formatClubPaymentInfo,
  validateClubPaymentDetails,
  getPlayerClubWallet,
  hasPlayerJoinedClub,
  parseClubPaymentDetails,
} from '../utils/badmintonLogic';
import {
  copyTextReliable,
  createOrReuseShortInviteUrl,
  getCachedShortInviteUrl,
} from '../utils/shortInvite';
import {
  COMMON_CLUB_TIMEZONES,
  DEFAULT_CLUB_TIMEZONE,
  resolveClubTimeZone,
} from '../utils/clubTime';
import {
  ConfirmModal,
  FormAlertBanner,
  SegmentedControl,
  StyledInput,
  StyledSelect,
} from './ui/FormControls';
import { backdropClose } from '../utils/backdropClose';
import { isClubMatchHistoryAndStandingsEnabled } from '../utils/sessionFlowHelpers';

type ClubConfigTab = 'policy' | 'payment' | 'invites';

const ClubVisibilityBadge: React.FC<{ club: Pick<Club, 'visibility'> }> = ({
  club,
}) =>
  club.visibility === 'private' ? (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 shrink-0"
      title="Private club: joining requires club owner approval"
    >
      <Lock className="w-3 h-3" />
      Private
    </span>
  ) : (
    <span
      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0"
      title="Public club: anyone can join instantly"
    >
      <Globe className="w-3 h-3" />
      Public
    </span>
  );

const VISIBILITY_OPTIONS: { value: ClubVisibility; label: React.ReactNode }[] = [
  {
    value: 'public',
    label: <><span className="sm:hidden">Public</span><span className="hidden sm:inline">Public · Anyone can join</span></>,
  },
  {
    value: 'private',
    label: <><span className="sm:hidden">Private</span><span className="hidden sm:inline">Private · Owner approves</span></>,
  },
];

interface AdminClubAndPolicySettingsProps {
  clubs: Club[];
  userJoinedClubs: Club[];
  unjoinedClubs: Club[];
  activeClub: Club;
  players: Player[];
  sessions: Session[];
  activePlayer: Player;
  activePlayerDebts?: OutstandingDebtItem[];
  walletsMap?: Record<string, PlayerBenefitWallet>;
  permissionTier: PermissionTier;
  canManageActiveClub: boolean;
  onSelectClub: (clubId: string) => void;
  onJoinClub: (clubId: string) => Promise<void>;
  onLeaveClub?: (clubId: string) => Promise<void>;
  onRemoveMemberFromClub?: (
    playerId: string,
    clubId: string
  ) => Promise<void>;
  onAdminAddMemberToClub: (
    name: string,
    targetClubId?: string
  ) => Promise<void>;
  onAssignClubOwner: (clubId: string, ownerPlayerId: string) => Promise<void>;
  onDeleteClub: (clubId: string) => Promise<void>;
  clubJoinRequests: ClubJoinRequest[];
  onCancelJoinRequest: (clubId: string) => void;
  onApproveJoinRequest: (requestId: string) => Promise<void>;
  onRejectJoinRequest: (requestId: string) => void;
  onUpdateClubVisibility: (clubId: string, visibility: ClubVisibility) => void;
  onCreateNewClub: (clubData: {
    name: string;
    description: string;
    paymentInfo: string;
    paymentDetails?: ClubPaymentDetails;
    freeCancelHours: number;
    lockCancelHours: number;
    lateCancelFeePercent: number;
    noShowFeePercent: number;
    defaultMatchTargetPoints?: number;
    enableMatchHistoryAndStandings?: boolean;
    visibility?: ClubVisibility;
    ownerPlayerId?: string;
    timezone?: string;
    currency?: string;
  }) => Promise<Club | null>;
  onUpdateClubSettings?: (
    clubId: string,
    updates: {
      name: string;
      description: string;
      paymentInfo: string;
      paymentDetails?: ClubPaymentDetails;
      freeCancelHours: number;
      lockCancelHours: number;
      lateCancelFeePercent: number;
      noShowFeePercent: number;
      excludeOwnerFromBilling?: boolean;
      enableMatchHistoryAndStandings?: boolean;
      defaultMatchTargetPoints?: number;
      timezone?: string;
      currency?: string;
    }
  ) => Promise<boolean | void>;
  onTriggerClubJoinPromptPreview?: (clubId: string) => void;
  onOpenUsersDirectory?: () => void;
  onUpdatePlayerWallet?: (
    playerId: string,
    updates: Partial<PlayerBenefitWallet>,
    clubId?: string
  ) => Promise<void>;
}

export const AdminClubAndPolicySettings: React.FC<
  AdminClubAndPolicySettingsProps
> = ({
  clubs,
  userJoinedClubs,
  unjoinedClubs,
  activeClub,
  players,
  sessions,
  activePlayer,
  activePlayerDebts = [],
  walletsMap,
  permissionTier,
  canManageActiveClub,
  onSelectClub,
  onJoinClub,
  onLeaveClub,
  onRemoveMemberFromClub,
  onAdminAddMemberToClub,
  onAssignClubOwner,
  onDeleteClub,
  clubJoinRequests,
  onCancelJoinRequest,
  onApproveJoinRequest,
  onRejectJoinRequest,
  onUpdateClubVisibility,
  onCreateNewClub,
  onUpdateClubSettings,
  onTriggerClubJoinPromptPreview,
  onOpenUsersDirectory,
  onUpdatePlayerWallet,
}) => {
  const [showCreateClubModal, setShowCreateClubModal] = useState(false);
  const [showClubSettingsModal, setShowClubSettingsModal] = useState(false);
  const [clubConfigTab, setClubConfigTab] = useState<ClubConfigTab>('policy');
  const [rosterModalClubId, setRosterModalClubId] = useState<string | null>(
    null
  );
  const [copiedInviteClubId, setCopiedInviteClubId] = useState<string | null>(
    null
  );

  // Member Roster Modal state
  const [memberSearch, setMemberSearch] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [confirmDeleteClubId, setConfirmDeleteClubId] = useState<string | null>(
    null
  );
  const [pendingOwnerAssignment, setPendingOwnerAssignment] = useState<{
    clubId: string;
    clubName: string;
    newOwnerId: string;
    newOwnerName: string;
  } | null>(null);
  const [pendingLeaveClub, setPendingLeaveClub] = useState<Club | null>(null);
  const [pendingRemoveMember, setPendingRemoveMember] = useState<{
    player: Player;
    club: Club;
  } | null>(null);
  const [membershipActionError, setMembershipActionError] = useState<
    string | null
  >(null);

  // Member Wallet Modal state
  const [walletModalPlayer, setWalletModalPlayer] = useState<Player | null>(
    null
  );
  const [walletCreditInput, setWalletCreditInput] = useState<number>(0);
  const [walletPassesInput, setWalletPassesInput] = useState<number>(0);
  const [walletWaiveInput, setWalletWaiveInput] = useState<boolean>(false);

  // Club Settings Modal state (for Club Owners & Site Admins only)
  const initialPayDetails =
    activeClub.paymentDetails ||
    parseClubPaymentDetails(
      activeClub.paymentInfo,
      activeClub.clubOwnerName || 'Club owner'
    );

  const [clubName, setClubName] = useState(activeClub.name);
  const [clubDesc, setClubDesc] = useState(activeClub.description);
  const [freeCancelHours, setFreeCancelHours] = useState(
    activeClub.freeCancelHours
  );
  const [lockCancelHours, setLockCancelHours] = useState(
    activeClub.lockCancelHours
  );
  const [lateCancelPct, setLateCancelPct] = useState(
    activeClub.lateCancelFeePercent
  );
  const [noShowPct, setNoShowPct] = useState(activeClub.noShowFeePercent);
  const [excludeOwnerFromBilling, setExcludeOwnerFromBilling] = useState(
    Boolean(activeClub.excludeOwnerFromBilling)
  );
  const [enableMatchHistoryAndStandings, setEnableMatchHistoryAndStandings] =
    useState(isClubMatchHistoryAndStandingsEnabled(activeClub));
  const [defaultMatchTargetPoints, setDefaultMatchTargetPoints] = useState<number>(
    activeClub.defaultMatchTargetPoints ?? 21
  );
  const [clubVisibility, setClubVisibility] = useState<ClubVisibility>(
    activeClub.visibility || 'public'
  );
  const [clubTimezone, setClubTimezone] = useState<string>(
    resolveClubTimeZone(activeClub.timezone)
  );
  const [clubCurrency, setClubCurrency] = useState<string>(
    getClubCurrencyCode(activeClub)
  );
  const [recipientName, setRecipientName] = useState(
    initialPayDetails.recipientName
  );
  const [phoneNumber, setPhoneNumber] = useState(initialPayDetails.phoneNumber);
  const [bankName, setBankName] = useState(initialPayDetails.bankName);
  const [bankAccountNumber, setBankAccountNumber] = useState(
    initialPayDetails.bankAccountNumber
  );
  const [paymentNotes, setPaymentNotes] = useState(
    initialPayDetails.paymentNotes
  );
  const [clubSettingsSavedToast, setClubSettingsSavedToast] = useState(false);
  const [clubSettingsErrors, setClubSettingsErrors] = useState<{
    clubName?: string;
    freeCancelHours?: string;
    lockCancelHours?: string;
    lateCancelPct?: string;
    noShowPct?: string;
    defaultMatchTargetPoints?: string;
    payment?: string;
  }>({});

  useEffect(() => {
    const details =
      activeClub.paymentDetails ||
      parseClubPaymentDetails(
        activeClub.paymentInfo,
        activeClub.clubOwnerName || 'Club owner'
      );
    setClubName(activeClub.name);
    setClubDesc(activeClub.description);
    setFreeCancelHours(activeClub.freeCancelHours);
    setLockCancelHours(activeClub.lockCancelHours);
    setLateCancelPct(activeClub.lateCancelFeePercent);
    setNoShowPct(activeClub.noShowFeePercent);
    setExcludeOwnerFromBilling(Boolean(activeClub.excludeOwnerFromBilling));
    setEnableMatchHistoryAndStandings(
      isClubMatchHistoryAndStandingsEnabled(activeClub)
    );
    setDefaultMatchTargetPoints(activeClub.defaultMatchTargetPoints ?? 21);
    setClubVisibility(activeClub.visibility || 'public');
    setClubTimezone(resolveClubTimeZone(activeClub.timezone));
    setClubCurrency(getClubCurrencyCode(activeClub));
    setRecipientName(details.recipientName);
    setPhoneNumber(details.phoneNumber);
    setBankName(details.bankName);
    setBankAccountNumber(details.bankAccountNumber);
    setPaymentNotes(details.paymentNotes);
    setClubSettingsErrors({});
  }, [activeClub.id]);

  // Create New Club Modal state
  const [newClubName, setNewClubName] = useState('');
  const [newClubNameError, setNewClubNameError] = useState<string | undefined>(
    undefined
  );
  const [newClubPayError, setNewClubPayError] = useState<string | undefined>(
    undefined
  );
  const [newClubDesc, setNewClubDesc] = useState(
    'Weekly badminton courts & automated shuttle splits.'
  );
  const [newClubRecipient, setNewClubRecipient] = useState(
    activePlayer.name || 'Club Organizer'
  );
  const [newClubPhone, setNewClubPhone] = useState('');
  const [newClubBankName, setNewClubBankName] = useState('');
  const [newClubBankAcct, setNewClubBankAcct] = useState('');
  const [newClubPayNote, setNewClubPayNote] = useState(
    'Include your name & session date in transfer reference'
  );
  const [newClubOwnerId, setNewClubOwnerId] = useState(activePlayer.id);
  const [newClubOwnerError, setNewClubOwnerError] = useState<
    string | undefined
  >(undefined);
  const [newClubTimezone, setNewClubTimezone] = useState<string>(
    DEFAULT_CLUB_TIMEZONE
  );
  const [newClubCurrency, setNewClubCurrency] = useState<string>('USD');
  const [newFreeHours, setNewFreeHours] = useState(24);
  const [newLockHours, setNewLockHours] = useState(4);
  const [newLatePct, setNewLatePct] = useState(50);
  const [newNoShowPct, setNewNoShowPct] = useState(100);
  const [newClubVisibility, setNewClubVisibility] =
    useState<ClubVisibility>('public');
  const [walletErrors, setWalletErrors] = useState<{
    credit?: string;
    passes?: string;
  }>({});

  // Platform Clubs Directory Search
  const [clubDirectorySearch, setClubDirectorySearch] = useState('');

  const isSiteAdmin = permissionTier === 'admin';
  const isClubOwnerTier = permissionTier === 'club_owner';

  const ownedClubsByCurrentPlayer = useMemo(
    () => clubs.filter((c) => c.clubOwnerPlayerId === activePlayer.id),
    [clubs, activePlayer.id]
  );

  const myPendingRequestClubIds = useMemo(
    () =>
      new Set(
        clubJoinRequests
          .filter((r) => r.playerId === activePlayer.id)
          .map((r) => r.clubId)
      ),
    [clubJoinRequests, activePlayer.id]
  );

  // Pending requests of mine for clubs I cannot read (private clubs I am not in): shown without any
  // club details so the request can still be cancelled.
  const hiddenPendingRequests = useMemo(
    () =>
      clubJoinRequests.filter(
        (r) =>
          r.playerId === activePlayer.id && !clubs.some((c) => c.id === r.clubId)
      ),
    [clubJoinRequests, clubs, activePlayer.id]
  );

  // Join requests waiting on the current Club Owner / Site Admin, for private clubs they manage
  const manageableJoinRequests = useMemo(
    () =>
      clubJoinRequests
        .filter((r) => {
          const club = clubs.find((c) => c.id === r.clubId);
          return Boolean(
            club &&
              (isSiteAdmin ||
                (isClubOwnerTier && club.clubOwnerPlayerId === activePlayer.id))
          );
        })
        .sort((a, b) => a.requestedAt.localeCompare(b.requestedAt)),
    [clubJoinRequests, clubs, isSiteAdmin, isClubOwnerTier, activePlayer.id]
  );

  const canCreateAnotherClub =
    isSiteAdmin;

  const filteredPlatformClubs = useMemo(() => {
    const q = clubDirectorySearch.trim().toLowerCase();
    if (!q) return clubs;
    return clubs.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        (c.clubOwnerName || '').toLowerCase().includes(q)
    );
  }, [clubs, clubDirectorySearch]);

  const rosterModalClub = useMemo(
    () =>
      rosterModalClubId
        ? clubs.find((c) => c.id === rosterModalClubId) || null
        : null,
    [clubs, rosterModalClubId]
  );

  const canManageRosterModalClub = useMemo(() => {
    if (!rosterModalClub) return false;
    if (isSiteAdmin) return true;
    if (isClubOwnerTier) {
      return rosterModalClub.clubOwnerPlayerId === activePlayer.id;
    }
    return false;
  }, [rosterModalClub, isSiteAdmin, isClubOwnerTier, activePlayer.id]);

  // Member balances and wallets are strictly the Club Owner's business (not Site Admin's unless Admin owns this club)
  const isOwnerOfRosterModalClub = useMemo(() => {
    if (!rosterModalClub || permissionTier === 'user') return false;
    return rosterModalClub.clubOwnerPlayerId === activePlayer.id;
  }, [rosterModalClub, permissionTier, activePlayer.id]);

  const rosterClubMembers = useMemo(() => {
    if (!rosterModalClub) return [];
    const list = players.filter((p) =>
      hasPlayerJoinedClub(p, rosterModalClub.id)
    );
    const q = memberSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.playerTag.toLowerCase().includes(q)
    );
  }, [players, rosterModalClub, memberSearch]);

  const [activeClubShortInviteUrl, setActiveClubShortInviteUrl] = useState<
    string | null
  >(() => (activeClub ? getCachedShortInviteUrl(activeClub.id) : null));

  useEffect(() => {
    if (!activeClub) {
      setActiveClubShortInviteUrl(null);
      return;
    }
    setActiveClubShortInviteUrl(getCachedShortInviteUrl(activeClub.id));
    if (clubConfigTab !== 'invites') return;
    let cancelled = false;
    createOrReuseShortInviteUrl({ clubId: activeClub.id }).then((resolved) => {
      if (!cancelled) setActiveClubShortInviteUrl(resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [activeClub?.id, clubConfigTab]);

  const handleCopyInviteLinkForClub = async (clubId: string) => {
    const cached = getCachedShortInviteUrl(clubId);
    const urlOrPromise = cached
      ? cached
      : createOrReuseShortInviteUrl({ clubId }).then((resolved) => {
          if (activeClub && activeClub.id === clubId) {
            setActiveClubShortInviteUrl(resolved);
          }
          return resolved;
        });
    const ok = await copyTextReliable(urlOrPromise);
    if (ok) {
      setCopiedInviteClubId(clubId);
      setTimeout(() => setCopiedInviteClubId(null), 2500);
    }
  };

  const handleSaveClubSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageActiveClub || !onUpdateClubSettings) return;
    const nextErrors: typeof clubSettingsErrors = {};
    if (!clubName.trim()) {
      nextErrors.clubName = 'Please enter a club name.';
    }
    if (
      Number.isNaN(Number(freeCancelHours)) ||
      Number(freeCancelHours) < 0 ||
      Number(freeCancelHours) > 168
    ) {
      nextErrors.freeCancelHours = '0–168 hrs.';
    }
    if (
      Number.isNaN(Number(lockCancelHours)) ||
      Number(lockCancelHours) < 0 ||
      Number(lockCancelHours) > 72
    ) {
      nextErrors.lockCancelHours = '0–72 hrs.';
    }
    if (
      Number.isNaN(Number(lateCancelPct)) ||
      Number(lateCancelPct) < 0 ||
      Number(lateCancelPct) > 100
    ) {
      nextErrors.lateCancelPct = '0–100%.';
    }
    if (
      Number.isNaN(Number(noShowPct)) ||
      Number(noShowPct) < 0 ||
      Number(noShowPct) > 100
    ) {
      nextErrors.noShowPct = '0–100%.';
    }
    if (
      Number.isNaN(Number(defaultMatchTargetPoints)) ||
      Number(defaultMatchTargetPoints) < 1 ||
      Number(defaultMatchTargetPoints) > 100
    ) {
      nextErrors.defaultMatchTargetPoints = '1–100 pts.';
    }
    const details: ClubPaymentDetails = {
      recipientName: recipientName.trim(),
      phoneNumber: phoneNumber.trim(),
      bankName: bankName.trim(),
      bankAccountNumber: bankAccountNumber.trim(),
      paymentNotes:
        paymentNotes.trim() || 'Include your name & session date in reference',
    };
    const paymentError = validateClubPaymentDetails(details);
    if (paymentError) nextErrors.payment = paymentError;
    if (Object.keys(nextErrors).length > 0) {
      setClubSettingsErrors(nextErrors);
      setClubConfigTab(paymentError && !nextErrors.clubName && !nextErrors.freeCancelHours && !nextErrors.lateCancelPct && !nextErrors.noShowPct && !nextErrors.defaultMatchTargetPoints ? 'payment' : 'policy');
      return;
    }
    setClubSettingsErrors({});

    const saved = await onUpdateClubSettings(activeClub.id, {
      name: clubName.trim() || activeClub.name,
      description: clubDesc.trim() || activeClub.description,
      paymentInfo: formatClubPaymentInfo(details),
      paymentDetails: details,
      freeCancelHours: Number(freeCancelHours) || 0,
      lockCancelHours: Number(lockCancelHours) || 0,
      lateCancelFeePercent: Number(lateCancelPct) || 0,
      noShowFeePercent: Number(noShowPct) || 0,
      excludeOwnerFromBilling,
      enableMatchHistoryAndStandings,
      defaultMatchTargetPoints: Math.max(
        1,
        Math.min(100, Math.round(Number(defaultMatchTargetPoints) || 21))
      ),
      timezone: clubTimezone,
      currency: clubCurrency,
    });
    // A rejected save keeps the dialog open (the failure is already shown to the user).
    if (saved === false) return;
    if (clubVisibility !== (activeClub.visibility || 'public')) {
      onUpdateClubVisibility(activeClub.id, clubVisibility);
    }
    setShowClubSettingsModal(false);
    setClubSettingsSavedToast(true);
    setTimeout(() => setClubSettingsSavedToast(false), 2500);
  };

  const handleAddMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim() || !rosterModalClub || !canManageRosterModalClub)
      return;
    await onAdminAddMemberToClub(newMemberName.trim(), rosterModalClub.id);
    setNewMemberName('');
  };

  const openWalletModal = (player: Player, clubId: string) => {
    const clubWallet = getPlayerClubWallet(player, clubId, walletsMap);
    setWalletModalPlayer(player);
    setWalletCreditInput(Number(clubWallet.creditBalance.toFixed(2)));
    setWalletPassesInput(Math.floor(clubWallet.freeSessionPasses));
    setWalletWaiveInput(Boolean(clubWallet.waiveAllFees));
    setWalletErrors({});
  };

  const handleSaveWalletModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletModalPlayer || !onUpdatePlayerWallet) return;
    const nextWalletErrs: typeof walletErrors = {};
    if (Number.isNaN(Number(walletCreditInput)) || Number(walletCreditInput) < 0) {
      nextWalletErrs.credit = 'Credit balance cannot be negative.';
    }
    if (Number.isNaN(Number(walletPassesInput)) || Number(walletPassesInput) < 0) {
      nextWalletErrs.passes = 'Passes must be 0 or more.';
    }
    if (Object.keys(nextWalletErrs).length > 0) {
      setWalletErrors(nextWalletErrs);
      return;
    }
    setWalletErrors({});
    const targetClubId = rosterModalClub?.id || activeClub.id;
    await onUpdatePlayerWallet(
      walletModalPlayer.id,
      {
        creditBalance: Math.max(0, Number(walletCreditInput || 0)),
        freeSessionPasses: Math.max(
          0,
          Math.floor(Number(walletPassesInput || 0))
        ),
        waiveAllFees: Boolean(walletWaiveInput),
      },
      targetClubId
    );
    setWalletModalPlayer(null);
  };

  const handleCreateClubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateAnotherClub) return;
    if (!newClubName.trim()) {
      setNewClubNameError('Please enter a name for your new club.');
      return;
    }
    setNewClubNameError(undefined);

    const details: ClubPaymentDetails = {
      recipientName: newClubRecipient.trim(),
      phoneNumber: newClubPhone.trim(),
      bankName: newClubBankName.trim(),
      bankAccountNumber: newClubBankAcct.trim(),
      paymentNotes:
        newClubPayNote.trim() ||
        'Include your name & session date in transfer reference',
    };
    // Payment details belong to the club owner: optional here, but never half-filled.
    const hasAnyPayment = Boolean(
      details.recipientName || details.phoneNumber || details.bankName || details.bankAccountNumber
    );
    const newPayError = hasAnyPayment ? validateClubPaymentDetails(details) : undefined;
    if (newPayError) {
      setNewClubPayError(newPayError);
      return;
    }
    setNewClubPayError(undefined);

    // One club per owner: say so instead of silently doing nothing.
    const chosenOwnerId = isSiteAdmin ? newClubOwnerId : activePlayer.id;
    const ownedAlready = clubs.find((c) => c.clubOwnerPlayerId === chosenOwnerId);
    if (ownedAlready) {
      const ownerName =
        players.find((p) => p.id === chosenOwnerId)?.name || 'This player';
      setNewClubOwnerError(
        `${ownerName} already owns ${ownedAlready.name}. A player can own only one club, so pick a different owner.`
      );
      return;
    }
    setNewClubOwnerError(undefined);

    const created = await onCreateNewClub({
      name: newClubName.trim(),
      description: newClubDesc.trim(),
      paymentInfo: hasAnyPayment ? formatClubPaymentInfo(details) : 'Payment details not set',
      ...(hasAnyPayment ? { paymentDetails: details } : {}),
      freeCancelHours: Number(newFreeHours) || 24,
      lockCancelHours: Number(newLockHours) || 4,
      lateCancelFeePercent: Number(newLatePct) || 50,
      noShowFeePercent: Number(newNoShowPct) || 100,
      visibility: newClubVisibility,
      ownerPlayerId: isSiteAdmin ? newClubOwnerId : activePlayer.id,
      timezone: newClubTimezone,
      currency: newClubCurrency,
    });

    if (created) {
      setNewClubName('');
      setNewClubVisibility('public');
      setShowCreateClubModal(false);
      onSelectClub(created.id);
    } else {
      setNewClubOwnerError(
        'The club could not be created. Check that the chosen owner does not already own a club and try again.'
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header — Clean Club Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight font-display">
              <span className="sm:hidden">{isClubOwnerTier ? 'My Club' : 'Clubs'}</span>
              <span className="hidden sm:inline">{isClubOwnerTier ? 'My Club & Policy' : 'Clubs & Memberships'}</span>
            </h1>
            {!isClubOwnerTier && (
              <span className="hidden sm:inline text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                · {userJoinedClubs.length} Joined
              </span>
            )}
          </div>
          <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            <span className="font-semibold text-slate-900 dark:text-slate-100">
              {activeClub.name}
            </span>{' '}
            · {activeClub.visibility === 'private' ? 'Private' : 'Public'} ·{' '}
            {isClubMatchHistoryAndStandingsEnabled(activeClub)
              ? `${activeClub.defaultMatchTargetPoints ?? 21} pts`
              : 'Match History & Standings Off'}
          </p>
        </div>

        {/* Admin / Club Owner Only Actions (Hidden when viewing a club not owned by the user) */}
        <div className="flex flex-wrap items-center max-sm:justify-end gap-2 w-full sm:w-auto shrink-0">
          {canManageActiveClub && onUpdateClubSettings && (
            <button
              type="button"
              onClick={() => {
                setEnableMatchHistoryAndStandings(
                  isClubMatchHistoryAndStandingsEnabled(activeClub)
                );
                setClubConfigTab('policy');
                setShowClubSettingsModal(true);
              }}
              aria-label="Club settings"
              className="h-11 sm:h-10 px-4 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer shadow-2xs"
            >
              <Settings className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              <span><span className="sm:hidden">Settings</span><span className="hidden sm:inline">Club Settings</span></span>
            </button>
          )}

          {canCreateAnotherClub && (
            <button
              type="button"
              onClick={() => setShowCreateClubModal(true)}
              className="h-11 sm:h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Create Club</span>
            </button>
          )}
        </div>
      </div>

      {/* SECTION 0: PENDING JOIN REQUESTS (Club Owner / Site Admin) */}
      {manageableJoinRequests.length > 0 && (
        <div className="bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-900 dark:text-amber-300 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              Join Requests ({manageableJoinRequests.length})
            </h2>
            <span className="text-xs text-amber-900/80 dark:text-amber-200/80 font-medium">
              Players waiting to join your private club
            </span>
          </div>
          <div className="divide-y divide-amber-100 dark:divide-amber-900/50 bg-white dark:bg-slate-900 border border-amber-200/80 dark:border-amber-800/70 rounded-xl">
            {manageableJoinRequests.map((r) => {
              const club = clubs.find((c) => c.id === r.clubId);
              return (
                <div
                  key={r.id}
                  className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {r.playerName}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {r.playerTag}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                      {isSiteAdmin && club ? `${club.name} · ` : ''}Requested{' '}
                      {new Date(r.requestedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => onRejectJoinRequest(r.id)}
                      className="flex-1 sm:flex-initial h-9 sm:h-8 px-3 rounded-xl bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-slate-300 dark:border-slate-700 text-rose-700 dark:text-rose-400 text-xs font-semibold inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      onClick={() => void onApproveJoinRequest(r.id)}
                      className="flex-1 sm:flex-initial h-9 sm:h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer shadow-2xs"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 1: MY CLUBS */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            {isClubOwnerTier
              ? 'Managed Club'
              : `My Clubs (${userJoinedClubs.length})`}
          </h2>
        </div>

        {userJoinedClubs.length === 0 && (
          <div className="p-6 text-center rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300">
            {clubs.length === 0
              ? isSiteAdmin
                ? 'No clubs exist on the platform yet. Click "+ Create Club" above to create the first badminton club and assign its owner.'
                : 'No clubs have been published on the platform yet. Once an organizer creates a club, it will appear here.'
              : 'You haven’t joined any clubs yet. Pick one below — public clubs can be joined instantly, private clubs need owner approval.'}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {userJoinedClubs.map((club, idx) => {
            const clubMemberCount = players.filter((p) =>
              hasPlayerJoinedClub(p, club.id)
            ).length;
            const clubSessionCount = sessions.filter(
              (s) => s.clubId === club.id
            ).length;
            const isOwner = club.clubOwnerPlayerId === activePlayer.id;

            return (
              <motion.div
                key={club.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: idx * 0.04 }}
                onClick={() => {
                  onSelectClub(club.id);
                  setRosterModalClubId(club.id);
                }}
                className="rounded-2xl border p-4 sm:p-5 transition-colors cursor-pointer flex flex-col justify-between gap-3 bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/40 dark:hover:bg-slate-800/60 shadow-2xs"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Building2 className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400" />
                      <h3 className="text-base font-bold text-slate-900 dark:text-white break-words sm:truncate font-display">
                        {club.name}
                      </h3>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-xs">
                      {isOwner && (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Owner
                        </span>
                      )}
                      <ClubVisibilityBadge club={club} />
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                    {club.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <span>{clubMemberCount} {clubMemberCount === 1 ? 'member' : 'members'}</span>
                    <span>·</span>
                    <span>{clubSessionCount} {clubSessionCount === 1 ? 'session' : 'sessions'}</span>
                  </div>
                  <span className="hidden sm:inline text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Free cancel &gt;{club.freeCancelHours}h · Late {club.lateCancelFeePercent}%
                  </span>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* SECTION 2: DISCOVER OTHER CLUBS TO JOIN (public clubs; private ones only for members/owners/admins) */}
      {hiddenPendingRequests.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Pending requests to private clubs ({hiddenPendingRequests.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {hiddenPendingRequests.map((request) => (
              <div
                key={request.id}
                className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate font-display">
                    Private club
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Waiting for the club owner to approve your request.
                  </p>
                </div>
                <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between gap-2 sm:gap-1 w-full sm:w-auto shrink-0">
                  <span className="h-9 px-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800/80 text-amber-900 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Request Pending
                  </span>
                  <button
                    type="button"
                    onClick={() => onCancelJoinRequest(request.clubId)}
                    className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
                  >
                    Cancel request
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {unjoinedClubs.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Available Clubs to Join ({unjoinedClubs.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {unjoinedClubs.map((club) => {
              const memberCount = players.filter((p) =>
                hasPlayerJoinedClub(p, club.id)
              ).length;
              const isPrivate = club.visibility === 'private';
              const isPending =
                isPrivate && myPendingRequestClubIds.has(club.id);
              return (
                <div
                  key={club.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate font-display">
                        {club.name}
                      </p>
                      <ClubVisibilityBadge club={club} />
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 sm:truncate mt-0.5">
                      {club.description}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 font-medium mt-1">
                      Owner: {club.clubOwnerName || 'Club Owner'} · {memberCount}{' '}
                      members
                    </p>
                  </div>
                  {isPending ? (
                    <div className="flex flex-row sm:flex-col items-center sm:items-end justify-between gap-2 sm:gap-1 w-full sm:w-auto shrink-0">
                      <span className="h-9 px-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800/80 text-amber-900 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        Request Pending
                      </span>
                      <button
                        type="button"
                        onClick={() => onCancelJoinRequest(club.id)}
                        className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:underline cursor-pointer"
                      >
                        Cancel request
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onJoinClub(club.id)}
                      className={`w-full sm:w-auto h-10 sm:h-9 px-3.5 rounded-xl text-xs font-semibold shrink-0 transition-colors cursor-pointer shadow-xs inline-flex items-center justify-center gap-1.5 ${
                        isPrivate
                          ? 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {isPrivate && <Lock className="w-3.5 h-3.5" />}
                      {isPrivate ? 'Request to Join' : 'Join Club'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 3: ALL PLATFORM CLUBS DIRECTORY */}
      {isSiteAdmin && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 rounded-2xl p-5 shadow-2xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                All Platform Clubs ({filteredPlatformClubs.length})
              </h2>
            </div>
            <div className="w-full sm:w-64">
              <StyledInput
                type="text"
                icon={<Search className="w-3.5 h-3.5" />}
                value={clubDirectorySearch}
                onChange={(e) => setClubDirectorySearch(e.target.value)}
                onClear={() => setClubDirectorySearch('')}
                placeholder="Search clubs or owners..."
                aria-label="Search clubs or owners"
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl">
            {filteredPlatformClubs.map((c) => {
              const memberCount = players.filter((p) =>
                hasPlayerJoinedClub(p, c.id)
              ).length;
              const sessionCount = sessions.filter(
                (s) => s.clubId === c.id
              ).length;

              return (
                <div
                  key={c.id}
                  onClick={() => {
                    onSelectClub(c.id);
                    setRosterModalClubId(c.id);
                  }}
                  className="px-3.5 sm:px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {c.name}
                      </span>
                      <ClubVisibilityBadge club={c} />
                      {c.excludeOwnerFromBilling && (
                        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          · Owner Exempt
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate mt-0.5">
                      Owner: {c.clubOwnerName || 'Club owner'}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300">
                    <span>{memberCount} {memberCount === 1 ? 'member' : 'members'}</span>
                    <span>·</span>
                    <span>{sessionCount} {sessionCount === 1 ? 'session' : 'sessions'}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL 1: CLUB MEMBER ROSTER & DETAILS MODAL */}
      <AnimatePresence>
        {rosterModalClub && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`${rosterModalClub.name} roster`}
            {...backdropClose(() => setRosterModalClubId(null))}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16, transition: { duration: 0.12, ease: 'easeIn' } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
                <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
              </div>
              {/* Modal Header */}
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white truncate font-display">
                      {rosterModalClub.name}
                    </h3>
                    <span className="text-xs font-mono text-slate-600 dark:text-slate-400 font-medium">
                      <span className="hidden sm:inline">· </span>
                      {rosterClubMembers.length} {rosterClubMembers.length === 1 ? 'member' : 'members'}
                    </span>
                    <ClubVisibilityBadge club={rosterModalClub} />
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                    Owner: {rosterModalClub.clubOwnerName || 'Club owner'} · Free Tap-Out &gt;
                    {rosterModalClub.freeCancelHours}h · Late{' '}
                    {rosterModalClub.lateCancelFeePercent}%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRosterModalClubId(null)}
                  className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-4 flex-1">
                {/* Quick Actions Bar inside Club Modal: Invite Link + Owner Assignment */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-3">
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyInviteLinkForClub(rosterModalClub.id)
                      }
                      className="w-full sm:w-auto h-11 sm:h-9 px-3.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                    >
                      {copiedInviteClubId === rosterModalClub.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span className="text-emerald-700 dark:text-emerald-400">
                            Invite Link Copied
                          </span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                          <span><span className="sm:hidden">Copy invite</span><span className="hidden sm:inline">Copy Club Invite Link</span></span>
                        </>
                      )}
                    </button>
                  </div>

                  {isSiteAdmin && (
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                        Owner:
                      </span>
                      <div className="flex-1 sm:w-44">
                        <StyledSelect
                          aria-label="Assign Club Owner"
                          value={rosterModalClub.clubOwnerPlayerId || ''}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            if (nextId === rosterModalClub.clubOwnerPlayerId)
                              return;
                            const nextPlayer = players.find(
                              (p) => p.id === nextId
                            );
                            if (nextPlayer) {
                              setPendingOwnerAssignment({
                                clubId: rosterModalClub.id,
                                clubName: rosterModalClub.name,
                                newOwnerId: nextPlayer.id,
                                newOwnerName: nextPlayer.name,
                              });
                            }
                          }}
                        >
                          {!rosterModalClub.clubOwnerPlayerId && (
                            <option value="" disabled>
                              No owner assigned
                            </option>
                          )}
                          {players.map((p) => {
                            const ownedOther = clubs.find(
                              (other) =>
                                other.id !== rosterModalClub.id &&
                                other.clubOwnerPlayerId === p.id
                            );
                            return (
                              <option
                                key={p.id}
                                value={p.id}
                                disabled={Boolean(ownedOther)}
                              >
                                {p.name}
                                {ownedOther ? ` (Owns ${ownedOther.name})` : ''}
                              </option>
                            );
                          })}
                        </StyledSelect>
                      </div>
                    </div>
                  )}
                </div>

                {/* Search Club Roster */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex-1">
                    <StyledInput
                      type="text"
                      icon={<Search className="w-3.5 h-3.5" />}
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      onClear={() => setMemberSearch('')}
                      placeholder="Filter club members..."
                      aria-label="Filter club members"
                      className="h-9 text-xs"
                    />
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                    {rosterModalClub.visibility === 'private'
                      ? 'Private · new members need owner approval'
                      : 'Public · anyone can join via Club Invite Link'}
                  </span>
                </div>

                {membershipActionError && (
                  <FormAlertBanner
                    variant="error"
                    message={membershipActionError}
                    onDismiss={() => setMembershipActionError(null)}
                  />
                )}

                {/* Member Roster List */}
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200/80 dark:border-slate-800 rounded-xl">
                  {rosterClubMembers.map((member) => {
                    const isClubOwner =
                      member.id === rosterModalClub.clubOwnerPlayerId;
                    const memberClubWallet = getPlayerClubWallet(
                      member,
                      rosterModalClub.id,
                      walletsMap
                    );
                    const hasBenefits =
                      isOwnerOfRosterModalClub &&
                      (Boolean(memberClubWallet.waiveAllFees) ||
                        memberClubWallet.freeSessionPasses > 0 ||
                        memberClubWallet.creditBalance > 0);

                    return (
                      <div
                        key={member.id}
                        className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-slate-50/80 dark:hover:bg-slate-800/60"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {member.name}
                            </span>
                            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              {member.playerTag}
                            </span>
                            {isClubOwner && (
                              <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                · Club Owner
                              </span>
                            )}
                            {hasBenefits && (
                              <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-400">
                                ·{' '}
                                {memberClubWallet.waiveAllFees
                                  ? 'VIP Waived'
                                  : [
                                      memberClubWallet.freeSessionPasses > 0
                                        ? `${memberClubWallet.freeSessionPasses} Pass`
                                        : '',
                                      memberClubWallet.creditBalance > 0
                                        ? `${formatClubCurrency(memberClubWallet.creditBalance, rosterModalClub, 0)} Credit`
                                        : '',
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                            Rating {member.ratingScore}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
                          {isOwnerOfRosterModalClub && onUpdatePlayerWallet && (
                            <button
                              type="button"
                              onClick={() =>
                                openWalletModal(member, rosterModalClub.id)
                              }
                              className="flex-1 sm:flex-initial h-8 px-3 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors shrink-0 cursor-pointer shadow-2xs"
                            >
                              <Gift className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                              <span>Passes &amp; Credit</span>
                            </button>
                          )}

                          {canManageRosterModalClub &&
                            !isClubOwner &&
                            onRemoveMemberFromClub && (
                              <button
                                type="button"
                                onClick={() => {
                                  setMembershipActionError(null);
                                  setPendingRemoveMember({
                                    player: member,
                                    club: rosterModalClub,
                                  });
                                }}
                                className="h-8 px-2.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-slate-200 dark:border-slate-700 hover:border-rose-200 dark:hover:border-rose-800/80 text-rose-700 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                                title={`Remove ${member.name} from ${rosterModalClub.name}`}
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                                <span className="sm:inline">Remove</span>
                              </button>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  {isSiteAdmin && clubs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteClubId(rosterModalClub.id)}
                      className="h-11 sm:h-8 px-3 rounded-xl text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete Club</span>
                    </button>
                  )}

                  {onLeaveClub &&
                    hasPlayerJoinedClub(activePlayer, rosterModalClub.id) &&
                    rosterModalClub.clubOwnerPlayerId !== activePlayer.id &&
                    (() => {
                      const clubDebtAmount = activePlayerDebts
                        .filter(
                          (d) =>
                            d.rsvp.clubId === rosterModalClub.id &&
                            (d.rsvp.paidStatus === 'unpaid' ||
                              d.rsvp.paidStatus === 'pending_approval')
                        )
                        .reduce((acc, d) => acc + d.rsvp.feeShare, 0);
                      return (
                        <button
                          type="button"
                          disabled={clubDebtAmount > 0}
                          title={
                            clubDebtAmount > 0
                              ? `Settle ${formatClubCurrency(clubDebtAmount, rosterModalClub)} in unpaid fees before leaving this club`
                              : `Leave ${rosterModalClub.name}`
                          }
                          onClick={() => {
                            setMembershipActionError(null);
                            setPendingLeaveClub(rosterModalClub);
                          }}
                          className="min-h-11 sm:h-8 sm:min-h-0 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:border-rose-200 dark:hover:border-rose-800 text-rose-700 dark:text-rose-400 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>
                            {clubDebtAmount > 0
                              ? `Leave Club (${formatClubCurrency(clubDebtAmount, rosterModalClub)} due)`
                              : 'Leave Club'}
                          </span>
                        </button>
                      );
                    })()}
                </div>

                <div className="ml-auto sm:ml-0">
                  <button
                    type="button"
                    onClick={() => setRosterModalClubId(null)}
                    className="h-11 sm:h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer shadow-xs"
                  >
                    Done
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 2: CLUB SETTINGS & POLICY CONFIGURATION (STRICTLY FOR CLUB OWNERS / SITE ADMINS) */}
      <AnimatePresence>
        {showClubSettingsModal && canManageActiveClub && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Club Settings"
            {...backdropClose(() => setShowClubSettingsModal(false))}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16, transition: { duration: 0.12, ease: 'easeIn' } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-2xl w-full max-h-[90dvh] flex flex-col shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
                <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
              </div>
              {/* Modal Header */}
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate font-display">
                    Club Settings
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {activeClub.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowClubSettingsModal(false)}
                  aria-label="Close club settings"
                  className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Section Switcher Bar */}
              <div className="px-4 sm:px-5 py-3 bg-slate-50/80 dark:bg-slate-800/50 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
                <SegmentedControl
                  size="sm"
                  value={clubConfigTab}
                  onChange={setClubConfigTab}
                  options={[
                    { value: 'policy', label: 'Policy & Billing' },
                    { value: 'payment', label: <><span className="sm:hidden">Payments</span><span className="hidden sm:inline">Payment Recipient</span></> },
                    { value: 'invites', label: <><span className="sm:hidden">Invites</span><span className="hidden sm:inline">Club Invites</span></> },
                  ]}
                />

                {clubs.length > 1 && isSiteAdmin && (
                  <div className="w-full sm:w-48">
                    <StyledSelect
                      aria-label="Select club to configure"
                      value={activeClub.id}
                      onChange={(e) => onSelectClub(e.target.value)}
                    >
                      {clubs.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </StyledSelect>
                  </div>
                )}
              </div>

              {/* Modal Body + Sticky Footer */}
              <form
                noValidate
                onSubmit={handleSaveClubSettingsSubmit}
                className="flex flex-col flex-1 min-h-0"
              >
                <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain flex-1 space-y-5">
                {clubConfigTab === 'policy' && (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <StyledInput
                        label="Club Name"
                        type="text"
                        value={clubName}
                        error={clubSettingsErrors.clubName}
                        onChange={(e) => {
                          setClubName(e.target.value);
                          if (clubSettingsErrors.clubName)
                            setClubSettingsErrors((prev) => ({
                              ...prev,
                              clubName: undefined,
                            }));
                        }}
                      />
                      <StyledInput
                        label="Schedule & Venue Description"
                        type="text"
                        value={clubDesc}
                        onChange={(e) => setClubDesc(e.target.value)}
                      />
                    </div>

                    {/* Club Visibility Card */}
                    <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-4 space-y-2.5">
                      <div className="flex items-center gap-2">
                        {clubVisibility === 'private' ? (
                          <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                        ) : (
                          <Globe className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                        )}
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                          Club Visibility
                        </h4>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {clubVisibility === 'private'
                          ? <><span className="sm:hidden">Approve join requests from the Clubs page.</span><span className="hidden sm:inline">Private: players can only request to join. You approve or decline each request from the Clubs page.</span></>
                          : <><span className="sm:hidden">Anyone can join without approval.</span><span className="hidden sm:inline">Public: anyone can join instantly from the Clubs page or an invite link.</span></>}
                      </p>
                      <SegmentedControl
                        size="sm"
                        className="max-sm:w-full max-sm:[&>button]:min-h-11"
                        value={clubVisibility}
                        onChange={setClubVisibility}
                        options={VISIBILITY_OPTIONS}
                      />
                    </div>

                    {/* Owner Billing Rule Card */}
                    <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-4 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Wallet className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                              Exclude Club Owner from Session Fee Calculations
                            </h4>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            When enabled, the club owner (<span className="font-semibold text-slate-900 dark:text-white">{activeClub.clubOwnerName || 'Club Owner'}</span>) is exempt (<span className="font-mono font-semibold">{formatClubCurrency(0, activeClub)}</span>) and session costs are split among the remaining players.
                          </p>
                        </div>

                        <label className="inline-flex items-center gap-2 cursor-pointer shrink-0 select-none bg-white dark:bg-slate-900 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 self-start">
                          <input
                            type="checkbox"
                            checked={excludeOwnerFromBilling}
                            onChange={(e) =>
                              setExcludeOwnerFromBilling(e.target.checked)
                            }
                            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-emerald-600 cursor-pointer focus:ring-emerald-500 transition-colors"
                          />
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {excludeOwnerFromBilling
                              ? `Owner Excluded (${formatClubCurrency(0, activeClub)})`
                              : 'Owner Included'}
                          </span>
                        </label>
                      </div>
                    </div>

                    {/* Session Match History & Standings Toggle Card */}
                    <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-4 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <BadmintonMatchIcon className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                              Session Match History &amp; Club Standings
                            </h4>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {enableMatchHistoryAndStandings
                              ? 'Active: Club owners can log match results inside sessions, view match history, and show the Standings leaderboard for this club.'
                              : 'Off: Match logging, match history, and the Standings tab are hidden for this club. Sessions, RSVPs, and fee splits continue normally.'}
                          </p>
                        </div>

                        <label className="inline-flex items-center gap-2 cursor-pointer shrink-0 select-none bg-white dark:bg-slate-900 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 self-start">
                          <input
                            type="checkbox"
                            checked={enableMatchHistoryAndStandings}
                            onChange={(e) =>
                              setEnableMatchHistoryAndStandings(e.target.checked)
                            }
                            className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-emerald-600 cursor-pointer focus:ring-emerald-500 transition-colors"
                          />
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {enableMatchHistoryAndStandings ? 'Active' : 'Off'}
                          </span>
                        </label>
                      </div>
                    </div>

                    {/* Match Scoring & Target Points Rule Card */}
                    {enableMatchHistoryAndStandings && (
                    <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <BadmintonMatchIcon className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                              Match Scoring &amp; Default Target Points
                            </h4>
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            Set the default winning score pre-filled in the Match Logger (e.g. 11, 15, 21, or 30 pts). Matches played to fewer than 21 points or time-capped games with any score can always be logged.
                          </p>
                        </div>

                        <div className="w-full sm:w-32 shrink-0">
                          <StyledInput
                            label="Target (pts)"
                            type="number"
                            min={1}
                            max={100}
                            value={defaultMatchTargetPoints}
                            error={clubSettingsErrors.defaultMatchTargetPoints}
                            onChange={(e) => {
                              setDefaultMatchTargetPoints(Number(e.target.value));
                              if (clubSettingsErrors.defaultMatchTargetPoints) {
                                setClubSettingsErrors((prev) => ({
                                  ...prev,
                                  defaultMatchTargetPoints: undefined,
                                }));
                              }
                            }}
                            className="font-mono tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
                          Quick Presets:
                        </span>
                        {[11, 15, 21, 30].map((pts) => {
                          const isSelected = Number(defaultMatchTargetPoints) === pts;
                          return (
                            <button
                              key={pts}
                              type="button"
                              onClick={() => {
                                setDefaultMatchTargetPoints(pts);
                                if (clubSettingsErrors.defaultMatchTargetPoints) {
                                  setClubSettingsErrors((prev) => ({
                                    ...prev,
                                    defaultMatchTargetPoints: undefined,
                                  }));
                                }
                              }}
                              className={`h-9 sm:h-7 px-3 sm:px-2.5 rounded-lg text-xs font-mono font-semibold transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-emerald-600 text-white shadow-2xs'
                                  : 'bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                              }`}
                            >
                              {pts} pts{pts === 21 ? ' (Std)' : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    )}

                    {/* Tap-Out Cutoffs */}
                    <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                          <Sliders className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                          <span>Tap-Out Cutoffs &amp; Penalty Weights</span>
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Members can always leave an uncompleted session; withdrawing within the free-cancel window applies the Late Fee (%) weight instead of a full No-Show Fee (%).
                        </p>
                      </div>
                      <StyledSelect
                        label="Club Timezone"
                        value={clubTimezone}
                        helperText="Cancel deadlines use this timezone for everyone"
                        onChange={(e) => setClubTimezone(e.target.value)}
                      >
                        {(COMMON_CLUB_TIMEZONES.includes(clubTimezone)
                          ? COMMON_CLUB_TIMEZONES
                          : [clubTimezone, ...COMMON_CLUB_TIMEZONES]
                        ).map((zone) => (
                          <option key={zone} value={zone}>
                            {zone.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </StyledSelect>
                      <StyledSelect
                        label="Club Currency"
                        value={clubCurrency}
                        helperText="Session fees, shares and balances for this club show in this currency. Changing it relabels existing amounts; it does not convert them."
                        onChange={(e) => setClubCurrency(e.target.value)}
                      >
                        {CLUB_CURRENCY_OPTIONS.map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </StyledSelect>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <StyledInput
                          label="Free Cancel Window (hrs)"
                          type="number"
                          min={0}
                          max={168}
                          value={freeCancelHours}
                          error={clubSettingsErrors.freeCancelHours}
                          onChange={(e) => {
                            setFreeCancelHours(Number(e.target.value));
                            if (clubSettingsErrors.freeCancelHours)
                              setClubSettingsErrors((prev) => ({
                                ...prev,
                                freeCancelHours: undefined,
                              }));
                          }}
                          className="font-mono"
                        />
                        <StyledInput
                          label="Late Cancel Fee (%)"
                          type="number"
                          min={0}
                          max={100}
                          value={lateCancelPct}
                          error={clubSettingsErrors.lateCancelPct}
                          onChange={(e) => {
                            setLateCancelPct(Number(e.target.value));
                            if (clubSettingsErrors.lateCancelPct)
                              setClubSettingsErrors((prev) => ({
                                ...prev,
                                lateCancelPct: undefined,
                              }));
                          }}
                          className="font-mono"
                        />
                        <StyledInput
                          label="No-Show Fee (%)"
                          type="number"
                          min={0}
                          max={100}
                          value={noShowPct}
                          error={clubSettingsErrors.noShowPct}
                          onChange={(e) => {
                            setNoShowPct(Number(e.target.value));
                            if (clubSettingsErrors.noShowPct)
                              setClubSettingsErrors((prev) => ({
                                ...prev,
                                noShowPct: undefined,
                              }));
                          }}
                          className="font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {clubConfigTab === 'payment' && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>
                        Displayed to members of <strong className="text-slate-900 dark:text-white">{activeClub.name}</strong> when settling session fees.
                      </span>
                    </div>

                    <FormAlertBanner
                      variant="error"
                      message={clubSettingsErrors.payment}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <StyledInput
                        label="Recipient Name (PayNow / Bank)"
                        type="text"
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="e.g., Alex Tan"
                      />
                      <StyledInput
                        label="PayNow Phone Number"
                        type="text"
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value)}
                        placeholder="+65 9123 4567"
                        className="font-mono"
                      />
                      <StyledInput
                        label="Bank Name"
                        type="text"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="DBS Bank / OCBC / UOB"
                      />
                      <StyledInput
                        label="Bank Account Number"
                        type="text"
                        value={bankAccountNumber}
                        onChange={(e) => setBankAccountNumber(e.target.value)}
                        placeholder="018-902341-2"
                        className="font-mono"
                      />
                      <StyledInput
                        containerClassName="sm:col-span-2"
                        label="Transfer Reference Instructions"
                        type="text"
                        value={paymentNotes}
                        onChange={(e) => setPaymentNotes(e.target.value)}
                        placeholder="Include your name & session date in transfer reference"
                      />
                    </div>
                  </div>
                )}

                {clubConfigTab === 'invites' && (
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                        Direct Club Invite URL
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={
                            activeClubShortInviteUrl ||
                            buildShareableClubAndSessionUrl(activeClub.id)
                          }
                          onFocus={(e) => e.currentTarget.select()}
                          aria-label="Direct Club Invite URL"
                          className="flex-1 min-w-0 h-11 sm:h-10 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-600 rounded-xl px-3.5 text-xs font-mono text-slate-700 dark:text-slate-200 shadow-2xs transition-all focus:outline-none focus:border-emerald-600 focus:ring-3 focus:ring-emerald-500/15 select-all"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyInviteLinkForClub(activeClub.id)
                          }
                          className="h-11 sm:h-10 max-sm:w-26 shrink-0 px-3.5 sm:px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer shadow-xs"
                        >
                          {copiedInviteClubId === activeClub.id ? (
                            <>
                              <Check className="w-4 h-4 text-emerald-100 dark:text-white" />
                              <span className="sm:hidden">Copied!</span>
                              <span className="hidden sm:inline">Invite Link Copied!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-4 h-4" />
                              <span className="sm:hidden">Copy link</span>
                              <span className="hidden sm:inline">Copy Invite Link</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {onTriggerClubJoinPromptPreview && (
                      <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            Test Member Join Invitation Modal
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            Preview the onboarding modal that appears when a player opens your club invite link.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setShowClubSettingsModal(false);
                            onTriggerClubJoinPromptPreview(activeClub.id);
                          }}
                          className="h-11 sm:h-9 px-3.5 rounded-xl bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs"
                        >
                          <Eye className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                          <span>Preview Join Modal</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                </div>
                <div className={`px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 ${clubConfigTab === 'invites' ? 'max-sm:hidden' : ''}`}>
                  <div className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
                    <span>Changes take effect immediately for all club members.</span>
                  </div>
                  <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setShowClubSettingsModal(false)}
                      className="hidden sm:inline-flex items-center h-10 sm:h-9 px-3.5 rounded-xl bg-slate-200/80 sm:bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                    >
                      Close
                    </button>
                    {clubConfigTab !== 'invites' && (
                      <button
                        type="submit"
                        className="w-full sm:w-auto h-11 sm:h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
                      >
                        Save Club Settings
                      </button>
                    )}
                  </div>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 3: CREATE NEW CLUB MODAL */}
      <AnimatePresence>
        {showCreateClubModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Create Club"
            {...backdropClose(() => setShowCreateClubModal(false))}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16, transition: { duration: 0.12, ease: 'easeIn' } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-lg w-full max-h-[90dvh] flex flex-col shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
                <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
              </div>
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white font-display">
                    Create Club
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Schedule, payments, and rules can be configured anytime.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateClubModal(false)}
                  aria-label="Close create club modal"
                  className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                noValidate
                onSubmit={handleCreateClubSubmit}
                className="flex flex-col flex-1 min-h-0"
              >
                <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain flex-1 space-y-4">
                <StyledInput
                  label="Club Name"
                  type="text"
                  value={newClubName}
                  error={newClubNameError}
                  onChange={(e) => {
                    setNewClubName(e.target.value);
                    if (newClubNameError) setNewClubNameError(undefined);
                  }}
                  placeholder="e.g., East Coast Shuttle Club"
                />

                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    Club Visibility
                  </label>
                  <SegmentedControl
                    size="sm"
                    className="max-sm:w-full max-sm:[&>button]:min-h-11"
                    value={newClubVisibility}
                    onChange={setNewClubVisibility}
                    options={VISIBILITY_OPTIONS}
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {newClubVisibility === 'private'
                      ? 'Players request to join; you approve each request.'
                      : 'Anyone can join without approval.'}
                  </p>
                </div>

                {isSiteAdmin && (
                  <StyledSelect
                    label="Assign Club Owner (1 Club per Owner)"
                    value={newClubOwnerId}
                    onChange={(e) => {
                      setNewClubOwnerId(e.target.value);
                      setNewClubOwnerError(undefined);
                    }}
                  >
                    {players.map((p) => {
                      const alreadyOwns = clubs.find(
                        (c) => c.clubOwnerPlayerId === p.id
                      );
                      return (
                        <option
                          key={p.id}
                          value={p.id}
                          disabled={Boolean(alreadyOwns)}
                        >
                          {p.name}
                          {alreadyOwns ? ` (Owns ${alreadyOwns.name})` : ''}
                        </option>
                      );
                    })}
                  </StyledSelect>
                )}
                <FormAlertBanner variant="error" message={newClubOwnerError} />

                <details
                  className="group rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-800/50"
                  open={Boolean(newClubPayError)}
                >
                  <summary className="cursor-pointer select-none px-3 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 min-h-11 flex items-center">
                    Optional details (the club owner can set these later)
                  </summary>
                  <div className="space-y-4 px-3 pb-3 pt-1">
                    <StyledInput
                      label="Schedule & Venue Description"
                      type="text"
                      value={newClubDesc}
                      onChange={(e) => setNewClubDesc(e.target.value)}
                    />
    
                <FormAlertBanner variant="error" message={newClubPayError} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <StyledInput
                    label="PayNow Recipient"
                    type="text"
                    value={newClubRecipient}
                    onChange={(e) => setNewClubRecipient(e.target.value)}
                  />
                  <StyledInput
                    label="PayNow Mobile"
                    type="text"
                    value={newClubPhone}
                    onChange={(e) => setNewClubPhone(e.target.value)}
                    className="font-mono"
                  />
                  <StyledInput
                    label="Bank Name"
                    type="text"
                    value={newClubBankName}
                    onChange={(e) => setNewClubBankName(e.target.value)}
                  />
                  <StyledInput
                    label="Account No."
                    type="text"
                    value={newClubBankAcct}
                    onChange={(e) => setNewClubBankAcct(e.target.value)}
                    className="font-mono"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <StyledInput
                    label="Free > hrs"
                    type="number"
                    value={newFreeHours}
                    onChange={(e) => setNewFreeHours(Number(e.target.value))}
                    className="font-mono"
                  />
                  <StyledInput
                    label="Lock < hrs"
                    type="number"
                    value={newLockHours}
                    onChange={(e) => setNewLockHours(Number(e.target.value))}
                    className="font-mono"
                  />
                  <StyledInput
                    label="Late Fee %"
                    type="number"
                    value={newLatePct}
                    onChange={(e) => setNewLatePct(Number(e.target.value))}
                    className="font-mono"
                  />
                  <StyledInput
                    label="No-Show %"
                    type="number"
                    value={newNoShowPct}
                    onChange={(e) => setNewNoShowPct(Number(e.target.value))}
                    className="font-mono"
                  />
                </div>

                <StyledSelect
                  label="Club Timezone"
                  value={newClubTimezone}
                  helperText="Cancel deadlines use this timezone for everyone"
                  onChange={(e) => setNewClubTimezone(e.target.value)}
                >
                  {COMMON_CLUB_TIMEZONES.map((zone) => (
                    <option key={zone} value={zone}>
                      {zone.replace(/_/g, ' ')}
                    </option>
                  ))}
                </StyledSelect>

                <StyledSelect
                  label="Club Currency"
                  value={newClubCurrency}
                  helperText="Session fees, shares and balances for this club show in this currency"
                  onChange={(e) => setNewClubCurrency(e.target.value)}
                >
                  {CLUB_CURRENCY_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </StyledSelect>

                  </div>
                </details>

                </div>

                <div className="px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-end gap-2 shrink-0 max-sm:[&>button]:flex-1 max-sm:[&>button]:min-h-11">
                  <button
                    type="button"
                    onClick={() => setShowCreateClubModal(false)}
                    className="h-10 sm:h-9 px-3.5 rounded-xl bg-slate-200/80 sm:bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-10 sm:h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
                  >
                    Create Club
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 4: MEMBER BENEFITS WALLET MODAL */}
      <AnimatePresence>
        {walletModalPlayer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-slate-950/55 dark:bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Member Wallet"
            {...backdropClose(() => setWalletModalPlayer(null))}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 16, transition: { duration: 0.12, ease: 'easeIn' } }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-md w-full max-h-[90dvh] flex flex-col shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0">
                <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
              </div>
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white font-display truncate">
                    Member Wallet
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {walletModalPlayer.name} · {rosterModalClub?.name || activeClub.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWalletModalPlayer(null)}
                  aria-label="Close wallet modal"
                  className="w-11 h-11 sm:w-8 sm:h-8 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                noValidate
                onSubmit={handleSaveWalletModal}
                className="flex flex-col flex-1 min-h-0"
              >
                <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain flex-1 space-y-4">
                  <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
                    <StyledInput
                      label="Credit Balance ($)"
                      type="number"
                      step="0.5"
                      min="0"
                      value={walletCreditInput}
                      error={walletErrors.credit}
                      onChange={(e) => {
                        setWalletCreditInput(Number(e.target.value));
                        if (walletErrors.credit)
                          setWalletErrors((prev) => ({
                            ...prev,
                            credit: undefined,
                          }));
                      }}
                      className="font-mono"
                    />
                    <StyledInput
                      label="Free Session Passes"
                      type="number"
                      min="0"
                      step="1"
                      value={walletPassesInput}
                      error={walletErrors.passes}
                      onChange={(e) => {
                        setWalletPassesInput(Number(e.target.value));
                        if (walletErrors.passes)
                          setWalletErrors((prev) => ({
                            ...prev,
                            passes: undefined,
                          }));
                      }}
                      className="font-mono"
                    />
                  </div>

                  <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 cursor-pointer">
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        Waive All Session Fees (VIP)
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Automatically settles all session shares so the member owes nothing.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={walletWaiveInput}
                      onChange={(e) => setWalletWaiveInput(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 accent-emerald-600 cursor-pointer shrink-0 transition-colors"
                    />
                  </label>
                </div>

                <div className="px-4 sm:px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-end gap-2 shrink-0 max-sm:[&>button]:flex-1 max-sm:[&>button]:min-h-11">
                  <button
                    type="button"
                    onClick={() => setWalletModalPlayer(null)}
                    className="h-10 sm:h-9 px-3.5 rounded-xl bg-slate-200/80 sm:bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-10 sm:h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
                  >
                    Save Wallet Benefits
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirmation Modal: Delete Club */}
      <ConfirmModal
        open={Boolean(confirmDeleteClubId)}
        title="Delete Badminton Club?"
        description={(() => {
          const targetClub = clubs.find((c) => c.id === confirmDeleteClubId);
          return targetClub ? (
            <p>
              Are you sure you want to permanently delete{' '}
              <strong className="font-semibold text-slate-900 dark:text-white">
                {targetClub.name}
              </strong>
              ? All sessions, RSVPs, and settings associated with this club will
              be removed.
            </p>
          ) : null;
        })()}
        confirmLabel="Delete Club"
        variant="danger"
        onCancel={() => setConfirmDeleteClubId(null)}
        onConfirm={async () => {
          if (!confirmDeleteClubId) return;
          const targetId = confirmDeleteClubId;
          setConfirmDeleteClubId(null);
          setRosterModalClubId(null);
          await onDeleteClub(targetId);
        }}
      />

      {/* Confirmation Modal: Reassign Club Owner */}
      <ConfirmModal
        open={Boolean(pendingOwnerAssignment)}
        title="Reassign Club Ownership?"
        description={
          pendingOwnerAssignment ? (
            <p>
              Transfer club ownership of{' '}
              <strong className="font-semibold text-slate-900 dark:text-white">
                {pendingOwnerAssignment.clubName}
              </strong>{' '}
              to{' '}
              <strong className="font-semibold text-slate-900 dark:text-white">
                {pendingOwnerAssignment.newOwnerName}
              </strong>
              ? They will gain full administrative and billing control over this
              club.
            </p>
          ) : null
        }
        confirmLabel="Confirm Ownership Transfer"
        variant="warning"
        onCancel={() => setPendingOwnerAssignment(null)}
        onConfirm={async () => {
          if (!pendingOwnerAssignment) return;
          const target = pendingOwnerAssignment;
          setPendingOwnerAssignment(null);
          await onAssignClubOwner(target.clubId, target.newOwnerId);
        }}
      />

      {/* Confirmation Modal: Leave Club */}
      {onLeaveClub && (
        <ConfirmModal
          open={Boolean(pendingLeaveClub)}
          title={
            pendingLeaveClub ? `Leave ${pendingLeaveClub.name}?` : 'Leave Club?'
          }
          description={
            pendingLeaveClub ? (
              <div className="space-y-1.5">
                <p>
                  Are you sure you want to leave{' '}
                  <strong className="font-semibold text-slate-900 dark:text-white">
                    {pendingLeaveClub.name}
                  </strong>
                  ?
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  Your upcoming session RSVPs in this club will be withdrawn. You can rejoin later if it is public or request to join again if private.
                </p>
              </div>
            ) : null
          }
          confirmLabel="Confirm Leave Club"
          variant="danger"
          onCancel={() => setPendingLeaveClub(null)}
          onConfirm={async () => {
            if (!pendingLeaveClub) return;
            const target = pendingLeaveClub;
            setPendingLeaveClub(null);
            setRosterModalClubId(null);
            try {
              await onLeaveClub(target.id);
            } catch (err) {
              setMembershipActionError(
                err instanceof Error ? err.message : 'Unable to leave club.'
              );
            }
          }}
        />
      )}

      {/* Confirmation Modal: Remove Member from Club */}
      {onRemoveMemberFromClub && (
        <ConfirmModal
          open={Boolean(pendingRemoveMember)}
          title="Remove Member from Club?"
          description={
            pendingRemoveMember ? (
              <div className="space-y-1.5">
                <p>
                  Remove{' '}
                  <strong className="font-semibold text-slate-900 dark:text-white">
                    {pendingRemoveMember.player.name}
                  </strong>{' '}
                  from{' '}
                  <strong className="font-semibold text-slate-900 dark:text-white">
                    {pendingRemoveMember.club.name}
                  </strong>
                  ?
                </p>
                <p className="text-slate-600 dark:text-slate-300">
                  Any upcoming session RSVPs for this member in {pendingRemoveMember.club.name} will be withdrawn.
                </p>
              </div>
            ) : null
          }
          confirmLabel="Remove Member"
          variant="danger"
          onCancel={() => setPendingRemoveMember(null)}
          onConfirm={async () => {
            if (!pendingRemoveMember) return;
            const target = pendingRemoveMember;
            setPendingRemoveMember(null);
            try {
              await onRemoveMemberFromClub(target.player.id, target.club.id);
            } catch (err) {
              setMembershipActionError(
                err instanceof Error
                  ? err.message
                  : 'Unable to remove member from club.'
              );
            }
          }}
        />
      )}

      {clubSettingsSavedToast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[60] rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/95 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 shadow-lg inline-flex items-center gap-1.5"
        >
          <Check className="w-4 h-4" />
          Club settings saved
        </div>
      )}
    </div>
  );
};
