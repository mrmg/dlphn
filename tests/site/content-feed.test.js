import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildFeed, writeContentFeed } from '../../scripts/build-content-feed.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const outPath = `${root}/public/content-feed.json`;

test('content feed is valid JSON with week, looking ahead, and computed strips', () => {
  const feed = writeContentFeed(outPath);
  const onDisk = JSON.parse(readFileSync(outPath, 'utf8'));
  assert.deepEqual(onDisk.schemaVersion, 2);
  assert.ok(Array.isArray(onDisk.weeks) && onDisk.weeks.length > 40);
  assert.equal(onDisk.liveWeekMonday, onDisk.current.monday);
  assert.equal(feed.current.week.startDay, onDisk.current.week.startDay);
  assert.ok(Array.isArray(onDisk.lookingAhead.events));
  assert.ok(onDisk.current.computed.year4.days.length === 7);
  assert.ok(onDisk.current.computed.reception.days.length === 7);
  assert.ok(onDisk.displayWeekMonday);
  const onDisplay = onDisk.weeks.find((w) => w.monday === onDisk.displayWeekMonday);
  assert.ok(onDisplay);
  assert.ok(onDisplay.computed?.year4?.days?.length === 7);
  assert.ok(onDisk.chipRules.every((r) => r.pattern && r.cls));
  assert.equal(onDisk.weeklyVideo?.src, '/thisweek/video_2026-11-02.mp4');
});

const SOURCES = new Set(['published', 'planned', 'planned-closure', 'library']);

function addDaysIso(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + n));
  return date.toISOString().slice(0, 10);
}

test('every date in browseRange resolves once, with a closed reason or null', () => {
  const feed = writeContentFeed(outPath);
  const timetableLabels = new Set(
    [feed.year4Timetable, feed.receptionTimetable]
      .flatMap((t) => Object.values(t || {}))
      .flatMap((week) => Object.values(week))
      .flat()
      .map((item) => (typeof item === 'string' ? item : item.label))
  );
  let expectedMonday = feed.browseRange.first;
  for (const week of feed.weeks) {
    assert.equal(week.monday, expectedMonday);
    assert.ok(SOURCES.has(week.source), `unknown source ${week.source}`);
    assert.equal(typeof week.termDatesKnown, 'boolean');
    for (const group of ['year4', 'reception']) {
      const days = week.computed[group].days;
      assert.equal(days.length, 7);
      days.forEach((day, i) => {
        assert.equal(day.isoDate, addDaysIso(week.monday, i), `${group} ${week.monday} day ${i}`);
        assert.ok(day.closed === null || (typeof day.closed === 'string' && day.closed), 'closed is null or a reason');
        if (i >= 5) assert.equal(day.closed, 'Weekend');
        if (day.closed && i < 5 && week.source !== 'published') {
          const routine = day.activities.filter((a) => timetableLabels.has(a.label));
          assert.deepEqual(routine, [], `${group} ${day.isoDate} is closed but shows timetable items`);
        }
      });
    }
    week.computed.year4.days.forEach((day, i) => {
      assert.equal(day.closed, week.computed.reception.days[i].closed, 'both year groups agree on closures');
    });
    expectedMonday = addDaysIso(week.monday, 7);
  }
  assert.equal(feed.weeks.at(-1).monday, feed.browseRange.last);
  for (const day of feed.current.computed.year4.days) assert.ok('closed' in day);
});

test('Christmas holidays, including New Year, are closures rather than missing data', () => {
  const feed = writeContentFeed(outPath);
  const week = feed.weeks.find((w) => w.monday === '2026-12-28');
  assert.equal(week.termDatesKnown, true);
  for (const group of ['year4', 'reception']) {
    const newYear = week.computed[group].days.find((d) => d.isoDate === '2027-01-01');
    assert.equal(newYear?.closed, 'Christmas holidays');
    assert.deepEqual(newYear.activities, []);
  }
  assert.equal(feed.termDates.knownTo >= feed.browseRange.last, true);
});

test('Otto’s birthday appears on the Year 4 day card only', () => {
  const feed = buildFeed({ weather: [] });
  const date = '2026-12-07';
  const label = 'Otto’s birthday';
  const week = feed.weeks.find(w => w.monday === date);
  const year4 = week.computed.year4.days.find(day => day.isoDate === date);
  assert.deepEqual(year4.activities.filter(activity => activity.label === label), [
    { label, info: '', cls: 'chip-birthday' }
  ]);
  assert.ok(week.computed.reception.days.every(day => day.activities.every(activity => activity.label !== label)));
  assert.ok(feed.lookingAhead.events.every(event => event.title !== label));
});
