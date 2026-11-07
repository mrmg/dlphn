import { test } from 'node:test';
import assert from 'node:assert/strict';
import { closedReason, termDatesKnown } from '../../src/term-dates.js';
import { daysFromWeekData, daysFromTimetable } from '../../src/week-days.js';

test('closedReason follows the 2026/27 term dates', () => {
  assert.equal(closedReason('2026-11-05'), null);
  assert.equal(closedReason('2026-11-07'), 'Weekend');
  assert.equal(closedReason('2026-10-16'), null, 'half term starts on Saturday 17 Oct');
  assert.equal(closedReason('2026-10-19'), 'Half term');
  assert.equal(closedReason('2026-12-15'), null, 'last day of term is a full day');
  assert.equal(closedReason('2026-12-16'), 'Christmas holidays');
  assert.equal(closedReason('2026-12-25'), 'Christmas holidays');
  assert.equal(closedReason('2027-01-01'), 'Christmas holidays');
  assert.equal(closedReason('2027-01-04'), 'INSET day');
  assert.equal(closedReason('2027-01-05'), null);
  assert.equal(closedReason('2027-02-15'), 'Half term');
  assert.equal(closedReason('2027-03-25'), null, 'half day, still a school day');
  assert.equal(closedReason('2027-03-26'), 'Easter holidays');
  assert.equal(closedReason('2027-04-16'), 'INSET day');
  assert.equal(closedReason('2027-05-03'), 'Bank holiday');
  assert.equal(closedReason('2027-06-08'), 'Half term');
  assert.equal(closedReason('2027-06-09'), null);
  assert.equal(closedReason('2027-07-12'), 'Summer holidays');
  assert.equal(closedReason('2026-09-01'), 'INSET day');
  assert.equal(closedReason('2026-08-31'), 'Bank holiday');
  assert.equal(closedReason(new Date(2026, 11, 28)), 'Christmas holidays');
});

test('term dates are only claimed for the 2026/27 school year', () => {
  assert.equal(termDatesKnown('2026-07-15'), false);
  assert.equal(termDatesKnown('2026-08-31'), true);
  assert.equal(termDatesKnown('2027-07-09'), true);
});

test('a week that starts in December rolls its January days into the next year', () => {
  const data = {
    year: 2026, startMonth: 12, startDay: 28, weekLabel: 'B',
    days: [
      { name: 'Mon', date: 28, month: 'Dec' }, { name: 'Tue', date: 29, month: 'Dec' },
      { name: 'Wed', date: 30, month: 'Dec' }, { name: 'Thu', date: 31, month: 'Dec' },
      { name: 'Fri', date: 1, month: 'Jan' }, { name: 'Sat', date: 2, month: 'Jan' }, { name: 'Sun', date: 3, month: 'Jan' }
    ]
  };
  const days = daysFromWeekData(data, undefined, { B: { fri: ['Hockey - PE Kit'] } });
  assert.equal(days[4].dateObj.getFullYear(), 2027);
  assert.equal(days[6].dateObj.getFullYear(), 2027);
  assert.equal(days[4].closed, 'Christmas holidays');
  assert.deepEqual(days[4].chips, [], 'no timetable on a closed weekday');
});

test('closed weekdays drop the timetable for both year groups but keep one-offs', () => {
  const half = {
    year: 2026, startMonth: 10, startDay: 19, weekLabel: 'Half Term',
    days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((name, i) => ({
      name, date: 19 + i, month: 'Oct', activities: i === 0 ? ['Holiday camp'] : []
    }))
  };
  const y4 = daysFromWeekData(half, undefined, { 'HALF TERM': { mon: ['Dance'] } });
  assert.deepEqual(y4[0].chips.map((c) => c.label), ['Holiday camp']);
  const timetable = { B: { mon: [{ label: 'PE' }], fri: [{ label: 'Forest School' }] } };
  const rec = daysFromTimetable(timetable, 'B', new Date(2026, 9, 19), {}, { extras: { '2026-10-19': [{ label: 'Holiday camp' }] } });
  assert.deepEqual(rec[0].chips.map((c) => c.label), ['Holiday camp']);
  assert.deepEqual(rec[4].chips, []);
  assert.equal(rec[4].closed, 'Half term');
});

test('Reception extras add to the timetable while overrides replace it', () => {
  const timetable = { A: { fri: [{ label: 'Forest School' }] } };
  const anchor = new Date(2026, 11, 7);
  const added = daysFromTimetable(timetable, 'A', anchor, {}, { extras: { '2026-12-11': [{ label: 'Christmas Fair' }] } });
  assert.deepEqual(added[4].chips.map((c) => c.label), ['Forest School', 'Christmas Fair']);
  const replaced = daysFromTimetable(timetable, 'A', anchor, { '2026-12-11': [{ label: 'Trip' }] });
  assert.deepEqual(replaced[4].chips.map((c) => c.label), ['Trip']);
});
