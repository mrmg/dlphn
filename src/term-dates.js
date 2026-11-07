// School term dates and the per-day "closed" reason shared by the site and /content-feed.json.
// Source: https://www.dolphinschool.com/620/term-dates and the public school calendar (ICS),
// as synced to the School vault (Term-Dates.md and Calendar.md, updated 6 November 2026).
// Bank holidays: gov.uk, England and Wales. Update this file when the school publishes 2027/28 dates.
// No imports: week-days.js depends on this module.

export const TERM_DATES_SOURCE = 'https://www.dolphinschool.com/620/term-dates';
export const TERM_DATES_UPDATED = '2026-11-06';

// Term dates cover the 2026/27 school year: the week of the 1 September INSET days to the end of summer 2027.
// Before this, the 2025/26 dates are not on file, so only weekends and bank holidays are known.
export const TERM_DATES_KNOWN_FROM = '2026-08-31';
export const TERM_DATES_KNOWN_TO = '2027-09-05';

// Holidays, inclusive, exactly as the school lists them (some ranges start or end on a weekend).
export const SCHOOL_HOLIDAYS = [
  { start: '2026-10-17', end: '2026-11-01', reason: 'Half term' },
  { start: '2026-12-16', end: '2027-01-04', reason: 'Christmas holidays' },
  { start: '2027-02-13', end: '2027-02-21', reason: 'Half term' },
  { start: '2027-03-26', end: '2027-04-18', reason: 'Easter holidays' },
  { start: '2027-05-29', end: '2027-06-08', reason: 'Half term' },
  { start: '2027-07-10', end: '2027-09-05', reason: 'Summer holidays' }
];

// Staff training days. 4 Jan and 15-16 Apr 2027 fall inside listed holidays; the school lists them as INSET anyway.
export const INSET_DAYS = ['2026-09-01', '2026-09-02', '2027-01-04', '2027-04-15', '2027-04-16'];

// England and Wales bank holidays across the browse range (26 Dec 2026 is a Saturday, so 28 Dec is the substitute).
export const BANK_HOLIDAYS = [
  '2026-05-25', '2026-08-31', '2026-12-25', '2026-12-28',
  '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-03', '2027-05-31', '2027-08-30'
];

// Term milestones from the same source, shown as chips on planned weeks for both year groups.
// "Last day of term" for 15 Dec 2026 already comes from LOOKING_AHEAD (the planner skips duplicate titles).
export const TERM_EVENTS = [
  { id: 'spring-start', date: '2027-01-05', title: 'Back to school', note: 'Spring term begins.', views: ['year4', 'reception'], source: 'School term dates' },
  { id: 'spring-end', date: '2027-03-25', title: 'Last day of term', note: 'Half day: school finishes at lunchtime.', views: ['year4', 'reception'], source: 'School term dates' },
  { id: 'summer-start', date: '2027-04-19', title: 'Back to school', note: 'Summer term begins.', views: ['year4', 'reception'], source: 'School term dates' },
  { id: 'summer-end', date: '2027-07-09', title: 'Last day of term', note: 'Half day: school finishes at lunchtime.', views: ['year4', 'reception'], source: 'School term dates' }
];

function isoOf(date) {
  if (typeof date === 'string') return date;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function weekdayOf(iso) {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  return new Date(y, m - 1, d).getDay();
}

export function termDatesKnown(date) {
  const iso = isoOf(date);
  return iso >= TERM_DATES_KNOWN_FROM && iso <= TERM_DATES_KNOWN_TO;
}

/**
 * Why there is no school on this date, or null on a school day (or a weekday whose term dates are not on file).
 * Precedence: Weekend, INSET day, holiday name, Bank holiday.
 */
export function closedReason(date) {
  const iso = isoOf(date);
  const dow = weekdayOf(iso);
  if (dow === 0 || dow === 6) return 'Weekend';
  if (INSET_DAYS.includes(iso)) return 'INSET day';
  const holiday = SCHOOL_HOLIDAYS.find((h) => iso >= h.start && iso <= h.end);
  if (holiday) return holiday.reason;
  if (BANK_HOLIDAYS.includes(iso)) return 'Bank holiday';
  return null;
}
