import assert from 'node:assert/strict';
import test from 'node:test';
import { offsetWithin } from '../components/ui/slidingOffset.ts';
import { numberFromText, shownNumberText } from '../components/ui/numberText.ts';
import { heldMainHeight } from './holdPageScroll.ts';

const box = (offsetLeft: number, offsetTop: number, offsetParent: unknown = null) =>
  ({ offsetLeft, offsetTop, offsetParent }) as unknown as Parameters<typeof offsetWithin>[0];

test('the pill is placed inside its own track, wherever the track is on the page', () => {
  for (const pageTop of [0, 180, 2400]) {
    const track = box(16, pageTop);
    const tab = box(120, 4, track);
    assert.deepEqual(offsetWithin(tab, track), { left: 120, top: 4 });
  }
});

test('an element nested inside a tab adds up its offsets to the track', () => {
  const track = box(0, 700);
  const button = box(90, 0, track);
  const icon = box(15, 8, button);
  assert.deepEqual(offsetWithin(icon, track), { left: 105, top: 8 });
});

test('main is held just tall enough for the page to stay where it is scrolled', () => {
  // 60px header outside main, 800px viewport, scrolled 500px: the page must stay 1300px tall.
  const held = heldMainHeight(500, 800, 60);
  assert.equal(held + 60, 500 + 800);
});

test('nothing is held at the top of the page, and less as the person scrolls up', () => {
  assert.equal(heldMainHeight(0, 800, 60), 0);
  assert.equal(heldMainHeight(-20, 800, 60), 0);
  assert.ok(heldMainHeight(200, 800, 60) < heldMainHeight(500, 800, 60));
});

test('a number field can be emptied without a 0 coming back while typing', () => {
  assert.equal(numberFromText('', false), 0);
  assert.equal(shownNumberText('', 0, false), '');
  assert.equal(shownNumberText('12.', 12, false), '12.');
  assert.equal(shownNumberText('012', 12, true), '012');
});

test('a preset wins over what was being typed, and leaving the field shows the value', () => {
  assert.equal(shownNumberText('8', 12, true), '12');
  assert.equal(shownNumberText(null, 7.5, false), '7.5');
});
