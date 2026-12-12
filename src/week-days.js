// Week-strip data: dates, chip classification, and popover placement.
// Kept free of DOM and CSS so the weekly contract can be tested in Node.
import { closedReason } from './term-dates.js';
import { londonDateKey } from './looking-ahead.js';

export const MONTHS_SHORT = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
export const MONTHS_LONG = ['January','February','March','April','May','June','July','August','September','October','November','December'];

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function isWeekendDate(date) {
  const dow = date.getDay();
  return dow === 0 || dow === 6;
}

// Mon–Sun in the feed becomes Sat, Sun, Mon–Fri in the strip; the week rolls on Saturday 00:00 London.
export function orderDaysForStrip(days) {
  if (!days || days.length !== 7) return days || [];
  return [days[5], days[6], days[0], days[1], days[2], days[3], days[4]];
}

export function localDateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// "6-12 July 2026" within a month, "31 Aug-6 Sep 2026" across two.
export function formatRange(start, end) {
  if (start.getMonth() === end.getMonth()) {
    return `${start.getDate()}-${end.getDate()} ${MONTHS_LONG[end.getMonth()]} ${end.getFullYear()}`;
  }
  return `${start.getDate()} ${MONTHS_SHORT[start.getMonth()]}-${end.getDate()} ${MONTHS_SHORT[end.getMonth()]} ${end.getFullYear()}`;
}

export function mondayOf(date) {
  const d = new Date(date);
  const dow = d.getDay();
  d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
  d.setHours(0, 0, 0, 0);
  return d;
}

export function schoolWeek(weekAStart, today = new Date(), pausedWeeks = []) {
  const diffWeeks = Math.round((mondayOf(today) - mondayOf(weekAStart)) / (7 * 86400000));
  const startKey = localDateKey(mondayOf(weekAStart));
  const endKey = localDateKey(mondayOf(today));
  // ISO Monday dates of full closure weeks. A closed week does not advance the letter.
  const paused = [...new Set(pausedWeeks || [])].filter(key =>
    diffWeeks >= 0 ? key >= startKey && key < endKey : key >= endKey && key < startKey
  ).length;
  const teachingWeeks = diffWeeks - Math.sign(diffWeeks) * paused;
  return teachingWeeks % 2 === 0 ? 'A' : 'B';
}

export function weekAnchor(data) {
  if (data && data.year && data.startMonth && data.startDay) return new Date(data.year, data.startMonth - 1, data.startDay);
  return mondayOf(new Date());
}

export const DEFAULT_CHIP_RULES = [
  { test: /Birthday/i, cls: 'chip-birthday' },
  { test: /Mum Cinema|Eurovision|James|Summer Fair|Careers|Performance|Reading book/i, cls: 'chip-school' },
  { test: /Dance|Swim|PE Kit|Games|PE - Optional|PE — Optional/i, cls: 'chip-kit' },
  { test: /\bPE\b|Physical Education/i, cls: 'chip-kit' },
  { test: /All Stars|Cricket|Party/i, cls: 'chip-kids' },
  { test: /Mum|Dad|Parent|PYJAMARAMA|Discover Dolphin|Digital Detox|Dolphin Forum|East Sussex|Trip|Forest School/i, cls: 'chip-parents' }
];

export function classifyActivity(label, rules = DEFAULT_CHIP_RULES) {
  for (const rule of rules) {
    if (rule.test.test(label)) return rule.cls;
  }
  return 'chip-default';
}

export function normalizeActivity(item) {
  if (item == null) return null;
  if (typeof item === 'string') {
    const label = item.trim();
    return label ? { label, info: '' } : null;
  }
  if (typeof item === 'object') {
    const label = String(item.label || '').trim();
    if (!label) return null;
    return { label, info: String(item.info || '').trim() };
  }
  return null;
}

function addChip(chips, item, rules) {
  const act = normalizeActivity(item);
  if (!act) return;
  if (chips.some(c => c.label.toLowerCase() === act.label.toLowerCase())) return;
  const cls = item && typeof item === 'object' && item.cls ? item.cls : classifyActivity(act.label, rules);
  chips.push({ label: act.label, info: act.info, cls });
}

export function placePopover({ trigger, size, viewport, gap = 8, pad = 10 }) {
  const maxLeft = Math.max(pad, viewport.width - pad - size.width);
  const left = Math.min(Math.max(pad, trigger.left), maxLeft);
  const below = trigger.bottom + gap;
  const above = trigger.top - gap - size.height;
  const fitsBelow = below + size.height <= viewport.height - pad;
  const side = fitsBelow || above < pad ? 'bottom' : 'top';
  const rawTop = side === 'bottom' ? below : above;
  const maxTop = Math.max(pad, viewport.height - pad - size.height);
  const top = Math.min(Math.max(pad, rawTop), maxTop);
  return { left, top, side };
}

export function weatherGlyph(condition) {
  const c = String(condition || '').toLowerCase();
  if (c.includes('clear') || c.includes('sunny')) return '☀️';
  if (c.includes('partly') || c.includes('few') || c.includes('scattered') || c.includes('broken')) return '⛅';
  if (c.includes('overcast')) return '☁️';
  if (c.includes('drizzle') || c.includes('light rain')) return '🌦';
  if (c.includes('rain') || c.includes('shower')) return '🌧';
  if (c.includes('thunder')) return '⛈';
  if (c.includes('snow')) return '🌨';
  if (c.includes('mist') || c.includes('fog')) return '🌫';
  return '☁️';
}

// /data.json weather ([{ date: 'YYYY-MM-DD', temp, condition }]) onto day cards, matched by date.
// Used for every week and both year groups (site and content feed). A date /data.json covers wins
// over weather typed into WEEK_DATA; days it does not cover keep whatever they had.
export function mergeWeather(days, entries) {
  const byDate = {};
  (entries || []).forEach(w => { if (w && w.date) (byDate[w.date] ||= []).push(w); });
  (days || []).forEach(d => {
    const list = d.dateObj ? byDate[localDateKey(d.dateObj)] : null;
    if (!list || !list.length) return;
    const temps = list.map(e => Number(e.temp)).filter(n => !Number.isNaN(n));
    const mid = list[Math.floor(list.length / 2)];
    d.weather = weatherGlyph(mid.condition);
    if (temps.length) d.temp = `${Math.max(...temps)}°`;
  });
  return days;
}

// Each day gets `closed`: null on a school day, else the reason ('Weekend', 'Half term', 'INSET day', ...).
// On a closed weekday the fixed timetable is skipped; one-off activities written for that day still show.
// options.closedOn(isoDate) overrides the term-date lookup (pass () => null to ignore closures).
// options.extras adds date-specific activities to the day's chips.
export function daysFromWeekData(data, rules = DEFAULT_CHIP_RULES, timetable = null, options = {}) {
  if (!data || !Array.isArray(data.days)) return [];
  const closedOn = typeof options.closedOn === 'function' ? options.closedOn : closedReason;
  const todayKey = londonDateKey();
  const weekLabel = String(data.weekLabel || '').trim().toUpperCase();
  const recurring = timetable && timetable[weekLabel] ? timetable[weekLabel] : null;
  return data.days.map((d, i) => {
    const monthIndex = d.month ? MONTHS_SHORT.indexOf(String(d.month).slice(0, 3)) : data.startMonth - 1;
    // A week that starts in December runs into January of the next year.
    const year = monthIndex < data.startMonth - 1 ? data.year + 1 : data.year;
    const date = new Date(year, monthIndex, d.date);
    const key = localDateKey(date);
    const closed = closedOn(key) || null;
    const schoolDay = !isWeekendDate(date);
    const schoolClosed = Boolean(closed) && schoolDay;
    const fixed = (!d.replace && !schoolClosed && schoolDay && recurring && recurring[String(d.name).toLowerCase().slice(0, 3)]) || [];
    const chips = [];
    fixed.forEach(a => addChip(chips, a, rules));
    (d.activities || []).forEach(a => addChip(chips, a, rules));
    (options.extras?.[key] || []).forEach(a => addChip(chips, a, rules));
    return {
      name: d.name,
      date: d.date,
      month: MONTHS_SHORT[monthIndex] || '',
      weather: d.weather,
      temp: d.temp,
      chips,
      closed,
      isToday: key === todayKey,
      isWeekend: !schoolDay,
      dateObj: date
    };
  });
}

// Reception: the A/B timetable, unless dayOverrides has the date (an override REPLACES that day).
// options.extras (ISO date to chips) are ADDED after the timetable or override, like Year 4 one-offs.
// On a closed weekday the timetable is skipped; overrides and extras for that date still show.
export function daysFromTimetable(timetable, weekLabel, anchor = new Date(), dayOverrides = null, options = {}) {
  const monday = mondayOf(anchor);
  const todayKey = londonDateKey();
  const overrides = dayOverrides && typeof dayOverrides === 'object' ? dayOverrides : null;
  const extras = options.extras && typeof options.extras === 'object' ? options.extras : null;
  const closedOn = typeof options.closedOn === 'function' ? options.closedOn : closedReason;
  return DAY_NAMES.map((name, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const key = localDateKey(d);
    const closed = closedOn(key) || null;
    const schoolDay = !isWeekendDate(d);
    const week = timetable && timetable[weekLabel];
    let list = schoolDay && !closed && week && week[name.toLowerCase()] ? week[name.toLowerCase()] : [];
    if (overrides && Object.prototype.hasOwnProperty.call(overrides, key)) {
      list = Array.isArray(overrides[key]) ? overrides[key] : [];
    }
    const added = extras && Array.isArray(extras[key]) ? extras[key] : [];
    return {
      name,
      date: d.getDate(),
      month: MONTHS_SHORT[d.getMonth()],
      chips: (() => {
        const chips = [];
        list.forEach(a => addChip(chips, a));
        added.forEach(a => addChip(chips, a));
        return chips;
      })(),
      closed,
      isToday: key === todayKey,
      isWeekend: !schoolDay,
      dateObj: d
    };
  });
}
