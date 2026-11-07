import { localDateKey, schoolWeek } from './week-days.js';
import { closedReason } from './term-dates.js';

/** First Monday we allow browsing (matches earliest gallery poster). */
export const BROWSE_FIRST_MONDAY = '2026-05-11';
/** Last Monday of the 2026–27 school year on this app (before summer break ends). */
export const BROWSE_LAST_MONDAY = '2027-07-05';

const DAY_MS = 7 * 86400000;

export function parseIsoDate(iso) {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  return new Date(y, m - 1, d);
}

export function addDays(iso, days) {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + days);
  return localDateKey(d);
}

export function enumerateMondays(firstMonday, lastMonday) {
  const out = [];
  let cur = firstMonday;
  while (cur <= lastMonday) {
    out.push(cur);
    cur = addDays(cur, 7);
  }
  return out;
}

// True when Monday to Friday of this week are all closed (holiday, INSET day or bank holiday).
export function isFullClosureWeek(monday, closedOn = closedReason) {
  for (let i = 0; i < 5; i++) {
    if (!closedOn(addDays(monday, i))) return false;
  }
  return true;
}

// Full closure weeks pause the A/B rotation (Mark, 1 Nov 2026). Adds every full closure week in the
// browse range to the hand-kept PAUSED_WEEKS list, so planned weeks after a holiday keep the right letter.
const closurePauseCache = new Map();
export function withClosurePauses(pausedWeeks = [], closedOn = closedReason) {
  let auto = closurePauseCache.get(closedOn);
  if (!auto) {
    auto = enumerateMondays(BROWSE_FIRST_MONDAY, BROWSE_LAST_MONDAY).filter((m) => isFullClosureWeek(m, closedOn));
    closurePauseCache.set(closedOn, auto);
  }
  return [...new Set([...(pausedWeeks || []), ...auto])].sort();
}

export function rotationAtMonday(monday, weekAStart, pausedWeeks) {
  return schoolWeek(weekAStart, parseIsoDate(monday), pausedWeeks || []);
}

export function browseBounds() {
  return { first: BROWSE_FIRST_MONDAY, last: BROWSE_LAST_MONDAY };
}

export function clampBrowseMonday(monday, first = BROWSE_FIRST_MONDAY, last = BROWSE_LAST_MONDAY) {
  if (!monday || monday < first) return first;
  if (monday > last) return last;
  return monday;
}

export function offsetBrowseMonday(monday, deltaWeeks, first = BROWSE_FIRST_MONDAY, last = BROWSE_LAST_MONDAY) {
  const d = parseIsoDate(monday);
  d.setDate(d.getDate() + deltaWeeks * 7);
  return clampBrowseMonday(localDateKey(d), first, last);
}

export function teachingSpanMs(first, last) {
  return parseIsoDate(last).getTime() - parseIsoDate(first).getTime() + DAY_MS;
}
