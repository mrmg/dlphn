// Plans a week that has not been published by hand: the timetable plus dated school events,
// with closures (holidays, INSET days, bank holidays) taken from src/term-dates.js.
import { LOOKING_AHEAD } from './looking-ahead-data.js';
import { MONTHS_SHORT, localDateKey } from './week-days.js';
import { closedReason, TERM_EVENTS } from './term-dates.js';
import { isFullClosureWeek, parseIsoDate, rotationAtMonday, withClosurePauses } from './school-calendar.js';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function viewsMatch(item, view) {
  return Array.isArray(item.views) && item.views.includes(view);
}

function dateInRange(iso, start, end) {
  return iso >= start && iso <= end;
}

// The closure itself is reported as `closed` on each day, not as an event chip.
function isClosureEvent(event) {
  return event.id === 'half-term' || /half term/i.test(event.title || '');
}

function eventChip(event) {
  return {
    label: event.title,
    info: event.note || '',
    cls: /kit|hockey|football|\bpe\b/i.test(event.title) ? 'chip-kit' : 'chip-school'
  };
}

function eventsOnDate(iso, view, events) {
  const hits = [];
  for (const ev of events || []) {
    if (!viewsMatch(ev, view) || isClosureEvent(ev)) continue;
    const end = ev.endDate && ev.endDate >= ev.date ? ev.endDate : ev.date;
    if (!dateInRange(iso, ev.date, end)) continue;
    const key = ev.title.toLowerCase();
    if (hits.some((h) => h.title.toLowerCase() === key)) continue;
    hits.push(ev);
  }
  return hits;
}

function titleCase(text) {
  return String(text).replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/**
 * Events ADD to the timetable for both year groups. Only an event marked `replacesTimetable: true`
 * (a full-day trip, say) replaces that day's timetable. On a closed weekday the timetable is dropped
 * and only events that genuinely happen that day (a holiday camp, say) remain.
 */
export function planWeek(monday, options = {}) {
  const events = options.events || [...LOOKING_AHEAD.events, ...TERM_EVENTS];
  const closedOn = options.closedOn || closedReason;
  const anchor = parseIsoDate(monday);
  const days = [];
  const receptionOverrides = {};
  const receptionExtras = {};
  const closedDays = {};

  for (let i = 0; i < 7; i++) {
    const d = new Date(anchor);
    d.setDate(anchor.getDate() + i);
    const iso = localDateKey(d);
    const closed = closedOn(iso) || null;
    closedDays[iso] = closed;
    const day = {
      name: DAY_NAMES[i],
      date: d.getDate(),
      month: MONTHS_SHORT[d.getMonth()],
      weather: null,
      temp: null,
      activities: []
    };
    if (i < 5) {
      const year4 = eventsOnDate(iso, 'year4', events);
      day.activities = year4.map(eventChip);
      if (year4.some((ev) => ev.replacesTimetable)) day.replace = true;

      const reception = eventsOnDate(iso, 'reception', events);
      if (reception.length) {
        const target = reception.some((ev) => ev.replacesTimetable) ? receptionOverrides : receptionExtras;
        target[iso] = reception.map(eventChip);
      }
    }
    days.push(day);
  }

  const isClosure = isFullClosureWeek(monday, closedOn);
  const pausedWeeks = withClosurePauses(options.pausedWeeks || [], closedOn);
  const rotation = rotationAtMonday(monday, options.weekAStart, pausedWeeks);

  const weekData = {
    year: anchor.getFullYear(),
    startMonth: anchor.getMonth() + 1,
    startDay: anchor.getDate(),
    weekLabel: isClosure ? titleCase(closedDays[monday]) : rotation,
    days
  };

  return { weekData, receptionOverrides, receptionExtras, closedDays, isClosure, rotation };
}
