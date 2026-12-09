import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AppNotificationItem,
  NOTIFICATION_MAX_AGE_MS,
  evaluateClubAndSessionNotifications,
  formatRelativeTime,
  mergeNotificationsIntoFeed,
  mergeNotificationsIntoToasts,
  pruneNotificationFeed,
} from './notificationLogic';
import { Club, Player, Session, SessionRsvp } from '../types';

const club: Club = {
  id: 'club_1',
  name: 'Bintang Prime BC',
  description: 'Test club',
  freeCancelHours: 24,
  lockCancelHours: 4,
  lateCancelFeePercent: 50,
  noShowFeePercent: 100,
  paymentInfo: 'PayNow 91234567',
  clubOwnerPlayerId: 'player_owner',
  ownerId: 'uid_owner',
  timezone: 'Asia/Singapore',
  currency: 'SGD',
};

const ownerPlayer: Player = {
  id: 'player_owner',
  name: 'Alex Chen',
  playerTag: 'alex#101',
  joinedClubIdsCsv: 'club_1',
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
  ownerId: 'uid_owner',
};

const memberPlayer: Player = {
  id: 'player_member',
  name: 'Sarah Jenkins',
  playerTag: 'sarah#202',
  joinedClubIdsCsv: 'club_1',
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
  ownerId: 'uid_member',
};

const upcomingSession: Session = {
  id: 'sess_upcoming',
  clubId: 'club_1',
  title: 'Friday Night Smash',
  venue: 'OCBC Arena',
  courtNumbers: 'Court 1 & 2',
  sessionDate: '2099-12-31',
  startTime: '20:00',
  endTime: '22:00',
  bookingStatus: 'booked',
  courtFee: 40,
  shuttlesUsed: 0,
  shuttleUnitCost: 3,
  shuttleFee: 0,
  maxPlayers: 12,
  organizerName: 'Alex Chen',
  paymentInfo: 'PayNow',
  feeSplitFinalized: false,
  ownerId: 'uid_owner',
};

test('alerts member when joined club has a new upcoming session they have not joined yet', () => {
  const result = evaluateClubAndSessionNotifications({
    activePlayer: memberPlayer,
    clubs: [club],
    sessions: [upcomingSession],
    rsvps: [],
    activityEvents: [],
    prevSnapshot: null,
    notifiedKeys: new Set(),
    canManageClubById: () => false,
    nowMs: Date.parse('2026-10-22T00:00:00Z'),
  });

  assert.equal(result.pendingToQueue.length, 1);
  assert.equal(result.pendingToQueue[0].category, 'new_unjoined_session');
  assert.match(result.pendingToQueue[0].title, /Bintang Prime BC/);
  assert.match(result.pendingToQueue[0].body, /Friday Night Smash/);
  assert.match(result.pendingToQueue[0].body, /haven't joined yet/);
});

test('alerts member when joined session has fees calculated and finalized, and re-alerts if reopened and re-finalized', () => {
  const finalizedSession: Session = {
    ...upcomingSession,
    bookingStatus: 'completed',
    feeSplitFinalized: true,
    shuttleFee: 20,
  };
  const memberRsvp: SessionRsvp = {
    id: 'rsvp_1',
    clubId: 'club_1',
    sessionId: upcomingSession.id,
    playerId: memberPlayer.id,
    playerName: memberPlayer.name,
    status: 'going',
    attendanceOutcome: 'present',
    penaltyPercentApplied: 100,
    feeShare: 15,
    paidStatus: 'unpaid',
    paidMethod: 'pending',
    ownerId: 'uid_member',
  };

  const firstEval = evaluateClubAndSessionNotifications({
    activePlayer: memberPlayer,
    clubs: [club],
    sessions: [finalizedSession],
    rsvps: [memberRsvp],
    activityEvents: [],
    prevSnapshot: null,
    notifiedKeys: new Set(),
    canManageClubById: () => false,
  });

  assert.equal(firstEval.pendingToQueue.length, 1);
  assert.equal(firstEval.pendingToQueue[0].category, 'fees_finalized');
  assert.match(firstEval.pendingToQueue[0].body, /15\.00/);
  assert.equal(firstEval.pendingToQueue[0].openPaymentOnClick, true);

  // Record key as notified
  const storedKeys = new Set(firstEval.notifiedKeys);
  storedKeys.add(firstEval.pendingToQueue[0].dedupKey);

  // Reopen split -> should clear the finalized key so re-finalizing alerts again
  const reopenedEval = evaluateClubAndSessionNotifications({
    activePlayer: memberPlayer,
    clubs: [club],
    sessions: [{ ...finalizedSession, bookingStatus: 'in_play', feeSplitFinalized: false }],
    rsvps: [memberRsvp],
    activityEvents: [],
    prevSnapshot: null,
    notifiedKeys: storedKeys,
    canManageClubById: () => false,
  });

  assert.equal(
    reopenedEval.notifiedKeys.has(firstEval.pendingToQueue[0].dedupKey),
    false
  );
});

test('alerts club owner with player name when a player joins, leaves, or presses the paid button', () => {
  const joinLeavePaidEvents = [
    {
      id: 'act_1',
      type: 'player_joined' as const,
      clubId: 'club_1',
      sessionId: upcomingSession.id,
      sessionTitle: upcomingSession.title,
      playerId: memberPlayer.id,
      playerName: 'Sarah Jenkins',
      guestCount: 1,
      createdAtMs: 1000,
    },
    {
      id: 'act_2',
      type: 'player_left' as const,
      clubId: 'club_1',
      sessionId: upcomingSession.id,
      sessionTitle: upcomingSession.title,
      playerId: memberPlayer.id,
      playerName: 'Sarah Jenkins',
      isLateOut: true,
      penaltyPercent: 50,
      createdAtMs: 2000,
    },
    {
      id: 'act_3',
      type: 'player_paid' as const,
      clubId: 'club_1',
      sessionId: upcomingSession.id,
      sessionTitle: upcomingSession.title,
      playerId: memberPlayer.id,
      playerName: 'Sarah Jenkins',
      amount: 15,
      paidMethod: 'Reported Paid',
      createdAtMs: 3000,
    },
  ];

  const ownerEval = evaluateClubAndSessionNotifications({
    activePlayer: ownerPlayer,
    clubs: [club],
    sessions: [{ ...upcomingSession, feeSplitFinalized: true, bookingStatus: 'completed' }],
    rsvps: [
      {
        id: 'rsvp_1',
        clubId: 'club_1',
        sessionId: upcomingSession.id,
        playerId: memberPlayer.id,
        playerName: 'Sarah Jenkins',
        status: 'going',
        attendanceOutcome: 'present',
        penaltyPercentApplied: 100,
        feeShare: 15,
        paidStatus: 'pending_approval',
        paidMethod: 'Reported Paid',
        ownerId: 'uid_member',
      },
    ],
    activityEvents: joinLeavePaidEvents,
    prevSnapshot: null,
    notifiedKeys: new Set(),
    canManageClubById: (id) => id === 'club_1',
  });

  const joinedAlert = ownerEval.pendingToQueue.find(
    (n) => n.category === 'owner_player_joined'
  );
  const leftAlert = ownerEval.pendingToQueue.find(
    (n) => n.category === 'owner_player_left'
  );
  const paidAlert = ownerEval.pendingToQueue.filter(
    (n) => n.category === 'owner_player_paid'
  );

  assert.ok(joinedAlert);
  assert.match(joinedAlert.title, /Sarah Jenkins Joined Session/);
  assert.match(joinedAlert.body, /Sarah Jenkins \(\+1 guest\)/);

  assert.ok(leftAlert);
  assert.match(leftAlert.title, /Sarah Jenkins Left Session/);
  assert.match(leftAlert.body, /50% fee applies/);

  // Paid alert should not be duplicated between activityEvents and pending_approval RSVP scan
  assert.equal(paidAlert.length, 1);
  assert.match(paidAlert[0].title, /Sarah Jenkins Pressed Paid/);
  assert.match(paidAlert[0].body, /Sarah Jenkins marked/);
});

test('does not alert a club owner about their own join, leave or payment', () => {
  const ownRsvp: SessionRsvp = {
    id: 'rsvp_owner',
    clubId: 'club_1',
    sessionId: upcomingSession.id,
    playerId: ownerPlayer.id,
    playerName: ownerPlayer.name,
    status: 'going',
    attendanceOutcome: 'present',
    penaltyPercentApplied: 100,
    feeShare: 15,
    paidStatus: 'pending_approval',
    paidMethod: 'Reported Paid',
    ownerId: 'uid_owner',
  };

  const result = evaluateClubAndSessionNotifications({
    activePlayer: ownerPlayer,
    clubs: [club],
    sessions: [upcomingSession],
    rsvps: [ownRsvp],
    activityEvents: [
      {
        id: 'act_self',
        type: 'player_joined',
        clubId: 'club_1',
        sessionId: upcomingSession.id,
        sessionTitle: upcomingSession.title,
        playerId: ownerPlayer.id,
        playerName: ownerPlayer.name,
        createdAtMs: 1000,
      },
    ],
    prevSnapshot: {},
    notifiedKeys: new Set(),
    canManageClubById: (id) => id === 'club_1',
  });

  assert.equal(
    result.pendingToQueue.filter((n) => n.category.startsWith('owner_')).length,
    0
  );
  // The baseline still records the RSVP so later changes by others are diffed correctly.
  assert.ok(result.nextSnapshot[ownRsvp.id]);
});

// ---------------------------------------------------------------------------------------------
// Repeated actions, guest changes, session full, and member alerts about host changes
// ---------------------------------------------------------------------------------------------

const rsvpAt = (
  status: SessionRsvp['status'],
  updatedAtMs: number,
  over: Partial<SessionRsvp> = {}
): SessionRsvp => ({
  id: 'rsvp_m',
  clubId: 'club_1',
  sessionId: upcomingSession.id,
  playerId: memberPlayer.id,
  playerName: 'Sarah Jenkins',
  guestCount: 0,
  status,
  attendanceOutcome: 'present',
  penaltyPercentApplied: 0,
  feeShare: 0,
  paidStatus: 'unpaid',
  paidMethod: 'pending',
  ownerId: 'uid_member',
  updatedAt: updatedAtMs,
  ...over,
});

// Replays what the app does: evaluate, remember the snapshot, drop alerts already shown
function makeReplay(viewer: Player, canManage: boolean, session: Session = upcomingSession) {
  let snapshot: ReturnType<typeof evaluateClubAndSessionNotifications>['nextSnapshot'] | null =
    null;
  let keys = new Set<string>();
  return (rsvps: SessionRsvp[], sessionOverride?: Session) => {
    const out = evaluateClubAndSessionNotifications({
      activePlayer: viewer,
      clubs: [club],
      sessions: [sessionOverride ?? session],
      rsvps,
      activityEvents: [],
      prevSnapshot: snapshot,
      notifiedKeys: keys,
      canManageClubById: () => canManage,
      nowMs: Date.parse('2026-10-22T00:00:00Z'),
    });
    snapshot = out.nextSnapshot;
    keys = new Set(out.notifiedKeys);
    const shown: string[] = [];
    out.pendingToQueue.forEach((p) => {
      // "new unjoined session" alerts are covered by their own tests above
      if (p.category === 'new_unjoined_session') return;
      if (keys.has(p.dedupKey)) return;
      keys.add(p.dedupKey);
      shown.push(`${p.category}: ${p.title}`);
    });
    return shown;
  };
}

test('owner is told about EVERY join and leave, not only the first of each', () => {
  const step = makeReplay(ownerPlayer, true);
  assert.deepEqual(step([]), []);
  assert.deepEqual(step([rsvpAt('going', 1000)]), ['owner_player_joined: Sarah Jenkins Joined Session']);
  assert.deepEqual(step([rsvpAt('out', 2000)]), ['owner_player_left: Sarah Jenkins Left Session']);
  assert.deepEqual(step([rsvpAt('going', 3000)]), ['owner_player_joined: Sarah Jenkins Joined Session']);
  assert.deepEqual(step([rsvpAt('out', 4000)]), ['owner_player_left: Sarah Jenkins Left Session']);
});

test('the same change seen twice (two tabs, or a re-render) is only announced once', () => {
  const step = makeReplay(ownerPlayer, true);
  step([]);
  assert.equal(step([rsvpAt('going', 1000)]).length, 1);
  assert.equal(step([rsvpAt('going', 1000)]).length, 0);
});

test('a guest being added or removed is not reported as a new join', () => {
  const step = makeReplay(ownerPlayer, true);
  step([]);
  step([rsvpAt('going', 1000)]);
  assert.deepEqual(step([rsvpAt('going', 2000, { guestCount: 1 })]), [
    'owner_guest_changed: Sarah Jenkins Added 1 Guest',
  ]);
  assert.deepEqual(step([rsvpAt('going', 3000, { guestCount: 0 })]), [
    'owner_guest_changed: Sarah Jenkins Removed 1 Guest',
  ]);
});

test('a late leave tells the owner about the fee, even when seen for the first time', () => {
  const step = makeReplay(ownerPlayer, true);
  step([]);
  const result = evaluateClubAndSessionNotifications({
    activePlayer: ownerPlayer,
    clubs: [club],
    sessions: [upcomingSession],
    rsvps: [rsvpAt('late_out', 1000, { penaltyPercentApplied: 50 })],
    activityEvents: [],
    prevSnapshot: {
      '__evaluated_club__:club_1': {
        status: 'going', guestCount: 0, paidStatus: 'unpaid', paidMethod: '', feeShare: 0,
        playerName: '', playerId: '', sessionId: '', clubId: 'club_1',
      },
    },
    notifiedKeys: new Set(),
    canManageClubById: () => true,
  });
  const left = result.pendingToQueue.find((p) => p.category === 'owner_player_left');
  assert.match(left?.body ?? '', /50% fee applies/);
});

test('owner is told when a session reaches its player limit', () => {
  const tiny = { ...upcomingSession, maxPlayers: 2 };
  const step = makeReplay(ownerPlayer, true, tiny);
  step([]);
  const joined = step([rsvpAt('going', 1000, { guestCount: 1 })]);
  assert.ok(joined.some((m) => m.startsWith('owner_session_full')), joined.join(' | '));
  // Still full on the next evaluation: no repeat
  assert.equal(step([rsvpAt('going', 1000, { guestCount: 1 })]).length, 0);
});

test('the owner is not told about their own join or about a session they filled themselves', () => {
  const tiny = { ...upcomingSession, maxPlayers: 1 };
  const step = makeReplay(ownerPlayer, true, tiny);
  step([]);
  const own = rsvpAt('going', 1000, { playerId: ownerPlayer.id, playerName: 'Alex Chen' });
  assert.deepEqual(step([own]), []);
});

test('member is told when the host confirms or rejects a reported payment', () => {
  const finalized = { ...upcomingSession, bookingStatus: 'completed' as const, feeSplitFinalized: true };
  const step = makeReplay(memberPlayer, false, finalized);
  step([rsvpAt('going', 1000, { feeShare: 15, paidStatus: 'pending_approval', paidMethod: 'PayNow' })]);
  const confirmed = step([rsvpAt('going', 2000, { feeShare: 15, paidStatus: 'paid', paidMethod: 'Received' })]);
  assert.deepEqual(confirmed.filter((m) => m.startsWith('member_payment')), [
    'member_payment_update: Payment Confirmed · Friday Night Smash',
  ]);

  const step2 = makeReplay(memberPlayer, false, finalized);
  step2([rsvpAt('going', 1000, { feeShare: 15, paidStatus: 'pending_approval', paidMethod: 'PayNow' })]);
  const rejected = step2([rsvpAt('going', 2000, { feeShare: 15, paidStatus: 'unpaid', paidMethod: 'Rejected' })]);
  assert.ok(rejected.some((m) => m.includes('Payment Not Received')), rejected.join(' | '));
});

test('finalizing a split that a pass or credit covers is one alert, not two', () => {
  const open = { ...upcomingSession, bookingStatus: 'in_play' as const };
  const finalized = { ...upcomingSession, bookingStatus: 'completed' as const, feeSplitFinalized: true };
  const step = makeReplay(memberPlayer, false, open);
  step([rsvpAt('going', 1000)]);
  const out = step([rsvpAt('going', 2000, { paidStatus: 'paid', paidMethod: 'Free Session Pass' })], finalized);
  assert.equal(out.filter((m) => m.startsWith('member_payment')).length, 0);
  assert.equal(out.filter((m) => m.startsWith('fees_finalized')).length, 1);
});

test('the host marking a finalized fee received or waived is announced', () => {
  const finalized = { ...upcomingSession, bookingStatus: 'completed' as const, feeSplitFinalized: true };
  const step = makeReplay(memberPlayer, false, finalized);
  step([rsvpAt('going', 1000, { feeShare: 15 })]);
  const out = step([rsvpAt('going', 2000, { feeShare: 0, paidStatus: 'paid', paidMethod: 'Fee Waived' })]);
  assert.ok(out.some((m) => m.includes('Fee Waived')), out.join(' | '));
});

test('member is told when the courts get booked or the time or venue changes', () => {
  const proposed = { ...upcomingSession, bookingStatus: 'pending' as const };
  const step = makeReplay(memberPlayer, false, proposed);
  step([rsvpAt('going', 1000)]);
  const booked = step([rsvpAt('going', 1000)], { ...proposed, bookingStatus: 'booked', courtNumbers: 'Court 3' });
  assert.ok(booked.some((m) => m.startsWith('member_session_update')), booked.join(' | '));
  const moved = step([rsvpAt('going', 1000)], {
    ...proposed, bookingStatus: 'booked', courtNumbers: 'Court 3', startTime: '19:00',
  });
  assert.ok(moved.some((m) => m.startsWith('member_session_update')), moved.join(' | '));
});

test('a session the member has not joined, or has left, does not send update alerts', () => {
  const proposed = { ...upcomingSession, bookingStatus: 'pending' as const };
  const step = makeReplay(memberPlayer, false, proposed);
  step([rsvpAt('out', 1000)]);
  const out = step([rsvpAt('out', 1000)], { ...proposed, bookingStatus: 'booked' });
  assert.equal(out.filter((m) => m.startsWith('member_session_update')).length, 0);
});

test('a member whose share changed after paying is told what is due or refundable', () => {
  const finalized = { ...upcomingSession, bookingStatus: 'completed' as const, feeSplitFinalized: true };
  const step = makeReplay(memberPlayer, false, finalized);
  const out = step([
    rsvpAt('going', 1000, {
      feeShare: 10, grossFeeShare: 15, paidStatus: 'paid', paidMethod: 'Received',
      walletCreditApplied: 0,
    }),
  ]);
  assert.ok(out.some((m) => m.startsWith('member_share_adjusted')), out.join(' | '));
});

test('the first evaluation never floods alerts about changes it cannot know about', () => {
  const finalized = { ...upcomingSession, bookingStatus: 'completed' as const, feeSplitFinalized: true };
  const step = makeReplay(memberPlayer, false, finalized);
  const out = step([rsvpAt('going', 1000, { feeShare: 15, paidStatus: 'paid', paidMethod: 'Received' })]);
  assert.equal(out.filter((m) => m.startsWith('member_payment') || m.startsWith('member_session')).length, 0);
});

test('a same-browser guest change is announced as a guest change, once per action', () => {
  const run = (keys: Set<string>, id: string, guestCount: number, previousGuestCount: number) =>
    evaluateClubAndSessionNotifications({
      activePlayer: ownerPlayer,
      clubs: [club],
      sessions: [upcomingSession],
      rsvps: [],
      activityEvents: [
        {
          id, type: 'guests_changed', clubId: 'club_1', sessionId: upcomingSession.id,
          sessionTitle: upcomingSession.title, playerId: memberPlayer.id, playerName: 'Sarah Jenkins',
          guestCount, previousGuestCount, createdAtMs: 1,
        },
      ],
      prevSnapshot: null,
      notifiedKeys: keys,
      canManageClubById: () => true,
    });
  const added = run(new Set(), 'act_a', 2, 1).pendingToQueue.find((p) => p.category === 'owner_guest_changed');
  assert.match(added?.title ?? '', /Added 1 Guest/);
  const removed = run(new Set(), 'act_b', 0, 1).pendingToQueue.find((p) => p.category === 'owner_guest_changed');
  assert.match(removed?.title ?? '', /Removed 1 Guest/);
  assert.notEqual(added?.dedupKey, removed?.dedupKey);
});

// ---------------------------------------------------------------------------------------------
// Feed housekeeping
// ---------------------------------------------------------------------------------------------

const NOW = Date.parse('2026-10-22T00:00:00Z');
const feedItem = (over: Partial<AppNotificationItem> = {}): AppNotificationItem => ({
  id: 'n1',
  dedupKey: 'k1',
  category: 'owner_player_joined',
  title: 't',
  body: 'b',
  clubId: 'club_1',
  sessionId: upcomingSession.id,
  createdAtMs: NOW - 60_000,
  read: false,
  ...over,
});
const pruneCtx = (over: Partial<Parameters<typeof pruneNotificationFeed>[1]> = {}) => ({
  sessions: [upcomingSession],
  rsvps: [] as SessionRsvp[],
  clubs: [club],
  activePlayerId: memberPlayer.id,
  nowMs: NOW,
  ...over,
});

test('recent alerts about an existing session are kept, as the very same array', () => {
  const items = [feedItem()];
  assert.equal(pruneNotificationFeed(items, pruneCtx()), items);
});

test('alerts older than the retention period are dropped', () => {
  const items = [
    feedItem({ id: 'old', createdAtMs: NOW - NOTIFICATION_MAX_AGE_MS - 1 }),
    feedItem({ id: 'new' }),
  ];
  assert.deepEqual(pruneNotificationFeed(items, pruneCtx()).map((i) => i.id), ['new']);
});

test('alerts about a session that no longer exists are dropped', () => {
  const items = [feedItem({ sessionId: 'deleted' }), feedItem({ id: 'kept' })];
  assert.deepEqual(pruneNotificationFeed(items, pruneCtx()).map((i) => i.id), ['kept']);
});

test('"you have not joined yet" alerts go away once you have an RSVP, or the session is over', () => {
  const unjoined = feedItem({ category: 'new_unjoined_session' });
  assert.equal(pruneNotificationFeed([unjoined], pruneCtx()).length, 1);
  assert.equal(
    pruneNotificationFeed([unjoined], pruneCtx({ rsvps: [rsvpAt('going', 1)] })).length,
    0
  );
  assert.equal(
    pruneNotificationFeed(
      [unjoined],
      pruneCtx({ sessions: [{ ...upcomingSession, feeSplitFinalized: true }] })
    ).length,
    0
  );
  assert.equal(
    pruneNotificationFeed(
      [unjoined],
      pruneCtx({ sessions: [{ ...upcomingSession, sessionDate: '2026-10-01' }] })
    ).length,
    0
  );
});

test('other alert types about an open session stay even after you join (they are history)', () => {
  const fees = feedItem({ category: 'fees_finalized' });
  assert.equal(pruneNotificationFeed([fees], pruneCtx({ rsvps: [rsvpAt('going', 1)] })).length, 1);
});

test('relative time reads naturally', () => {
  assert.equal(formatRelativeTime(NOW - 10_000, NOW), 'just now');
  assert.equal(formatRelativeTime(NOW - 5 * 60_000, NOW), '5m ago');
  assert.equal(formatRelativeTime(NOW - 3 * 3600_000, NOW), '3h ago');
  assert.equal(formatRelativeTime(NOW - 2 * 86400_000, NOW), '2d ago');
  assert.equal(formatRelativeTime(NOW + 5_000, NOW), 'just now');
});

// ---- Removed by the organiser, and Free Session Pass received ------------------------------

const otherRow = (): SessionRsvp =>
  rsvpAt('going', 500, { id: 'rsvp_other', playerId: 'player_other', playerName: 'Other Player' });

function makeWalletReplay(session: Session = upcomingSession) {
  let snapshot: ReturnType<typeof evaluateClubAndSessionNotifications>['nextSnapshot'] | null = null;
  let keys = new Set<string>();
  return (
    rsvps: SessionRsvp[],
    passes: number | null,
    sessionOverride?: Session,
    walletsReady = true
  ) => {
    const out = evaluateClubAndSessionNotifications({
      activePlayer: memberPlayer,
      clubs: [club],
      sessions: [sessionOverride ?? session],
      rsvps,
      activityEvents: [],
      prevSnapshot: snapshot,
      notifiedKeys: keys,
      canManageClubById: () => false,
      wallets:
        passes === null
          ? {}
          : { [`club_1::${memberPlayer.id}`]: { creditBalance: 0, freeSessionPasses: passes, waiveAllFees: false } },
      walletsReady,
      nowMs: Date.parse('2026-10-22T00:00:00Z'),
    });
    snapshot = out.nextSnapshot;
    keys = new Set(out.notifiedKeys);
    const shown: string[] = [];
    out.pendingToQueue.forEach((p) => {
      if (p.category === 'new_unjoined_session') return;
      if (keys.has(p.dedupKey)) return;
      keys.add(p.dedupKey);
      shown.push(`${p.category}: ${p.body}`);
    });
    return shown;
  };
}

test('a player the organiser removed from an open session is told, once', () => {
  const step = makeWalletReplay();
  step([rsvpAt('going', 1000), otherRow()], null);
  const removed = step([otherRow()], null);
  assert.equal(removed.length, 1, removed.join(' | '));
  assert.match(removed[0], /^member_removed_from_session: .*removed you from Friday Night Smash.*not charged/);
  assert.deepEqual(step([otherRow()], null), [], 'not repeated on the next pass');
});

test('removed again after signing up again is a new alert', () => {
  const step = makeWalletReplay();
  step([rsvpAt('going', 1000), otherRow()], null);
  assert.equal(step([otherRow()], null).length, 1);
  step([rsvpAt('going', 2000), otherRow()], null);
  assert.equal(step([otherRow()], null).length, 1);
});

test('cancelling yourself (the row stays as out or late out) is not "removed"', () => {
  const step = makeWalletReplay();
  step([rsvpAt('going', 1000), otherRow()], null);
  assert.deepEqual(step([rsvpAt('out', 2000), otherRow()], null), []);
  const step2 = makeWalletReplay();
  step2([rsvpAt('going', 1000), otherRow()], null);
  assert.deepEqual(step2([rsvpAt('late_out', 2000, { penaltyPercentApplied: 50 }), otherRow()], null), []);
});

test('an empty or reloading RSVP list never reads as "removed from everything"', () => {
  const step = makeWalletReplay();
  step([rsvpAt('going', 1000), otherRow()], null);
  assert.deepEqual(step([], null), []);
});

test('a finalized, finished or deleted session never sends a removed alert', () => {
  const finalized = { ...upcomingSession, bookingStatus: 'completed' as const, feeSplitFinalized: true };
  const step = makeWalletReplay();
  step([rsvpAt('going', 1000), otherRow()], null);
  assert.deepEqual(step([otherRow()], null, finalized), []);
  const gone = makeWalletReplay();
  gone([rsvpAt('going', 1000), otherRow()], null);
  assert.deepEqual(gone([], null, { ...upcomingSession, id: 'sess_other' }), []);
});

test('a Free Session Pass given by the host is announced, with the new total', () => {
  const step = makeWalletReplay();
  step([], 0);
  const out = step([], 2);
  assert.equal(out.length, 1, out.join(' | '));
  assert.match(out[0], /^member_pass_received: .*received 2 Free Session Passes.*now have 2/);
  assert.deepEqual(step([], 2), [], 'not repeated');
});

test('a single pass reads singular, and a later top-up is announced again', () => {
  const step = makeWalletReplay();
  step([], 0);
  assert.match(step([], 1)[0], /received 1 Free Session Pass,/);
  assert.match(step([], 2)[0], /received 1 Free Session Pass,/);
});

test('using a pass at finalize, or having it handed back on reopen, is not a gift', () => {
  const open = upcomingSession;
  const finalized = { ...upcomingSession, bookingStatus: 'completed' as const, feeSplitFinalized: true };
  const step = makeWalletReplay(open);
  step([rsvpAt('going', 1000)], 1);
  // finalize: the pass is spent
  const gifts = (shown: string[]) => shown.filter((m) => m.startsWith('member_pass_received'));
  assert.deepEqual(
    gifts(step([rsvpAt('going', 2000, { walletPassApplied: true, paidStatus: 'paid', paidMethod: 'Free Session Pass' })], 0, finalized)),
    []
  );
  // reopen: the pass is handed back, and the row no longer carries it
  assert.deepEqual(gifts(step([rsvpAt('going', 3000)], 1, open)), []);
});

test('a pass given on the same day one was spent still counts as given', () => {
  const finalized = { ...upcomingSession, bookingStatus: 'completed' as const, feeSplitFinalized: true };
  const step = makeWalletReplay();
  step([rsvpAt('going', 1000)], 1);
  const out = step(
    [rsvpAt('going', 2000, { walletPassApplied: true, paidStatus: 'paid', paidMethod: 'Free Session Pass' })],
    2,
    finalized
  );
  assert.equal(out.filter((m) => m.startsWith('member_pass_received')).length, 1, out.join(' | '));
});

test('wallets that have not loaded yet never read as "0 passes" and then "gained passes"', () => {
  const step = makeWalletReplay();
  step([], 3);
  // reload: the map is empty and not ready, so nothing is compared and the baseline is kept
  assert.deepEqual(step([], null, undefined, false), []);
  assert.deepEqual(step([], 3), [], 'ready again with the same 3 passes: no alert');
});

test('the first look at a wallet only sets the baseline, even with passes in it', () => {
  const step = makeWalletReplay();
  assert.deepEqual(step([], 4), []);
});

test('a pass alert is kept in the bell even though it names no session', () => {
  const item: AppNotificationItem = {
    id: 'n1', dedupKey: 'member_pass:club_1:0>1', category: 'member_pass_received',
    title: 'Free Session Pass Received', body: 'b', clubId: 'club_1', sessionId: '',
    createdAtMs: Date.now(), read: false,
  };
  const kept = pruneNotificationFeed([item], {
    sessions: [], rsvps: [], activePlayerId: memberPlayer.id, clubs: [club],
  });
  assert.equal(kept.length, 1);
});

test('partial payment recorded by host and balance edits notify the member once', () => {
  const finalized = {
    ...upcomingSession,
    bookingStatus: 'completed' as const,
    feeSplitFinalized: true,
  };
  let snapshot: ReturnType<typeof evaluateClubAndSessionNotifications>['nextSnapshot'] | null = null;
  let keys = new Set<string>();
  const step = (myRow: SessionRsvp) => {
    const out = evaluateClubAndSessionNotifications({
      activePlayer: memberPlayer,
      clubs: [{ ...club, currency: 'MYR' }],
      sessions: [finalized],
      rsvps: [myRow],
      activityEvents: [],
      prevSnapshot: snapshot,
      notifiedKeys: keys,
      canManageClubById: () => false,
      nowMs: Date.parse('2026-10-22T00:00:00Z'),
    });
    snapshot = out.nextSnapshot;
    out.pendingToQueue.forEach((p) => keys.add(p.dedupKey));
    return out.pendingToQueue.filter((p) => p.category === 'member_payment_update');
  };

  step(rsvpAt('going', 1000, { feeShare: 12, grossFeeShare: 12, paidStatus: 'unpaid' }));
  const partialNotifs = step(
    rsvpAt('going', 2000, {
      feeShare: 2,
      grossFeeShare: 12,
      cashPaidAmount: 10,
      paidStatus: 'unpaid',
      paidMethod: 'Partial Paid',
    })
  );
  assert.equal(partialNotifs.length, 1);
  assert.match(partialNotifs[0].title, /Partial Payment Confirmed/);
  assert.match(partialNotifs[0].body, /RM10\.00/);
  assert.match(partialNotifs[0].body, /RM2\.00/);

  const editedNotifs = step(
    rsvpAt('going', 3000, {
      feeShare: 5,
      grossFeeShare: 15,
      cashPaidAmount: 10,
      paidStatus: 'unpaid',
      paidMethod: 'Partial Paid',
    })
  );
  assert.equal(editedNotifs.length, 1);
  assert.match(editedNotifs[0].title, /Balance Updated/);
  assert.match(editedNotifs[0].body, /RM5\.00/);
});

test('owner gets clear notification when member reports a partial payment amount', () => {
  const finalized = {
    ...upcomingSession,
    bookingStatus: 'completed' as const,
    feeSplitFinalized: true,
  };
  const owner: Player = { ...memberPlayer, id: 'owner_1', name: 'Owner' };
  const out = evaluateClubAndSessionNotifications({
    activePlayer: owner,
    clubs: [{ ...club, currency: 'MYR', clubOwnerPlayerId: 'owner_1' }],
    sessions: [finalized],
    rsvps: [
      rsvpAt('going', 1000, {
        playerId: 'player_member',
        playerName: 'Ali',
        feeShare: 12,
        grossFeeShare: 12,
        paidStatus: 'pending_approval',
        paidMethod: 'Partial (RM10.00)',
      }),
    ],
    activityEvents: [],
    prevSnapshot: null,
    notifiedKeys: new Set(),
    canManageClubById: () => true,
    nowMs: Date.parse('2026-10-22T00:00:00Z'),
  });
  const pendingNotif = out.pendingToQueue.find((p) => p.category === 'owner_player_paid');
  assert.ok(pendingNotif);
  assert.match(pendingNotif.title, /Reported Partial Paid \(RM10\.00\)/);
  assert.match(pendingNotif.body, /RM12\.00/);
});

test('owner gets one consolidated notification when a player marks multiple sessions as paid', () => {
  const s1: Session = { ...upcomingSession, id: 'sess_1', title: 'Friday Smash', bookingStatus: 'completed', feeSplitFinalized: true };
  const s2: Session = { ...upcomingSession, id: 'sess_2', title: 'Sunday Doubles', bookingStatus: 'completed', feeSplitFinalized: true };
  const s3: Session = { ...upcomingSession, id: 'sess_3', title: 'Tuesday Social', bookingStatus: 'completed', feeSplitFinalized: true };

  const pendingRsvps: SessionRsvp[] = [
    rsvpAt('going', 1000, { id: 'r1', sessionId: 'sess_1', feeShare: 15, paidStatus: 'pending_approval', paidMethod: 'PayNow' }),
    rsvpAt('going', 2000, { id: 'r2', sessionId: 'sess_2', feeShare: 12, paidStatus: 'pending_approval', paidMethod: 'PayNow' }),
    rsvpAt('going', 3000, { id: 'r3', sessionId: 'sess_3', feeShare: 18, paidStatus: 'pending_approval', paidMethod: 'PayNow' }),
  ];

  const out = evaluateClubAndSessionNotifications({
    activePlayer: ownerPlayer,
    clubs: [club],
    sessions: [s1, s2, s3],
    rsvps: pendingRsvps,
    activityEvents: [
      { id: 'ev1', type: 'player_paid', clubId: 'club_1', sessionId: 'sess_1', sessionTitle: s1.title, playerId: memberPlayer.id, playerName: memberPlayer.name, amount: 15, paidMethod: 'PayNow', createdAtMs: 1000 },
      { id: 'ev2', type: 'player_paid', clubId: 'club_1', sessionId: 'sess_2', sessionTitle: s2.title, playerId: memberPlayer.id, playerName: memberPlayer.name, amount: 12, paidMethod: 'PayNow', createdAtMs: 2000 },
      { id: 'ev3', type: 'player_paid', clubId: 'club_1', sessionId: 'sess_3', sessionTitle: s3.title, playerId: memberPlayer.id, playerName: memberPlayer.name, amount: 18, paidMethod: 'PayNow', createdAtMs: 3000 },
    ],
    prevSnapshot: null,
    notifiedKeys: new Set(),
    canManageClubById: () => true,
  });

  const paidAlerts = out.pendingToQueue.filter((p) => p.category === 'owner_player_paid');
  assert.equal(paidAlerts.length, 1);
  assert.match(paidAlerts[0].title, /Sarah Jenkins Pressed Paid \(S\$45\.00 · 3 sessions\)/);
  assert.match(paidAlerts[0].body, /across 3 sessions/);
  assert.equal(paidAlerts[0].replaceKey, `owner_player_paid:club_1:${memberPlayer.id}`);
  assert.equal(paidAlerts[0].sessionCount, 3);
});

test('confirming multiple bills sequentially does not re-fire pending paid toasts during intermediate snapshots', () => {
  const s1: Session = { ...upcomingSession, id: 'sess_1', title: 'Session 1', bookingStatus: 'completed', feeSplitFinalized: true };
  const s2: Session = { ...upcomingSession, id: 'sess_2', title: 'Session 2', bookingStatus: 'completed', feeSplitFinalized: true };
  const s3: Session = { ...upcomingSession, id: 'sess_3', title: 'Session 3', bookingStatus: 'completed', feeSplitFinalized: true };
  const sessions = [s1, s2, s3];

  const r1 = rsvpAt('going', 1000, { id: 'r1', sessionId: 'sess_1', feeShare: 10, paidStatus: 'pending_approval', paidMethod: 'PayNow' });
  const r2 = rsvpAt('going', 1000, { id: 'r2', sessionId: 'sess_2', feeShare: 12, paidStatus: 'pending_approval', paidMethod: 'PayNow' });
  const r3 = rsvpAt('going', 1000, { id: 'r3', sessionId: 'sess_3', feeShare: 14, paidStatus: 'pending_approval', paidMethod: 'PayNow' });

  let snapshot: ReturnType<typeof evaluateClubAndSessionNotifications>['nextSnapshot'] | null = null;
  let keys = new Set<string>();
  const run = (rsvps: SessionRsvp[]) => {
    const out = evaluateClubAndSessionNotifications({
      activePlayer: ownerPlayer,
      clubs: [club],
      sessions,
      rsvps,
      activityEvents: [],
      prevSnapshot: snapshot,
      notifiedKeys: keys,
      canManageClubById: () => true,
    });
    snapshot = out.nextSnapshot;
    keys = new Set(out.notifiedKeys);
    const emitted: typeof out.pendingToQueue = [];
    for (const item of out.pendingToQueue) {
      if (keys.has(item.dedupKey)) continue;
      keys.add(item.dedupKey);
      emitted.push(item);
    }
    return emitted.filter((p) => p.category === 'owner_player_paid');
  };

  // Initial notice for all 3 pending bills -> 1 grouped alert
  assert.equal(run([r1, r2, r3]).length, 1);

  // Host clicks Confirm All -> optimistic state sets all 3 to 'paid'
  assert.equal(
    run([
      { ...r1, paidStatus: 'paid', paidMethod: 'Received' },
      { ...r2, paidStatus: 'paid', paidMethod: 'Received' },
      { ...r3, paidStatus: 'paid', paidMethod: 'Received' },
    ]).length,
    0
  );

  // Firestore commits tx #1; onSnapshot brings back r2 and r3 still 'pending_approval'
  assert.equal(
    run([{ ...r1, paidStatus: 'paid', paidMethod: 'Received' }, r2, r3]).length,
    0
  );

  // Firestore commits tx #2; onSnapshot brings back r3 still 'pending_approval'
  assert.equal(
    run([
      { ...r1, paidStatus: 'paid', paidMethod: 'Received' },
      { ...r2, paidStatus: 'paid', paidMethod: 'Received' },
      r3,
    ]).length,
    0
  );

  // If the host rejects r3 back to 'unpaid' and the player presses Paid again, owner IS notified
  assert.equal(
    run([
      { ...r1, paidStatus: 'paid', paidMethod: 'Received' },
      { ...r2, paidStatus: 'paid', paidMethod: 'Received' },
      { ...r3, paidStatus: 'unpaid', paidMethod: 'Rejected' },
    ]).length,
    0
  );
  assert.equal(
    run([
      { ...r1, paidStatus: 'paid', paidMethod: 'Received' },
      { ...r2, paidStatus: 'paid', paidMethod: 'Received' },
      { ...r3, paidStatus: 'pending_approval', paidMethod: 'PayNow', updatedAt: 5000 },
    ]).length,
    1
  );
});

test('mergeNotificationsIntoFeed and mergeNotificationsIntoToasts update in-place without stacking or remounting', () => {
  const firstPaid: AppNotificationItem = {
    id: 'toast_1',
    dedupKey: 'k1',
    category: 'owner_player_paid',
    title: 'Sarah Jenkins Pressed Paid ($15.00)',
    body: 'body 1',
    clubId: 'club_1',
    sessionId: 'sess_1',
    createdAtMs: 1000,
    read: false,
    replaceKey: 'owner_player_paid:club_1:player_member',
    mergeMode: 'replace',
    sessionCount: 1,
  };
  const secondPaid: AppNotificationItem = {
    ...firstPaid,
    id: 'toast_2',
    dedupKey: 'k2',
    title: 'Sarah Jenkins Pressed Paid ($30.00 · 2 sessions)',
    body: 'body 2',
    sessionId: 'sess_2',
    createdAtMs: 2000,
    sessionCount: 2,
  };

  const mergedFeed = mergeNotificationsIntoFeed([firstPaid], [secondPaid]);
  assert.equal(mergedFeed.length, 1);
  assert.equal(mergedFeed[0].id, 'toast_1');
  assert.match(mergedFeed[0].title, /2 sessions/);

  const mergedToasts = mergeNotificationsIntoToasts([firstPaid], [secondPaid]);
  assert.equal(mergedToasts.nextToasts.length, 1);
  assert.equal(mergedToasts.nextToasts[0].id, 'toast_1');
  assert.deepEqual(mergedToasts.activeIdsToSchedule, ['toast_1']);

  // Sequential member payment confirmations accumulate into one toast and one bell row
  const confirm1: AppNotificationItem = {
    id: 'c_1',
    dedupKey: 'mc_1',
    category: 'member_payment_update',
    title: 'Payment Confirmed · Session 1',
    body: 'Bintang Prime BC: your payment for Session 1 is settled.',
    clubId: 'club_1',
    sessionId: 'sess_1',
    createdAtMs: 10_000,
    read: false,
    replaceKey: 'member_payment_confirmed:club_1',
    mergeMode: 'accumulate_paid',
    sessionCount: 1,
    clubName: 'Bintang Prime BC',
  };
  const confirm2: AppNotificationItem = {
    ...confirm1,
    id: 'c_2',
    dedupKey: 'mc_2',
    title: 'Payment Confirmed · Session 2',
    sessionId: 'sess_2',
    createdAtMs: 10_200,
  };

  const accFeed = mergeNotificationsIntoFeed([confirm1], [confirm2]);
  assert.equal(accFeed.length, 1);
  assert.equal(accFeed[0].id, 'c_1');
  assert.equal(accFeed[0].title, 'Payment Confirmed · 2 sessions');
  assert.equal(accFeed[0].sessionCount, 2);

  const accToasts = mergeNotificationsIntoToasts([confirm1], [confirm2]);
  assert.equal(accToasts.nextToasts.length, 1);
  assert.equal(accToasts.nextToasts[0].id, 'c_1');
  assert.equal(accToasts.nextToasts[0].title, 'Payment Confirmed · 2 sessions');
  assert.deepEqual(accToasts.activeIdsToSchedule, ['c_1']);
});
