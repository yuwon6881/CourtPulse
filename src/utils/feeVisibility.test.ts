import assert from 'node:assert/strict';
import test from 'node:test';
import { getFeeVisibleClubs } from './feeVisibility';

const clubs = [{ id: 'bintang' }, { id: 'metro' }];
const ids = (list: { id: string }[]) => list.map((c) => c.id);

test('a member sees their own fees in every club', () => {
  assert.deepEqual(ids(getFeeVisibleClubs(clubs, { isSelf: true, managesClub: () => false })), ['bintang', 'metro']);
});

test('another member sees none of them', () => {
  assert.deepEqual(getFeeVisibleClubs(clubs, { isSelf: false, managesClub: () => false }), []);
});

test('a club owner sees fees in their own club, never in the other clubs of that member', () => {
  assert.deepEqual(ids(getFeeVisibleClubs(clubs, { isSelf: false, managesClub: (id) => id === 'metro' })), ['metro']);
});

test('a site admin sees them all', () => {
  assert.deepEqual(ids(getFeeVisibleClubs(clubs, { isSelf: false, managesClub: () => true })), ['bintang', 'metro']);
});
