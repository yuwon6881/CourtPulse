import assert from 'node:assert/strict';
import test from 'node:test';
import { numberOr } from '../components/ui/numberText.ts';
import { isWaitingForClubData, type ClubDataWait } from './clubDataWait.ts';

const ready: ClubDataWait = {
  signedIn: true,
  dataLoaded: true,
  seenBefore: true,
  sessionCount: 3,
  clubsLoaded: true,
  clubCount: 1,
};

test('the first load waits, even once some sessions are in', () => {
  assert.equal(isWaitingForClubData({ ...ready, dataLoaded: false, seenBefore: false, sessionCount: 0 }), true);
  assert.equal(isWaitingForClubData({ ...ready, dataLoaded: false, seenBefore: false }), true);
  assert.equal(isWaitingForClubData(ready), false);
});

test('a refresh after joining or leaving a club keeps what is on screen', () => {
  assert.equal(isWaitingForClubData({ ...ready, dataLoaded: false }), false);
  assert.equal(isWaitingForClubData({ ...ready, dataLoaded: false, sessionCount: 0 }), true);
});

test('no clubs is only claimed once the clubs have answered', () => {
  const none = { ...ready, sessionCount: 0, clubCount: 0 };
  assert.equal(isWaitingForClubData({ ...none, clubsLoaded: false }), true);
  assert.equal(isWaitingForClubData(none), false);
});

test('the local demo never waits', () => {
  assert.equal(
    isWaitingForClubData({ signedIn: false, dataLoaded: false, seenBefore: false, sessionCount: 0, clubsLoaded: false, clubCount: 0 }),
    false
  );
});

test('a typed 0 is a value; only an empty field takes the usual one', () => {
  assert.equal(numberOr('0', 50), 0);
  assert.equal(numberOr('12.5', 50), 12.5);
  assert.equal(numberOr('  ', 50), 50);
  assert.equal(numberOr('abc', 50), 50);
});
