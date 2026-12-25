/**
 * Decides which alerts a person should get. Pure: it compares the lists on screen with the baseline
 * saved after the last look, and returns the alerts plus the next baseline.
 *
 * Rules that keep it sound:
 * - An alert is a CHANGE between the baseline and now. What was already announced is remembered in
 *   the baseline entry itself, so it cannot come back when an old dedup key is dropped.
 * - Nobody hears about their own action. The club's organiser gets no member alerts for that club,
 *   and changes made in this browser (`ownChanges`) move the baseline silently.
 * - Every entry carries the server's `updatedAt`. An older copy (a slower tab) is ignored.
 * - Something that is GONE is only announced once it stayed gone for a few seconds, because deleting
 *   a session removes its rows first and the session last.
 * - A club that has not loaded keeps its baseline untouched.
 */
import type { Club, ClubJoinRequest, Player, PlayerBenefitWallet, Session, SessionRsvp } from '../types';
import {
  formatClubCurrency,
  getRsvpAdjustment,
  getRsvpCashPaid,
  getRsvpGuestCount,
  getRsvpPartySize,
  getRsvpWalletLedger,
  hasPlayerJoinedClub,
  isSessionCompletedOrPast,
  makeClubWalletKey,
  parseReportedPartialAmount,
} from './badmintonLogic';
import { resolveClubTimeZone, toEpochMs } from './clubTime';
import type { QueuedNotification } from './notificationFeed';
import { indexOwnChanges, type OwnChange } from './ownChanges';
import { describeWalletPaidMethod } from './walletPreview';

export * from './notificationFeed';

/** One remembered thing: an RSVP row, a session, a club wallet or a join request. */
export interface RsvpSnapshotEntry {
  clubId: string;
  sessionId?: string;
  playerId?: string;
  playerName?: string;
  /** Server time of the copy this entry was taken from. */
  updatedAtMs?: number;
  /** First time this was noticed to be gone; it is announced only if it stays gone. */
  missingSinceMs?: number;

  // RSVP rows
  status?: SessionRsvp['status'];
  guestCount?: number;
  paidStatus?: SessionRsvp['paidStatus'];
  paidMethod?: string;
  feeShare?: number;
  /** Kept while a payment is reported: a newer copy with the same bill is a new report. */
  grossFeeShare?: number;
  cashPaidAmount?: number;
  /** The extra due or refund last told, as "due:3.00" ('' for none). */
  adjustment?: string;
  /** A refund first seen at this time while the row carries no fee: a reopen passes through that. */
  adjustmentSinceMs?: number;

  // Sessions
  title?: string;
  sessionFinalized?: boolean;
  /** False while the final cost still has to be told (undefined on entries saved by older versions). */
  feesAnnounced?: boolean;
  /** False while the session still has to be told as new: it was already full when first seen. */
  announced?: boolean;
  /** Organiser: whether it was full, for the "session is full" alert. */
  full?: boolean;
  bookingStatus?: Session['bookingStatus'];
  sessionDate?: string;
  startTime?: string;
  endTime?: string;
  venue?: string;
  courtNumbers?: string;

  // Club wallets
  passes?: number;
  credit?: number;
  /** Pass and credit use per row of mine, to tell a gift from one that was spent or handed back. */
  passRows?: string[];
  creditRows?: Record<string, number>;
  /** My own rows, on entries saved by older versions. */
  passApplied?: boolean;

  // Join requests
  requestedAt?: string;
}

const EVALUATED_CLUB_PREFIX = '__evaluated_club__:';
const MEMBER_CLUB_PREFIX = '__member_club__:';
const MINE_PREFIX = '__mine__:';
const SESSION_PREFIX = '__session__:';
const WALLET_PREFIX = '__wallet__:';
const REQUEST_PREFIX = '__request__:';

const CENT = 0.004;
/** How long something must stay gone before it counts as removed or cancelled. */
export const ABSENCE_CONFIRM_MS = 5_000;
/** How long after a request of mine disappeared joining the club still reads as "approved". */
const APPROVAL_WINDOW_MS = 60_000;
/** More alerts of one kind than this in a single look become one summary. */
const GROUP_ABOVE = 2;

export interface EvaluateNotificationsInput {
  activePlayer: Player;
  /** Signed-in account: tells rows I created for others, and rows others created for me. */
  authUid?: string;
  clubs: Club[];
  sessions: Session[];
  rsvps: SessionRsvp[];
  joinRequests?: readonly ClubJoinRequest[];
  /** Changes this person just made in this browser. */
  ownChanges?: readonly OwnChange[];
  prevSnapshot: Record<string, RsvpSnapshotEntry> | null;
  notifiedKeys: ReadonlySet<string>;
  canManageClubById: (clubId: string) => boolean;
  /** My wallets by `makeClubWalletKey`; only read once `walletsReady` says the server has answered. */
  wallets?: Record<string, PlayerBenefitWallet>;
  /** False until wallets are confirmed loaded: an empty map before then must never read as "0 passes". */
  walletsReady?: boolean;
  nowMs?: number;
}

export interface EvaluateNotificationsOutput {
  pendingToQueue: QueuedNotification[];
  nextSnapshot: Record<string, RsvpSnapshotEntry>;
  notifiedKeys: Set<string>;
  keysMutated: boolean;
  /** Look again after this long even if nothing changes (something is gone, but not for long enough). */
  recheckInMs?: number;
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** "Ali", "Ali and Ben", "Ali, Ben and 3 more" */
function listNames(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]}, ${names[1]} and ${names.length - 2} more`;
}

export function evaluateClubAndSessionNotifications(
  input: EvaluateNotificationsInput
): EvaluateNotificationsOutput {
  const { activePlayer, clubs, sessions, rsvps, prevSnapshot: prev, nowMs = Date.now() } = input;
  const me = activePlayer.id;
  const authUid = input.authUid || activePlayer.authUid || '';
  const own = indexOwnChanges(input.ownChanges ?? []);

  const keys = new Set<string>(input.notifiedKeys);
  let keysMutated = false;
  const remember = (key: string) => {
    if (keys.has(key)) return;
    keys.add(key);
    keysMutated = true;
  };

  const next: Record<string, RsvpSnapshotEntry> = {};
  const queue: QueuedNotification[] = [];
  let recheckInMs: number | undefined;
  const lookAgainIn = (ms: number) => {
    recheckInMs = Math.min(recheckInMs ?? Infinity, Math.max(ms, 500));
  };

  const clubById = new Map(clubs.map((c) => [c.id, c]));
  const sessionById = new Map(sessions.map((s) => [s.id, s]));
  const rowsBySession = new Map<string, SessionRsvp[]>();
  const myRowBySession = new Map<string, SessionRsvp>();
  const clubsWithRows = new Set<string>();
  rsvps.forEach((r) => {
    const list = rowsBySession.get(r.sessionId);
    if (list) list.push(r);
    else rowsBySession.set(r.sessionId, [r]);
    if (r.playerId === me) myRowBySession.set(r.sessionId, r);
    clubsWithRows.add(r.clubId);
  });

  // The person who runs the club hears about its players. A site admin only does for a club that
  // nobody owns, or they would be told about every join in every club.
  const runsClub = (club: Club): boolean =>
    club.clubOwnerPlayerId ? club.clubOwnerPlayerId === me : input.canManageClubById(club.id);

  const endedCache = new Map<string, boolean>();
  const hasEnded = (session: Session, club: Club | undefined): boolean => {
    let ended = endedCache.get(session.id);
    if (ended === undefined) {
      ended = isSessionCompletedOrPast(session, nowMs, resolveClubTimeZone(club?.timezone));
      endedCache.set(session.id, ended);
    }
    return ended;
  };
  /** Still ahead or under way, with its split not final. */
  const isOpen = (session: Session, club: Club | undefined): boolean =>
    !session.feeSplitFinalized && !hasEnded(session, club);

  const goingCountOf = (sessionId: string): number =>
    (rowsBySession.get(sessionId) ?? [])
      .filter((r) => r.status === 'going')
      .reduce((sum, r) => sum + getRsvpPartySize(r), 0);

  /** The server's time for this copy; the same on every tab and device. */
  const versionOf = (doc: { updatedAt?: unknown }): number | undefined =>
    toEpochMs(doc.updatedAt) ?? undefined;
  const stampFor = (doc: { updatedAt?: unknown }): string => String(versionOf(doc) ?? nowMs);
  const isOlderThan = (doc: { updatedAt?: unknown }, entry: RsvpSnapshotEntry | undefined): boolean => {
    const version = versionOf(doc);
    return version !== undefined && entry?.updatedAtMs !== undefined && version < entry.updatedAtMs;
  };

  const whenOf = (s: Pick<Session, 'sessionDate' | 'startTime' | 'endTime' | 'venue'>): string =>
    `${s.sessionDate} (${s.startTime}–${s.endTime} at ${s.venue})`;

  // ---------------------------------------------------------------------------------------------
  // Dedup keys that stopped being true: the same thing happening again is a new alert.
  // ---------------------------------------------------------------------------------------------
  const unpaidRows = new Set(
    rsvps.filter((r) => r.paidStatus === 'unpaid').map((r) => `${r.sessionId}:${r.playerId}`)
  );
  const reopenedOrOpen = new Set(sessions.filter((s) => !s.feeSplitFinalized).map((s) => s.id));
  Array.from(keys).forEach((key) => {
    const [kind, first = '', second = ''] = key.split(':');
    const outdated =
      (kind === 'member_fees_finalized' && reopenedOrOpen.has(first)) ||
      (kind === 'member_removed' && myRowBySession.has(first)) ||
      ((kind === 'owner_paid_seen' || kind === 'owner_pending_paid') &&
        unpaidRows.has(`${first}:${second}`));
    if (!outdated) return;
    keys.delete(key);
    keysMutated = true;
  });

  // ---------------------------------------------------------------------------------------------
  // Which clubs were looked at before, and what to keep for clubs that are not loaded right now
  // ---------------------------------------------------------------------------------------------
  const runBefore = new Set<string>();
  const memberBefore = new Set<string>();
  Object.entries(prev ?? {}).forEach(([key, entry]) => {
    if (key.startsWith(EVALUATED_CLUB_PREFIX)) runBefore.add(entry.clubId);
    else if (key.startsWith(MEMBER_CLUB_PREFIX)) memberBefore.add(entry.clubId);
    if (entry.clubId && !clubById.has(entry.clubId) && hasPlayerJoinedClub(activePlayer, entry.clubId)) {
      next[key] = entry;
    }
  });
  clubs.forEach((club) => {
    if (runsClub(club)) next[`${EVALUATED_CLUB_PREFIX}${club.id}`] = { clubId: club.id };
    if (hasPlayerJoinedClub(activePlayer, club.id)) {
      next[`${MEMBER_CLUB_PREFIX}${club.id}`] = { clubId: club.id };
    }
  });

  // =============================================================================================
  // ORGANISER: players joining, leaving, changing guests and reporting payments
  // =============================================================================================
  interface RosterChange {
    club: Club;
    session: Session;
    row: SessionRsvp;
  }
  const joins = new Map<string, RosterChange[]>();
  const leaves = new Map<string, RosterChange[]>();
  const changedByOthers = new Set<string>();
  const pushTo = <T,>(map: Map<string, T[]>, key: string, value: T) => {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  };

  interface PaidReport {
    club: Club;
    row: SessionRsvp;
    sessionTitle: string;
    reported: number;
    isPartial: boolean;
    seenKey: string;
    dedupKey: string;
    isNew: boolean;
  }
  const paidReports = new Map<string, PaidReport[]>();

  rsvps.forEach((r) => {
    const club = clubById.get(r.clubId);
    if (!club || !runsClub(club)) return;
    const session = sessionById.get(r.sessionId);
    const before = prev?.[r.id];
    if (before && isOlderThan(r, before)) {
      next[r.id] = before;
      return;
    }
    const guests = getRsvpGuestCount(r);
    // Only rows that can still lead to an alert: a paid bill of a finished split cannot.
    if ((session && !session.feeSplitFinalized) || (r.paidStatus !== 'paid' && r.feeShare > CENT)) {
      next[r.id] = {
        clubId: r.clubId,
        sessionId: r.sessionId,
        playerId: r.playerId,
        status: r.status,
        guestCount: guests,
        paidStatus: r.paidStatus,
        paidMethod: r.paidMethod,
        feeShare: r.feeShare,
        updatedAtMs: versionOf(r),
        ...(r.paidStatus === 'pending_approval'
          ? { grossFeeShare: r.grossFeeShare ?? 0, playerName: r.playerName }
          : {}),
      };
    }
    if (r.playerId === me) return;
    const isMyDoing = own.row(r.id, r);

    if (r.paidStatus === 'pending_approval' && r.feeShare > 0) {
      const method = r.paidMethod || '';
      const partial = parseReportedPartialAmount(method);
      const isPartial = partial !== null && partial < r.feeShare - CENT;
      const signature = `${r.sessionId}:${r.playerId}:${r.feeShare.toFixed(2)}:${method}`;
      const seenKey = `owner_paid_seen:${signature}`;
      const dedupKey = `owner_pending_paid:${signature}`;
      const sameAsBefore =
        before?.paidStatus === 'pending_approval' &&
        before.paidMethod === r.paidMethod &&
        Math.abs((before.feeShare ?? 0) - r.feeShare) <= CENT;
      // Turned down on my other device and reported again before this one looked: the row reads the
      // same, only newer. A changed bill or name also makes it newer, and is not a report.
      const version = versionOf(r);
      const isRepeat =
        sameAsBefore &&
        version !== undefined &&
        before.updatedAtMs !== undefined &&
        version > before.updatedAtMs &&
        before.grossFeeShare === (r.grossFeeShare ?? 0) &&
        before.playerName === r.playerName;
      pushTo(paidReports, `${club.id}::${r.playerId}`, {
        club,
        row: r,
        sessionTitle: session?.title || 'Club Session',
        reported: isPartial && partial !== null ? partial : r.feeShare,
        isPartial,
        seenKey,
        dedupKey,
        isNew:
          !isMyDoing &&
          (isRepeat || (!sameAsBefore && !keys.has(seenKey) && !keys.has(dedupKey))),
      });
    }

    // Players can only join, leave or change guests while the session is open.
    if (!prev || !session || !isOpen(session, club)) return;
    const wasGoing = before?.status === 'going';
    const isGoing = r.status === 'going';
    if (!before) {
      const sessionBefore = prev[`${SESSION_PREFIX}${session.id}`];
      // The first look at a club, or a split that was reopened, only records who is there.
      if (!runBefore.has(club.id) || sessionBefore?.sessionFinalized) return;
      // I added this player, here or on my other device.
      if (isMyDoing || (authUid && r.ownerId === authUid)) return;
      changedByOthers.add(session.id);
      if (isGoing) pushTo(joins, session.id, { club, session, row: r });
      // Joined and left again since the last look: only worth telling when it left a fee behind.
      else if (r.status === 'late_out') pushTo(leaves, session.id, { club, session, row: r });
      return;
    }
    const guestsBefore = before.guestCount ?? 0;
    if (isMyDoing || (wasGoing === isGoing && (!isGoing || guests === guestsBefore))) return;
    changedByOthers.add(session.id);
    if (!wasGoing) {
      pushTo(joins, session.id, { club, session, row: r });
    } else if (!isGoing) {
      pushTo(leaves, session.id, { club, session, row: r });
    } else {
      // Still going, only the number of guests changed: say that, not "joined"
      const added = guests > guestsBefore;
      const delta = Math.abs(guests - guestsBefore);
      queue.push({
        occurredAtMs: versionOf(r),
        dedupKey: `owner_snap_guests:${r.id}:${guestsBefore}>${guests}:${stampFor(r)}`,
        category: 'owner_guest_changed',
        title: `${r.playerName} ${added ? 'Added' : 'Removed'} ${plural(delta, 'Guest')}`,
        body: `${r.playerName} ${added ? 'added' : 'removed'} ${plural(delta, 'guest')} for "${session.title}" (${club.name}). Now bringing ${guests}.`,
        playerName: r.playerName,
        clubId: club.id,
        sessionId: session.id,
      });
    }
  });

  const queueRoster = (changes: RosterChange[], kind: 'joined' | 'left') => {
    const { club, session } = changes[0];
    const base = {
      category: kind === 'joined' ? ('owner_player_joined' as const) : ('owner_player_left' as const),
      clubId: club.id,
      sessionId: session.id,
    };
    if (changes.length > GROUP_ABOVE) {
      queue.push({
        ...base,
        occurredAtMs: Math.max(...changes.map((c) => versionOf(c.row) ?? 0)) || undefined,
        dedupKey: `owner_snap_${kind}_many:${session.id}:${changes
          .map((c) => `${c.row.id}@${stampFor(c.row)}`)
          .sort()
          .join('|')}`,
        title: `${changes.length} Players ${kind === 'joined' ? 'Joined' : 'Left'} · ${session.title}`,
        body: `${listNames(changes.map((c) => c.row.playerName))} ${kind} "${session.title}" (${club.name}).`,
      });
      return;
    }
    changes.forEach(({ row }) => {
      const guests = getRsvpGuestCount(row);
      const withGuests = kind === 'joined' && guests > 0 ? ` (+${plural(guests, 'guest')})` : '';
      const lateNote =
        row.status === 'late_out'
          ? ` (Late withdrawal · ${row.penaltyPercentApplied}% fee applies)`
          : '';
      queue.push({
        ...base,
        occurredAtMs: versionOf(row),
        dedupKey:
          kind === 'joined'
            ? `owner_snap_joined:${row.id}:${guests}:${stampFor(row)}`
            : `owner_snap_left:${row.id}:${row.status}:${stampFor(row)}`,
        title: `${row.playerName} ${kind === 'joined' ? 'Joined' : 'Left'} Session`,
        body: `${row.playerName}${withGuests} ${kind} "${session.title}" (${club.name})${lateNote}.`,
        playerName: row.playerName,
      });
    });
  };
  joins.forEach((changes) => queueRoster(changes, 'joined'));
  leaves.forEach((changes) => queueRoster(changes, 'left'));

  // At most ONE alert per player and club, and only when one of their reports is new. Several
  // players waiting at the first look are one summary: the host just turned alerts on.
  const freshReports = Array.from(paidReports.values()).filter((list) => list.some((e) => e.isNew));
  paidReports.forEach((list) => list.forEach((e) => remember(e.seenKey)));
  const reportsByClub = new Map<string, PaidReport[][]>();
  freshReports.forEach((list) => pushTo(reportsByClub, list[0].club.id, list));
  reportsByClub.forEach((players) => {
    const club = players[0][0].club;
    const money = (amount: number) => formatClubCurrency(Number(amount.toFixed(2)), club);
    if (!prev && players.length > GROUP_ABOVE) {
      const all = players.flat();
      queue.push({
        dedupKey: `owner_pending_paid_summary:${club.id}:${all.map((e) => e.seenKey).sort().join('|')}`,
        category: 'owner_player_paid',
        title: `${players.length} Players Pressed Paid · ${club.name}`,
        body: `${listNames(players.map((list) => list[0].row.playerName))} reported ${money(
          all.reduce((sum, e) => sum + e.reported, 0)
        )} in total (${club.name}). Tap to verify receipt.`,
        clubId: club.id,
        sessionId: all[0].row.sessionId,
        sessionCount: all.length,
      });
      return;
    }
    players.forEach((list) => {
      const sorted = [...list].sort(
        (a, b) =>
          (versionOf(b.row) ?? 0) - (versionOf(a.row) ?? 0) ||
          a.row.sessionId.localeCompare(b.row.sessionId)
      );
      const first = sorted[0];
      const name = first.row.playerName;
      const base = {
        category: 'owner_player_paid' as const,
        playerName: name,
        clubId: club.id,
        sessionId: first.row.sessionId,
        occurredAtMs: versionOf(first.row),
        replaceKey: `owner_player_paid:${club.id}:${first.row.playerId}`,
        mergeMode: 'replace' as const,
        sessionCount: sorted.length,
      };
      if (sorted.length === 1) {
        const owed = money(first.row.feeShare);
        const method = describeWalletPaidMethod(first.row.paidMethod, money) || 'Reported Paid';
        queue.push({
          ...base,
          dedupKey: `${first.dedupKey}:${stampFor(first.row)}`,
          title: first.isPartial
            ? `${name} Reported Partial Paid (${money(first.reported)})`
            : `${name} Pressed Paid (${owed})`,
          body: first.isPartial
            ? `${name} reported a partial payment of ${money(first.reported)} toward ${owed} owed for "${first.sessionTitle}" (${club.name}). Tap to record receipt.`
            : `${name} marked ${owed} as paid (${method}) for "${first.sessionTitle}" (${club.name}). Tap to verify receipt.`,
        });
        return;
      }
      const total = money(sorted.reduce((sum, e) => sum + e.reported, 0));
      const allPartial = sorted.every((e) => e.isPartial);
      const anyPartial = sorted.some((e) => e.isPartial);
      const shown = sorted.slice(0, 2).map((e) => `"${e.sessionTitle}"`).join(', ');
      const more = sorted.length > 2 ? ` +${sorted.length - 2} more` : '';
      queue.push({
        ...base,
        dedupKey: `owner_pending_paid_batch:${club.id}:${first.row.playerId}:${sorted
          .map((e) => `${e.seenKey}@${stampFor(e.row)}`)
          .sort()
          .join('|')}`,
        title: `${name} ${allPartial ? 'Reported Partial Paid' : 'Pressed Paid'} (${total} · ${sorted.length} sessions)`,
        body: `${name} marked ${total} as paid across ${sorted.length} sessions (${shown}${more}) in ${club.name}${
          anyPartial ? ' (includes partial payment)' : ''
        }. Tap to verify receipt.`,
      });
    });
  });

  // Join requests. An entry stays after its request is gone; asking again later has a new time.
  const newRequests = new Map<string, ClubJoinRequest[]>();
  Object.entries(prev ?? {}).forEach(([key, entry]) => {
    const requestedMs = entry.requestedAt ? Date.parse(entry.requestedAt) : NaN;
    if (key.startsWith(REQUEST_PREFIX) && entry.playerId !== me && nowMs - requestedMs < 90 * 86_400_000) {
      next[key] = entry;
    }
  });
  (input.joinRequests ?? []).forEach((request) => {
    const club = clubById.get(request.clubId);
    if (request.playerId === me || !club || !runsClub(club)) return;
    const entryKey = `${REQUEST_PREFIX}${request.id}`;
    const known = prev?.[entryKey]?.requestedAt === request.requestedAt;
    next[entryKey] = { clubId: club.id, playerId: request.playerId, requestedAt: request.requestedAt };
    if (!known) pushTo(newRequests, club.id, request);
  });
  newRequests.forEach((requests, clubId) => {
    const club = clubById.get(clubId)!;
    const base = { category: 'owner_join_request' as const, clubId, sessionId: '', opensClub: true };
    if (requests.length > GROUP_ABOVE) {
      queue.push({
        ...base,
        dedupKey: `owner_join_requests:${clubId}:${requests.map((r) => `${r.playerId}@${r.requestedAt}`).sort().join('|')}`,
        title: `${requests.length} Join Requests · ${club.name}`,
        body: `${listNames(requests.map((r) => r.playerName))} asked to join ${club.name}.`,
      });
      return;
    }
    requests.forEach((r) =>
      queue.push({
        ...base,
        occurredAtMs: Date.parse(r.requestedAt) || undefined,
        dedupKey: `owner_join_request:${r.id}:${r.requestedAt}`,
        title: `${r.playerName} Asked To Join · ${club.name}`,
        body: `${r.playerName} asked to join ${club.name}. Accept or decline on the club's page.`,
        playerName: r.playerName,
      })
    );
  });

  // =============================================================================================
  // EVERY SESSION: remember it, and tell a member what the host changed
  // =============================================================================================
  interface MyBill {
    club: Club;
    session: Session;
    row: SessionRsvp;
  }
  const newSessions = new Map<string, { club: Club; session: Session; spotOpened: boolean }[]>();
  const newBills = new Map<string, MyBill[]>();
  const confirmed = new Map<string, MyBill[]>();
  const waived = new Map<string, MyBill[]>();
  const rejected = new Map<string, (MyBill & { amount: number })[]>();

  sessions.forEach((session) => {
    const club = clubById.get(session.clubId);
    if (!club) return;
    const running = runsClub(club);
    const member = hasPlayerJoinedClub(activePlayer, club.id);
    const row = myRowBySession.get(session.id);
    if (!running && !member && !row) return;

    const entryKey = `${SESSION_PREFIX}${session.id}`;
    const before = prev?.[entryKey];
    const mineKey = row ? `${MINE_PREFIX}${row.id}` : '';
    const mineBefore = row ? prev?.[mineKey] : undefined;
    if (isOlderThan(session, before) || (row && isOlderThan(row, mineBefore))) {
      if (before) next[entryKey] = before;
      if (mineBefore) next[mineKey] = mineBefore;
      return;
    }

    const open = isOpen(session, club);
    const isFull = session.maxPlayers > 0 && goingCountOf(session.id) >= session.maxPlayers;
    const entry: RsvpSnapshotEntry = {
      clubId: club.id,
      sessionId: session.id,
      sessionFinalized: session.feeSplitFinalized,
      updatedAtMs: versionOf(session),
    };
    if (open) {
      Object.assign(entry, {
        title: session.title,
        bookingStatus: session.bookingStatus,
        sessionDate: session.sessionDate,
        startTime: session.startTime,
        endTime: session.endTime,
        venue: session.venue,
        courtNumbers: session.courtNumbers,
        announced: true,
        ...(running ? { full: isFull } : {}),
      });
    }
    next[entryKey] = entry;
    const adjustment = row ? getRsvpAdjustment(row) : null;
    const adjustmentSignature =
      session.feeSplitFinalized && adjustment?.kind
        ? `${adjustment.kind}:${adjustment.amount.toFixed(2)}`
        : '';
    if (row) {
      next[mineKey] = {
        clubId: club.id,
        sessionId: session.id,
        playerId: me,
        status: row.status,
        guestCount: getRsvpGuestCount(row),
        paidStatus: row.paidStatus,
        paidMethod: row.paidMethod,
        feeShare: row.feeShare,
        cashPaidAmount: getRsvpCashPaid(row),
        adjustment: adjustmentSignature,
        updatedAtMs: versionOf(row),
      };
    }

    // Organiser: somebody else's join or guest change just filled it
    if (running) {
      if (
        open &&
        isFull &&
        prev &&
        before?.full !== true &&
        runBefore.has(club.id) &&
        changedByOthers.has(session.id)
      ) {
        const latest = Math.max(0, ...(rowsBySession.get(session.id) ?? []).map((r) => versionOf(r) ?? 0));
        queue.push({
          dedupKey: `owner_session_full:${session.id}:${latest || nowMs}`,
          category: 'owner_session_full',
          title: `Session Full · ${session.title}`,
          body: `"${session.title}" (${club.name}) now has ${goingCountOf(session.id)}/${session.maxPlayers} players. New sign-ups are blocked until someone leaves.`,
          clubId: club.id,
          sessionId: session.id,
        });
      }
      // The organiser made every other change to this club's sessions and bills themselves.
      return;
    }
    // Something I changed as a site admin
    const isMyDoing = own.session(session.id);

    // --- A session I can join ------------------------------------------------------------------
    if (open && !row && member && !isMyDoing) {
      const alreadyTold =
        (before !== undefined && before.announced !== false) ||
        keys.has(`member_new_unjoined_session:${session.id}`) ||
        (Boolean(authUid) && session.ownerId === authUid);
      if (!alreadyTold) {
        if (isFull) entry.announced = false;
        else pushTo(newSessions, club.id, { club, session, spotOpened: before?.announced === false });
      }
    }
    if (!row) return;

    // --- The host put me on the list -----------------------------------------------------------
    if (
      open &&
      row.status === 'going' &&
      !mineBefore &&
      memberBefore.has(club.id) &&
      !isMyDoing &&
      !own.row(row.id, row) &&
      authUid &&
      row.ownerId &&
      row.ownerId !== authUid
    ) {
      queue.push({
        occurredAtMs: versionOf(row),
        dedupKey: `member_added:${row.id}:${stampFor(row)}`,
        category: 'member_added_to_session',
        title: `Added To Session · ${session.title}`,
        body: `${club.name}: the host added you to ${session.title} on ${whenOf(session)}. Can't make it? Leave the session so someone else can play.`,
        clubId: club.id,
        sessionId: session.id,
      });
    }

    // --- The split is final: told once per finalization ------------------------------------------
    const ledger = getRsvpWalletLedger(row);
    if (session.feeSplitFinalized && (row.status === 'going' || row.status === 'late_out')) {
      const told = before?.sessionFinalized === true && before.feesAnnounced !== false;
      // Rows are charged one at a time: until mine is, there is nothing true to say about it.
      const charged = row.feeShare > CENT || row.paidStatus === 'paid' || ledger.grossFeeShare > CENT;
      entry.feesAnnounced = told || charged;
      const owes = row.paidStatus === 'unpaid' && row.feeShare > CENT;
      const key = `member_fees_finalized:${session.id}:${row.feeShare.toFixed(2)}`;
      if (!told && charged && !isMyDoing && !keys.has(key) && (before !== undefined || owes)) {
        // A bill from before the first look is only news while it is still open.
        if (!prev) pushTo(newBills, club.id, { club, session, row });
        else queueFinalCost({ club, session, row });
      }
    }

    // --- My payment, as the host settled it ------------------------------------------------------
    const wasFinal =
      session.feeSplitFinalized && before?.sessionFinalized === true && before.feesAnnounced !== false;
    if (mineBefore && !isMyDoing) {
      const paidBefore = mineBefore.cashPaidAmount ?? 0;
      const paidNow = getRsvpCashPaid(row);
      const feeBefore = mineBefore.feeShare ?? 0;
      const byClubRules = row.paidMethod === 'Club Owner' || row.paidMethod === 'Owner Excluded';
      // A site admin who settled their own bill in somebody else's club
      const settledByMe = own.row(row.id, row);
      if (row.paidStatus === 'paid') {
        if (
          mineBefore.paidStatus !== 'paid' &&
          !byClubRules &&
          !settledByMe &&
          (mineBefore.paidStatus === 'pending_approval' || wasFinal)
        ) {
          const isWaived = (row.paidMethod || '').startsWith('Fee Waived');
          pushTo(isWaived ? waived : confirmed, club.id, { club, session, row });
        }
      } else if (row.paidStatus === 'unpaid') {
        if (mineBefore.paidStatus === 'pending_approval' && row.paidMethod === 'Rejected') {
          const amount =
            parseReportedPartialAmount(mineBefore.paidMethod || '') ??
            (row.feeShare > 0 ? row.feeShare : feeBefore);
          pushTo(rejected, club.id, { club, session, row, amount });
        } else if (paidNow > paidBefore + CENT) {
          if (settledByMe) return;
          queue.push({
            occurredAtMs: versionOf(row),
            dedupKey: `member_payment:${row.id}:partial:${paidNow.toFixed(2)}:${row.feeShare.toFixed(2)}:${stampFor(row)}`,
            category: 'member_payment_update',
            title: `Partial Payment Confirmed · ${session.title}`,
            body: `${club.name}: ${formatClubCurrency(paidNow, club)} confirmed paid for ${session.title} (${session.sessionDate}). Remaining due: ${formatClubCurrency(row.feeShare, club)}.`,
            clubId: club.id,
            sessionId: session.id,
            openPaymentOnClick: row.feeShare > 0,
          });
        } else if (
          // A reopen clears each row before the session itself opens: 0 is not a new balance.
          wasFinal &&
          row.feeShare > CENT &&
          (mineBefore.paidStatus === 'paid' ||
            (mineBefore.paidStatus === 'unpaid' && Math.abs(row.feeShare - feeBefore) > CENT))
        ) {
          const due = formatClubCurrency(row.feeShare, club);
          queue.push({
            occurredAtMs: versionOf(row),
            dedupKey: `member_payment:${row.id}:edited:${row.feeShare.toFixed(2)}:${stampFor(row)}`,
            category: 'member_payment_update',
            title: `Balance Updated · ${session.title}`,
            body:
              mineBefore.paidStatus === 'paid'
                ? `${club.name}: the host changed your bill for ${session.title} (${session.sessionDate}). You now have ${due} to pay.`
                : `${club.name}: your remaining share for ${session.title} (${session.sessionDate}) is now ${due}.`,
            clubId: club.id,
            sessionId: session.id,
            openPaymentOnClick: true,
          });
        }
      }
    }

    // --- My share changed AFTER I had paid: extra due, or a refund ---------------------------------
    const mine = next[mineKey];
    if (adjustment?.kind && adjustmentSignature && row.status !== 'out') {
      const legacyKey = `member_adjustment:${row.id}:${adjustmentSignature}`;
      const told =
        mineBefore?.adjustment !== undefined
          ? mineBefore.adjustment === adjustmentSignature
          : keys.has(legacyKey);
      // Reopening clears the share first, so a full refund with no share left has to last a moment.
      const mayBeReopening = adjustment.kind === 'refund' && ledger.grossFeeShare <= CENT;
      const since = mineBefore?.adjustmentSinceMs ?? nowMs;
      if (!told && !isMyDoing && prev && mayBeReopening && nowMs - since < ABSENCE_CONFIRM_MS) {
        mine.adjustment = mineBefore?.adjustment ?? '';
        mine.adjustmentSinceMs = since;
        lookAgainIn(ABSENCE_CONFIRM_MS - (nowMs - since));
      } else if (!told && !isMyDoing) {
        remember(legacyKey);
        const amount = formatClubCurrency(adjustment.amount, club);
        queue.push({
          occurredAtMs: versionOf(row),
          dedupKey: `${legacyKey}:${stampFor(row)}`,
          category: 'member_share_adjusted',
          title: `Your Share Changed · ${session.title}`,
          body:
            adjustment.kind === 'due'
              ? `${club.name}: after the split was recalculated you owe ${amount} more for ${session.title}. Tap to view.`
              : `${club.name}: after the split was recalculated you overpaid by ${amount} for ${session.title}. The host should refund you.`,
          clubId: club.id,
          sessionId: session.id,
          openPaymentOnClick: adjustment.kind === 'due',
        });
      }
    }

    // --- Courts, time or venue of a session I am going to --------------------------------------------
    if (before && open && row.status === 'going' && !isMyDoing) {
      const changes: string[] = [];
      const wasBooked = before.bookingStatus !== undefined && before.bookingStatus !== 'pending';
      const courts = session.courtNumbers ? ` (${session.courtNumbers})` : '';
      if (before.bookingStatus === 'pending' && session.bookingStatus !== 'pending') {
        changes.push(`courts are now booked${courts}`);
      } else if (wasBooked && session.bookingStatus === 'pending') {
        changes.push('the court booking is no longer confirmed');
      } else if (
        wasBooked &&
        before.courtNumbers !== undefined &&
        session.courtNumbers &&
        before.courtNumbers !== session.courtNumbers
      ) {
        changes.push(`courts are now ${session.courtNumbers}`);
      }
      if (
        before.sessionDate !== undefined &&
        (before.sessionDate !== session.sessionDate ||
          before.startTime !== session.startTime ||
          before.endTime !== session.endTime)
      ) {
        changes.push(`time is now ${session.sessionDate} ${session.startTime}–${session.endTime}`);
      }
      if (before.venue !== undefined && before.venue !== session.venue) {
        changes.push(`venue is now ${session.venue}`);
      }
      if (changes.length > 0) {
        queue.push({
          occurredAtMs: versionOf(session),
          dedupKey: `member_session_update:${session.id}:${session.bookingStatus}|${session.sessionDate}|${session.startTime}|${session.endTime}|${session.venue}|${session.courtNumbers}:${stampFor(session)}`,
          category: 'member_session_update',
          title: `Session Updated · ${session.title}`,
          body: `${club.name}: for ${session.title}, ${changes.join('; ')}.`,
          clubId: club.id,
          sessionId: session.id,
        });
      }
    }
  });

  function queueFinalCost({ club, session, row }: MyBill) {
    const share = formatClubCurrency(row.feeShare, club);
    const method = describeWalletPaidMethod(row.paidMethod, (n) => formatClubCurrency(n, club));
    const owes = row.feeShare > CENT && row.paidStatus === 'unpaid';
    const outcome = owes
      ? `Your share is ${share}. Tap to view & settle.`
      : row.paidStatus === 'pending_approval'
      ? `Your payment of ${share} is waiting for the host to confirm.`
      : row.feeShare > CENT
      ? `Your share of ${share} is settled. ${method}.`
      : `You have nothing to pay. ${method}.`;
    queue.push({
      occurredAtMs: versionOf(session),
      dedupKey: `member_fees_finalized:${session.id}:${row.feeShare.toFixed(2)}`,
      category: 'fees_finalized',
      title: `Session Fees Finalized · ${session.title}`,
      body: `${club.name}: the costs of ${session.title} (${session.sessionDate}) are final. ${outcome}`,
      clubId: club.id,
      sessionId: session.id,
      openPaymentOnClick: owes,
      // Finalized again after a reopen: the new amount takes the old one's place in the bell.
      replaceKey: `member_fees:${session.id}`,
      mergeMode: 'replace',
    });
  }
  newBills.forEach((bills) => {
    if (bills.length <= GROUP_ABOVE) {
      bills.forEach(queueFinalCost);
      return;
    }
    const { club } = bills[0];
    bills.forEach((b) => remember(`member_fees_finalized:${b.session.id}:${b.row.feeShare.toFixed(2)}`));
    queue.push({
      dedupKey: `member_open_bills:${club.id}:${bills.map((b) => b.row.id).sort().join('|')}`,
      category: 'fees_finalized',
      title: `${bills.length} Open Bills · ${club.name}`,
      body: `${club.name}: you have ${bills.length} sessions to pay, ${formatClubCurrency(
        Number(bills.reduce((sum, b) => sum + b.row.feeShare, 0).toFixed(2)),
        club
      )} in total. Tap to view & settle.`,
      clubId: club.id,
      sessionId: bills[0].session.id,
      openPaymentOnClick: true,
      sessionCount: bills.length,
    });
  });

  newSessions.forEach((list) => {
    const { club } = list[0];
    const base = { category: 'new_unjoined_session' as const, clubId: club.id, openPaymentOnClick: false };
    if (list.length > GROUP_ABOVE) {
      const byDate = [...list].sort((a, b) =>
        `${a.session.sessionDate} ${a.session.startTime}`.localeCompare(
          `${b.session.sessionDate} ${b.session.startTime}`
        )
      );
      list.forEach(({ session }) => remember(`member_new_unjoined_session:${session.id}`));
      queue.push({
        ...base,
        dedupKey: `member_new_sessions:${club.id}:${list.map(({ session }) => session.id).sort().join('|')}`,
        title: `${list.length} New Sessions · ${club.name}`,
        body: `${listNames(byDate.map(({ session }) => session.title))} are open. The first is on ${whenOf(byDate[0].session)}.`,
        sessionId: byDate[0].session.id,
        sessionCount: list.length,
      });
      return;
    }
    list.forEach(({ session, spotOpened }) =>
      queue.push({
        ...base,
        occurredAtMs: spotOpened ? undefined : toEpochMs(session.createdAt) ?? undefined,
        dedupKey: `member_new_unjoined_session:${session.id}`,
        title: `${spotOpened ? 'Spot Open' : 'New Session'} · ${club.name}`,
        body: spotOpened
          ? `${session.title} on ${whenOf(session)} has a free spot now.`
          : `${session.title} on ${whenOf(session)} — You haven't joined yet.`,
        sessionId: session.id,
      })
    );
  });

  // Several bills settled at once are one alert, not a burst.
  const latestOf = (bills: MyBill[]): number | undefined =>
    Math.max(0, ...bills.map((b) => versionOf(b.row) ?? 0)) || undefined;
  const signatureOf = (bills: MyBill[]): string =>
    bills.map((b) => `${b.row.id}:${stampFor(b.row)}`).sort().join('|');
  const queueSettled = (bills: MyBill[], kind: 'paid' | 'waived') => {
    const { club, session, row } = bills[0];
    const many = bills.length > 1;
    const about = `${session.title} (${session.sessionDate})`;
    const method = describeWalletPaidMethod(row.paidMethod, (n) => formatClubCurrency(n, club));
    queue.push({
      occurredAtMs: latestOf(bills),
      dedupKey: many
        ? `member_payment_batch:${club.id}:${kind}:${signatureOf(bills)}`
        : `member_payment:${row.id}:paid:${stampFor(row)}`,
      category: 'member_payment_update',
      title:
        kind === 'waived'
          ? many
            ? `Fees Waived · ${bills.length} sessions`
            : `Fee Waived · ${session.title}`
          : `Payment Confirmed · ${many ? `${bills.length} sessions` : session.title}`,
      body:
        kind === 'waived'
          ? `${club.name}: your ${many ? `fees for ${bills.length} sessions were` : `fee for ${about} was`} waived. Nothing to pay.`
          : many
          ? `${club.name}: your payments for ${bills.length} sessions are settled.`
          : `${club.name}: your payment for ${about} is settled${method ? `. ${method}` : ''}.`,
      clubId: club.id,
      sessionId: session.id,
      replaceKey: kind === 'waived' ? `member_payment_waived:${club.id}` : `member_payment_confirmed:${club.id}`,
      mergeMode: kind === 'waived' ? 'accumulate_waived' : 'accumulate_paid',
      sessionCount: bills.length,
      clubName: club.name,
    });
  };
  confirmed.forEach((bills) => queueSettled(bills, 'paid'));
  waived.forEach((bills) => queueSettled(bills, 'waived'));
  rejected.forEach((bills) => {
    const { club, session, row } = bills[0];
    const total = formatClubCurrency(Number(bills.reduce((sum, b) => sum + b.amount, 0).toFixed(2)), club);
    const many = bills.length > 1;
    queue.push({
      occurredAtMs: latestOf(bills),
      dedupKey: many
        ? `member_payment_batch:${club.id}:rejected:${signatureOf(bills)}`
        : `member_payment:${row.id}:rejected:${stampFor(row)}`,
      category: 'member_payment_update',
      title: `Payment Not Received · ${many ? `${bills.length} sessions` : session.title}`,
      body: `${club.name}: the host could not verify your payment of ${total} for ${
        many ? `${bills.length} sessions` : session.title
      }. Please check the transfer and pay again.`,
      clubId: club.id,
      sessionId: session.id,
      openPaymentOnClick: true,
      sessionCount: bills.length,
    });
  });

  // =============================================================================================
  // GONE: the host took me off a session, or deleted it. My own cancel keeps the row (out / late_out).
  // =============================================================================================
  Object.entries(prev ?? {}).forEach(([key, entry]) => {
    if (!key.startsWith(MINE_PREFIX) || !entry.sessionId || key in next) return;
    const club = clubById.get(entry.clubId);
    if (!club || runsClub(club) || !hasPlayerJoinedClub(activePlayer, club.id)) return;
    if (entry.status !== 'going' || myRowBySession.has(entry.sessionId)) return;
    const rowId = key.slice(MINE_PREFIX.length);
    if (own.removedRow(rowId) || own.session(entry.sessionId)) return;
    // Never confirmed by the server: my own sign-up failed and was taken back.
    if (entry.updatedAtMs === undefined && own.row(rowId, undefined)) return;
    const session = sessionById.get(entry.sessionId);
    const sessionKey = `${SESSION_PREFIX}${entry.sessionId}`;
    const before = prev?.[sessionKey];
    // What the session was like: still there and open, or remembered as open and now deleted.
    const known: Pick<Session, 'title' | 'sessionDate' | 'startTime' | 'endTime' | 'venue'> | null = session
      ? isOpen(session, club)
        ? session
        : null
      : before?.sessionFinalized === false && before.sessionDate && before.startTime && before.endTime
      ? {
          title: before.title || 'your session',
          sessionDate: before.sessionDate,
          startTime: before.startTime,
          endTime: before.endTime,
          venue: before.venue || '',
        }
      : null;
    if (!known) return;
    if (
      !session &&
      isSessionCompletedOrPast({ ...known, bookingStatus: 'booked' }, nowMs, resolveClubTimeZone(club.timezone))
    ) {
      return;
    }
    // A list that came back empty (reconnect, listener restart) must not read as "removed from everything".
    const since = entry.missingSinceMs ?? nowMs;
    if ((session && !clubsWithRows.has(club.id)) || nowMs - since < ABSENCE_CONFIRM_MS) {
      next[key] = { ...entry, missingSinceMs: since };
      if (!session && before) next[sessionKey] = before;
      if (nowMs - since < ABSENCE_CONFIRM_MS) lookAgainIn(ABSENCE_CONFIRM_MS - (nowMs - since));
      return;
    }
    if (session) {
      queue.push({
        dedupKey: `member_removed:${session.id}:${rowId}:${entry.updatedAtMs ?? ''}`,
        category: 'member_removed_from_session',
        title: `Removed From Session · ${session.title}`,
        body: `${club.name}: the organiser removed you from ${session.title} (${session.sessionDate}). You are not charged. You can sign up again while the session is open.`,
        clubId: club.id,
        sessionId: session.id,
      });
      return;
    }
    queue.push({
      dedupKey: `member_cancelled:${entry.sessionId}`,
      category: 'member_session_cancelled',
      title: `Session Cancelled · ${known.title}`,
      body: `${club.name}: ${known.title} on ${whenOf(known)} was cancelled by the host. You are not charged.`,
      clubId: club.id,
      // There is no session left to open.
      sessionId: '',
    });
  });

  // =============================================================================================
  // MY CLUB WALLETS: Free Session Passes and credit I was given. Both also move when they are spent
  // at finalize or handed back on reopen, so what my own rows use is netted out first.
  // =============================================================================================
  const wallets = input.walletsReady ? input.wallets : undefined;
  /** A gift used on a finished session straight away: without this, "you now have 0" puzzles. */
  const alsoUsed = (what: string, bills: number): string =>
    bills > 0 ? ` and ${what} paid ${bills === 1 ? 'a finished session' : `${bills} finished sessions`}` : '';
  if (!wallets) {
    // Keep what was last seen, so the next real comparison still has a baseline.
    Object.entries(prev ?? {}).forEach(([key, entry]) => {
      if (key.startsWith(WALLET_PREFIX)) next[key] = entry;
    });
  } else {
    clubs.forEach((club) => {
      if (runsClub(club) || !hasPlayerJoinedClub(activePlayer, club.id)) return;
      const wallet = wallets[makeClubWalletKey(club.id, me)];
      const passes = Math.max(0, Math.floor(wallet?.freeSessionPasses ?? 0));
      const credit = Math.max(0, wallet?.creditBalance ?? 0);
      const passRows: string[] = [];
      const creditRows: Record<string, number> = {};
      myRowBySession.forEach((row) => {
        if (row.clubId !== club.id) return;
        if (row.walletPassApplied) passRows.push(row.id);
        const used = getRsvpWalletLedger(row).walletCreditApplied;
        if (used > CENT) creditRows[row.id] = used;
      });
      const key = `${WALLET_PREFIX}${club.id}`;
      const before = prev?.[key];
      next[key] = { clubId: club.id, playerId: me, passes, credit, passRows, creditRows };
      if (!before) return;

      if (typeof before.passes === 'number') {
        const usedBefore =
          before.passRows?.length ??
          Object.entries(prev ?? {}).filter(
            ([k, e]) => k.startsWith(MINE_PREFIX) && e.clubId === club.id && e.passApplied
          ).length;
        const granted = passes + passRows.length - before.passes - usedBefore;
        if (granted < 0) {
          Array.from(keys)
            .filter((k) => k.startsWith(`member_pass:${club.id}:`))
            .forEach((k) => {
              keys.delete(k);
              keysMutated = true;
            });
        } else if (granted > 0) {
          queue.push({
            dedupKey: `member_pass:${club.id}:${before.passes}+${usedBefore}>${passes}+${passRows.length}:${passRows.join('|')}`,
            category: 'member_pass_received',
            title: `Free Session Pass Received · ${club.name}`,
            body: `${club.name}: you received ${plural(granted, 'Free Session Pass', 'Free Session Passes')}${alsoUsed(String(passRows.length - usedBefore), passRows.length - usedBefore)}, so you now have ${passes}. A pass covers your own seat in a session; a guest's share is still due.`,
            clubId: club.id,
            sessionId: '',
          });
        }
      }
      if (typeof before.credit === 'number') {
        const sum = (rows: Record<string, number> | undefined) =>
          Object.values(rows ?? {}).reduce((total, n) => total + n, 0);
        const added = Number((credit + sum(creditRows) - before.credit - sum(before.creditRows)).toFixed(2));
        if (added > CENT) {
          queue.push({
            dedupKey: `member_credit:${club.id}:${before.credit.toFixed(2)}>${credit.toFixed(2)}:${nowMs}`,
            category: 'member_credit_received',
            title: `Credit Received · ${club.name}`,
            body: `${club.name}: ${formatClubCurrency(added, club)} credit was added${alsoUsed(
              'part of it',
              Object.keys(creditRows).length - Object.keys(before.creditRows ?? {}).length
            )}, so you now have ${formatClubCurrency(credit, club)}. It pays for your next sessions on its own.`,
            clubId: club.id,
            sessionId: '',
          });
        }
      }
    });
  }

  // =============================================================================================
  // MY REQUEST TO JOIN A CLUB. Approval adds me to the club and deletes the request together; a
  // request that is simply gone was declined, or cancelled on my other device, and cannot be told apart.
  // =============================================================================================
  (input.joinRequests ?? []).forEach((request) => {
    if (request.playerId !== me || hasPlayerJoinedClub(activePlayer, request.clubId)) return;
    next[`${REQUEST_PREFIX}${request.id}`] = {
      clubId: request.clubId,
      playerId: me,
      requestedAt: request.requestedAt,
    };
  });
  Object.entries(prev ?? {}).forEach(([key, entry]) => {
    if (!key.startsWith(REQUEST_PREFIX) || entry.playerId !== me || key in next) return;
    if (own.request(key.slice(REQUEST_PREFIX.length))) return;
    const club = clubById.get(entry.clubId);
    const since = entry.missingSinceMs ?? nowMs;
    if (!hasPlayerJoinedClub(activePlayer, entry.clubId)) {
      if (nowMs - since < APPROVAL_WINDOW_MS) next[key] = { ...entry, missingSinceMs: since };
      return;
    }
    if (!club) {
      next[key] = entry;
      return;
    }
    queue.push({
      dedupKey: `member_join_approved:${key.slice(REQUEST_PREFIX.length)}:${entry.requestedAt}`,
      category: 'member_join_approved',
      title: `Request Approved · ${club.name}`,
      body: `${club.name}: you're in. You can see and join its sessions now.`,
      clubId: club.id,
      sessionId: '',
      opensClub: true,
    });
  });

  return { pendingToQueue: queue, nextSnapshot: next, notifiedKeys: keys, keysMutated, recheckInMs };
}
