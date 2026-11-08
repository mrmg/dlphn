import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeWeather, weatherGlyph } from '../../src/week-days.js';
import { buildWeekStrips, resolveWeekSlice } from '../../src/week-resolve.js';
import { buildFeed } from '../../scripts/build-content-feed.mjs';
import {
  conditionForCode,
  entriesFromOpenMeteo,
  forecastUrl,
  weatherWindow
} from '../../scripts/pull-weather.mjs';
import { liveStatus, sameWeather } from '../../scripts/publish-weather.mjs';

// Published week 2-8 Nov 2026, Year 4 weather typed in by hand (as the weekly update does).
const WEEK_DATA = {
  year: 2026,
  startMonth: 11,
  startDay: 2,
  weekLabel: 'B',
  days: [
    { name: 'Mon', date: 2, month: 'Nov', weather: '🌦', temp: '11°', activities: [] },
    { name: 'Tue', date: 3, month: 'Nov', weather: '🌦', temp: '12°', activities: [] },
    { name: 'Wed', date: 4, month: 'Nov', weather: '🌦', temp: '11°', activities: [] },
    { name: 'Thu', date: 5, month: 'Nov', weather: '🌦', temp: '11°', activities: [] },
    { name: 'Fri', date: 6, month: 'Nov', weather: '☁️', temp: '11°', activities: [] },
    { name: 'Sat', date: 7, month: 'Nov', weather: '🌫', temp: '10°', activities: [] },
    { name: 'Sun', date: 8, month: 'Nov', weather: '🌦', temp: '9°', activities: [] }
  ]
};
const CONFIG = {
  YEAR4_TIMETABLE: { A: {}, B: {} },
  RECEPTION_TIMETABLE: { A: {}, B: {} },
  CHIP_RULES: [],
  WEEK_A_START: new Date(2026, 7, 31),
  PAUSED_WEEKS: ['2026-10-19', '2026-10-26']
};
const LIVE = { WEEK_DATA, RECEPTION_DAY_OVERRIDES: {}, WEEK_A_START: CONFIG.WEEK_A_START, PAUSED_WEEKS: CONFIG.PAUSED_WEEKS };

// /data.json for 9-15 Nov, as the weekly pull writes it.
const NEXT_WEEK = [
  { date: '2026-11-09', temp: 11, condition: 'Fog' },
  { date: '2026-11-10', temp: 13, condition: 'Rain' },
  { date: '2026-11-11', temp: 14, condition: 'Rain' },
  { date: '2026-11-12', temp: 13, condition: 'Drizzle' },
  { date: '2026-11-13', temp: 11, condition: 'Drizzle' },
  { date: '2026-11-14', temp: 6, condition: 'Drizzle' },
  { date: '2026-11-15', temp: 9, condition: 'Fog' }
];

function stripsFor(monday) {
  return buildWeekStrips(resolveWeekSlice(monday, LIVE), CONFIG);
}

test('a week after the published WEEK_DATA week gets /data.json weather on both year groups', () => {
  const strips = stripsFor('2026-11-09');
  for (const [view, days] of [['year4', strips.year4], ['reception', strips.reception]]) {
    mergeWeather(days, NEXT_WEEK);
    assert.equal(days.length, 7);
    days.forEach((d, i) => {
      assert.equal(d.temp, `${NEXT_WEEK[i].temp}°`, `${view} ${NEXT_WEEK[i].date} temp`);
      assert.equal(d.weather, weatherGlyph(NEXT_WEEK[i].condition), `${view} ${NEXT_WEEK[i].date} icon`);
    });
  }
});

test('/data.json wins over hand-typed WEEK_DATA weather; days it does not cover keep theirs', () => {
  const strips = stripsFor('2026-11-02');
  mergeWeather(strips.year4, [{ date: '2026-11-04', temp: 15, condition: 'Clear' }]);
  assert.equal(strips.year4[2].temp, '15°');
  assert.equal(strips.year4[2].weather, '☀️');
  assert.equal(strips.year4[0].temp, '11°', 'Monday keeps its hand-typed temperature');
  assert.equal(strips.year4[0].weather, '🌦');
});

test('mergeWeather: several entries on one date use the highest temp and the middle entry icon', () => {
  const strips = stripsFor('2026-11-09');
  mergeWeather(strips.reception, [
    { date: '2026-11-09', temp: 8, condition: 'Fog' },
    { date: '2026-11-09', temp: 12, condition: 'Overcast' },
    { date: '2026-11-09', temp: 10, condition: 'Rain' }
  ]);
  assert.equal(strips.reception[0].temp, '12°');
  assert.equal(strips.reception[0].weather, '☁️');
});

test('content feed carries /data.json weather for every week it covers, both year groups', () => {
  const feed = buildFeed({ weather: NEXT_WEEK });
  const week = feed.weeks.find((w) => w.monday === '2026-11-09');
  assert.ok(week, 'week of 9 Nov is in the feed');
  for (const group of ['year4', 'reception']) {
    week.computed[group].days.forEach((d, i) => {
      assert.equal(d.temp, `${NEXT_WEEK[i].temp}°`, `${group} ${d.isoDate}`);
      assert.ok(d.weather, `${group} ${d.isoDate} icon`);
    });
  }
  assert.deepEqual(feed.weather, NEXT_WEEK);
});

// The emoji table in the weekly-poster skill, so Year 4 and Reception agree.
const SKILL_TABLE = {
  0: '☀️', 1: '☀️', 2: '⛅', 3: '☁️', 45: '🌫', 48: '🌫',
  51: '🌦', 53: '🌦', 55: '🌦', 61: '🌧', 63: '🌧', 65: '🌧',
  71: '🌨', 73: '🌨', 75: '🌨', 80: '🌦', 81: '🌦', 82: '🌦',
  95: '⛈', 96: '⛈', 99: '⛈'
};

test('pull-weather: WMO codes become conditions that render the skill emoji', () => {
  for (const [code, glyph] of Object.entries(SKILL_TABLE)) {
    assert.equal(weatherGlyph(conditionForCode(Number(code))), glyph, `WMO ${code}`);
  }
  assert.equal(weatherGlyph(conditionForCode(56)), '🌦', 'freezing drizzle');
  assert.equal(weatherGlyph(conditionForCode(67)), '🌧', 'freezing rain');
  assert.equal(weatherGlyph(conditionForCode(86)), '🌨', 'snow showers');
});

test('pull-weather: the window starts on the week the site shows and runs two weeks', () => {
  assert.deepEqual(weatherWindow(WEEK_DATA, '2026-11-06'), { start: '2026-11-02', end: '2026-11-15' }, 'Friday');
  assert.deepEqual(weatherWindow(WEEK_DATA, '2026-11-07'), { start: '2026-11-09', end: '2026-11-22' }, 'Saturday rollover');
  assert.deepEqual(weatherWindow(WEEK_DATA, '2026-11-08'), { start: '2026-11-09', end: '2026-11-22' }, 'Sunday');
  assert.deepEqual(weatherWindow(WEEK_DATA, '2026-11-11'), { start: '2026-11-09', end: '2026-11-22' }, 'Wednesday, old week still published');
});

test('pull-weather: forecast URL asks Open-Meteo for Wokingham over the window', () => {
  const url = new URL(forecastUrl({ start: '2026-11-09', end: '2026-11-22' }));
  assert.equal(url.origin, 'https://api.open-meteo.com');
  assert.equal(url.searchParams.get('latitude'), '51.41');
  assert.equal(url.searchParams.get('longitude'), '-0.84');
  assert.equal(url.searchParams.get('start_date'), '2026-11-09');
  assert.equal(url.searchParams.get('end_date'), '2026-11-22');
  assert.equal(url.searchParams.get('daily'), 'temperature_2m_max,weather_code');
  assert.equal(url.searchParams.get('timezone'), 'Europe/London');
});

test('pull-weather: Open-Meteo daily arrays become data.json entries, and gaps are refused', () => {
  const json = {
    daily: {
      time: ['2026-11-09', '2026-11-10', '2026-11-11'],
      temperature_2m_max: [10.6, 12.5, 13.9],
      weather_code: [45, 61, 80]
    }
  };
  assert.deepEqual(entriesFromOpenMeteo(json, { start: '2026-11-09', end: '2026-11-11' }), [
    { date: '2026-11-09', temp: 11, condition: 'Fog' },
    { date: '2026-11-10', temp: 13, condition: 'Rain' },
    { date: '2026-11-11', temp: 14, condition: 'Light rain showers' }
  ]);
  assert.throws(() => entriesFromOpenMeteo(json, { start: '2026-11-09', end: '2026-11-12' }), /2026-11-12/);
  const nullTemp = { daily: { ...json.daily, temperature_2m_max: [10.6, null, 13.9] } };
  assert.throws(() => entriesFromOpenMeteo(nullTemp, { start: '2026-11-09', end: '2026-11-11' }), /2026-11-10/);
});

test('publish-weather: classifies each built file against the live site', () => {
  const bytes = (s) => Buffer.from(s);
  const games = bytes('<html>games</html>');
  const ok = (body, type = 'application/octet-stream') => ({ status: 200, contentType: type, body: bytes(body) });
  assert.equal(liveStatus('thisweek/a.jpg', bytes('jpg'), ok('jpg', 'image/jpeg'), games), 'same');
  assert.equal(liveStatus('thisweek/a.jpg', bytes('jpg'), ok('other', 'image/jpeg'), games), 'different');
  assert.equal(liveStatus('thisweek/new.jpg', bytes('jpg'), ok('<html>games</html>', 'text/html; charset=utf-8'), games), 'absent', 'catch-all rewrite');
  assert.equal(liveStatus('assets/x.js', bytes('js'), { status: 404, contentType: 'text/html', body: bytes('nf') }, games), 'absent');
  assert.equal(liveStatus('advent.html', bytes('<html>new</html>'), ok('<html>games</html>', 'text/html'), games), 'absent', 'new page');
  assert.equal(liveStatus('gallery.html', bytes('<html>a</html>'), ok('<html>b</html>', 'text/html'), games), 'different');
});

test('publish-weather: sameWeather compares the entries, not when they were fetched', () => {
  const a = { fetchedAt: '2026-11-07T00:10:00Z', weather: NEXT_WEEK };
  const b = { fetchedAt: '2026-11-14T00:10:00Z', weather: NEXT_WEEK.map((e) => ({ ...e })) };
  assert.equal(sameWeather(a, b), true);
  assert.equal(sameWeather(a, { weather: NEXT_WEEK.slice(1) }), false);
  assert.equal(sameWeather(null, b), false);
});
