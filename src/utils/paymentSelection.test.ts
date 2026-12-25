import assert from 'node:assert/strict';
import test from 'node:test';
import type { OutstandingDebtItem } from '../types.ts';
import { paymentButtonLabel, resolvePaymentTargets } from '../components/users/paymentSelection.ts';

const bill = (id: string, feeShare: number, paidStatus: 'unpaid' | 'pending_approval' = 'unpaid') =>
  ({ rsvp: { id, feeShare, paidStatus }, session: { id: `s_${id}` } }) as unknown as OutstandingDebtItem;
const ids = (items: OutstandingDebtItem[]) => items.map((d) => d.rsvp.id);

const mixed = [bill('a', 11.25), bill('b', 13.83), bill('c', 12.5, 'pending_approval')];

test('with nothing ticked the button settles every open bill', () => {
  const t = resolvePaymentTargets(mixed, new Set());
  assert.deepEqual(ids(t.bills), ['a', 'b', 'c']);
  assert.equal(t.total, 37.58);
  assert.equal(t.everything, true);
  assert.equal(paymentButtonLabel(t), 'Mark all 3 as paid');
});

test('ticked bills are the only ones settled', () => {
  const t = resolvePaymentTargets(mixed, new Set(['a', 'c']));
  assert.deepEqual(ids(t.bills), ['a', 'c']);
  assert.equal(t.total, 23.75);
  assert.equal(t.everything, false);
  assert.equal(t.canReject, false);
  assert.equal(paymentButtonLabel(t), 'Mark 2 as paid');
});

test('a tick left over from a bill that has gone does not count', () => {
  const t = resolvePaymentTargets(mixed, new Set(['gone']));
  assert.equal(t.everything, true);
});

test('a reported payment is confirmed, or turned down', () => {
  const t = resolvePaymentTargets(mixed, new Set(['c']));
  assert.equal(paymentButtonLabel(t), 'Confirm received');
  assert.equal(t.canReject, true);
});

test('some of several reports can be confirmed but not turned down together', () => {
  const reports = ['x', 'y', 'z'].map((id) => bill(id, 10, 'pending_approval'));
  assert.equal(resolvePaymentTargets(reports, new Set(['x', 'y'])).canReject, false);
  const all = resolvePaymentTargets(reports, new Set());
  assert.equal(all.canReject, true);
  assert.equal(paymentButtonLabel(all), 'Confirm all 3');
});

test('no open bills leaves nothing to settle', () => {
  const t = resolvePaymentTargets([], new Set());
  assert.deepEqual(t.bills, []);
  assert.equal(t.total, 0);
  assert.equal(t.canReject, false);
});
