import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planWeek } from '../../src/week-planner.js';

const weekAStart = new Date(2026, 7, 31);
const pausedWeeks = ['2026-10-19', '2026-10-26'];

test('planner marks full closure weeks with a label and per-day closed reasons, not chips', () => {
  const { weekData, isClosure, closedDays } = planWeek('2026-10-19', { weekAStart, pausedWeeks });
  assert.equal(isClosure, true);
  assert.equal(weekData.weekLabel, 'Half Term');
  assert.equal(closedDays['2026-10-19'], 'Half term');
  assert.equal(closedDays['2026-10-24'], 'Weekend');
  assert.ok(!JSON.stringify(weekData.days).match(/"Half term"/i), 'the closure is not an activity chip');
  // A real event during the closure stays.
  assert.ok(weekData.days[0].activities.some((a) => /holiday camp/i.test(a.label)));
});

test('the week before half term (half term starts Saturday 17 Oct) is a school week', () => {
  const { isClosure, weekData, closedDays } = planWeek('2026-10-12', { weekAStart, pausedWeeks });
  assert.equal(isClosure, false);
  assert.equal(weekData.weekLabel, 'A');
  assert.equal(closedDays['2026-10-16'], null);
  assert.ok(weekData.days[0].activities.some((a) => /parents/i.test(a.label)));
});

test('planner adds known fixtures from looking ahead', () => {
  const { weekData } = planWeek('2026-11-02', { weekAStart, pausedWeeks });
  const friday = weekData.days[4];
  const all = JSON.stringify(weekData.days);
  assert.match(all, /STEM|Space/i);
  assert.ok(friday.activities.some((a) => /football|quiz/i.test(a.label)) || all.match(/quiz/i));
});

test('Reception events are added to the timetable, not used in place of it', () => {
  const events = [{ id: 'show', date: '2026-12-04', title: 'Show trip', views: ['reception'] }];
  const { receptionOverrides, receptionExtras } = planWeek('2026-11-30', { weekAStart, pausedWeeks, events });
  assert.deepEqual(receptionOverrides, {});
  assert.deepEqual(receptionExtras['2026-12-04'].map((c) => c.label), ['Show trip']);
});

test('an event marked replacesTimetable replaces the day for both year groups', () => {
  const events = [
    { id: 'trip', date: '2026-11-13', title: 'All-day trip', views: ['year4', 'reception'], replacesTimetable: true },
    { id: 'fair', date: '2026-11-12', title: 'Book fair', views: ['year4', 'reception'] }
  ];
  const { weekData, receptionOverrides, receptionExtras } = planWeek('2026-11-09', { weekAStart, pausedWeeks, events });
  assert.equal(weekData.days[4].replace, true);
  assert.equal(weekData.days[3].replace, undefined);
  assert.deepEqual(receptionOverrides['2026-11-13'].map((c) => c.label), ['All-day trip']);
  assert.deepEqual(receptionExtras['2026-11-12'].map((c) => c.label), ['Book fair']);
});

test('rotation pauses over every full closure week in the term dates', () => {
  assert.equal(planWeek('2026-12-14', { weekAStart, pausedWeeks }).rotation, 'B');
  assert.equal(planWeek('2027-01-04', { weekAStart, pausedWeeks }).rotation, 'A');
  assert.equal(planWeek('2027-02-08', { weekAStart, pausedWeeks }).rotation, 'B');
  assert.equal(planWeek('2027-02-22', { weekAStart, pausedWeeks }).rotation, 'A');
  assert.equal(planWeek('2027-03-22', { weekAStart, pausedWeeks }).rotation, 'A');
  assert.equal(planWeek('2027-04-19', { weekAStart, pausedWeeks }).rotation, 'B');
});
