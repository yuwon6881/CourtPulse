import test from 'node:test';
import assert from 'node:assert/strict';
import { AVATAR_TONE_COUNT, avatarToneFor, initialsFor } from './avatar';

test('initialsFor uses first and last word, or two letters of a single name', () => {
  assert.equal(initialsFor('Alex Tan'), 'AT');
  assert.equal(initialsFor('  mary jane  watson '), 'MW');
  assert.equal(initialsFor('Ravi'), 'RA');
  assert.equal(initialsFor('X'), 'X');
  assert.equal(initialsFor('陈 伟'), '陈伟');
  assert.equal(initialsFor('🏸 Smash'), '🏸S');
  assert.equal(initialsFor('   '), '?');
});

test('avatarToneFor is stable, in range and spreads similar ids', () => {
  const ids = Array.from({ length: 64 }, (_, i) => `player_${i}`);
  const tones = ids.map(avatarToneFor);
  assert.deepEqual(tones, ids.map(avatarToneFor));
  assert.ok(tones.every((t) => Number.isInteger(t) && t >= 0 && t < AVATAR_TONE_COUNT));
  assert.equal(new Set(tones).size, AVATAR_TONE_COUNT);
});
