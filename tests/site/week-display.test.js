import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orderDaysForStrip } from '../../src/week-days.js';
import { displayWeekMonday, liveWeekMonday, heroForWeek } from '../../src/week-resolve.js';

const weekData = { year: 2026, startMonth: 11, startDay: 2, weekLabel: 'B', days: [] };

test('orderDaysForStrip puts Saturday and Sunday first', () => {
  const days = [
    { name: 'Mon', date: 2 },
    { name: 'Tue', date: 3 },
    { name: 'Wed', date: 4 },
    { name: 'Thu', date: 5 },
    { name: 'Fri', date: 6 },
    { name: 'Sat', date: 7 },
    { name: 'Sun', date: 8 }
  ];
  const ordered = orderDaysForStrip(days);
  assert.deepEqual(ordered.map((d) => d.name), ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
});

test('displayWeekMonday rolls forward on Saturday and Sunday', () => {
  assert.equal(liveWeekMonday(weekData), '2026-11-02');
  assert.equal(displayWeekMonday(weekData, '2026-11-06'), '2026-11-02', 'Friday keeps published week');
  assert.equal(displayWeekMonday(weekData, '2026-11-07'), '2026-11-09', 'Saturday opens next week');
  assert.equal(displayWeekMonday(weekData, '2026-11-08'), '2026-11-09', 'Sunday stays on next week');
});

test('displayWeekMonday never falls back to an older published week', () => {
  assert.equal(displayWeekMonday(weekData, '2026-11-09'), '2026-11-09', 'Monday with last week still published');
  assert.equal(displayWeekMonday(weekData, '2026-11-11'), '2026-11-09', 'midweek with last week still published');
  const early = { ...weekData, startDay: 16 };
  assert.equal(displayWeekMonday(early, '2026-11-12'), '2026-11-16', 'a week published early wins');
});

test('heroForWeek: own entry, newest carries forward, older weeks fall back to the poster', () => {
  const heroes = { '2026-11-02': { type: 'video' }, '2026-11-09': { type: 'fireworks' } };
  assert.equal(heroForWeek(heroes, '2026-11-02').type, 'video');
  assert.equal(heroForWeek(heroes, '2026-11-09').type, 'fireworks');
  assert.equal(heroForWeek(heroes, '2026-12-07').type, 'fireworks');
  assert.equal(heroForWeek(heroes, '2026-10-26'), null);
  assert.equal(heroForWeek(null, '2026-11-09'), null);
});
