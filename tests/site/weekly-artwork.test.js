import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';
import { archivePosterFor, heroForWeek, displayWeekMonday } from '../../src/week-resolve.js';
import { YEAR4_POSTERS, RECEPTION_POSTERS } from '../../src/poster-archive.js';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const ctx = { window: {} };
vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], ctx);
const config = ctx.window;

test('16 November selected artwork is distinct and scoped to each year group', () => {
  const monday = '2026-11-16';
  assert.equal(displayWeekMonday(config.WEEK_DATA, '2026-11-15'), monday);
  assert.equal(heroForWeek(config.WEEKLY_HEROES, monday).type, 'poster');
  for (const [view, name, version] of [['year4', 'image_2026-11-16.jpg', 3], ['reception', 'image_2026-11-16-reception.jpg', 1]]) {
    const poster = archivePosterFor(view, monday);
    assert.equal(poster.src, `/thisweek/${name}?v=${version}`);
    assert.equal(poster.week, 'Week B');
    assert.equal(poster.dates, '16-22 Nov 2026');
    const bytes = readFileSync(new URL(`../../public/thisweek/${name}`, import.meta.url));
    assert.equal(bytes.readUInt16BE(0), 0xffd8, 'real JPEG container');
  }
});

test('Year 4 replacement retains the previously published artwork without changing Reception', () => {
  const original = '/thisweek/image_2026-11-16_v1.jpg';
  assert.ok(YEAR4_POSTERS.some((p) => p.src === original));
  assert.ok(!RECEPTION_POSTERS.some((p) => p.src === original));
  const hash = (name) => createHash('sha256')
    .update(readFileSync(new URL(`../../public/thisweek/${name}`, import.meta.url))).digest('hex');
  assert.equal(hash('image_2026-11-16_v1.jpg'), 'aa0628c5ab9b5bc73c6557c4f2e57f32dd0c3220df25feac189907deef35e166');
  assert.notEqual(hash('image_2026-11-16.jpg'), hash('image_2026-11-16_v1.jpg'));
  assert.equal(hash('image_2026-11-16-reception.jpg'), '2945afdcadd0702079252444858b5c62738b6a29b01bd6a90a3641e0094ad7ee');
});

test('new artwork preserves previous video, fireworks and year-scoped poster history', () => {
  assert.equal(heroForWeek(config.WEEKLY_HEROES, '2026-11-02').type, 'video');
  assert.equal(heroForWeek(config.WEEKLY_HEROES, '2026-11-09').type, 'fireworks');
  assert.match(archivePosterFor('year4', '2026-10-26').src, /image_2026-10-26\.jpg/);
  assert.match(archivePosterFor('reception', '2026-10-26').src, /image_2026-10-26-reception\.jpg/);
  assert.equal(config.WEEK_DATA.startDay, 9, 'image-only update leaves published timetable data intact');
});
