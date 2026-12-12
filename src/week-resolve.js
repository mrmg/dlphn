// Resolves any browsable week (published, library or planned) and builds its day strips.
// The site (src/site.js) and /content-feed.json (scripts/build-content-feed.mjs) both use buildWeekStrips.
import {
  DEFAULT_CHIP_RULES,
  daysFromTimetable,
  daysFromWeekData,
  formatRange,
  localDateKey,
  schoolWeek,
  weekAnchor
} from './week-days.js';
import {
  BROWSE_FIRST_MONDAY,
  BROWSE_LAST_MONDAY,
  addDays,
  clampBrowseMonday,
  enumerateMondays,
  offsetBrowseMonday,
  withClosurePauses
} from './school-calendar.js';
import { termDatesKnown } from './term-dates.js';
import { planWeek } from './week-planner.js';
import { YEAR4_DAY_ACTIVITIES } from './year4-day-activities.js';
import { posterForMonday, YEAR4_POSTERS, RECEPTION_POSTERS } from './poster-archive.js';
import { londonDateKey, londonWeekday } from './looking-ahead.js';

function validMonday(iso) {
  return typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso);
}

export function liveWeekMonday(weekData) {
  return localDateKey(weekAnchor(weekData));
}

// Monday of the week the app shows by default: rolls forward at Saturday 00:00 London (after Friday ends).
// Never earlier than the calendar week, so a week that has not been published yet still shows its plan.
export function displayWeekMonday(weekData, isoToday = londonDateKey()) {
  const dow = londonWeekday(isoToday);
  const calendar = dow === 6 ? addDays(isoToday, 2) : dow === 0 ? addDays(isoToday, 1) : addDays(isoToday, 1 - dow);
  const published = liveWeekMonday(weekData);
  return published > calendar ? published : calendar;
}

// What fills the poster area for a week. heroes maps a Monday to { type: 'video' | 'fireworks' }.
// Weeks after the newest entry keep it; earlier weeks without their own entry show the gallery poster.
export function heroForWeek(heroes, monday) {
  const keys = Object.keys(heroes || {}).filter(validMonday).sort();
  if (heroes && heroes[monday]) return { monday, ...heroes[monday] };
  const latest = keys[keys.length - 1];
  if (latest && monday > latest) return { monday: latest, ...heroes[latest] };
  return null;
}

export function readBrowseMonday(search, displayMonday) {
  const params = new URLSearchParams((search || '').replace(/^\?/, ''));
  const week = params.get('week');
  if (validMonday(week)) return clampBrowseMonday(week, BROWSE_FIRST_MONDAY, BROWSE_LAST_MONDAY);
  return displayMonday;
}

// dayOverrides (ISO date to chips) REPLACE a Reception day; dayExtras are ADDED to the timetable.
export function resolveWeekSlice(monday, liveConfig) {
  const liveMonday = liveWeekMonday(liveConfig.WEEK_DATA);
  if (monday === liveMonday) {
    return {
      monday,
      live: true,
      data: liveConfig.WEEK_DATA,
      dayOverrides: liveConfig.RECEPTION_DAY_OVERRIDES || {},
      dayExtras: {},
      source: 'published'
    };
  }

  const planned = planWeek(monday, {
    weekAStart: liveConfig.WEEK_A_START,
    pausedWeeks: liveConfig.PAUSED_WEEKS
  });

  const manual = liveConfig.WEEK_LIBRARY?.[monday];
  if (manual?.WEEK_DATA) {
    const handWritten = Boolean(manual.RECEPTION_DAY_OVERRIDES);
    return {
      monday,
      live: false,
      data: manual.WEEK_DATA,
      dayOverrides: handWritten ? manual.RECEPTION_DAY_OVERRIDES : planned.receptionOverrides,
      dayExtras: handWritten ? {} : planned.receptionExtras,
      source: 'library'
    };
  }

  return {
    monday,
    live: false,
    data: planned.weekData,
    dayOverrides: planned.receptionOverrides,
    dayExtras: planned.receptionExtras,
    source: planned.isClosure ? 'planned-closure' : 'planned'
  };
}

export function resolveSourcesForBrowse(monday, liveConfig) {
  const slice = resolveWeekSlice(monday, liveConfig);
  return {
    data: slice.data,
    dayOverrides: slice.dayOverrides,
    dayExtras: slice.dayExtras,
    browseMonday: monday,
    liveMonday: liveWeekMonday(liveConfig.WEEK_DATA),
    isLiveWeek: slice.live,
    source: slice.source
  };
}

// A/B letter for the week: WEEK_DATA's own letter if it has one, else counted from WEEK_A_START,
// skipping PAUSED_WEEKS and every full closure week in the term dates.
export function rotationForWeek(data, weekAStart, pausedWeeks) {
  const label = String((data && data.weekLabel) || '').trim();
  if (/^[A-Za-z]$/.test(label)) return label.toUpperCase();
  const start = weekAStart ? new Date(weekAStart) : new Date(2026, 7, 31);
  return schoolWeek(start, weekAnchor(data), withClosurePauses(pausedWeeks));
}

/**
 * The one implementation of a week's day strips, for the site and the feed.
 * slice: { data, dayOverrides, dayExtras } from resolveWeekSlice.
 * config: { YEAR4_TIMETABLE, RECEPTION_TIMETABLE, CHIP_RULES, WEEK_A_START, PAUSED_WEEKS } from index.html.
 */
export function buildWeekStrips(slice, config) {
  const data = slice.data;
  const rotationWeek = rotationForWeek(data, config.WEEK_A_START, config.PAUSED_WEEKS);
  const weekLabel = data && data.weekLabel ? String(data.weekLabel).trim() : rotationWeek;
  const rules = Array.isArray(config.CHIP_RULES) && config.CHIP_RULES.length ? config.CHIP_RULES : DEFAULT_CHIP_RULES;
  const year4 = daysFromWeekData(data, rules, config.YEAR4_TIMETABLE, { extras: YEAR4_DAY_ACTIVITIES });
  const reception = daysFromTimetable(
    config.RECEPTION_TIMETABLE,
    rotationWeek,
    weekAnchor(data),
    slice.dayOverrides,
    { extras: slice.dayExtras }
  );
  const dateRange = year4.length === 7 ? formatRange(year4[0].dateObj, year4[6].dateObj) : null;
  return { weekLabel, rotationWeek, dateRange, year4, reception };
}

// True when the school's term dates cover all seven days of the week.
export function weekTermDatesKnown(monday) {
  return termDatesKnown(monday) && termDatesKnown(addDays(monday, 6));
}

export function browseNav(monday, liveMonday) {
  return {
    prev: offsetBrowseMonday(monday, -1),
    next: offsetBrowseMonday(monday, 1),
    canPrev: monday > BROWSE_FIRST_MONDAY,
    canNext: monday < BROWSE_LAST_MONDAY,
    isPast: monday < liveMonday,
    isFuture: monday > liveMonday,
    isLive: monday === liveMonday
  };
}

export function weekBrowseHref(monday, displayMonday, views, basePath = '/') {
  const params = new URLSearchParams();
  if (monday !== displayMonday) params.set('week', monday);
  if (views.includes('reception')) params.set('reception', '');
  const q = params.toString();
  return q ? `${basePath}?${q}` : basePath;
}

export function archivePosterFor(view, monday) {
  return posterForMonday(view === 'reception' ? RECEPTION_POSTERS : YEAR4_POSTERS, monday);
}

export function lookingAheadAsOf(browseMonday, liveMonday, weekData) {
  const today = londonDateKey();
  if (browseMonday < liveMonday) return browseMonday;
  if (browseMonday > today) return browseMonday;
  const start = `${weekData.year}-${String(weekData.startMonth).padStart(2, '0')}-${String(weekData.startDay).padStart(2, '0')}`;
  return start > today ? start : today;
}

export function enumerateCatalogWeeks(liveConfig, compute, displayMonday = null) {
  const display = displayMonday || liveWeekMonday(liveConfig.WEEK_DATA);
  const mondays = enumerateMondays(BROWSE_FIRST_MONDAY, BROWSE_LAST_MONDAY);
  return mondays.map((monday) => {
    const slice = resolveWeekSlice(monday, liveConfig);
    const nav = browseNav(monday, display);
    const hero = heroForWeek(liveConfig.WEEKLY_HEROES, monday);
    const entry = {
      monday,
      source: slice.source,
      isLiveWeek: slice.live,
      termDatesKnown: weekTermDatesKnown(monday),
      hero: hero ? hero.type : 'poster',
      ...nav,
      posters: {
        year4: posterForMonday(YEAR4_POSTERS, monday)?.src || null,
        reception: posterForMonday(RECEPTION_POSTERS, monday)?.src || null
      }
    };
    if (compute) {
      entry.computed = compute(slice);
    }
    return entry;
  });
}
