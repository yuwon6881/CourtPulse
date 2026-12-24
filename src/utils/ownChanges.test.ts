import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import type { SessionRsvp } from '../types';
import { indexOwnChanges, noteOwnChange, noteOwnRowChanges, readOwnChanges } from './ownChanges';

const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
});
beforeEach(() => store.clear());

const row = (over: Partial<SessionRsvp> = {}): SessionRsvp => ({
  id: 'r1', clubId: 'c1', sessionId: 's1', playerId: 'p1', playerName: 'Ali', guestCount: 0,
  status: 'going', attendanceOutcome: 'present', penaltyPercentApplied: 0, feeShare: 0,
  paidStatus: 'unpaid', paidMethod: 'pending', ownerId: 'u1', updatedAt: 1, ...over,
});

test('my change is recognised, and so is the old copy, but not what someone does next', () => {
  noteOwnRowChanges([row()], new Map([['r1', row({ guestCount: 2 })]]), 1000);
  const own = indexOwnChanges(readOwnChanges(2000));
  assert.equal(own.row('r1', row({ guestCount: 2, updatedAt: 50 })), true, 'as saved');
  assert.equal(own.row('r1', row()), true, 'the copy from before');
  assert.equal(own.row('r1', row({ updatedAt: 60 })), false, 'they removed the guests again');
  assert.equal(own.row('r1', row({ status: 'out' })), false, 'they left');
  assert.equal(own.row('r2', row()), false);
});

test('adding and removing a player are changes too, a change nobody is alerted about is not noted', () => {
  noteOwnRowChanges([], new Map([['r1', row()]]), 1000);
  assert.equal(indexOwnChanges(readOwnChanges(1000)).row('r1', row({ updatedAt: 9 })), true);
  store.clear();
  noteOwnRowChanges([row()], new Map([['r1', null]]), 1000);
  assert.equal(indexOwnChanges(readOwnChanges(1000)).row('r1', undefined), true);
  store.clear();
  noteOwnRowChanges([row()], new Map([['r1', row({ playerName: 'Ali Tan' })]]), 1000);
  assert.deepEqual(readOwnChanges(1000), []);
});

test('notes last a minute, and damaged ones are ignored', () => {
  noteOwnChange('session', 's1', 1000);
  noteOwnChange('request', ['q1', 'q2'], 2000);
  const own = indexOwnChanges(readOwnChanges(30_000));
  assert.deepEqual([own.session('s1'), own.request('q2'), own.session('q1')], [true, true, false]);
  assert.deepEqual(readOwnChanges(70_000), []);
  store.set('courtpulse_own_changes_v1', '{"broken"');
  assert.deepEqual(readOwnChanges(), []);
});
