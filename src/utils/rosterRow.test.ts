/**
 * rosterRow.test.ts
 *
 * What a session's list says about each player once the split is final: the part of the list they are in,
 * the state beside the amount, and the amount itself.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import type { Club, SessionRsvp } from '../types.ts';
import { describeRosterRow } from '../components/session/rosterRow.ts';
import { previewWalletCoverage } from './walletPreview.ts';

const club = {
  id: 'c1', name: 'Club', noShowFeePercent: 100, clubOwnerPlayerId: 'owner', excludeOwnerFromBilling: false,
} as Club;
const wallet = { creditBalance: 0, freeSessionPasses: 0, waiveAllFees: false };

const describe = (over: Partial<SessionRsvp>, view: { canManage?: boolean; isSelf?: boolean; club?: Club } = {}) => {
  const rsvp = {
    id: 'r', clubId: 'c1', sessionId: 's', playerId: 'p', playerName: 'P', status: 'going', guestCount: 0,
    attendanceOutcome: 'present', penaltyPercentApplied: 100, feeShare: 10.4, grossFeeShare: 10.4,
    paidStatus: 'unpaid', paidMethod: 'pending', ownerId: 'o', ...over,
  } as SessionRsvp;
  const row = describeRosterRow({
    rsvp, club: view.club ?? club, wallet, estimatedShare: 9, isSelf: view.isSelf ?? false, isCompleted: true,
    canManage: view.canManage ?? true, money: (n) => '$' + n.toFixed(2),
    coverageFor: (gross) => previewWalletCoverage({ gross, wallet }),
  });
  return [row.group, row.status?.label ?? null, row.shareLabel, row.detail?.label ?? null];
};

test('open bills: unpaid, part paid, turned down and reported', () => {
  assert.deepEqual(describe({}), ['unpaid', 'Unpaid', '$10.40', null]);
  assert.deepEqual(describe({ feeShare: 6, cashPaidAmount: 4.4, paidMethod: 'Partial Paid' }), [
    'unpaid', 'Part paid', '$6.00', '$4.40 already received',
  ]);
  assert.deepEqual(describe({ paidMethod: 'Rejected' }), ['unpaid', 'Not received', '$10.40', null]);
  assert.deepEqual(describe({ paidStatus: 'pending_approval', paidMethod: 'Submitted' }), [
    'reported', 'Reported', '$10.40', null,
  ]);
  assert.deepEqual(describe({ paidStatus: 'pending_approval', paidMethod: 'Partial ($5.00)' }), [
    'reported', 'Reported', '$10.40', 'Says they sent $5.00',
  ]);
});

test('settled: money, a pass, credit, VIP and a waiver each say so, with the share they stand for', () => {
  const paid = { paidStatus: 'paid' as const, feeShare: 0 };
  assert.deepEqual(describe({ paidStatus: 'paid', paidMethod: 'PayNow' }), ['settled', 'Paid', '$10.40', null]);
  assert.deepEqual(describe({ ...paid, paidMethod: 'Free Session Pass', walletPassApplied: true }), [
    'settled', 'Covered', '$10.40', 'Free Session Pass',
  ]);
  assert.deepEqual(describe({ ...paid, paidMethod: 'Credit ($10.40)', walletCreditApplied: 10.4 }), [
    'settled', 'Covered', '$10.40', 'Credit used ($10.40)',
  ]);
  assert.deepEqual(describe({ ...paid, paidMethod: 'Fee Waived (VIP)', walletWaiverApplied: true }), [
    'settled', 'Covered', '$10.40', 'Fee Waived (VIP)',
  ]);
  assert.deepEqual(describe({ ...paid, paidMethod: 'Fee Waived' }), ['settled', 'Waived', '$10.40', null]);
});

test('a share that changed after paying shows the difference, either way', () => {
  const cash = { paidStatus: 'paid' as const, paidMethod: 'Cash' };
  assert.deepEqual(describe({ ...cash, feeShare: 12.4, cashPaidAmount: 12.4 }), [
    'changed', 'To refund', '$2.00', 'Paid $12.40, share is now $10.40',
  ]);
  assert.deepEqual(describe({ ...cash, feeShare: 8, cashPaidAmount: 8 }), [
    'changed', 'To collect', '$2.40', 'Paid $8.00, share is now $10.40',
  ]);
});

test('the owner, a free share and what other members may see', () => {
  assert.deepEqual(describe({ playerId: 'owner', paidStatus: 'paid', paidMethod: 'Club Owner' }), [
    'settled', 'Paid', '$10.40', null,
  ]);
  const excluded = { ...club, excludeOwnerFromBilling: true };
  assert.deepEqual(describe({ playerId: 'owner', paidMethod: 'Owner Excluded' }, { club: excluded }), [
    'settled', 'Not billed', '$0.00', null,
  ]);
  assert.deepEqual(describe({ feeShare: 0, grossFeeShare: 0 }), ['settled', 'No charge', '$0.00', null]);
  assert.equal(describe({}, { canManage: false })[1], null);
  assert.equal(describe({}, { canManage: false, isSelf: true })[1], 'Unpaid');
});
