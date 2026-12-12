// Canonical poster archive (newest first). Used by gallery and week browse.
import { localDateKey } from './week-days.js';

const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11
};

export function parsePosterMonday(dates) {
  const text = String(dates || '').trim();
  const cross = text.match(/^(\d{1,2}) ([A-Za-z]+)-(\d{1,2}) ([A-Za-z]+) (\d{4})$/);
  if (cross) {
    const day = parseInt(cross[1], 10);
    const month = MONTHS[cross[2].slice(0, 3).toLowerCase()];
    const year = parseInt(cross[5], 10);
    if (month == null) return null;
    return localDateKey(new Date(year, month, day));
  }
  const same = text.match(/^(\d{1,2})-\d{1,2} ([A-Za-z]+) (\d{4})$/);
  if (same) {
    const day = parseInt(same[1], 10);
    const month = MONTHS[same[2].slice(0, 3).toLowerCase()];
    const year = parseInt(same[3], 10);
    if (month == null) return null;
    return localDateKey(new Date(year, month, day));
  }
  return null;
}

function withMonday(rows) {
  return rows.map((row) => ({
    ...row,
    monday: parsePosterMonday(row.dates)
  }));
}

const lastDayOfTerm = { src: '/thisweek/image_2026-12-14-reception.webp', week: 'Week B, last day of term', dates: '14-20 Dec 2026' };
const beforeTheCarols = { src: '/thisweek/image_2026-12-07.webp', week: 'Week A, Before the Carols', dates: '7-13 Dec 2026' };

export const YEAR4_POSTERS = withMonday([
  lastDayOfTerm,
  beforeTheCarols,
  { src: '/thisweek/image_2026-11-30.jpg', week: 'Week B, advent', dates: '30 Nov-6 Dec 2026' },
  { src: '/thisweek/image_2026-11-23.jpg', week: 'Week A', dates: '23-29 Nov 2026' },
  { src: '/thisweek/image_2026-11-16.jpg?v=3', week: 'Week B', dates: '16-22 Nov 2026' },
  { src: '/thisweek/image_2026-11-16_v1.jpg', week: 'Week B, original illustration', dates: '16-22 Nov 2026' },
  { src: '/thisweek/image_2026-11-09.jpg', week: 'Week A, fireworks', dates: '9-15 Nov 2026' },
  { src: '/thisweek/image_2026-10-26.jpg?v=3', week: 'Half Term', dates: '26 Oct-1 Nov 2026' },
  { src: '/thisweek/image_2026-10-19.jpg?v=1', week: 'Half Term', dates: '19-25 Oct 2026' },
  { src: '/thisweek/image_2026-10-05.jpg?v=2', week: 'Week B', dates: '5-11 Oct 2026' },
  { src: '/thisweek/image_2026-09-28.jpg?v=2', week: 'Week A', dates: '28 Sep-4 Oct 2026' },
  { src: '/thisweek/image_2026-09-21.jpg?v=2', week: 'Week B', dates: '21-27 Sep 2026' },
  { src: '/thisweek/image_2026-09-14.jpg?v=2', week: 'Week A', dates: '14-20 Sep 2026' },
  { src: '/thisweek/birthday-band-v1.webp', week: 'Week B', dates: '7-13 Sep 2026' },
  { src: '/thisweek/image_2026-08-31.jpg?v=2', week: 'Week A, back to school', dates: '31 Aug-6 Sep 2026' },
  { src: '/thisweek/image_2026-07-06.jpg', week: 'Week A, last week of term', dates: '6-12 July 2026' },
  { src: '/thisweek/image_2026-06-29.jpg', week: 'Week B', dates: '29 June-5 July 2026' },
  { src: '/thisweek/image_2026-06-15.jpg', week: 'Week B', dates: '15-21 June 2026' },
  { src: '/thisweek/image_2026-06-09.jpg?v=6', week: 'Week A', dates: '8-14 June 2026' },
  { src: '/thisweek/image_2026-06-01.jpg', week: 'Half Term (Day 9)', dates: '1-7 June 2026' },
  { src: '/thisweek/image_2026-05-25.jpg', week: 'Half Term', dates: '25-31 May 2026' },
  { src: '/thisweek/image_2026-05-18.jpg', week: 'Week A', dates: '18-24 May 2026' },
  { src: '/thisweek/image_2026-05-11.jpg', week: 'Week B', dates: '11-17 May 2026' }
]);

export const RECEPTION_POSTERS = withMonday([
  lastDayOfTerm,
  beforeTheCarols,
  { src: '/thisweek/image_2026-11-30.jpg', week: 'Week B, advent', dates: '30 Nov-6 Dec 2026' },
  { src: '/thisweek/image_2026-11-23-reception.jpg', week: 'Week A', dates: '23-29 Nov 2026' },
  { src: '/thisweek/image_2026-11-16-reception.jpg?v=1', week: 'Week B', dates: '16-22 Nov 2026' },
  { src: '/thisweek/image_2026-11-09.jpg', week: 'Week A, fireworks', dates: '9-15 Nov 2026' },
  { src: '/thisweek/image_2026-10-26-reception.jpg?v=3', week: 'Half Term', dates: '26 Oct-1 Nov 2026' },
  { src: '/thisweek/image_2026-10-19-reception.jpg?v=1', week: 'Half Term', dates: '19-25 Oct 2026' },
  { src: '/thisweek/image_2026-10-12-reception.jpg?v=1', week: 'Week A', dates: '12-18 Oct 2026' },
  { src: '/thisweek/image_2026-10-05-reception.jpg?v=3', week: 'Week B', dates: '5-11 Oct 2026' },
  { src: '/thisweek/image_2026-09-28-reception.jpg?v=2', week: 'Week A', dates: '28 Sep-4 Oct 2026' },
  { src: '/thisweek/image_2026-09-21-reception.jpg', week: 'Week B', dates: '21-27 Sep 2026' },
  { src: '/thisweek/image_2026-09-14-reception.jpg?v=1', week: 'Week A', dates: '14-20 Sep 2026' },
  { src: '/thisweek/birthday-band-kids-v1.webp', week: 'Week B', dates: '7-13 Sep 2026' },
  { src: '/thisweek/image_2026-08-31.jpg?v=2', week: 'Week A, back to school', dates: '31 Aug-6 Sep 2026' }
]);

export function posterForMonday(set, monday) {
  if (!monday || !Array.isArray(set)) return null;
  const hit = set.find((p) => p.monday === monday);
  return hit || null;
}
