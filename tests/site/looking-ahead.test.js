import test from 'node:test';
import assert from 'node:assert/strict';
import { upcomingFor, londonDateKey, dateLabel, lookingAheadDate } from '../../src/looking-ahead.js';
import { LOOKING_AHEAD } from '../../src/looking-ahead-data.js';

test('Reception trips/show/homework never bleed into Year 4', () => {
  const y4 = upcomingFor(LOOKING_AHEAD, ['year4'], '2026-10-11');
  const rec = upcomingFor(LOOKING_AHEAD, ['reception'], '2026-10-11');
  for (const id of ['lookout', 'norden', 'pre-prep-show']) {
    assert.ok(rec.events.some(e => e.id === id));
    assert.ok(!y4.events.some(e => e.id === id));
  }
  assert.ok(!y4.reminders.some(e => e.id === 'homework'));
  assert.ok(!rec.events.some(e => e.id === 'y4-parents'));
  assert.ok(y4.events.some(e => e.id === 'football-nov-6'));
});
test('shared approved school and parent dates show on both views', () => {
  for (const view of ['year4', 'reception']) {
    const events = upcomingFor(LOOKING_AHEAD, [view], '2026-10-11').events;
    for (const id of ['half-term', 'camp', 'return', 'stem-week', 'stem-showcase', 'quiz', 'christmas-lunch', 'christmas-fair']) assert.ok(events.some(e => e.id === id), id);
    for (const title of ['Christmas Charities Fair', 'Last day of term']) assert.equal(events.filter(e => e.title === title).length, 1, title);
  }
});
test('past events disappear; ongoing ranges remain until their inclusive end', () => {
  const during = upcomingFor(LOOKING_AHEAD, ['reception'], '2026-10-23');
  assert.ok(!during.events.some(e => e.id === 'lookout'));
  assert.ok(during.events.some(e => e.id === 'camp'));
  assert.ok(during.events.some(e => e.id === 'half-term'));
  assert.ok(!upcomingFor(LOOKING_AHEAD, ['reception'], '2026-11-02').events.some(e => e.id === 'half-term'));
});
test('expired reminders disappear and empty data remains safe', () => {
  assert.ok(!upcomingFor(LOOKING_AHEAD, ['reception'], '2026-11-02').reminders.some(e => ['homework', 'food-bank', 'flu-form', 'lost-property', 'stem-project'].includes(e.id)));
  assert.deepEqual(upcomingFor({}, ['year4'], '2026-10-11'), { events: [], reminders: [] });
});
test('both view merges without duplication and sorts chronologically', () => {
  const { events } = upcomingFor(LOOKING_AHEAD, ['year4', 'reception'], '2026-10-11');
  assert.equal(new Set(events.map(e => e.id)).size, events.length);
  assert.deepEqual(events.map(e => e.date), events.map(e => e.date).sort());
  assert.ok(events.every(e => e.source));
});
test('London date is correct across BST midnight and labels match dates', () => {
  assert.equal(londonDateKey(new Date('2026-10-11T23:30:00Z')), '2026-10-12');
  assert.equal(dateLabel({ date: '2026-11-02' }), 'Mon 2 Nov');
  assert.equal(dateLabel({ date: '2026-10-17', endDate: '2026-11-01' }), 'Sat 17 Oct – Sun 1 Nov');
});
test('bad and reversed dates are rejected', () => {
  const items = ['2026-02-30', 'bad', '2026-1-1'].map((date, id) => ({ id, date, views: ['year4'] }));
  items.push({ id: 'reverse', date: '2026-11-05', endDate: '2026-11-02', views: ['year4'] });
  assert.equal(upcomingFor({ events: items }, ['year4'], '2026-01-01').events.length, 0);
});

test('next-week Looking Ahead begins after half term even when viewed on Sunday', () => {
  const week = { year: 2026, startMonth: 11, startDay: 2 };
  const cutoff = lookingAheadDate(week, '2026-11-01');
  assert.equal(cutoff, '2026-11-02');
  for (const view of ['year4', 'reception']) {
    const { events, reminders } = upcomingFor(LOOKING_AHEAD, [view], cutoff);
    assert.equal(events[0].id, 'return');
    assert.ok(events.every(e => e.date >= '2026-11-02'));
    assert.ok(!events.some(e => ['half-term', 'camp'].includes(e.id)));
    assert.ok(reminders.every(e => e.expires >= cutoff));
    assert.ok(!reminders.some(e => e.id === 'stem-project'));
  }
  // Historical source entries remain intact for older weeks, rather than being deleted.
  assert.ok(upcomingFor(LOOKING_AHEAD, ['reception'], '2026-10-23').events.some(e => e.id === 'half-term'));
});

test('Looking Ahead continues to expire dates after the displayed week starts', () => {
  const week = { year: 2026, startMonth: 11, startDay: 2 };
  assert.equal(lookingAheadDate(week, '2026-11-03'), '2026-11-03');
  assert.ok(!upcomingFor(LOOKING_AHEAD, ['year4'], lookingAheadDate(week, '2026-11-03')).events.some(e => e.id === 'return'));
  assert.equal(lookingAheadDate(undefined, '2026-11-01'), '2026-11-01');
  assert.equal(lookingAheadDate({ year: 2026, startMonth: 2, startDay: 30 }, '2026-11-01'), '2026-11-01');
});

test('Year 4 fixture kit notes match sport and stay out of Reception', () => {
  const y4 = upcomingFor(LOOKING_AHEAD, ['year4'], '2026-11-02');
  const fixtures = y4.events.filter(e => /fixtures/i.test(e.title));
  assert.equal(fixtures.length, 3);
  const football = fixtures.find(e => e.id === 'football-nov-6');
  assert.match(football.title, /football/i);
  for (const item of ['PE kit', 'boots', 'shin pads']) assert.ok(football.note.includes(item));
  assert.doesNotMatch(football.note, /gum shield|hockey stick/i);
  for (const event of fixtures.filter(e => e.id !== 'football-nov-6')) {
    assert.match(event.title, /hockey/i);
    for (const item of ['PE kit', 'gum shield', 'hockey stick', 'shin pads', 'boots']) assert.ok(event.note.includes(item));
  }
  assert.ok(!upcomingFor(LOOKING_AHEAD, ['reception'], '2026-11-02').events.some(e => /fixtures/i.test(e.title)));
});

test('school letters supply shared Showcase/lunch details but keep homework and project scope separate', () => {
  const y4 = upcomingFor(LOOKING_AHEAD, ['year4'], '2026-11-02');
  const rec = upcomingFor(LOOKING_AHEAD, ['reception'], '2026-11-02');
  for (const data of [y4, rec]) {
    const showcase = data.events.find(e => e.id === 'stem-showcase');
    assert.match(showcase.note, /14:00-15:35/);
    assert.match(showcase.note, /Languages Room\/Basilica/);
    assert.equal(showcase.source, 'Whole-school STEM letter');
    assert.match(data.events.find(e => e.id === 'stem-lunch').note, /must bring a packed lunch/);
    assert.match(data.events.find(e => e.id === 'quiz').note, /19:00/);
    assert.equal(data.reminders.find(e => e.id === 'showcase-booking').links.length, 2);
  }
  assert.ok(y4.events.some(e => e.id === 'science-fair-due' && e.date === '2026-11-05'));
  assert.ok(!rec.events.some(e => e.id === 'science-fair-due'));
  assert.ok(rec.events.some(e => e.id === 'reception-homework-nov' && e.date === '2026-11-05'));
  assert.ok(!y4.events.some(e => e.id === 'reception-homework-nov'));
  assert.ok(y4.reminders.some(e => e.id === 'science-confirmation'));
  assert.ok(!rec.reminders.some(e => e.id === 'science-confirmation'));
  assert.ok(!upcomingFor(LOOKING_AHEAD, ['year4'], '2026-11-06').reminders.some(e => ['showcase-booking', 'science-confirmation'].includes(e.id)));
});
