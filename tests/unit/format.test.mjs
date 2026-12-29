import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatScore,
  remainingWholeSeconds,
  formatClock,
  formatSecondsShort,
} from '../../src/game/format.js';

test('score formatting follows the locale', () => {
  assert.equal(formatScore(1600, 'en'), '1,600');
  assert.equal(formatScore(1600, 'ru'), '1 600');
  assert.equal(formatScore('oops', 'en'), '0');
  assert.equal(formatScore(1200.9, 'en'), '1,200');
});

test('clock rounds up so a fresh 90 second shift shows 1:30', () => {
  assert.equal(remainingWholeSeconds(90), 90);
  assert.equal(remainingWholeSeconds(89.2), 90);
  assert.equal(remainingWholeSeconds(0.01), 1);
  assert.equal(remainingWholeSeconds(0), 0);
  assert.equal(remainingWholeSeconds(-5), 0);
  assert.equal(formatClock(90), '1:30');
  assert.equal(formatClock(59.5), '1:00');
  assert.equal(formatClock(9.05), '0:10');
  assert.equal(formatClock(0), '0:00');
});

test('short seconds use a localized unit', () => {
  assert.equal(formatSecondsShort(42.1, 'en'), '43s');
  assert.equal(formatSecondsShort(42.1, 'ru'), '43 с');
  assert.equal(formatSecondsShort(0, 'ru'), '0 с');
});
