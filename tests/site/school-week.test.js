import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { schoolWeek } from '../../src/week-days.js';

describe('school week rotation pauses over full closure weeks', () => {
  const anchor = new Date(2026, 7, 31);
  const paused = ['2026-10-19', '2026-10-26'];
  it('returns Week B for the 2 November return and A for the following week', () => {
    assert.equal(schoolWeek(anchor, new Date(2026, 10, 2), paused), 'B');
    assert.equal(schoolWeek(anchor, new Date(2026, 10, 9), paused), 'A');
  });
  it('freezes the letter through the closed weeks instead of advancing each Monday', () => {
    assert.equal(schoolWeek(anchor, new Date(2026, 9, 19), paused), 'B');
    assert.equal(schoolWeek(anchor, new Date(2026, 9, 26), paused), 'B');
    assert.equal(schoolWeek(anchor, new Date(2026, 10, 2), paused), 'B');
  });
  it('ignores duplicate closure entries and future closures', () => {
    assert.equal(schoolWeek(anchor, new Date(2026, 9, 26), [...paused, ...paused]), 'B');
    assert.equal(schoolWeek(anchor, new Date(2026, 8, 14), paused), 'A');
  });
  it('preserves continuous alternation when no pauses are supplied', () => {
    assert.equal(schoolWeek(anchor, new Date(2026, 8, 7)), 'B');
    assert.equal(schoolWeek(anchor, new Date(2026, 8, 14)), 'A');
  });
});
