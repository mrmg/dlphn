// Build /content-feed.json for external tools (same sources as the week page).
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { LOOKING_AHEAD } from '../src/looking-ahead-data.js';
import { localDateKey, weatherGlyph } from '../src/week-days.js';
import {
  liveWeekMonday,
  displayWeekMonday,
  enumerateCatalogWeeks,
  buildWeekStrips,
  weekTermDatesKnown
} from '../src/week-resolve.js';
import { YEAR4_POSTERS, RECEPTION_POSTERS } from '../src/poster-archive.js';
import { BROWSE_FIRST_MONDAY, BROWSE_LAST_MONDAY } from '../src/school-calendar.js';
import {
  TERM_DATES_SOURCE,
  TERM_DATES_UPDATED,
  TERM_DATES_KNOWN_FROM,
  TERM_DATES_KNOWN_TO
} from '../src/term-dates.js';

const root = fileURLToPath(new URL('..', import.meta.url));

function loadIndexConfig() {
  const html = readFileSync(`${root}/index.html`, 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  if (!script) throw new Error('index.html: no inline week config script found');
  const ctx = { window: {} };
  vm.runInNewContext(script, ctx);
  const w = ctx.window;
  return { html, config: w };
}

function liveConfigFromWindow(w) {
  return {
    WEEK_DATA: w.WEEK_DATA,
    RECEPTION_DAY_OVERRIDES: w.RECEPTION_DAY_OVERRIDES || {},
    WEEK_A_START: w.WEEK_A_START,
    PAUSED_WEEKS: w.PAUSED_WEEKS || [],
    WEEK_LIBRARY: w.WEEK_LIBRARY || null,
    WEEKLY_HEROES: w.WEEKLY_HEROES || null
  };
}

function serializeChipRules(rules) {
  return (rules || []).map((r) => ({
    pattern: r.test.source,
    flags: r.test.flags,
    cls: r.cls
  }));
}

function mergeWeather(days, entries) {
  const byDate = {};
  (entries || []).forEach((w) => {
    (byDate[w.date] ||= []).push(w);
  });
  days.forEach((d) => {
    const list = byDate[localDateKey(d.dateObj)];
    if (!list?.length) return;
    const temps = list.map((e) => Number(e.temp)).filter((n) => !Number.isNaN(n));
    const mid = list[Math.floor(list.length / 2)];
    d.weather = weatherGlyph(mid.condition);
    if (temps.length) d.temp = `${Math.max(...temps)}°`;
  });
}

function serializeDayStrip(days) {
  return days.map((d) => ({
    isoDate: localDateKey(d.dateObj),
    name: d.name,
    date: d.date,
    month: d.month,
    weather: d.weather ?? null,
    temp: d.temp ?? null,
    isToday: Boolean(d.isToday),
    isWeekend: Boolean(d.isWeekend),
    closed: d.closed ?? null,
    activities: (d.chips || []).map((c) => ({
      label: c.label,
      info: c.info || '',
      cls: c.cls
    }))
  }));
}

// Same builder as the site (src/week-resolve.js buildWeekStrips), serialised for JSON.
function computeStrips(slice, config, weather = null) {
  const strips = buildWeekStrips(slice, config);
  if (weather) mergeWeather(strips.reception, weather);
  return {
    weekLabel: strips.weekLabel,
    rotationWeek: strips.rotationWeek,
    dateRange: strips.dateRange,
    year4: { label: 'Year 4', days: serializeDayStrip(strips.year4) },
    reception: { label: 'Reception', weekLabel: strips.rotationWeek, days: serializeDayStrip(strips.reception) }
  };
}

function extractWeeklyVideo(html) {
  const poster = html.match(/\bid="weeklyVideo"[^>]*poster="([^"]+)"/)?.[1];
  const src = html.match(/<source src="([^"]+\.mp4)"/)?.[1];
  const ariaLabel = html.match(/\bid="weeklyVideo"[^>]*aria-label="([^"]+)"/)?.[1];
  if (!poster && !src) return null;
  return { poster: poster || null, src: src || null, ariaLabel: ariaLabel || null };
}

function loadWeather() {
  try {
    const data = JSON.parse(readFileSync(`${root}/public/data.json`, 'utf8'));
    return Array.isArray(data.weather) ? data.weather : [];
  } catch {
    return [];
  }
}

function lastEventDate(events) {
  return (events || []).reduce((max, ev) => {
    const end = ev.endDate && ev.endDate > ev.date ? ev.endDate : ev.date;
    return end > max ? end : max;
  }, '') || null;
}

function buildFeed() {
  const { html, config } = loadIndexConfig();
  const week = config.WEEK_DATA;
  const chipRules = Array.isArray(config.CHIP_RULES) ? config.CHIP_RULES : [];
  const liveConfig = liveConfigFromWindow(config);
  const liveMonday = liveWeekMonday(week);
  const displayMonday = displayWeekMonday(week);
  const weather = loadWeather();

  const current = computeStrips(
    { data: week, dayOverrides: config.RECEPTION_DAY_OVERRIDES || {}, dayExtras: {} },
    config,
    weather
  );

  const weeks = enumerateCatalogWeeks(
    liveConfig,
    (slice) => computeStrips(slice, config, slice.live ? weather : null),
    displayMonday
  ).map((entry) => ({
    monday: entry.monday,
    source: entry.source,
    termDatesKnown: entry.termDatesKnown,
    isLiveWeek: entry.isLiveWeek,
    isPast: entry.isPast,
    isFuture: entry.isFuture,
    weekLabel: entry.computed?.weekLabel || null,
    dateRange: entry.computed?.dateRange || null,
    hero: entry.hero,
    posters: entry.posters,
    computed: entry.computed
      ? { year4: entry.computed.year4, reception: entry.computed.reception }
      : null
  }));

  // First future week with at least one school day (skips holiday weeks).
  const nextMonday = weeks.find((w) => w.isFuture && w.source !== 'planned-closure')?.monday || null;

  return {
    schemaVersion: 2,
    generatedAt: new Date().toISOString(),
    site: 'https://dlphn.app',
    endpoints: {
      feed: '/content-feed.json',
      weather: '/data.json'
    },
    liveWeekMonday: liveMonday,
    displayWeekMonday: displayMonday,
    browseRange: { first: BROWSE_FIRST_MONDAY, last: BROWSE_LAST_MONDAY },
    termDates: {
      source: TERM_DATES_SOURCE,
      updated: TERM_DATES_UPDATED,
      knownFrom: TERM_DATES_KNOWN_FROM,
      knownTo: TERM_DATES_KNOWN_TO,
      eventsKnownTo: lastEventDate(LOOKING_AHEAD.events)
    },
    nextTeachingMonday: nextMonday,
    weeklyQuiz: config.WEEKLY_QUIZ || null,
    weeklyVideo: extractWeeklyVideo(html),
    weeklyHeroes: config.WEEKLY_HEROES || null,
    weather,
    lookingAhead: LOOKING_AHEAD,
    year4Timetable: config.YEAR4_TIMETABLE,
    receptionTimetable: config.RECEPTION_TIMETABLE,
    chipRules: serializeChipRules(chipRules),
    posterArchive: {
      year4: YEAR4_POSTERS.map(({ src, week, dates, monday }) => ({ src, week, dates, monday })),
      reception: RECEPTION_POSTERS.map(({ src, week, dates, monday }) => ({ src, week, dates, monday }))
    },
    current: {
      monday: liveMonday,
      termDatesKnown: weekTermDatesKnown(liveMonday),
      week: {
        year: week.year,
        startMonth: week.startMonth,
        startDay: week.startDay,
        weekLabel: current.weekLabel,
        rotationWeek: current.rotationWeek,
        dateRange: current.dateRange,
        weekAStart: localDateKey(config.WEEK_A_START),
        pausedWeeks: [...(config.PAUSED_WEEKS || [])],
        days: week.days
      },
      receptionDayOverrides: config.RECEPTION_DAY_OVERRIDES || {},
      computed: {
        year4: current.year4,
        reception: current.reception
      }
    },
    weeks
  };
}

export function writeContentFeed(outputPath = `${root}/public/content-feed.json`) {
  const feed = buildFeed();
  writeFileSync(outputPath, JSON.stringify(feed, null, 2) + '\n', 'utf8');
  return feed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeContentFeed();
  console.log('Wrote public/content-feed.json');
}
