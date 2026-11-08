import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { daysFromWeekData } from '../../src/week-days.js';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const context = { window: {} };
vm.runInNewContext(script, context);
const config = JSON.parse(JSON.stringify(context.window));

test('Year 4 has no swimming or swimming-kit reminder in either A/B timetable', () => {
  for (const weekLabel of ['A', 'B']) {
    const timetable = config.YEAR4_TIMETABLE[weekLabel];
    assert.deepEqual(timetable.thu, ['Reading book']);
    assert.doesNotMatch(JSON.stringify(timetable), /swim|goggles|house hat|towel/i);
    // 2-8 Nov (now in WEEK_LIBRARY): Friday's football fixture replaced hockey.
    const nov2 = daysFromWeekData({ ...config.WEEK_LIBRARY['2026-11-02'].WEEK_DATA, weekLabel }, undefined, config.YEAR4_TIMETABLE);
    // The live week keeps the normal Wednesday and Friday hockey.
    const live = daysFromWeekData({ ...config.WEEK_DATA, weekLabel }, undefined, config.YEAR4_TIMETABLE);
    for (const days of [nov2, live]) {
      assert.doesNotMatch(JSON.stringify(days.map(day => day.chips)), /swim|goggles|house hat|towel/i);
      assert.ok(days[2].chips.some(chip => chip.label === 'Hockey - PE Kit'));
      assert.ok(days[3].chips.some(chip => chip.label === 'Reading book'));
    }
    assert.ok(nov2[4].chips.some(chip => chip.label === 'Football - PE Kit'));
    assert.ok(!nov2[4].chips.some(chip => chip.label === 'Hockey - PE Kit'));
    assert.ok(live[4].chips.some(chip => chip.label === 'Hockey - PE Kit'));
  }
});

test('page descriptions no longer advertise swimming', () => {
  const descriptions = [...html.matchAll(/<meta (?:name|property)="(?:og:)?description" content="([^"]+)"/g)];
  assert.equal(descriptions.length, 2);
  for (const match of descriptions) assert.doesNotMatch(match[1], /swim/i);
});
