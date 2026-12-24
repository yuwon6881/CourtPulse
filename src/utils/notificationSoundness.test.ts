/**
 * Each test here is a flaw the alerts once had: told about your own action, false or doubled
 * alerts, changes that went missing, and old alerts coming back.
 */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Club, ClubJoinRequest, Player, PlayerBenefitWallet, Session, SessionRsvp } from '../types';
import {
  ABSENCE_CONFIRM_MS,
  evaluateClubAndSessionNotifications,
  markNotificationRead,
  pruneNotificationFeed,
  type AppNotificationItem,
  type RsvpSnapshotEntry,
} from './notificationLogic';
import type { OwnChange } from './ownChanges';

const T0 = Date.parse('2026-10-22T00:00:00Z');

const club = (over: Partial<Club> = {}): Club => ({
  id: 'c1', name: 'Harbour Club', description: '', freeCancelHours: 24, lockCancelHours: 4,
  lateCancelFeePercent: 50, noShowFeePercent: 100, paymentInfo: '', clubOwnerPlayerId: 'p_host',
  ownerId: 'uid_host', timezone: 'Asia/Singapore', currency: 'SGD', ...over,
});
const player = (id: string, over: Partial<Player> = {}): Player => ({
  id, name: id, playerTag: id, joinedClubIdsCsv: 'c1', wins: 0, losses: 0, gamesPlayed: 0,
  pointsScored: 0, pointsConceded: 0, singlesWins: 0, singlesLosses: 0, doublesWins: 0,
  doublesLosses: 0, ratingScore: 1200, ownerId: `uid_${id}`, authUid: `uid_${id}`, ...over,
});
const session = (over: Partial<Session> = {}): Session => ({
  id: 's1', clubId: 'c1', title: 'Friday Night', venue: 'Hall', courtNumbers: 'Court 1',
  sessionDate: '2099-12-31', startTime: '20:00', endTime: '22:00', bookingStatus: 'booked',
  courtFee: 40, shuttlesUsed: 0, shuttleUnitCost: 3, shuttleFee: 0, maxPlayers: 12,
  organizerName: 'Host', paymentInfo: '', feeSplitFinalized: false, ownerId: 'uid_p_host',
  updatedAt: 1, ...over,
});
const finalized = (over: Partial<Session> = {}) =>
  session({ bookingStatus: 'completed', feeSplitFinalized: true, updatedAt: 5, ...over });
const row = (playerId: string, updatedAt: number, over: Partial<SessionRsvp> = {}): SessionRsvp => ({
  id: `${over.sessionId ?? 's1'}_${playerId}`, clubId: 'c1', sessionId: 's1', playerId,
  playerName: playerId, guestCount: 0, status: 'going', attendanceOutcome: 'present',
  penaltyPercentApplied: 0, feeShare: 0, paidStatus: 'unpaid', paidMethod: 'pending',
  ownerId: `uid_${playerId}`, updatedAt, ...over,
});
const wallet = (over: Partial<PlayerBenefitWallet> = {}): PlayerBenefitWallet => ({
  creditBalance: 0, freeSessionPasses: 0, waiveAllFees: false, ...over,
});

interface World {
  sessions?: Session[];
  rsvps?: SessionRsvp[];
  clubs?: Club[];
  wallet?: PlayerBenefitWallet;
  joinRequests?: ClubJoinRequest[];
  ownChanges?: OwnChange[];
  /** Time since the previous look. */
  after?: number;
}

/** One browser: keeps the baseline and the keys between looks, and lists the titles it would show. */
function browser(viewer: Player, options: { admin?: boolean } = {}) {
  let baseline: Record<string, RsvpSnapshotEntry> | null = null;
  let keys = new Set<string>();
  let now = T0;
  const look = (world: World, viewerNow: Player = viewer) => {
    now += world.after ?? 10_000;
    const out = evaluateClubAndSessionNotifications({
      activePlayer: viewerNow,
      authUid: viewer.authUid,
      clubs: world.clubs ?? [club()],
      sessions: world.sessions ?? [session()],
      rsvps: world.rsvps ?? [],
      joinRequests: world.joinRequests,
      ownChanges: world.ownChanges,
      wallets: world.wallet ? { [`c1::${viewer.id}`]: world.wallet } : undefined,
      walletsReady: Boolean(world.wallet),
      prevSnapshot: baseline,
      notifiedKeys: keys,
      canManageClubById: () => Boolean(options.admin),
      nowMs: now,
    });
    baseline = JSON.parse(JSON.stringify(out.nextSnapshot));
    keys = new Set(out.notifiedKeys);
    const shown = out.pendingToQueue.filter((n) => !keys.has(n.dedupKey));
    shown.forEach((n) => keys.add(n.dedupKey));
    return Object.assign(shown.map((n) => n.title), { items: shown, recheckInMs: out.recheckInMs });
  };
  return Object.assign(look, {
    /** What a full or cleared key list leaves behind: only the baseline. */
    forgetKeys: () => {
      keys = new Set();
    },
    baseline: () => baseline,
  });
}

const host = player('p_host');
const ali = player('ali');
const ben = row('ben', 1);

// --- Never about your own action ------------------------------------------------------------

test('the host hears nothing about what they do themselves', () => {
  const look = browser(host);
  look({ sessions: [], rsvps: [] });
  const mine = row('p_host', 2);
  assert.deepEqual([...look({ rsvps: [mine] })], [], 'created a session and joined it');
  const added = row('ali', 3, { ownerId: 'uid_p_host' });
  assert.deepEqual([...look({ rsvps: [mine, added] })], [], 'added a player');
  assert.deepEqual(
    [...look({ sessions: [session({ startTime: '19:00', updatedAt: 4 })], rsvps: [mine, added] })],
    [],
    'moved the session'
  );
  assert.deepEqual(
    [...look({ sessions: [finalized()], rsvps: [{ ...mine, feeShare: 10, updatedAt: 5 }, { ...added, feeShare: 10, updatedAt: 5 }] })],
    [],
    'finalized'
  );
});

test("the host changing a player's guests is not reported back to them, the player's own change is", () => {
  const look = browser(host);
  look({ rsvps: [row('ali', 1)] });
  const change: OwnChange = {
    kind: 'row', id: 's1_ali', atMs: T0, after: 'going|2|unpaid', before: 'going|0|unpaid@1',
  };
  const mine = row('ali', 2, { guestCount: 2 });
  assert.deepEqual([...look({ rsvps: [mine], ownChanges: [change] })], []);
  assert.deepEqual([...look({ rsvps: [row('ali', 1)], ownChanges: [change] })], [], 'an older copy, or a failed save');
  assert.deepEqual([...look({ rsvps: [mine], ownChanges: [change] })], []);
  assert.deepEqual([...look({ rsvps: [row('ali', 9)], ownChanges: [change] })], ['ali Removed 2 Guests']);
});

test('rejecting payments does not tell the host about them again while the save is on its way', () => {
  const look = browser(host);
  const pending = row('ali', 2, { feeShare: 8, paidStatus: 'pending_approval', paidMethod: 'PayNow' });
  look({ sessions: [finalized()], rsvps: [row('ali', 1, { feeShare: 8 })] });
  assert.equal(look({ sessions: [finalized()], rsvps: [pending] }).length, 1);
  const change: OwnChange = {
    kind: 'row', id: 's1_ali', atMs: T0, after: 'going|0|unpaid', before: 'going|0|pending_approval@2',
  };
  const world = (r: SessionRsvp): World => ({ sessions: [finalized()], rsvps: [r], ownChanges: [change] });
  assert.deepEqual([...look(world({ ...pending, paidStatus: 'unpaid', paidMethod: 'Rejected' }))], []);
  assert.deepEqual([...look(world(pending))], [], 'the old copy comes by once more');
  assert.deepEqual([...look(world({ ...pending, paidStatus: 'unpaid', paidMethod: 'Rejected', updatedAt: 3 }))], []);
  assert.equal(look(world({ ...pending, updatedAt: 4 })).length, 1, 'they report it again');
});

test('a payment turned down elsewhere and reported again is told, a changed bill or name is not', () => {
  const pending = (updatedAt: number, over: Partial<SessionRsvp> = {}): World => ({
    sessions: [finalized()],
    rsvps: [row('ali', updatedAt, { feeShare: 8, grossFeeShare: 8, paidStatus: 'pending_approval', paidMethod: 'Submitted', ...over })],
  });
  const look = browser(host);
  look(pending(2));
  assert.deepEqual([...look(pending(2))], []);
  assert.deepEqual([...look(pending(9))], ['ali Pressed Paid (S$8.00)']);
  assert.deepEqual([...look(pending(9))], [], 'once');
  assert.deepEqual([...look(pending(10, { playerName: 'Ali Tan' }))], []);
  assert.deepEqual([...look(pending(11, { playerName: 'Ali Tan', grossFeeShare: 9 }))], []);
});

test('a site admin settling their own bill in somebody else’s club is not told about it', () => {
  const me = player('p_admin');
  const bill = (v: number, over: Partial<SessionRsvp> = {}): World => ({
    sessions: [finalized()], rsvps: [row('p_admin', v, { feeShare: 8, grossFeeShare: 8, ...over })],
  });
  const paid = { paidStatus: 'paid', paidMethod: 'Received', cashPaidAmount: 8 } as const;
  const mine = browser(me, { admin: true });
  mine(bill(2));
  const own: OwnChange = { kind: 'row', id: 's1_p_admin', atMs: T0, after: 'going|0|paid', before: 'going|0|unpaid@2' };
  assert.deepEqual([...mine({ ...bill(3, paid), ownChanges: [own] })], []);
  const byHost = browser(me, { admin: true });
  byHost(bill(2));
  assert.deepEqual([...byHost(bill(3, paid))], ['Payment Confirmed · Friday Night']);
});

test('a site admin hears about their own club only, or one nobody owns', () => {
  const admin = player('p_admin', { joinedClubIdsCsv: '' });
  const theirs = browser(admin, { admin: true });
  theirs({});
  assert.deepEqual([...theirs({ rsvps: [ben] })], []);
  const orphan = browser(admin, { admin: true });
  const world = { clubs: [club({ clubOwnerPlayerId: '' })] };
  orphan(world);
  assert.deepEqual([...orphan({ ...world, rsvps: [ben] })], ['ben Joined Session']);
});

// --- One true alert per event ------------------------------------------------------------------

test('finalize, reopen and finalize again: one alert each time, never a $0.00', () => {
  const look = browser(ali);
  look({ rsvps: [row('ali', 1), ben] });
  // Rows are charged first, the session flag comes last
  assert.deepEqual([...look({ rsvps: [row('ali', 2, { feeShare: 12, grossFeeShare: 12 }), ben] })], []);
  const bill = row('ali', 2, { feeShare: 12, grossFeeShare: 12 });
  assert.deepEqual([...look({ sessions: [finalized()], rsvps: [bill, ben] })], ['Session Fees Finalized · Friday Night']);
  // Reopen: the row is cleared while the session still reads as final
  assert.deepEqual([...look({ sessions: [finalized()], rsvps: [row('ali', 6), ben] })], []);
  assert.deepEqual([...look({ sessions: [session({ updatedAt: 7 })], rsvps: [row('ali', 6), ben] })], []);
  const again = look({
    sessions: [finalized({ updatedAt: 9 })],
    rsvps: [row('ali', 8, { feeShare: 12, grossFeeShare: 12 }), ben],
  });
  assert.deepEqual([...again], ['Session Fees Finalized · Friday Night'], 'even for the same amount');
  assert.match(again.items[0].body, /Your share is S\$12\.00/);
});

test('the session flag arriving before my own charge waits for the amount', () => {
  const look = browser(ali);
  look({ rsvps: [row('ali', 1), ben] });
  assert.deepEqual([...look({ sessions: [finalized()], rsvps: [row('ali', 1), ben] })], []);
  assert.deepEqual(
    [...look({ sessions: [finalized()], rsvps: [row('ali', 6, { feeShare: 12, grossFeeShare: 12 }), ben] })],
    ['Session Fees Finalized · Friday Night']
  );
});

test('reopening a split I paid for is not a refund, a lasting one is', () => {
  const paid = { feeShare: 12, grossFeeShare: 12, paidStatus: 'paid', paidMethod: 'Received' } as const;
  const look = browser(ali);
  look({ sessions: [finalized()], rsvps: [row('ali', 5, paid), ben] });
  const cleared = row('ali', 6, { ...paid, grossFeeShare: 0 });
  const during = look({ sessions: [finalized()], rsvps: [cleared, ben], after: 1000 });
  assert.deepEqual([...during], []);
  assert.ok((during.recheckInMs ?? 0) > 0);
  assert.deepEqual([...look({ sessions: [session({ updatedAt: 7 })], rsvps: [cleared, ben], after: 1000 })], []);

  const other = browser(ali);
  other({ sessions: [finalized()], rsvps: [row('ali', 5, paid), ben] });
  assert.deepEqual([...other({ sessions: [finalized()], rsvps: [cleared, ben], after: 1000 })], []);
  assert.deepEqual([...other({ sessions: [finalized()], rsvps: [cleared, ben], after: ABSENCE_CONFIRM_MS })], [
    'Your Share Changed · Friday Night',
  ]);
  assert.deepEqual([...other({ sessions: [finalized()], rsvps: [cleared, ben] })], [], 'once');
});

test('a paid bill the host opens again says what is due now', () => {
  const look = browser(ali);
  look({ sessions: [finalized()], rsvps: [row('ali', 5, { feeShare: 12, grossFeeShare: 12, paidStatus: 'paid', paidMethod: 'Received' })] });
  const out = look({ sessions: [finalized()], rsvps: [row('ali', 6, { feeShare: 15, grossFeeShare: 15 })] });
  assert.deepEqual([...out], ['Balance Updated · Friday Night']);
  assert.match(out.items[0].body, /You now have S\$15\.00 to pay/);
});

test('the same change again is a new alert', () => {
  const look = browser(ali);
  const at = (startTime: string, updatedAt: number): World => ({
    sessions: [session({ startTime, updatedAt })], rsvps: [row('ali', 1), ben],
  });
  look(at('20:00', 1));
  for (const [time, version] of [['19:00', 2], ['20:00', 3], ['19:00', 4], ['20:00', 5]] as const) {
    assert.deepEqual([...look(at(time, version))], ['Session Updated · Friday Night'], `${time} at ${version}`);
    assert.deepEqual([...look(at(time, version))], [], 'and only once');
  }
});

test('the same extra due after it was settled is a new alert', () => {
  const look = browser(ali);
  const paid = (gross: number, fee: number, v: number): World => ({
    sessions: [finalized()],
    rsvps: [row('ali', v, { grossFeeShare: gross, feeShare: fee, paidStatus: 'paid', paidMethod: 'Received' })],
  });
  look(paid(12, 12, 5));
  assert.deepEqual([...look(paid(15, 12, 6))], ['Your Share Changed · Friday Night']);
  assert.deepEqual([...look(paid(15, 15, 7))], []);
  assert.deepEqual([...look(paid(18, 15, 8))], ['Your Share Changed · Friday Night']);
});

test('old alerts stay gone when the list of shown alerts runs full', () => {
  const look = browser(ali);
  const world: World = {
    sessions: [finalized(), session({ id: 's2', title: 'Sunday' })],
    rsvps: [row('ali', 5, { feeShare: 12, grossFeeShare: 12 }), row('ben', 1, { sessionId: 's2' })],
  };
  assert.equal(look(world).length, 2, 'one open bill, one session to join');
  look.forgetKeys();
  assert.deepEqual([...look(world)], []);

  const hosting = browser(host);
  const reported = row('ali', 5, { feeShare: 8, paidStatus: 'pending_approval', paidMethod: 'PayNow' });
  assert.equal(hosting({ sessions: [finalized()], rsvps: [reported] }).length, 1);
  hosting.forgetKeys();
  assert.deepEqual([...hosting({ sessions: [finalized()], rsvps: [reported] })], []);
});

test('a slower tab with an older copy says nothing and keeps the newer baseline', () => {
  const look = browser(host);
  look({ rsvps: [row('ali', 1)] });
  assert.deepEqual([...look({ rsvps: [row('ali', 3, { status: 'out' })] })], ['ali Left Session']);
  assert.deepEqual([...look({ rsvps: [row('ali', 1)] })], [], 'not "joined"');
  assert.deepEqual([...look({ rsvps: [row('ali', 3, { status: 'out' })] })], [], 'and not "left" again');

  const member = browser(ali);
  const at = (startTime: string, updatedAt: number): World => ({
    sessions: [session({ startTime, updatedAt })], rsvps: [row('ali', 1), ben],
  });
  member(at('20:00', 1));
  assert.equal(member(at('19:00', 5)).length, 1);
  assert.deepEqual([...member(at('20:00', 1))], []);
  assert.deepEqual([...member(at('19:00', 5))], []);
});

// --- Nothing goes missing ------------------------------------------------------------------------

test('a club that has not loaded keeps its baseline, so its changes are still told', () => {
  const look = browser(ali);
  look({ rsvps: [row('ali', 1), ben] });
  assert.deepEqual([...look({ clubs: [], rsvps: [row('ali', 1), ben] })], []);
  assert.deepEqual([...look({ sessions: [session({ venue: 'New Hall', updatedAt: 2 })], rsvps: [row('ali', 1), ben] })], [
    'Session Updated · Friday Night',
  ]);

  const hosting = browser(host);
  hosting({});
  hosting({ clubs: [] });
  assert.deepEqual([...hosting({ rsvps: [ben] })], ['ben Joined Session']);
});

test('a deleted session reads as cancelled, never as "removed, you can sign up again"', () => {
  const look = browser(ali);
  look({ sessions: [session(), session({ id: 's2' })], rsvps: [row('ali', 1), ben, row('ben', 1, { sessionId: 's2' })] });
  // Its rows go first, the session last
  const rowsGone = look({ sessions: [session(), session({ id: 's2' })], rsvps: [row('ben', 1, { sessionId: 's2' })], after: 1000 });
  assert.deepEqual([...rowsGone], []);
  assert.ok((rowsGone.recheckInMs ?? 0) > 0, 'asks to look again');
  const gone = { sessions: [session({ id: 's2' })], rsvps: [row('ben', 1, { sessionId: 's2' })] };
  assert.deepEqual([...look({ ...gone, after: 1000 })], []);
  const told = look({ ...gone, after: ABSENCE_CONFIRM_MS });
  assert.deepEqual([...told], ['Session Cancelled · Friday Night']);
  assert.match(told.items[0].body, /2099-12-31 \(20:00–22:00 at Hall\) was cancelled/);
  assert.deepEqual([...look(gone)], [], 'once');
});

test('a session that is over, or that I left, is not "cancelled" when it is deleted', () => {
  for (const [s, r] of [
    [finalized(), row('ali', 1)],
    [session({ sessionDate: '2026-10-01' }), row('ali', 1)],
    [session(), row('ali', 1, { status: 'out' })],
  ] as const) {
    const look = browser(ali);
    look({ sessions: [s], rsvps: [r] });
    look({ sessions: [], rsvps: [] });
    assert.deepEqual([...look({ sessions: [], rsvps: [] })], []);
  }
});

test('being taken off a session does not also announce it as new', () => {
  const look = browser(ali);
  look({ rsvps: [row('ali', 1), ben] });
  look({ rsvps: [ben] });
  assert.deepEqual([...look({ rsvps: [ben] })], ['Removed From Session · Friday Night']);
  assert.deepEqual([...look({ rsvps: [ben] })], []);
});

test('being taken off right after joining is told, a sign-up that failed to save is not', () => {
  const joined: OwnChange = { kind: 'row', id: 's1_ali', atMs: T0, after: 'going|0|unpaid', before: 'none@' };
  const look = browser(ali);
  const at = (rsvps: SessionRsvp[]): World => ({ rsvps: [...rsvps, ben], ownChanges: [joined] });
  look(at([]));
  look(at([row('ali', 2)]));
  look(at([]));
  assert.deepEqual([...look(at([]))], ['Removed From Session · Friday Night']);

  const failed = browser(ali);
  failed(at([]));
  failed(at([row('ali', 0, { updatedAt: undefined })]));
  failed(at([]));
  assert.deepEqual([...failed(at([]))], []);
});

test('the host adding me is told; joining by myself on another device is not', () => {
  const look = browser(ali);
  look({ rsvps: [ben] });
  assert.deepEqual([...look({ rsvps: [ben, row('ali', 2, { ownerId: 'uid_p_host' })] })], ['Added To Session · Friday Night']);
  const other = browser(ali);
  other({ rsvps: [ben] });
  assert.deepEqual([...other({ rsvps: [ben, row('ali', 2)] })], []);
});

test('a court change and a lost booking are told', () => {
  const look = browser(ali);
  const at = (over: Partial<Session>): World => ({ sessions: [session(over)], rsvps: [row('ali', 1), ben] });
  look(at({}));
  assert.match(look(at({ courtNumbers: 'Court 5', updatedAt: 2 })).items[0].body, /courts are now Court 5/);
  assert.match(look(at({ courtNumbers: 'Court 5', bookingStatus: 'pending', updatedAt: 3 })).items[0].body, /no longer confirmed/);
});

// --- Money wording -------------------------------------------------------------------------------

test('a rejected part payment names the part, several at once are one alert', () => {
  const look = browser(ali);
  const pending = (id: string, over: Partial<SessionRsvp> = {}) =>
    row('ali', 5, { sessionId: id, feeShare: 12, grossFeeShare: 12, paidStatus: 'pending_approval', paidMethod: 'Partial (S$5.00)', ...over });
  const sessions = ['s1', 's2'].map((id) => finalized({ id, title: id }));
  look({ sessions, rsvps: [pending('s1'), pending('s2')] });
  const one = look({ sessions, rsvps: [pending('s1', { paidStatus: 'unpaid', paidMethod: 'Rejected', updatedAt: 6 }), pending('s2')] });
  assert.deepEqual([...one], ['Payment Not Received · s1']);
  assert.match(one.items[0].body, /S\$5\.00/);

  const both = browser(ali);
  both({ sessions, rsvps: [pending('s1'), pending('s2')] });
  const out = both({
    sessions,
    rsvps: ['s1', 's2'].map((id) => pending(id, { paidStatus: 'unpaid', paidMethod: 'Rejected', updatedAt: 6 })),
  });
  assert.deepEqual([...out], ['Payment Not Received · 2 sessions']);
  assert.match(out.items[0].body, /S\$10\.00/);
});

test('stored payment labels never show their raw form', () => {
  const look = browser(ali);
  const ringgit = { clubs: [club({ currency: 'MYR' })] };
  look({ ...ringgit, rsvps: [row('ali', 1), ben] });
  const out = look({
    ...ringgit,
    sessions: [finalized()],
    rsvps: [row('ali', 5, { grossFeeShare: 12.5, walletCreditApplied: 12.5, paidStatus: 'paid', paidMethod: 'Credit ($12.50)' }), ben],
  });
  assert.equal(out.length, 1);
  assert.match(out.items[0].body, /nothing to pay\. Credit used \(RM12\.50\)/);
});

// --- Passes and credit ------------------------------------------------------------------------------

test('credit the host adds is told; credit spent or handed back is not', () => {
  const look = browser(ali);
  look({ rsvps: [row('ali', 1)], wallet: wallet({ creditBalance: 10 }) });
  const added = look({ rsvps: [row('ali', 1)], wallet: wallet({ creditBalance: 30 }) });
  assert.deepEqual([...added], ['Credit Received · Harbour Club']);
  assert.match(added.items[0].body, /S\$20\.00 credit was added, so you now have S\$30\.00/);
  const spent = row('ali', 5, { grossFeeShare: 12, walletCreditApplied: 12, paidStatus: 'paid', paidMethod: 'Credit ($12.00)' });
  const isCredit = (titles: string[]) => titles.filter((t) => t.startsWith('Credit'));
  assert.deepEqual(isCredit([...look({ sessions: [finalized()], rsvps: [spent], wallet: wallet({ creditBalance: 18 }) })]), []);
  assert.deepEqual(isCredit([...look({ sessions: [session({ updatedAt: 7 })], rsvps: [row('ali', 6)], wallet: wallet({ creditBalance: 30 }) })]), []);
});

test('a pass taken back and given again is told again', () => {
  const look = browser(ali);
  const at = (freeSessionPasses: number) => [...look({ rsvps: [row('ali', 1)], wallet: wallet({ freeSessionPasses }) })];
  at(0);
  const told = ['Free Session Pass Received · Harbour Club'];
  assert.deepEqual(at(1), told);
  assert.deepEqual(at(0), []);
  assert.deepEqual(at(1), told);
});

// --- Many at once ------------------------------------------------------------------------------------

test('turning alerts on tells what is open now, not the history', () => {
  const old = Array.from({ length: 24 }, (_, i) => finalized({ id: `old${i}`, title: `Old ${i}` }));
  const bills = old.map((s, i) =>
    row('ali', 5, i < 4
      ? { sessionId: s.id, feeShare: 10, grossFeeShare: 10 }
      : { sessionId: s.id, feeShare: 10, grossFeeShare: 10, paidStatus: 'paid', paidMethod: 'Received' })
  );
  const fresh = ['a', 'b', 'c'].map((id) => session({ id, title: `Next ${id}` }));
  const out = browser(ali)({ sessions: [...old, ...fresh], rsvps: bills });
  assert.deepEqual([...out], ['4 Open Bills · Harbour Club', '3 New Sessions · Harbour Club']);
  assert.match(out.items[0].body, /S\$40\.00 in total/);

  const waiting = ['a', 'b', 'c', 'd'].map((id) =>
    row(id, 5, { feeShare: 10, paidStatus: 'pending_approval', paidMethod: 'PayNow' })
  );
  assert.deepEqual([...browser(host)({ sessions: [finalized()], rsvps: waiting })], ['4 Players Pressed Paid · Harbour Club']);
});

test('many players joining while the host was away are one alert', () => {
  const look = browser(host);
  look({});
  const out = look({ rsvps: ['a', 'b', 'c', 'd'].map((id) => row(id, 2)) });
  assert.deepEqual([...out], ['4 Players Joined · Friday Night']);
  assert.match(out.items[0].body, /^a, b and 2 more joined/);
});

test('a session that is already full is announced when a spot opens', () => {
  const look = browser(ali);
  const full = { sessions: [session({ maxPlayers: 2 })], rsvps: [ben, row('cal', 1)] };
  assert.deepEqual([...look(full)], []);
  assert.deepEqual([...look({ ...full, rsvps: [ben] })], ['Spot Open · Harbour Club']);
  assert.deepEqual([...look(full)], []);
  assert.deepEqual([...look({ ...full, rsvps: [ben] })], []);
});

test('players of a reopened split are not "joining" it', () => {
  const look = browser(host);
  const paid = row('ali', 5, { feeShare: 10, grossFeeShare: 10, paidStatus: 'paid', paidMethod: 'Received' });
  look({ sessions: [finalized()], rsvps: [paid] });
  assert.deepEqual([...look({ sessions: [session({ updatedAt: 6 })], rsvps: [paid] })], []);
  assert.deepEqual([...look({ sessions: [session({ updatedAt: 6 })], rsvps: [paid, ben] })], ['ben Joined Session']);
});

// --- Joining a club ------------------------------------------------------------------------------------

test('a request to join reaches the host once, and the player hears when it is approved', () => {
  const request: ClubJoinRequest = {
    id: 'req_dee', clubId: 'c1', playerId: 'dee', playerName: 'Dee', playerTag: 'dee', requestedAt: '2026-10-22T00:00:00.000Z',
  };
  const hosting = browser(host);
  hosting({});
  assert.deepEqual([...hosting({ joinRequests: [request] })], ['Dee Asked To Join · Harbour Club']);
  hosting.forgetKeys();
  assert.deepEqual([...hosting({ joinRequests: [request] })], []);
  assert.deepEqual([...hosting({ joinRequests: [] })], []);
  assert.deepEqual(
    [...hosting({ joinRequests: [{ ...request, requestedAt: '2026-10-22T02:00:00.000Z' }] })],
    ['Dee Asked To Join · Harbour Club'],
    'asking again later is new'
  );

  const dee = player('dee', { joinedClubIdsCsv: '' });
  const joined = player('dee');
  const asking = browser(dee);
  asking({ sessions: [], joinRequests: [request] });
  const out = asking({ sessions: [], joinRequests: [] }, joined);
  assert.deepEqual([...out], ['Request Approved · Harbour Club']);
  assert.equal(out.items[0].opensClub, true);

  const cancelled = browser(dee);
  cancelled({ sessions: [], joinRequests: [request] });
  assert.deepEqual([...cancelled({ sessions: [], ownChanges: [{ kind: 'request', id: 'req_dee', atMs: T0 }] })], []);
  assert.deepEqual([...cancelled({ sessions: [] }, joined)], []);
});

// --- Upgrades and the bell ------------------------------------------------------------------------------

test('a baseline saved by the previous version is understood without a burst', () => {
  const entry = (over: Record<string, unknown>): RsvpSnapshotEntry =>
    ({ status: 'going', guestCount: 0, paidStatus: 'unpaid', paidMethod: '', feeShare: 0, playerName: '', playerId: '', sessionId: '', clubId: 'c1', ...over });
  const bill = row('ali', 5, { feeShare: 12, grossFeeShare: 12 });
  const out = evaluateClubAndSessionNotifications({
    activePlayer: ali, authUid: ali.authUid, clubs: [club()],
    sessions: [finalized(), session({ id: 's2' })],
    rsvps: [bill, row('ali', 1, { sessionId: 's2' })],
    prevSnapshot: {
      '__mine__:s1_ali': entry({ playerId: 'ali', sessionId: 's1', feeShare: 12, cashPaidAmount: 0, passApplied: false }),
      '__mine__:s2_ali': entry({ playerId: 'ali', sessionId: 's2' }),
      '__session__:s1': entry({ playerId: 'ali', sessionId: 's1', sessionFinalized: true, bookingStatus: 'completed' }),
      '__session__:s2': entry({ playerId: 'ali', sessionId: 's2', sessionFinalized: false, bookingStatus: 'booked', sessionDate: '2099-12-31', startTime: '20:00', endTime: '22:00', venue: 'Hall', courtNumbers: 'Court 1' }),
    },
    notifiedKeys: new Set(),
    canManageClubById: () => false,
    nowMs: T0,
  });
  assert.deepEqual(out.pendingToQueue.map((n) => n.title), []);
});

test('the baseline keeps only what can still change', () => {
  const look = browser(host);
  const old = Array.from({ length: 50 }, (_, i) => finalized({ id: `old${i}` }));
  const paid = old.flatMap((s) =>
    ['a', 'b', 'c'].map((p) => row(p, 5, { sessionId: s.id, feeShare: 10, paidStatus: 'paid', paidMethod: 'Received' }))
  );
  look({ sessions: old, rsvps: [...paid, row('d', 5, { sessionId: 'old1', feeShare: 10 })] });
  const rows = Object.keys(look.baseline() ?? {}).filter((k) => !k.startsWith('__'));
  assert.deepEqual(rows, ['old1_d']);
});

test('reading a merged alert in the toast also reads it in the bell', () => {
  const item = (over: Partial<AppNotificationItem>): AppNotificationItem => ({
    id: 'a', dedupKey: 'k', category: 'member_payment_update', title: '', body: '', clubId: 'c1',
    sessionId: 's1', createdAtMs: T0, read: false, ...over,
  });
  const feed = [item({ id: 'bell', replaceKey: 'member_payment_confirmed:c1' }), item({ id: 'other' })];
  const read = markNotificationRead(feed, { id: 'toast', replaceKey: 'member_payment_confirmed:c1' });
  assert.deepEqual(read.map((n) => n.read), [true, false]);
});

test('a bill older than a month stays in the bell of someone who just turned alerts on', () => {
  const day = 86_400_000;
  const item: AppNotificationItem = {
    id: 'a', dedupKey: 'k', category: 'fees_finalized', title: '', body: '', clubId: 'c1',
    sessionId: 's1', createdAtMs: T0 - 40 * day, noticedAtMs: T0, read: false,
  };
  const left = (nowMs: number) =>
    pruneNotificationFeed([item], { sessions: [finalized()], rsvps: [], clubs: [club()], activePlayerId: 'ali', nowMs }).length;
  assert.deepEqual([left(T0), left(T0 + 31 * day)], [1, 0]);
});

test('a cancelled session stays in the bell although its session is gone', () => {
  const item: AppNotificationItem = {
    id: 'a', dedupKey: 'k', category: 'member_session_cancelled', title: '', body: '', clubId: 'c1',
    sessionId: '', createdAtMs: T0, read: false,
  };
  assert.equal(pruneNotificationFeed([item], { sessions: [], rsvps: [], clubs: [], activePlayerId: 'ali', nowMs: T0 }).length, 1);
});
