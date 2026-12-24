import assert from 'node:assert/strict';
import test from 'node:test';
import {
  describeNotificationBody,
  describeNotificationTitle,
} from '../components/notifications/notificationText';

test('titles read in sentence case and drop the name the body repeats', () => {
  assert.equal(describeNotificationTitle('Session Fees Finalized · Prime Doubles Night'), 'Session fees finalized');
  assert.equal(describeNotificationTitle('Payment Not Received · Evening Rally'), 'Payment not received');
  assert.equal(describeNotificationTitle('Free Session Pass Received · Bintang Prime'), 'Free session pass received');
  assert.equal(describeNotificationTitle('Fees finalized: Your share is $14.40'), 'Fees finalized: your share is $14.40');
});

test('titles of requests, groups and cancelled sessions read the same way', () => {
  assert.equal(describeNotificationTitle('Session Cancelled · Friday Night'), 'Session cancelled');
  assert.equal(describeNotificationTitle('Mei Ling Asked To Join · Harbour Club'), 'Mei Ling asked to join');
  assert.equal(describeNotificationTitle('4 Players Joined · Friday Night'), '4 players joined');
  assert.equal(describeNotificationTitle('4 Open Bills · Harbour Club'), '4 open bills');
  assert.equal(describeNotificationTitle('3 New Sessions · Harbour Club'), '3 new sessions');
});

test('player names and amounts in titles are left alone', () => {
  assert.equal(describeNotificationTitle('Kevin Lee Joined Session'), 'Kevin Lee joined session');
  assert.equal(describeNotificationTitle('Mei Ling Added 2 Guests'), 'Mei Ling added 2 guests');
  assert.equal(describeNotificationTitle('Kevin Lee Pressed Paid ($11.25)'), 'Kevin Lee reported a payment ($11.25)');
  assert.equal(
    describeNotificationTitle('Kevin Lee Reported Partial Paid (S$20.00 · 2 sessions)'),
    'Kevin Lee reported a part payment (S$20.00, 2 sessions)'
  );
});

test('bodies drop the club prefix, long dates and the tap instruction', () => {
  assert.equal(
    describeNotificationBody('Bintang: Fees for Rally (2026-10-15) are final. Tap to pay.', 'Bintang'),
    'Fees for Rally (Thu 15 Oct) are final.'
  );
});
