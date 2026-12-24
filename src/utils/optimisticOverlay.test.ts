import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOptimisticOverlay } from './optimisticOverlay';

interface Bill {
  id: string;
  paid: boolean;
  note?: string;
}

const bill = (id: string, paid = false, note?: string): Bill => ({ id, paid, note });
const byId = (...bills: Bill[]) => new Map(bills.map((b) => [b.id, b]));

function setup(server: Bill[]) {
  const timers: (() => void)[] = [];
  /** Every list a person would have seen, in order. */
  const shown: Bill[][] = [];
  const overlay = createOptimisticOverlay<Bill>({
    idOf: (b) => b.id,
    matches: (a, b) => a.paid === b.paid && a.note === b.note,
    onChange: (items) => shown.push(items),
    schedule: (run) => timers.push(run),
  });
  const deliver = (items: Bill[]) => shown.push(overlay.receive(items));
  deliver(server);
  return { overlay, deliver, shown, timers, unpaid: () => shown.map((l) => l.filter((b) => !b.paid).length) };
}

test('bills confirmed together never come back while they are saved one at a time', () => {
  const { overlay, deliver, unpaid } = setup([bill('a'), bill('b'), bill('c')]);
  const paid = byId(bill('a', true), bill('b', true), bill('c', true));
  const hold = overlay.hold(paid);
  deliver([bill('a', true), bill('b'), bill('c')]);
  deliver([bill('a', true), bill('b', true), bill('c')]);
  // The last save is answered before the listener has seen it.
  hold.settle(paid);
  deliver([bill('a', true), bill('b', true), bill('c')]);
  deliver([bill('a', true), bill('b', true), bill('c', true)]);
  assert.deepEqual(unpaid(), [3, 0, 0, 0, 0, 0, 0]);
});

test('once the server has caught up its later changes show again', () => {
  const { overlay, deliver, shown } = setup([bill('a')]);
  overlay.hold(byId(bill('a', true))).settle(byId(bill('a', true)));
  deliver([bill('a', true)]);
  deliver([bill('a', false, 'reopened by another host')]);
  assert.equal(shown.at(-1)?.[0].note, 'reopened by another host');
});

test('only the bills that failed go back to unpaid', () => {
  const { overlay, shown } = setup([bill('a'), bill('b'), bill('c')]);
  const hold = overlay.hold(byId(bill('a', true), bill('b', true), bill('c', true)));
  hold.settle(byId(bill('a', true), bill('c', true)));
  assert.deepEqual(shown.at(-1)?.map((b) => b.paid), [true, false, true]);
});

test('a failed action shows what the server has now, not what it had when the action started', () => {
  const { overlay, deliver, shown } = setup([bill('a')]);
  const hold = overlay.hold(byId(bill('a', true)));
  deliver([bill('a', false, 'changed by another host'), bill('b')]);
  assert.deepEqual(shown.at(-1)?.map((b) => [b.id, b.paid]), [['a', true], ['b', false]]);
  hold.settle();
  assert.deepEqual(shown.at(-1)?.map((b) => b.note), ['changed by another host', undefined]);
});

test('an added row shows before the server lists it, once, and leaves again if it was not saved', () => {
  const { overlay, deliver, shown } = setup([bill('a')]);
  const saved = overlay.hold(byId(bill('new')));
  deliver([bill('a')]);
  assert.deepEqual(shown.at(-1)?.map((b) => b.id), ['a', 'new']);
  deliver([bill('new'), bill('a')]);
  assert.deepEqual(shown.at(-1)?.map((b) => b.id), ['new', 'a']);
  saved.settle();
  const refused = overlay.hold(byId(bill('other')));
  refused.settle();
  assert.deepEqual(shown.at(-1)?.map((b) => b.id), ['new', 'a']);
});

test('a removed row stays away while its removal is saved, and returns if it failed', () => {
  const { overlay, deliver, shown } = setup([bill('a'), bill('b')]);
  const hold = overlay.hold(new Map([['a', null]]));
  deliver([bill('a'), bill('b', true)]);
  assert.deepEqual(shown.at(-1)?.map((b) => b.id), ['b']);
  hold.settle();
  assert.deepEqual(shown.at(-1)?.map((b) => b.id), ['a', 'b']);
});

test('a row someone else deleted during the action is not brought back', () => {
  const { overlay, deliver, shown } = setup([bill('a'), bill('b')]);
  overlay.hold(byId(bill('a', true)));
  deliver([bill('b')]);
  assert.deepEqual(shown.at(-1)?.map((b) => b.id), ['b']);
});

test('two actions on one row: the later one shows, whichever finishes first', () => {
  const { overlay, deliver, shown } = setup([bill('a')]);
  const first = overlay.hold(byId(bill('a', false, 'first')));
  const second = overlay.hold(byId(bill('a', false, 'second')));
  first.settle(byId(bill('a', false, 'first')));
  deliver([bill('a', false, 'first')]);
  assert.equal(shown.at(-1)?.[0].note, 'second');
  second.settle(byId(bill('a', false, 'second')));
  assert.equal(shown.at(-1)?.[0].note, 'second');
  deliver([bill('a', false, 'second')]);
  deliver([bill('a', false, 'third')]);
  assert.equal(shown.at(-1)?.[0].note, 'third');
});

test('the later of two actions fails: the earlier one that is still saving shows again', () => {
  const { overlay, shown } = setup([bill('a')]);
  overlay.hold(byId(bill('a', false, 'first')));
  overlay.hold(byId(bill('a', false, 'second'))).settle();
  assert.equal(shown.at(-1)?.[0].note, 'first');
});

test('a value the server never shows, because someone overwrote it, is let go after a while', () => {
  const { overlay, deliver, shown, timers } = setup([bill('a')]);
  overlay.hold(byId(bill('a', true))).settle(byId(bill('a', true)));
  deliver([bill('a', false, 'overwritten')]);
  assert.equal(shown.at(-1)?.[0].paid, true);
  timers.forEach((run) => run());
  assert.equal(shown.at(-1)?.[0].note, 'overwritten');
});

test('a saved value stays while the listener is behind, however long that takes', () => {
  const { overlay, deliver, shown, timers } = setup([bill('a'), bill('b')]);
  overlay.hold(byId(bill('a', true))).settle(byId(bill('a', true)));
  timers.forEach((run) => run());
  assert.equal(shown.at(-1)?.[0].paid, true, 'no copy from before the save');
  deliver([bill('a'), bill('b', false, 'changed here')]);
  assert.equal(shown.at(-1)?.[0].paid, true, 'nor when the old list is delivered once more');
  deliver([bill('a', false, 'someone else'), bill('b')]);
  assert.equal(shown.at(-1)?.[0].note, 'someone else');
});

test('a later change back to the old value is told apart by when it was written', () => {
  const shown: { id: string; paid: boolean; at: number }[][] = [];
  const timers: (() => void)[] = [];
  const overlay = createOptimisticOverlay<{ id: string; paid: boolean; at: number }>({
    idOf: (b) => b.id,
    matches: (a, b) => a.paid === b.paid,
    versionOf: (b) => b.at,
    onChange: (items) => shown.push(items),
    schedule: (run) => timers.push(run),
  });
  overlay.receive([{ id: 'a', paid: false, at: 1 }]);
  const saved = new Map([['a', { id: 'a', paid: true, at: 1 }]]);
  overlay.hold(saved).settle(saved);
  assert.equal(overlay.receive([{ id: 'a', paid: false, at: 3 }])[0].paid, true);
  timers.forEach((run) => run());
  assert.equal(shown.at(-1)?.[0].paid, false);
});

test('an action that ends after sign-out leaves the next account alone', () => {
  const { overlay, deliver, shown } = setup([bill('mine')]);
  const hold = overlay.hold(byId(bill('mine', true)));
  overlay.clear();
  deliver([bill('theirs')]);
  const count = shown.length;
  hold.settle(byId(bill('mine', true)));
  assert.equal(shown.length, count);
  assert.deepEqual(overlay.current().map((b) => b.id), ['theirs']);
});

test('settling twice, or letting the timer run after the server caught up, changes nothing', () => {
  const { overlay, deliver, shown, timers } = setup([bill('a')]);
  const hold = overlay.hold(byId(bill('a', true)));
  hold.settle(byId(bill('a', true)));
  deliver([bill('a', true)]);
  const count = shown.length;
  hold.settle();
  timers.forEach((run) => run());
  assert.equal(shown.length, count);
});
