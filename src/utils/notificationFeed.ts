import type { Club, Session, SessionRsvp } from '../types';
import { isSessionCompletedOrPast } from './badmintonLogic';
import { resolveClubTimeZone } from './clubTime';

export type NotificationCategory =
  | 'new_unjoined_session'
  | 'fees_finalized'
  | 'owner_player_joined'
  | 'owner_player_left'
  | 'owner_player_paid'
  | 'owner_guest_changed'
  | 'owner_session_full'
  | 'owner_join_request'
  | 'member_payment_update'
  | 'member_session_update'
  | 'member_session_cancelled'
  | 'member_added_to_session'
  | 'member_share_adjusted'
  | 'member_removed_from_session'
  | 'member_pass_received'
  | 'member_credit_received'
  | 'member_join_approved';

export interface AppNotificationItem {
  id: string;
  dedupKey: string;
  category: NotificationCategory;
  title: string;
  body: string;
  playerName?: string;
  clubId: string;
  /** Empty when the alert is not about one session that can still be opened. */
  sessionId: string;
  createdAtMs: number;
  /** When the underlying event really happened; the bell shows this, not the time it was noticed. */
  occurredAtMs?: number;
  /** When this browser noticed it: a bill from last year is still news to someone who just turned alerts on. */
  noticedAtMs?: number;
  read: boolean;
  openPaymentOnClick?: boolean;
  /** An alert without a session can lead to the club instead (a request to join it, say). */
  opensClub?: boolean;
  /** When set, updates/replaces an existing bell item or active toast with the same key instead of stacking duplicates. */
  replaceKey?: string;
  /** How back-to-back alerts sharing a `replaceKey` combine in the bell and toast stack. */
  mergeMode?: 'replace' | 'accumulate_paid' | 'accumulate_waived';
  /** Number of sessions rolled up into this alert (defaults to 1). */
  sessionCount?: number;
  /** Club display name used when merging back-to-back payment confirmations. */
  clubName?: string;
}

/** An alert the evaluator wants to show; the manager gives it an id, a time and "unread". */
export type QueuedNotification = Omit<AppNotificationItem, 'id' | 'createdAtMs' | 'read'>;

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
  if (items.length === 0) return items;
  const nowMs = ctx.nowMs ?? Date.now();
  const sessionById = new Map(ctx.sessions.map((s) => [s.id, s]));
  const clubById = new Map(ctx.clubs.map((c) => [c.id, c]));
  const myRsvpSessionIds = new Set(
    ctx.rsvps.filter((r) => r.playerId === ctx.activePlayerId).map((r) => r.sessionId)
  );
  const kept = items.filter((item) => {
    if (nowMs - Math.max(item.createdAtMs, item.noticedAtMs ?? 0) > NOTIFICATION_MAX_AGE_MS) return false;
    // About a club, a wallet or a cancelled session: there is no session to check it against.
    if (!item.sessionId) return true;
    const session = sessionById.get(item.sessionId);
    if (!session) return false;
    if (item.category === 'new_unjoined_session' && (item.sessionCount ?? 1) === 1) {
      if (myRsvpSessionIds.has(session.id)) return false;
      if (session.feeSplitFinalized || session.bookingStatus === 'completed') return false;
      const zone = resolveClubTimeZone(clubById.get(session.clubId)?.timezone);
      if (isSessionCompletedOrPast(session, nowMs, zone)) return false;
    }
    return true;
  });
  return kept.length === items.length ? items : kept;
}

/** Marks an alert read wherever it shows: the bell and the toast can hold it under different ids. */
export function markNotificationRead(
  feed: AppNotificationItem[],
  item: Pick<AppNotificationItem, 'id' | 'replaceKey'>
): AppNotificationItem[] {
  return feed.map((n) =>
    n.id === item.id || (item.replaceKey !== undefined && n.replaceKey === item.replaceKey)
      ? { ...n, read: true }
      : n
  );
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
