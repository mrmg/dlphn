# Content feed (`/content-feed.json`)

A public JSON copy of what dlphn.app shows for Year 4 and Reception, day by day, for every week from
`browseRange.first` to `browseRange.last` (currently 11 May 2026 to 11 July 2027). The site and the feed
are built by the same code (`buildWeekStrips` in `src/week-resolve.js`), so a day in the feed always
matches the same day on the site.

## URL, refresh and caching

- URL: `https://dlphn.app/content-feed.json`
- Built by `scripts/build-content-feed.mjs`, which runs on every `vite build` (a Vite plugin in
  `vite.config.js`) and writes `public/content-feed.json`. Vite then copies it into `dist/`.
- It changes only when the site is deployed (`npm run deploy`, normally once a week with the weekly
  update). Polling every 15 minutes is fine. `generatedAt` says when it was built.
- Response headers (`firebase.json`): `Content-Type: application/json; charset=utf-8`,
  `Access-Control-Allow-Origin: *`, `Cache-Control: public, max-age=300`.
- Before this file is deployed, the same URL returns the site's HTML page with status 200 (the hosting
  fallback). Check that `Content-Type` is JSON, or that the body parses and `schemaVersion` exists,
  before trusting a response. On failure, keep the last good copy.

## How to read a day

Use the calendar date in Europe/London, find the week whose `monday` is that date's Monday, then the
day with that `isoDate` in `computed.year4.days` or `computed.reception.days`.

- Look days up in `weeks[]`, not `current`. `current` is only the week published by hand, and the feed
  isn't rebuilt at midnight, so "today" may already be in the next week of `weeks[]`.
- Ignore `isToday`. It's set at build time.
- Every date in `browseRange` has exactly one entry per year group, holidays included.

## Top-level fields

| Field | Meaning |
|---|---|
| `schemaVersion` | `2`. See "Versioning". |
| `generatedAt` | ISO timestamp of the build. |
| `site`, `endpoints` | Base URL; paths of this feed and of `/data.json` (weather). |
| `liveWeekMonday` | Monday of the week published by hand (same as `current.monday`). |
| `browseRange` | `{ first, last }`: first and last Mondays in `weeks[]`. |
| `termDates` | `{ source, updated, knownFrom, knownTo, eventsKnownTo }`. See "How far ahead to trust it". |
| `nextTeachingMonday` | First week after the live week with at least one school day. |
| `weeks[]` | One entry per Monday in `browseRange`. See below. |
| `current` | The published week: raw `week` data, `receptionDayOverrides`, `computed` strips with weather, `termDatesKnown`. |
| `lookingAhead` | Dated school events and reminders shown in the site's Looking Ahead panel. |
| `year4Timetable`, `receptionTimetable`, `chipRules` | The recurring timetables and chip colour rules (for reference; `computed` already applies them). |
| `weather` | Forecast entries from `/data.json`: the week the site shows and the week after, refreshed every Saturday by `scripts/publish-weather.mjs`. |
| `weeklyQuiz`, `weeklyVideo`, `posterArchive` | Site extras. |

## `weeks[]`

```json
{
  "monday": "2026-12-28",
  "source": "planned-closure",
  "termDatesKnown": true,
  "isLiveWeek": false,
  "isPast": false,
  "isFuture": true,
  "weekLabel": "Christmas Holidays",
  "dateRange": "28 Dec-3 Jan 2027",
  "posters": { "year4": null, "reception": null },
  "computed": {
    "year4": { "label": "Year 4", "days": [ ...7 days ] },
    "reception": { "label": "Reception", "weekLabel": "A", "days": [ ...7 days ] }
  }
}
```

`weekLabel` is `"A"` or `"B"` (the two-week rotation), or a closure name for a week with no school days.
`computed.reception.weekLabel` is always the A/B letter. Full closure weeks pause the rotation.

### `source`

| Value | Meaning |
|---|---|
| `published` | The live week, written by hand in `index.html` during the weekly update. The most reliable. |
| `planned` | Built automatically: the recurring timetable, plus dated events from `lookingAhead` and the term dates, minus closures. Weeks before the live week are reconstructions in the same way, not what was published at the time. |
| `planned-closure` | A planned week where Monday to Friday are all closed (half term, holidays). |
| `library` | Reserved for weeks written by hand in advance (`WEEK_LIBRARY` in `index.html`). Not used yet. |

### `termDatesKnown`

`true` when the school's published term dates cover all seven days of the week. It's `false` only for
weeks before 31 August 2026 (the previous school year, whose dates aren't on file). In those weeks only
weekends and bank holidays are marked `closed`, so treat them as unreliable.

## Days

```json
{
  "isoDate": "2026-11-05",
  "name": "Thu",
  "date": 5,
  "month": "Nov",
  "weather": "🌦",
  "temp": "11°",
  "isToday": false,
  "isWeekend": false,
  "closed": null,
  "activities": [
    { "label": "Reading book", "info": "", "cls": "chip-school" },
    { "label": "STEM Showcase 2pm", "info": "Thursday 5 November, 2:00-3:35pm. …", "cls": "chip-school" }
  ]
}
```

A closed day:

```json
{
  "isoDate": "2027-01-01",
  "name": "Fri",
  "date": 1,
  "month": "Jan",
  "weather": null,
  "temp": null,
  "isToday": false,
  "isWeekend": false,
  "closed": "Christmas holidays",
  "activities": []
}
```

- `activities` are in display order: the timetable first, then one-off items. `info` is extra detail
  (may be `""`). `cls` is the site's colour class.
- `weather` and `temp` come from `/data.json` for every date it covers, on both year groups. A day it does
  not cover keeps any weather typed into `WEEK_DATA` (Year 4, published week), otherwise `null`.

### `closed`

`null` on a school day. Otherwise one of:

- `"Weekend"`
- `"Half term"`, `"Christmas holidays"`, `"Easter holidays"`, `"Summer holidays"`
- `"INSET day"`
- `"Bank holiday"` (only shown when the date isn't already inside a school holiday)

If several apply, the precedence is Weekend, then INSET day, then holiday, then Bank holiday. Treat any
other non-null string as "no school" too; new reasons may be added.

On a closed weekday the timetable is dropped for both year groups. `activities` keeps only things that
really happen that day (for example a holiday camp, or anything written by hand for the published week).
Weekend days keep any hand-written items (a party, say). Half days are school days (`closed: null`) and
carry a "Last day of term" item that says school finishes at lunchtime.

### Events: added or replacing

Dated events (fixtures, trips, fairs, shows) are **added** to the day's timetable for both year groups.
An event replaces the timetable only when it's marked `replacesTimetable: true` in the source data (for a
confirmed full-day trip). No current event is marked that way. In the published week, a hand-written
Reception override replaces that day; the weekly update copies the day's timetable into it, so the
result reads the same.

## How far ahead to trust it

- **Closures:** reliable to `termDates.knownTo` (5 September 2027), from the school's term-date page
  (`termDates.source`, as of `termDates.updated`). Bank holidays are from gov.uk. 3 May 2027 (Early May
  bank holiday) is assumed closed; the school doesn't list it.
- **Dated events:** only as far as `termDates.eventsKnownTo` (currently 15 December 2026). After that,
  planned weeks show the timetable and term milestones only.
- **Timetable:** planned weeks assume the current timetable continues all year. It may change at the
  start of the spring or summer term (for example, Year 4 games moving from hockey to another sport).
- The live week is the only one checked by a person each week.

## Versioning

- `schemaVersion: 2` only gets additive changes: new fields, or new values for `closed`. Existing fields
  keep their names, positions and meanings. Ignore fields you don't recognise.
- Anything that would break a consumer (renaming, moving or removing a field, or changing its type or
  meaning) bumps `schemaVersion` to 3. This document will list exactly what changed.
- `source` may gain new values; treat any value other than `published` like `planned`.
