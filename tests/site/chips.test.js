import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeActivity,
  daysFromWeekData,
  daysFromTimetable,
  placePopover
} from '../../src/week-days.js';

describe('normalizeActivity', () => {
  it('turns a plain string into a label with no info', () => {
    assert.deepEqual(normalizeActivity('Swimming'), { label: 'Swimming', info: '' });
  });

  it('keeps label and info from an object', () => {
    assert.deepEqual(
      normalizeActivity({ label: 'Forest School (A)', info: 'Wellies, waterproofs and long sleeves.' }),
      { label: 'Forest School (A)', info: 'Wellies, waterproofs and long sleeves.' }
    );
  });

  it('trims info and drops blank info', () => {
    assert.deepEqual(normalizeActivity({ label: 'Photos', info: '  ' }), { label: 'Photos', info: '' });
  });

  it('returns null when there is no label', () => {
    assert.equal(normalizeActivity(''), null);
    assert.equal(normalizeActivity({ label: '' }), null);
    assert.equal(normalizeActivity(null), null);
  });
});

describe('daysFromWeekData info', () => {
  const data = {
    year: 2026,
    startMonth: 9,
    startDay: 21,
    weekLabel: 'B',
    days: [
      { name: 'Mon', date: 21, month: 'Sep', weather: '☁️', temp: '21°', activities: [{ label: 'Photos', info: 'Dress smart.' }] },
      { name: 'Tue', date: 22, month: 'Sep', activities: ['Forest School (A)'] },
      { name: 'Wed', date: 23, month: 'Sep', activities: [] },
      { name: 'Thu', date: 24, month: 'Sep', activities: [] },
      { name: 'Fri', date: 25, month: 'Sep', activities: [] },
      { name: 'Sat', date: 26, month: 'Sep', activities: [] },
      { name: 'Sun', date: 27, month: 'Sep', activities: [] }
    ]
  };
  const timetable = {
    B: {
      mon: [{ label: 'Dance', info: 'In the hall.' }],
      tue: ['Reading book']
    }
  };

  it('keeps info from timetable objects and one-off activities', () => {
    const days = daysFromWeekData(data, undefined, timetable);
    const mon = days[0].chips.map(c => ({ label: c.label, info: c.info || '' }));
    assert.deepEqual(mon, [
      { label: 'Dance', info: 'In the hall.' },
      { label: 'Photos', info: 'Dress smart.' }
    ]);
  });

  it('skips a one-off that duplicates a timetable label and keeps the timetable info', () => {
    const clash = {
      ...data,
      days: data.days.map((d, i) => i === 0
        ? { ...d, activities: [{ label: 'Dance', info: 'Should not replace.' }] }
        : d)
    };
    const days = daysFromWeekData(clash, undefined, timetable);
    const dance = days[0].chips.find(c => c.label === 'Dance');
    assert.equal(dance.info, 'In the hall.');
    assert.equal(days[0].chips.filter(c => c.label === 'Dance').length, 1);
  });

  it('leaves chips without info when the source is a plain string', () => {
    const days = daysFromWeekData(data, undefined, timetable);
    const reading = days[1].chips.find(c => c.label === 'Reading book');
    assert.equal(reading.info, '');
    assert.ok(days[1].chips.some(c => c.label === 'Forest School (A)'));
  });

  it('replace:true shows only that day one-offs and hides fixed items (trip days)', () => {
    const trip = {
      ...data,
      days: data.days.map((d, i) => i === 1
        ? { ...d, replace: true, activities: [{ label: 'Oxford Science Trip', info: 'Packed lunch.' }] }
        : d)
    };
    const days = daysFromWeekData(trip, undefined, timetable);
    assert.deepEqual(days[1].chips.map(c => c.label), ['Oxford Science Trip']);
    assert.equal(days[1].chips[0].info, 'Packed lunch.');
    // other days keep their fixed items
    assert.ok(days[0].chips.some(c => c.label === 'Dance'));
  });
});

describe('daysFromTimetable info', () => {
  const timetable = {
    B: {
      mon: [{ label: 'PE', cls: 'chip-pe', info: 'No set kit.' }],
      thu: [{ label: 'PE', cls: 'chip-pe' }]
    }
  };

  it('passes info through on recurring chips and overrides', () => {
    const overrides = {
      '2026-09-24': [
        { label: 'PE', cls: 'chip-pe', info: 'No set kit.' },
        { label: 'California Park Trip', cls: 'chip-event', info: 'Packed lunch.' }
      ]
    };
    const days = daysFromTimetable(timetable, 'B', new Date(2026, 8, 21), overrides);
    assert.equal(days[0].chips[0].info, 'No set kit.');
    assert.equal(days[3].chips[1].label, 'California Park Trip');
    assert.equal(days[3].chips[1].info, 'Packed lunch.');
    assert.equal(days[3].chips[0].info, 'No set kit.');
  });
});

describe('placePopover', () => {
  const viewport = { width: 390, height: 844 };
  const size = { width: 260, height: 96 };

  it('opens below the chip when there is room', () => {
    const placed = placePopover({
      trigger: { left: 20, top: 400, right: 180, bottom: 430, width: 160, height: 30 },
      size,
      viewport
    });
    assert.equal(placed.side, 'bottom');
    assert.equal(placed.top, 438);
    assert.equal(placed.left, 20);
  });

  it('opens above the chip when the bottom of the screen is tight', () => {
    const placed = placePopover({
      trigger: { left: 20, top: 780, right: 180, bottom: 810, width: 160, height: 30 },
      size,
      viewport
    });
    assert.equal(placed.side, 'top');
    assert.equal(placed.top, 780 - 8 - 96);
    assert.ok(placed.top >= 10);
  });

  it('keeps the popover inside the viewport on the right edge', () => {
    const placed = placePopover({
      trigger: { left: 300, top: 400, right: 380, bottom: 430, width: 80, height: 30 },
      size,
      viewport
    });
    assert.equal(placed.left, 390 - 10 - 260);
  });
});
