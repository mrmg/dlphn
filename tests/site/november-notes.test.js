import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { LOOKING_AHEAD } from '../../src/looking-ahead-data.js';
import { upcomingFor } from '../../src/looking-ahead.js';
import { resolveWeekSlice, buildWeekStrips } from '../../src/week-resolve.js';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const ctx = { window: {} };
vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], ctx);
const config = ctx.window;
const strips = buildWeekStrips(resolveWeekSlice('2026-11-16', config), config);
const labels = (view, day) => strips[view][day].chips.map(c => c.label);

test('November parent update shares odd socks and UNICEF without replacing routines', () => {
  assert.equal(strips.rotationWeek, 'B');
  for (const view of ['year4', 'reception']) {
    assert.ok(labels(view, 0).includes('Wear odd socks'));
    assert.ok(labels(view, 0).includes('Dance'));
    for (const label of ['UNICEF coffee morning, 8am', 'Wear blue for World Children’s Day']) {
      assert.ok(labels(view, 4).includes(label), `${view}: ${label}`);
    }
    const ahead = upcomingFor(LOOKING_AHEAD, [view], '2026-11-16');
    for (const id of ['odd-socks-nov', 'unicef-coffee-nov', 'wear-blue-nov']) {
      assert.equal(ahead.events.filter(e => e.id === id).length, 1);
    }
    assert.ok(ahead.reminders.some(r => r.id === 'christmas-gifts'));
  }
  assert.ok(labels('year4', 4).includes('Hockey - PE Kit'));
  assert.ok(labels('reception', 4).includes('Forest School'));
});

test('Reception homework and kit stay scoped, with all supplied activities', () => {
  assert.ok(labels('reception', 3).includes('Reception homework due'));
  assert.ok(labels('reception', 3).includes('PE'));
  assert.ok(!labels('year4', 3).includes('Reception homework due'));
  const homework = LOOKING_AHEAD.events.find(e => e.id === 'reception-homework-nov-19');
  assert.equal(homework.date, '2026-11-19');
  assert.deepEqual(homework.views, ['reception']);
  for (const detail of ['green and red', 'Reception workshop pack', 's, a, t, p, i, n, m, d, g, o, c, k, ck, e, u, r, h, b, f, ff, l, ll', 'to, the, I, go, no', 'daily', 'tick', 'brief comment', '1–10', 'cutting', 'scissor grip', 'Christmas show lines']) {
    assert.ok(homework.note.includes(detail), detail);
  }
  const forest = strips.reception[4].chips.find(c => c.label === 'Forest School');
  for (const detail of ['labelled bag', 'waterproof trousers and jacket', 'gloves', 'hat']) assert.ok(forest.info.includes(detail));
  assert.ok(!upcomingFor(LOOKING_AHEAD, ['year4'], '2026-11-16').reminders.some(r => r.id === 'reception-forest-kit-nov'));
  assert.ok(!upcomingFor(LOOKING_AHEAD, ['reception'], '2026-11-21').reminders.some(r => r.id === 'reception-forest-kit-nov'));
});

test('December dates preserve year scopes and visibly flag conflicting parent details', () => {
  const rec = upcomingFor(LOOKING_AHEAD, ['reception'], '2026-11-16');
  const y4 = upcomingFor(LOOKING_AHEAD, ['year4'], '2026-11-16');
  for (const id of ['norden', 'pre-prep-show', 'early-years-party']) {
    assert.ok(rec.events.some(e => e.id === id));
    assert.ok(!y4.events.some(e => e.id === id));
  }
  assert.equal(rec.events.find(e => e.id === 'early-years-party').date, '2026-12-09');
  for (const ahead of [rec, y4]) {
    const concert = ahead.events.find(e => e.id === 'carol-concert');
    assert.equal(concert.date, '2026-12-08');
    for (const detail of ['Tuesday 8 December', '18:30', '19:00–20:00', 'Thursday 10 December']) assert.ok(concert.note.includes(detail));
    assert.ok(!JSON.stringify(concert).includes('CAROLS'), 'ticket password stays off the public page');
    const fair = ahead.events.find(e => e.id === 'charities');
    assert.match(fair.note, /13:30–15:30/);
    assert.match(fair.note, /15:00/);
    assert.match(ahead.events.find(e => e.id === 'term-end').note, /Full school day/);
    const gifts = ahead.reminders.find(r => r.id === 'christmas-gifts');
    assert.match(gifts.note, /Monday 30 November/);
    assert.equal(gifts.links, undefined, 'no invented donation URL');
    assert.match(ahead.events.find(e => e.id === 'term-end').note, /No clubs/);
  }
  for (const view of ['year4', 'reception']) {
    assert.equal(upcomingFor(LOOKING_AHEAD, [view], '2026-12-16').reminders.length, 0);
  }
});
