import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daysUntilChristmas } from '../../src/christmas.js';

test('daysUntilChristmas counts calendar days to the next 25 December', () => {
  assert.equal(daysUntilChristmas('2026-11-08'), 47);
  assert.equal(daysUntilChristmas('2026-12-24'), 1);
  assert.equal(daysUntilChristmas('2026-12-25'), 0);
  assert.equal(daysUntilChristmas('2026-12-26'), 364, 'after Christmas it counts to next year');
  assert.equal(daysUntilChristmas('2027-01-01'), 358);
  assert.equal(daysUntilChristmas('2027-10-31'), 55, 'the clocks going back does not shift the count');
  assert.equal(daysUntilChristmas('2028-02-29'), 300, 'leap years');
});
