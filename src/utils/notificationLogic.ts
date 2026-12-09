import { Club, Player, PlayerBenefitWallet, Session, SessionRsvp } from '../types';
import {
  formatClubCurrency,
  getRsvpAdjustment,
  getRsvpCashPaid,
  getRsvpGuestCount,
  getRsvpPartySize,
  hasPlayerJoinedClub,
  isSessionCompletedOrPast,
  makeClubWalletKey,
  parseReportedPartialAmount,
} from './badmintonLogic';
import { resolveClubTimeZone, toEpochMs } from './clubTime';

export type NotificationCategory =
  | 'new_unjoined_session'
  | 'fees_finalized'
  | 'owner_player_joined'
  | 'owner_player_left'
  | 'owner_player_paid'
  | 'owner_guest_changed'
  | 'owner_session_full'
  | 'member_payment_update'
  | 'member_session_update'
  | 'member_share_adjusted'
  | 'member_removed_from_session'
  | 'member_pass_received';

export interface AppNotificationItem {
  id: string;
  dedupKey: string;
  category: NotificationCategory;
  title: string;
  body: string;
  playerName?: string;
  clubId: string;
  sessionId: string;
  createdAtMs: number;
  /** When the underlying event really happened; the bell shows this, not the time it was noticed. */
  occurredAtMs?: number;
  read: boolean;
  openPaymentOnClick?: boolean;
  /** When set, updates/replaces an existing bell item or active toast with the same key instead of stacking duplicates. */
  replaceKey?: string;
  /** How back-to-back alerts sharing a `replaceKey` combine in the bell and toast stack. */
  mergeMode?: 'replace' | 'accumulate_paid' | 'accumulate_waived';
  /** Number of sessions rolled up into this alert (defaults to 1). */
  sessionCount?: number;
  /** Club display name used when merging back-to-back payment confirmations. */
  clubName?: string;
}

export interface ClubActivityNotificationEvent {
  id: string;
  type: 'player_joined' | 'player_left' | 'player_paid' | 'guests_changed';
  clubId: string;
  sessionId: string;
  sessionTitle: string;
  playerId: string;
  playerName: string;
  actorPlayerId?: string;
  guestCount?: number;
  /** For 'guests_changed': how many guests there were before the change. */
  previousGuestCount?: number;
  isLateOut?: boolean;
  penaltyPercent?: number;
  amount?: number;
  paidMethod?: string;
  createdAtMs: number;
}

export interface RsvpSnapshotEntry {
  status: SessionRsvp['status'];
  guestCount: number;
  paidStatus: SessionRsvp['paidStatus'];
  paidMethod: string;
  feeShare: number;
  cashPaidAmount?: number;
  playerName: string;
  playerId: string;
  sessionId: string;
  clubId: string;
  /** My own rows: whether a Free Session Pass covered it (tells a returned pass from a granted one). */
  passApplied?: boolean;
  /** Wallet entries (key `__wallet__:<clubId>`): how many Free Session Passes I last saw there. */
  passes?: number;
  // Session entries (key `__session__:<id>`) remember what a member last saw of the session
  sessionFinalized?: boolean;
  bookingStatus?: Session['bookingStatus'];
  sessionDate?: string;
  startTime?: string;
  endTime?: string;
  venue?: string;
  courtNumbers?: string;
}

const EVALUATED_CLUB_PREFIX = '__evaluated_club__:';
const MINE_PREFIX = '__mine__:';
const SESSION_PREFIX = '__session__:';
const WALLET_PREFIX = '__wallet__:';
const isSpecialSnapshotKey = (key: string) =>
  key.startsWith(EVALUATED_CLUB_PREFIX) ||
  key.startsWith(MINE_PREFIX) ||
  key.startsWith(SESSION_PREFIX) ||
  key.startsWith(WALLET_PREFIX);

export interface EvaluateNotificationsInput {
  activePlayer: Player;
  clubs: Club[];
  sessions: Session[];
  rsvps: SessionRsvp[];
  activityEvents: ClubActivityNotificationEvent[];
  prevSnapshot: Record<string, RsvpSnapshotEntry> | null;
  notifiedKeys: Set<string>;
  canManageClubById: (clubId: string) => boolean;
  /** My wallets by `makeClubWalletKey`; only read once `walletsReady` says the server has answered. */
  wallets?: Record<string, PlayerBenefitWallet>;
  /** False until wallets are confirmed loaded: an empty map before then must never read as "0 passes". */
  walletsReady?: boolean;
  nowMs?: number;
  prevEvaluatedClubIds?: Set<string> | readonly string[];
}

export interface EvaluateNotificationsOutput {
  pendingToQueue: Omit<AppNotificationItem, 'id' | 'createdAtMs' | 'read'>[];
  nextSnapshot: Record<string, RsvpSnapshotEntry>;
  notifiedKeys: Set<string>;
  keysMutated: boolean;
}

/** Alerts older than this are dropped from the bell. */
export const NOTIFICATION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Housekeeping for the stored bell feed: drops alerts that are old, alerts about a session that
 * no longer exists (they could not be opened), and "you haven't joined yet" alerts that stopped
 * being true (joined since, finished, or finalized). Returns the same array when nothing changed.
 * Only call it once the session and RSVP lists are confirmed loaded, or a half-loaded list would
 * wipe good alerts.
 */
export function pruneNotificationFeed(
  items: AppNotificationItem[],
  ctx: {
    sessions: Session[];
    rsvps: SessionRsvp[];
    activePlayerId: string;
    clubs: Club[];
    nowMs?: number;
  }
): AppNotificationItem[] {
  const nowMs = ctx.nowMs ?? Date.now();
  const sessionById = new Map(ctx.sessions.map((s) => [s.id, s]));
  const clubById = new Map(ctx.clubs.map((c) => [c.id, c]));
  const myRsvpSessionIds = new Set(
    ctx.rsvps.filter((r) => r.playerId === ctx.activePlayerId).map((r) => r.sessionId)
  );
  const kept = items.filter((item) => {
    if (nowMs - item.createdAtMs > NOTIFICATION_MAX_AGE_MS) return false;
    // A pass alert belongs to the club's wallet, not to a session.
    if (item.category === 'member_pass_received') return true;
    const session = sessionById.get(item.sessionId);
    if (!session) return false;
    if (item.category === 'new_unjoined_session') {
      if (myRsvpSessionIds.has(session.id)) return false;
      if (session.feeSplitFinalized || session.bookingStatus === 'completed') return false;
      const zone = resolveClubTimeZone(clubById.get(session.clubId)?.timezone);
      if (isSessionCompletedOrPast(session, nowMs, zone)) return false;
    }
    return true;
  });
  return kept.length === items.length ? items : kept;
}

/** Window in which back-to-back member payment confirmations for the same club roll into one bell item. */
const MEMBER_CONFIRM_MERGE_WINDOW_MS = 60 * 1000;

function formatAccumulatedMemberPayment(
  existing: AppNotificationItem,
  incoming: AppNotificationItem
): AppNotificationItem {
  const totalCount = (existing.sessionCount ?? 1) + (incoming.sessionCount ?? 1);
  const clubLabel = incoming.clubName || existing.clubName || 'Club';
  const isWaived = incoming.mergeMode === 'accumulate_waived';
  return {
    ...incoming,
    id: existing.id,
    createdAtMs: Math.max(existing.createdAtMs, incoming.createdAtMs),
    read: false,
    sessionCount: totalCount,
    clubName: clubLabel,
    title: isWaived
      ? `Fees Waived · ${totalCount} sessions`
      : `Payment Confirmed · ${totalCount} sessions`,
    body: isWaived
      ? `${clubLabel}: your fees for ${totalCount} sessions were waived. Nothing to pay.`
      : `${clubLabel}: your payments for ${totalCount} sessions are settled.`,
  };
}

/**
 * Merges newly created notifications into the stored bell feed.
 * - `replace` items (e.g. a player's pending payments in a club) replace any earlier alert with the
 *   same `replaceKey` so the header bell always shows one consolidated row instead of one per session.
 * - `accumulate_paid` / `accumulate_waived` items roll into a recent unread alert with the same
 *   `replaceKey` when multiple bills are confirmed back-to-back.
 */
export function mergeNotificationsIntoFeed(
  existingFeed: AppNotificationItem[],
  incoming: AppNotificationItem[],
  maxItems = 40
): AppNotificationItem[] {
  let next = [...existingFeed];
  for (const item of incoming) {
    if (item.replaceKey) {
      if (item.mergeMode === 'accumulate_paid' || item.mergeMode === 'accumulate_waived') {
        const matchIdx = next.findIndex(
          (n) =>
            n.replaceKey === item.replaceKey &&
            !n.read &&
            Math.abs(item.createdAtMs - n.createdAtMs) <= MEMBER_CONFIRM_MERGE_WINDOW_MS
        );
        if (matchIdx !== -1) {
          next[matchIdx] = formatAccumulatedMemberPayment(next[matchIdx], item);
          continue;
        }
      } else {
        const matchIdx = next.findIndex((n) => n.replaceKey === item.replaceKey);
        if (matchIdx !== -1) {
          next[matchIdx] = { ...item, id: next[matchIdx].id };
          continue;
        }
      }
    }
    next = [item, ...next];
  }
  return next
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, maxItems);
}

/**
 * Merges newly created notifications into the live bottom-right toast stack.
 * Updating an active toast with a matching `replaceKey` in-place (preserving its React `id`) avoids
 * unmount/remount stuttering when multiple confirmations arrive back-to-back.
 */
export function mergeNotificationsIntoToasts(
  existingToasts: AppNotificationItem[],
  incoming: AppNotificationItem[],
  maxToasts = 4
): { nextToasts: AppNotificationItem[]; activeIdsToSchedule: string[] } {
  let next = [...existingToasts];
  const activeIdsToSchedule: string[] = [];

  for (const item of incoming) {
    if (item.replaceKey) {
      const matchIdx = next.findIndex((t) => t.replaceKey === item.replaceKey);
      if (matchIdx !== -1) {
        const updated =
          item.mergeMode === 'accumulate_paid' || item.mergeMode === 'accumulate_waived'
            ? formatAccumulatedMemberPayment(next[matchIdx], item)
            : { ...item, id: next[matchIdx].id };
        next[matchIdx] = updated;
        activeIdsToSchedule.push(updated.id);
        continue;
      }
    }
    next = [item, ...next];
    activeIdsToSchedule.push(item.id);
  }

  return {
    nextToasts: next.slice(0, maxToasts),
    activeIdsToSchedule,
  };
}

/** "just now", "5m ago", "3h ago", "2d ago" for the bell. */
export function formatRelativeTime(thenMs: number, nowMs: number = Date.now()): string {
  const diff = Math.max(0, nowMs - thenMs);
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/**
 * Pure evaluator for member & club owner notifications:
 * 1. Member alert: Joined club has a new upcoming session that the user hasn't joined yet
 * 2. Member alert: Joined session has its fees calculated and finalized
 * 3. Club Owner alert: Player joined a session (includes playerName)
 * 4. Club Owner alert: Player left a session (includes playerName)
 * 5. Club Owner alert: Player pressed the Paid button (includes playerName)
 */
export function evaluateClubAndSessionNotifications(
  input: EvaluateNotificationsInput
): EvaluateNotificationsOutput {
  const {
    activePlayer,
    clubs,
    sessions,
    rsvps,
    activityEvents,
    prevSnapshot,
    canManageClubById,
    nowMs = Date.now(),
  } = input;

  const keys = new Set<string>(input.notifiedKeys);
  let keysMutated = false;

  // Identifies ONE occurrence of a change (this join, this leave), so the same player joining
  // and leaving the same session again later is a new alert. The server's updatedAt is the same
  // on every tab and device; without it the time of detection is the best available stamp.
  const stampFor = (r: SessionRsvp): string =>
    String(toEpochMs(r.updatedAt) ?? nowMs);

  const removeKeysByPrefix = (prefix: string) => {
    Array.from(keys).forEach((k) => {
      if (k.startsWith(prefix)) {
        keys.delete(k);
        keysMutated = true;
      }
    });
  };

  const clubById = new Map<string, Club>();
  clubs.forEach((c) => clubById.set(c.id, c));

  const sessionById = new Map<string, Session>();
  sessions.forEach((s) => sessionById.set(s.id, s));

  const rsvpsBySessionId = new Map<string, SessionRsvp[]>();
  rsvps.forEach((r) => {
    const list = rsvpsBySessionId.get(r.sessionId) || [];
    list.push(r);
    rsvpsBySessionId.set(r.sessionId, list);
  });

  const pendingToQueue: Omit<
    AppNotificationItem,
    'id' | 'createdAtMs' | 'read'
  >[] = [];

  // -------------------------------------------------------------------------
  // 1. MEMBER ALERTS:
  //    (a) New session in a joined club that the user hasn't joined yet
  //    (b) Session the user joined has fees calculated and finalized
  // -------------------------------------------------------------------------
  sessions.forEach((session) => {
    const club = clubById.get(session.clubId);
    if (!club) return;

    const isMember =
      hasPlayerJoinedClub(activePlayer, club.id) ||
      club.clubOwnerPlayerId === activePlayer.id;
    if (!isMember) return;

    const sessionRsvps = rsvpsBySessionId.get(session.id) || [];
    const myRsvp = sessionRsvps.find((r) => r.playerId === activePlayer.id);
    const clubZone = resolveClubTimeZone(club.timezone);
    const isEnded = isSessionCompletedOrPast(session, nowMs, clubZone);

    // If a session's fee split was reopened (not finalized), clear prior finalized keys
    // so the user will be alerted again when it is re-finalized.
    if (!session.feeSplitFinalized) {
      removeKeysByPrefix(`member_fees_finalized:${session.id}:`);
    }

    // (a) Unjoined upcoming session in joined club
    if (
      !session.feeSplitFinalized &&
      session.bookingStatus !== 'completed' &&
      !isEnded &&
      !myRsvp
    ) {
      pendingToQueue.push({
        occurredAtMs: toEpochMs(session.createdAt) ?? undefined,
        dedupKey: `member_new_unjoined_session:${session.id}`,
        category: 'new_unjoined_session',
        title: `New Session · ${club.name}`,
        body: `${session.title} on ${session.sessionDate} (${session.startTime}–${session.endTime} at ${session.venue}) — You haven't joined yet.`,
        clubId: club.id,
        sessionId: session.id,
        openPaymentOnClick: false,
      });
    }

    // (b) Joined session has fees calculated & finalized
    if (
      session.feeSplitFinalized &&
      myRsvp &&
      (myRsvp.status === 'going' ||
        (myRsvp.status === 'late_out' && myRsvp.feeShare > 0))
    ) {
      const formattedShare = formatClubCurrency(myRsvp.feeShare, club);
      const shareSummary =
        myRsvp.feeShare > 0 && myRsvp.paidStatus === 'unpaid'
          ? `Your finalized fee share is ${formattedShare}. Tap to view & settle.`
          : myRsvp.paidStatus === 'paid'
          ? `Your share (${formattedShare}) is settled (${myRsvp.paidMethod}).`
          : `Final fee split is ready (${formattedShare}).`;

      pendingToQueue.push({
        occurredAtMs: toEpochMs(session.updatedAt) ?? undefined,
        dedupKey: `member_fees_finalized:${session.id}:${myRsvp.feeShare.toFixed(2)}`,
        category: 'fees_finalized',
        title: `Session Fees Finalized · ${session.title}`,
        body: `${club.name}: Fees for ${session.title} (${session.sessionDate}) are calculated and finalized. ${shareSummary}`,
        clubId: club.id,
        sessionId: session.id,
        openPaymentOnClick: myRsvp.feeShare > 0 && myRsvp.paidStatus === 'unpaid',
      });
    }
  });

  // -------------------------------------------------------------------------
  // 2. CLUB OWNER ALERTS:
  //    Alert the club owner whenever:
  //    - A player has joined a session (displaying player name)
  //    - A player has left a session (displaying player name)
  //    - Any user has pressed the Paid button (displaying player name)
  // -------------------------------------------------------------------------
  const isOwnerOrManagerOfClub = (clubId: string): boolean => {
    const club = clubById.get(clubId);
    if (!club) return false;
    return (
      club.clubOwnerPlayerId === activePlayer.id || canManageClubById(clubId)
    );
  };

  // 2A. Explicit activity events recorded from user actions
  const queuedInThisPass = new Set<string>();

  interface PendingPaidEntry {
    clubId: string;
    playerId: string;
    playerName: string;
    sessionId: string;
    sessionTitle: string;
    feeShare: number;
    reportedAmount: number;
    isPartial: boolean;
    paidMethod: string;
    occurredAtMs?: number;
    seenKey: string;
    legacyDedupKey: string;
    isNew: boolean;
  }
  const pendingPaidByClubPlayer = new Map<string, PendingPaidEntry[]>();
  const addPendingPaidEntry = (entry: PendingPaidEntry) => {
    const groupKey = `${entry.clubId}::${entry.playerId}`;
    const list = pendingPaidByClubPlayer.get(groupKey) || [];
    if (!list.some((existing) => existing.sessionId === entry.sessionId)) {
      list.push(entry);
      pendingPaidByClubPlayer.set(groupKey, list);
    }
  };

  activityEvents.forEach((ev) => {
    if (!isOwnerOrManagerOfClub(ev.clubId)) return;
    const evProcessedKey = `act_ev:${ev.id}`;
    if (keys.has(evProcessedKey)) return;
    keys.add(evProcessedKey);
    keysMutated = true;
    // Never alert someone about their own action.
    if (ev.playerId === activePlayer.id) return;
    if (ev.actorPlayerId && ev.actorPlayerId === activePlayer.id) return;

    const club = clubById.get(ev.clubId);
    const clubName = club?.name || 'Club';

    if (ev.type === 'player_joined') {
      const guestCount = ev.guestCount || 0;
      const guestSuffix =
        guestCount > 0
          ? ` (+${guestCount} guest${guestCount > 1 ? 's' : ''})`
          : '';
      queuedInThisPass.add(`join:${ev.sessionId}:${ev.playerId}`);
      pendingToQueue.push({
        occurredAtMs: ev.createdAtMs ?? undefined,
        dedupKey: `owner_ev_joined:${ev.id}`,
        category: 'owner_player_joined',
        title: `${ev.playerName} Joined Session`,
        body: `${ev.playerName}${guestSuffix} joined "${ev.sessionTitle}" (${clubName}).`,
        playerName: ev.playerName,
        clubId: ev.clubId,
        sessionId: ev.sessionId,
      });
    } else if (ev.type === 'guests_changed') {
      const now = ev.guestCount || 0;
      const before = ev.previousGuestCount ?? 0;
      if (now === before) return;
      const added = now > before;
      const delta = Math.abs(now - before);
      queuedInThisPass.add(`join:${ev.sessionId}:${ev.playerId}`);
      pendingToQueue.push({
        occurredAtMs: ev.createdAtMs ?? undefined,
        dedupKey: `owner_ev_guests:${ev.id}`,
        category: 'owner_guest_changed',
        title: `${ev.playerName} ${added ? 'Added' : 'Removed'} ${delta} Guest${delta > 1 ? 's' : ''}`,
        body: `${ev.playerName} ${added ? 'added' : 'removed'} ${delta} guest${delta > 1 ? 's' : ''} for "${ev.sessionTitle}" (${clubName}). Now bringing ${now}.`,
        playerName: ev.playerName,
        clubId: ev.clubId,
        sessionId: ev.sessionId,
      });
    } else if (ev.type === 'player_left') {
      const lateNote = ev.isLateOut
        ? ` (Late withdrawal · ${ev.penaltyPercent ?? 0}% fee applies)`
        : '';
      queuedInThisPass.add(`leave:${ev.sessionId}:${ev.playerId}`);
      pendingToQueue.push({
        occurredAtMs: ev.createdAtMs ?? undefined,
        dedupKey: `owner_ev_left:${ev.id}`,
        category: 'owner_player_left',
        title: `${ev.playerName} Left Session`,
        body: `${ev.playerName} left "${ev.sessionTitle}" (${clubName})${lateNote}.`,
        playerName: ev.playerName,
        clubId: ev.clubId,
        sessionId: ev.sessionId,
      });
    } else if (ev.type === 'player_paid') {
      const amt = ev.amount || 0;
      const method = ev.paidMethod || '';
      const reportedPartial = parseReportedPartialAmount(method);
      const isPartial = reportedPartial !== null && reportedPartial < amt - 0.004;
      queuedInThisPass.add(`paid:${ev.sessionId}:${ev.playerId}`);
      addPendingPaidEntry({
        clubId: ev.clubId,
        playerId: ev.playerId,
        playerName: ev.playerName,
        sessionId: ev.sessionId,
        sessionTitle: ev.sessionTitle || 'Club Session',
        feeShare: amt,
        reportedAmount: isPartial && reportedPartial !== null ? reportedPartial : amt,
        isPartial,
        paidMethod: method,
        occurredAtMs: ev.createdAtMs ?? undefined,
        seenKey: `owner_paid_seen:${ev.sessionId}:${ev.playerId}:${amt.toFixed(2)}:${method}`,
        legacyDedupKey: `owner_ev_paid:${ev.id}`,
        isNew: true,
      });
    }
  });

  // 2B. Live Firestore Snapshot Diffing on `rsvps` + Pending Approval scan for Owned Clubs
  const prevEvaluatedClubIds = new Set<string>();
  if (input.prevEvaluatedClubIds) {
    input.prevEvaluatedClubIds.forEach((id) => prevEvaluatedClubIds.add(id));
  }
  if (prevSnapshot) {
    for (const [key, entry] of Object.entries(prevSnapshot)) {
      if (key.startsWith(EVALUATED_CLUB_PREFIX)) {
        prevEvaluatedClubIds.add(key.slice(EVALUATED_CLUB_PREFIX.length));
      } else if (!isSpecialSnapshotKey(key) && entry?.clubId) {
        prevEvaluatedClubIds.add(entry.clubId);
      }
    }
  }

  const nextSnapshot: Record<string, RsvpSnapshotEntry> = {};

  clubs.forEach((c) => {
    if (isOwnerOrManagerOfClub(c.id)) {
      nextSnapshot[`${EVALUATED_CLUB_PREFIX}${c.id}`] = {
        status: 'going',
        guestCount: 0,
        paidStatus: 'unpaid',
        paidMethod: '',
        feeShare: 0,
        playerName: '',
        playerId: '',
        sessionId: '',
        clubId: c.id,
      };
    }
  });

  // Sessions where somebody else's RSVP changed in this pass (for the "session is full" alert)
  const sessionsChangedByOthers = new Set<string>();

  rsvps.forEach((r) => {
    // Own rows are remembered separately so payment changes made by the host can be told to the
    // member; they never feed the owner-side join/leave diff below.
    if (r.playerId === activePlayer.id) {
      nextSnapshot[`${MINE_PREFIX}${r.id}`] = {
        status: r.status,
        guestCount: getRsvpGuestCount(r),
        paidStatus: r.paidStatus,
        paidMethod: r.paidMethod,
        feeShare: r.feeShare,
        cashPaidAmount: getRsvpCashPaid(r),
        playerName: r.playerName,
        playerId: r.playerId,
        sessionId: r.sessionId,
        clubId: r.clubId,
        passApplied: Boolean(r.walletPassApplied),
      };
    }
    if (!isOwnerOrManagerOfClub(r.clubId)) return;
    const guestCount = getRsvpGuestCount(r);
    const isOwnAction = r.playerId === activePlayer.id;
    nextSnapshot[r.id] = {
      status: r.status,
      guestCount,
      paidStatus: r.paidStatus,
      paidMethod: r.paidMethod,
      feeShare: r.feeShare,
      playerName: r.playerName,
      playerId: r.playerId,
      sessionId: r.sessionId,
      clubId: r.clubId,
    };

    const sess = sessionById.get(r.sessionId);
    const club = clubById.get(r.clubId);
    const sessionTitle = sess?.title || 'Club Session';
    const clubName = club?.name || 'Club';

    // Clear pending-paid keys only when the bill returns to 'unpaid' (e.g. rejected or reopened),
    // never when it moves to 'paid'. Confirming multiple bills commits one Firestore transaction at
    // a time after an optimistic 'paid' update; clearing on 'paid' caused intermediate snapshots
    // (where remaining bills are still 'pending_approval') to re-fire duplicate paid toasts.
    if (r.paidStatus === 'unpaid') {
      removeKeysByPrefix(`owner_pending_paid:${r.sessionId}:${r.playerId}:`);
      removeKeysByPrefix(`owner_paid_seen:${r.sessionId}:${r.playerId}:`);
    }

    // Anytime an RSVP is in 'pending_approval' (user pressed the Paid button):
    if (
      !isOwnAction &&
      r.paidStatus === 'pending_approval' &&
      r.feeShare > 0 &&
      !queuedInThisPass.has(`paid:${r.sessionId}:${r.playerId}`)
    ) {
      const method = r.paidMethod || '';
      const reportedPartial = parseReportedPartialAmount(method);
      const isPartial =
        reportedPartial !== null && reportedPartial < r.feeShare - 0.004;
      const legacyDedupKey = `owner_pending_paid:${r.sessionId}:${r.playerId}:${r.feeShare.toFixed(2)}:${method}`;
      const seenKey = `owner_paid_seen:${r.sessionId}:${r.playerId}:${r.feeShare.toFixed(2)}:${method}`;
      addPendingPaidEntry({
        clubId: r.clubId,
        playerId: r.playerId,
        playerName: r.playerName,
        sessionId: r.sessionId,
        sessionTitle,
        feeShare: r.feeShare,
        reportedAmount: isPartial && reportedPartial !== null ? reportedPartial : r.feeShare,
        isPartial,
        paidMethod: method,
        occurredAtMs: toEpochMs(r.updatedAt) ?? undefined,
        seenKey,
        legacyDedupKey,
        isNew: !keys.has(seenKey) && !keys.has(legacyDedupKey),
      });
    }

    // Compare against previous snapshot for real-time remote changes
    if (prevSnapshot && !isOwnAction) {
      const prev = prevSnapshot[r.id];
      const stamp = stampFor(r);
      const guestSuffix =
        guestCount > 0 ? ` (+${guestCount} guest${guestCount > 1 ? 's' : ''})` : '';
      const lateNote =
        r.status === 'late_out'
          ? ` (Late withdrawal · ${r.penaltyPercentApplied}% fee applies)`
          : '';
      const queueJoined = () => {
        sessionsChangedByOthers.add(r.sessionId);
        pendingToQueue.push({
          occurredAtMs: toEpochMs(r.updatedAt) ?? undefined,
          dedupKey: `owner_snap_joined:${r.id}:${guestCount}:${stamp}`,
          category: 'owner_player_joined',
          title: `${r.playerName} Joined Session`,
          body: `${r.playerName}${guestSuffix} joined "${sessionTitle}" (${clubName}).`,
          playerName: r.playerName,
          clubId: r.clubId,
          sessionId: r.sessionId,
        });
      };
      const queueLeft = () => {
        sessionsChangedByOthers.add(r.sessionId);
        pendingToQueue.push({
          occurredAtMs: toEpochMs(r.updatedAt) ?? undefined,
          dedupKey: `owner_snap_left:${r.id}:${r.status}:${stamp}`,
          category: 'owner_player_left',
          title: `${r.playerName} Left Session`,
          body: `${r.playerName} left "${sessionTitle}" (${clubName})${lateNote}.`,
          playerName: r.playerName,
          clubId: r.clubId,
          sessionId: r.sessionId,
        });
      };

      if (!prev) {
        if (prevEvaluatedClubIds.has(r.clubId)) {
          if (
            r.status === 'going' &&
            !queuedInThisPass.has(`join:${r.sessionId}:${r.playerId}`)
          ) {
            queueJoined();
          } else if (
            (r.status === 'out' || r.status === 'late_out') &&
            !queuedInThisPass.has(`leave:${r.sessionId}:${r.playerId}`)
          ) {
            queueLeft();
          }
        }
      } else if (
        prev.status !== 'going' &&
        r.status === 'going' &&
        !queuedInThisPass.has(`join:${r.sessionId}:${r.playerId}`)
      ) {
        queueJoined();
      } else if (
        prev.status === 'going' &&
        r.status === 'going' &&
        prev.guestCount !== guestCount &&
        !queuedInThisPass.has(`join:${r.sessionId}:${r.playerId}`)
      ) {
        // Still going, only the number of guests changed: say that, not "joined"
        sessionsChangedByOthers.add(r.sessionId);
        const added = guestCount > prev.guestCount;
        const delta = Math.abs(guestCount - prev.guestCount);
        pendingToQueue.push({
          occurredAtMs: toEpochMs(r.updatedAt) ?? undefined,
          dedupKey: `owner_snap_guests:${r.id}:${prev.guestCount}>${guestCount}:${stamp}`,
          category: 'owner_guest_changed',
          title: `${r.playerName} ${added ? 'Added' : 'Removed'} ${delta} Guest${delta > 1 ? 's' : ''}`,
          body: `${r.playerName} ${added ? 'added' : 'removed'} ${delta} guest${delta > 1 ? 's' : ''} for "${sessionTitle}" (${clubName}). Now bringing ${guestCount}.`,
          playerName: r.playerName,
          clubId: r.clubId,
          sessionId: r.sessionId,
        });
      } else if (
        prev.status === 'going' &&
        (r.status === 'out' || r.status === 'late_out') &&
        !queuedInThisPass.has(`leave:${r.sessionId}:${r.playerId}`)
      ) {
        queueLeft();
      }
    }
  });

  // Flush grouped owner_player_paid notifications: at most ONE notification per (club, player),
  // emitted only when at least one pending session in that group has not been announced yet.
  pendingPaidByClubPlayer.forEach((entries) => {
    if (!entries.some((e) => e.isNew)) return;

    entries.forEach((e) => {
      if (!keys.has(e.seenKey)) {
        keys.add(e.seenKey);
        keysMutated = true;
      }
    });

    const sorted = [...entries].sort(
      (a, b) =>
        (b.occurredAtMs ?? 0) - (a.occurredAtMs ?? 0) ||
        a.sessionId.localeCompare(b.sessionId)
    );
    const primary = sorted[0];
    const club = clubById.get(primary.clubId);
    const clubName = club?.name || 'Club';
    const replaceKey = `owner_player_paid:${primary.clubId}:${primary.playerId}`;

    if (sorted.length === 1) {
      const formattedAmt = club
        ? formatClubCurrency(primary.feeShare, club)
        : `$${primary.feeShare.toFixed(2)}`;
      const partialLabel = primary.isPartial
        ? club
          ? formatClubCurrency(primary.reportedAmount, club)
          : `$${primary.reportedAmount.toFixed(2)}`
        : null;
      pendingToQueue.push({
        occurredAtMs: primary.occurredAtMs,
        dedupKey: primary.legacyDedupKey,
        category: 'owner_player_paid',
        title: partialLabel
          ? `${primary.playerName} Reported Partial Paid (${partialLabel})`
          : `${primary.playerName} Pressed Paid (${formattedAmt})`,
        body: partialLabel
          ? `${primary.playerName} reported a partial payment of ${partialLabel} toward ${formattedAmt} owed for "${primary.sessionTitle}" (${clubName}). Tap to record receipt.`
          : `${primary.playerName} marked ${formattedAmt} as paid (${primary.paidMethod || 'Reported Paid'}) for "${primary.sessionTitle}" (${clubName}). Tap to verify receipt.`,
        playerName: primary.playerName,
        clubId: primary.clubId,
        sessionId: primary.sessionId,
        replaceKey,
        mergeMode: 'replace',
        sessionCount: 1,
      });
      return;
    }

    const totalReported = Number(
      sorted.reduce((sum, e) => sum + e.reportedAmount, 0).toFixed(2)
    );
    const formattedTotal = club
      ? formatClubCurrency(totalReported, club)
      : `$${totalReported.toFixed(2)}`;
    const allPartial = sorted.every((e) => e.isPartial);
    const anyPartial = sorted.some((e) => e.isPartial);
    const shownTitles = sorted.slice(0, 2).map((e) => `"${e.sessionTitle}"`);
    const extraCount = sorted.length - shownTitles.length;
    const sessionSummary =
      extraCount > 0
        ? `${shownTitles.join(', ')} +${extraCount} more`
        : shownTitles.join(', ');
    const batchSig = sorted
      .map((e) => `${e.sessionId}:${e.feeShare.toFixed(2)}:${e.paidMethod}`)
      .sort()
      .join('|');
    const latestOccurredAt = sorted.reduce<number | undefined>(
      (max, e) =>
        e.occurredAtMs !== undefined
          ? max === undefined
            ? e.occurredAtMs
            : Math.max(max, e.occurredAtMs)
          : max,
      undefined
    );

    pendingToQueue.push({
      occurredAtMs: latestOccurredAt,
      dedupKey: `owner_pending_paid_batch:${primary.clubId}:${primary.playerId}:${batchSig}`,
      category: 'owner_player_paid',
      title: allPartial
        ? `${primary.playerName} Reported Partial Paid (${formattedTotal} · ${sorted.length} sessions)`
        : `${primary.playerName} Pressed Paid (${formattedTotal} · ${sorted.length} sessions)`,
      body: `${primary.playerName} marked ${formattedTotal} as paid across ${sorted.length} sessions (${sessionSummary}) in ${clubName}${anyPartial ? ' (includes partial payment)' : ''}. Tap to verify receipt.`,
      playerName: primary.playerName,
      clubId: primary.clubId,
      sessionId: primary.sessionId,
      replaceKey,
      mergeMode: 'replace',
      sessionCount: sorted.length,
    });
  });

  // 2C. A session just reached its player limit (someone else's join or guest change did it)
  if (prevSnapshot) {
    sessionsChangedByOthers.forEach((sessionId) => {
      const sess = sessionById.get(sessionId);
      if (!sess || !sess.maxPlayers || sess.feeSplitFinalized) return;
      if (!prevEvaluatedClubIds.has(sess.clubId)) return;
      const nowCount = (rsvpsBySessionId.get(sessionId) || [])
        .filter((r) => r.status === 'going')
        .reduce((sum, r) => sum + getRsvpPartySize(r), 0);
      let prevCount = 0;
      for (const [key, entry] of Object.entries(prevSnapshot)) {
        if (isSpecialSnapshotKey(key)) continue;
        if (entry?.sessionId === sessionId && entry.status === 'going') {
          prevCount += 1 + Math.max(0, entry.guestCount || 0);
        }
      }
      if (nowCount >= sess.maxPlayers && prevCount < sess.maxPlayers) {
        const clubName = clubById.get(sess.clubId)?.name || 'Club';
        pendingToQueue.push({
          dedupKey: `owner_session_full:${sessionId}:${nowMs}`,
          category: 'owner_session_full',
          title: `Session Full · ${sess.title}`,
          body: `"${sess.title}" (${clubName}) now has ${nowCount}/${sess.maxPlayers} players. New sign-ups are blocked until someone leaves.`,
          clubId: sess.clubId,
          sessionId,
        });
      }
    });
  }

  // -------------------------------------------------------------------------
  // 3. MEMBER ALERTS ABOUT CHANGES MADE BY THE HOST (need the previous snapshot):
  //    payment confirmed / not received / waived, courts booked, session time or venue changed
  // -------------------------------------------------------------------------
  interface MemberConfirmedEntry {
    club: Club;
    session: Session;
    rsvp: SessionRsvp;
    stamp: string;
    waived: boolean;
  }
  const memberConfirmedByClubKind = new Map<string, MemberConfirmedEntry[]>();

  sessions.forEach((session) => {
    const club = clubById.get(session.clubId);
    if (!club) return;
    const myRsvp = (rsvpsBySessionId.get(session.id) || []).find(
      (r) => r.playerId === activePlayer.id
    );
    if (!myRsvp) return;
    nextSnapshot[`${SESSION_PREFIX}${session.id}`] = {
      status: myRsvp.status,
      guestCount: 0,
      paidStatus: myRsvp.paidStatus,
      paidMethod: '',
      feeShare: 0,
      playerName: '',
      playerId: activePlayer.id,
      sessionId: session.id,
      clubId: session.clubId,
      sessionFinalized: session.feeSplitFinalized,
      bookingStatus: session.bookingStatus,
      sessionDate: session.sessionDate,
      startTime: session.startTime,
      endTime: session.endTime,
      venue: session.venue,
      courtNumbers: session.courtNumbers,
    };
    if (!prevSnapshot) return;

    // (a) Payment status changed by the host
    const prevMine = prevSnapshot[`${MINE_PREFIX}${myRsvp.id}`];
    const prevSession = prevSnapshot[`${SESSION_PREFIX}${session.id}`];
    if (prevMine) {
      const wasFinalized = prevSession?.sessionFinalized === true && session.feeSplitFinalized;
      const stamp = stampFor(myRsvp);
      const formatted = formatClubCurrency(
        myRsvp.feeShare > 0 ? myRsvp.feeShare : prevMine.feeShare,
        club
      );
      // The owner's own row is settled by the club rules, not by a payment worth announcing
      const settledByClubRules =
        myRsvp.paidMethod === 'Club Owner' || myRsvp.paidMethod === 'Owner Excluded';
      if (
        prevMine.paidStatus !== 'paid' &&
        myRsvp.paidStatus === 'paid' &&
        !settledByClubRules &&
        (prevMine.paidStatus === 'pending_approval' || wasFinalized)
      ) {
        const waived = (myRsvp.paidMethod || '').startsWith('Fee Waived');
        const groupKey = `${club.id}::${waived ? 'waived' : 'paid'}`;
        const list = memberConfirmedByClubKind.get(groupKey) || [];
        list.push({ club, session, rsvp: myRsvp, stamp, waived });
        memberConfirmedByClubKind.set(groupKey, list);
      } else if (
        prevMine.paidStatus === 'pending_approval' &&
        myRsvp.paidStatus === 'unpaid' &&
        myRsvp.paidMethod === 'Rejected'
      ) {
        pendingToQueue.push({
          occurredAtMs: toEpochMs(myRsvp.updatedAt) ?? undefined,
          dedupKey: `member_payment:${myRsvp.id}:rejected:${stamp}`,
          category: 'member_payment_update',
          title: `Payment Not Received · ${session.title}`,
          body: `${club.name}: the host could not verify your payment of ${formatted} for ${session.title}. Please check the transfer and pay again.`,
          clubId: club.id,
          sessionId: session.id,
          openPaymentOnClick: true,
        });
      } else {
        const nowCashPaid = getRsvpCashPaid(myRsvp);
        const prevCashPaid = prevMine.cashPaidAmount ?? 0;
        if (
          myRsvp.paidStatus === 'unpaid' &&
          nowCashPaid > prevCashPaid + 0.004
        ) {
          pendingToQueue.push({
            occurredAtMs: toEpochMs(myRsvp.updatedAt) ?? undefined,
            dedupKey: `member_payment:${myRsvp.id}:partial:${nowCashPaid.toFixed(2)}:${myRsvp.feeShare.toFixed(2)}`,
            category: 'member_payment_update',
            title: `Partial Payment Confirmed · ${session.title}`,
            body: `${club.name}: ${formatClubCurrency(nowCashPaid, club)} confirmed paid for ${session.title} (${session.sessionDate}). Remaining due: ${formatClubCurrency(myRsvp.feeShare, club)}.`,
            clubId: club.id,
            sessionId: session.id,
            openPaymentOnClick: myRsvp.feeShare > 0,
          });
        } else if (
          wasFinalized &&
          myRsvp.paidStatus === 'unpaid' &&
          prevMine.paidStatus === 'unpaid' &&
          Math.abs(nowCashPaid - prevCashPaid) <= 0.004 &&
          Math.abs(myRsvp.feeShare - prevMine.feeShare) > 0.004
        ) {
          pendingToQueue.push({
            occurredAtMs: toEpochMs(myRsvp.updatedAt) ?? undefined,
            dedupKey: `member_payment:${myRsvp.id}:edited:${myRsvp.feeShare.toFixed(2)}:${stamp}`,
            category: 'member_payment_update',
            title: `Balance Updated · ${session.title}`,
            body: `${club.name}: your remaining share for ${session.title} (${session.sessionDate}) is now ${formatClubCurrency(myRsvp.feeShare, club)}.`,
            clubId: club.id,
            sessionId: session.id,
            openPaymentOnClick: myRsvp.feeShare > 0,
          });
        }
      }
    }

    // (b) Courts booked / time or venue changed, for sessions I am going to
    if (
      prevSession &&
      myRsvp.status === 'going' &&
      !session.feeSplitFinalized &&
      session.bookingStatus !== 'completed'
    ) {
      const changes: string[] = [];
      if (prevSession.bookingStatus === 'pending' && session.bookingStatus !== 'pending') {
        changes.push(`courts are now booked${session.courtNumbers ? ` (${session.courtNumbers})` : ''}`);
      }
      if (
        prevSession.sessionDate !== session.sessionDate ||
        prevSession.startTime !== session.startTime ||
        prevSession.endTime !== session.endTime
      ) {
        changes.push(
          `time is now ${session.sessionDate} ${session.startTime}–${session.endTime}`
        );
      }
      if (prevSession.venue !== session.venue) {
        changes.push(`venue is now ${session.venue}`);
      }
      if (changes.length > 0) {
        pendingToQueue.push({
          occurredAtMs: toEpochMs(session.updatedAt) ?? undefined,
          dedupKey: `member_session_update:${session.id}:${session.bookingStatus}|${session.sessionDate}|${session.startTime}|${session.endTime}|${session.venue}|${session.courtNumbers}`,
          category: 'member_session_update',
          title: `Session Updated · ${session.title}`,
          body: `${club.name}: for ${session.title}, ${changes.join('; ')}.`,
          clubId: club.id,
          sessionId: session.id,
        });
      }
    }
  });

  // Flush member payment confirmations/waivers grouped by (club, kind) so confirming multiple bills
  // at once produces one alert instead of a burst of separate toasts.
  memberConfirmedByClubKind.forEach((entries) => {
    const first = entries[0];
    const { club, waived } = first;
    const replaceKey = waived
      ? `member_payment_waived:${club.id}`
      : `member_payment_confirmed:${club.id}`;
    const mergeMode = waived ? 'accumulate_waived' : 'accumulate_paid';

    if (entries.length === 1) {
      const { session, rsvp: myRsvp, stamp } = first;
      pendingToQueue.push({
        occurredAtMs: toEpochMs(myRsvp.updatedAt) ?? undefined,
        dedupKey: `member_payment:${myRsvp.id}:paid:${stamp}`,
        category: 'member_payment_update',
        title: waived
          ? `Fee Waived · ${session.title}`
          : `Payment Confirmed · ${session.title}`,
        body: waived
          ? `${club.name}: your fee for ${session.title} (${session.sessionDate}) was waived. Nothing to pay.`
          : `${club.name}: your payment for ${session.title} (${session.sessionDate}) is settled (${myRsvp.paidMethod || 'Received'}).`,
        clubId: club.id,
        sessionId: session.id,
        replaceKey,
        mergeMode,
        sessionCount: 1,
        clubName: club.name,
      });
      return;
    }

    const batchSig = entries
      .map((e) => `${e.rsvp.id}:${e.stamp}`)
      .sort()
      .join('|');
    const latestOccurredAt = entries.reduce<number | undefined>((max, e) => {
      const ts = toEpochMs(e.rsvp.updatedAt) ?? undefined;
      if (ts === undefined) return max;
      return max === undefined ? ts : Math.max(max, ts);
    }, undefined);
    pendingToQueue.push({
      occurredAtMs: latestOccurredAt,
      dedupKey: `member_payment_batch:${club.id}:${waived ? 'waived' : 'paid'}:${batchSig}`,
      category: 'member_payment_update',
      title: waived
        ? `Fees Waived · ${entries.length} sessions`
        : `Payment Confirmed · ${entries.length} sessions`,
      body: waived
        ? `${club.name}: your fees for ${entries.length} sessions were waived. Nothing to pay.`
        : `${club.name}: your payments for ${entries.length} sessions are settled.`,
      clubId: club.id,
      sessionId: first.session.id,
      replaceKey,
      mergeMode,
      sessionCount: entries.length,
      clubName: club.name,
    });
  });

  // -------------------------------------------------------------------------
  // 4. MEMBER ALERT: my share changed AFTER I had already paid (extra due / refund)
  // -------------------------------------------------------------------------
  sessions.forEach((session) => {
    if (!session.feeSplitFinalized) return;
    const club = clubById.get(session.clubId);
    if (!club) return;
    const myRsvp = (rsvpsBySessionId.get(session.id) || []).find(
      (r) => r.playerId === activePlayer.id
    );
    if (!myRsvp || (myRsvp.status !== 'going' && myRsvp.status !== 'late_out')) return;
    const adj = getRsvpAdjustment(myRsvp);
    if (!adj.kind) return;
    const amount = formatClubCurrency(adj.amount, club);
    pendingToQueue.push({
      occurredAtMs: toEpochMs(myRsvp.updatedAt) ?? undefined,
      dedupKey: `member_adjustment:${myRsvp.id}:${adj.kind}:${adj.amount.toFixed(2)}`,
      category: 'member_share_adjusted',
      title: `Your Share Changed · ${session.title}`,
      body:
        adj.kind === 'due'
          ? `${club.name}: after the split was recalculated you owe ${amount} more for ${session.title}. Tap to view.`
          : `${club.name}: after the split was recalculated you overpaid by ${amount} for ${session.title}. The host should refund you.`,
      clubId: club.id,
      sessionId: session.id,
      openPaymentOnClick: adj.kind === 'due',
    });
  });

  // -------------------------------------------------------------------------
  // 5. MEMBER ALERT: the organiser took me off a session I was going to.
  //    My own cancel never gets here (it keeps the row as out / late_out), so a vanished
  //    'going' row on an open session is the organiser's doing.
  // -------------------------------------------------------------------------
  if (prevSnapshot) {
    sessions.forEach((session) => {
      const club = clubById.get(session.clubId);
      if (!club) return;
      const hasRow = (rsvpsBySessionId.get(session.id) || []).some(
        (r) => r.playerId === activePlayer.id
      );
      if (hasRow) {
        // Back on the roster: a later removal is a new event.
        removeKeysByPrefix(`member_removed:${session.id}:`);
        return;
      }
      const isMember =
        hasPlayerJoinedClub(activePlayer, club.id) ||
        club.clubOwnerPlayerId === activePlayer.id;
      if (!isMember) return;
      if (session.feeSplitFinalized || session.bookingStatus === 'completed') return;
      if (isSessionCompletedOrPast(session, nowMs, resolveClubTimeZone(club.timezone))) return;
      // A list that came back empty (reconnect, listener restart) must not read as "removed from everything".
      if (!rsvps.some((r) => r.clubId === club.id)) return;
      const prevKey = Object.keys(prevSnapshot).find((k) => {
        const e = prevSnapshot[k];
        return (
          k.startsWith(MINE_PREFIX) &&
          e.sessionId === session.id &&
          e.playerId === activePlayer.id &&
          e.status === 'going'
        );
      });
      if (!prevKey) return;
      pendingToQueue.push({
        dedupKey: `member_removed:${session.id}:${prevKey}`,
        category: 'member_removed_from_session',
        title: `Removed From Session · ${session.title}`,
        body: `${club.name}: the organiser removed you from ${session.title} (${session.sessionDate}). You are not charged. You can sign up again while the session is open.`,
        clubId: club.id,
        sessionId: session.id,
      });
    });
  }

  // -------------------------------------------------------------------------
  // 6. MEMBER ALERT: I was given Free Session Pass(es).
  //    A pass count also moves when a pass is spent at finalize or handed back on reopen, so
  //    the change is netted against my own rows' pass use; only the remainder was a grant.
  //    Needs wallets confirmed loaded: before that an empty map would read as "0 passes".
  // -------------------------------------------------------------------------
  if (!input.walletsReady || !input.wallets) {
    // Keep what was last seen, so the next real comparison still has a baseline.
    Object.entries(prevSnapshot || {}).forEach(([k, entry]) => {
      if (k.startsWith(WALLET_PREFIX)) nextSnapshot[k] = entry;
    });
  } else {
    const wallets = input.wallets;
    clubs.forEach((club) => {
      const isMember =
        hasPlayerJoinedClub(activePlayer, club.id) ||
        club.clubOwnerPlayerId === activePlayer.id;
      if (!isMember) return;
      const passes = Math.max(
        0,
        Math.floor(wallets[makeClubWalletKey(club.id, activePlayer.id)]?.freeSessionPasses ?? 0)
      );
      const walletKey = `${WALLET_PREFIX}${club.id}`;
      nextSnapshot[walletKey] = {
        status: 'going',
        guestCount: 0,
        paidStatus: 'unpaid',
        paidMethod: '',
        feeShare: 0,
        playerName: '',
        playerId: activePlayer.id,
        sessionId: '',
        clubId: club.id,
        passes,
      };
      const prev = prevSnapshot;
      const prevPasses = prev?.[walletKey]?.passes;
      if (!prev || typeof prevPasses !== 'number') return;

      if (passes < prevPasses) removeKeysByPrefix(`member_pass:${club.id}:`);

      let consumed = 0;
      let restored = 0;
      const currentRowIds = new Set<string>();
      rsvps.forEach((r) => {
        if (r.playerId !== activePlayer.id || r.clubId !== club.id) return;
        currentRowIds.add(r.id);
        const was = Boolean(prev[`${MINE_PREFIX}${r.id}`]?.passApplied);
        const is = Boolean(r.walletPassApplied);
        if (is && !was) consumed += 1;
        else if (was && !is) restored += 1;
      });
      // A row that vanished while a pass sat on it: counted as handed back, which can only
      // under-announce, never invent a grant.
      Object.entries(prev).forEach(([k, e]) => {
        if (
          k.startsWith(MINE_PREFIX) &&
          e.clubId === club.id &&
          e.passApplied &&
          !currentRowIds.has(k.slice(MINE_PREFIX.length))
        ) {
          restored += 1;
        }
      });

      const granted = passes - prevPasses + consumed - restored;
      if (granted <= 0) return;
      pendingToQueue.push({
        dedupKey: `member_pass:${club.id}:${prevPasses}>${passes}`,
        category: 'member_pass_received',
        title: `Free Session Pass Received · ${club.name}`,
        body: `${club.name}: you received ${granted} Free Session Pass${
          granted === 1 ? '' : 'es'
        }, so you now have ${passes}. A pass covers your own seat in a session; a guest's share is still due.`,
        clubId: club.id,
        // Not about one session: the bell shows it without opening anything.
        sessionId: '',
      });
    });
  }

  return {
    pendingToQueue,
    nextSnapshot,
    notifiedKeys: keys,
    keysMutated,
  };
}
