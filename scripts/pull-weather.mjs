// Pull the Wokingham forecast from Open-Meteo into public/data.json, the site's weather source.
// The window starts on the week the site shows by default (it rolls to the next week at Saturday
// 00:00 London) and runs for two weeks, so next week already has weather when the site rolls over.
// The site and /content-feed.json put these temperatures and icons on both year groups' day cards.
//
//   node scripts/pull-weather.mjs                     write public/data.json
//   node scripts/pull-weather.mjs --dry-run           print it instead
//   node scripts/pull-weather.mjs --today 2026-11-07  as if it were that London date
//
// scripts/publish-weather.mjs runs this every Saturday and deploys the result.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { displayWeekMonday } from '../src/week-resolve.js';
import { addDays } from '../src/school-calendar.js';
import { londonDateKey } from '../src/looking-ahead.js';
import { loadIndexConfig } from './build-content-feed.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
export const WEATHER_FILE = `${root}/public/data.json`;
export const LOCATION = { name: 'Wokingham', latitude: 51.41, longitude: -0.84 };
const WINDOW_DAYS = 14;
const FORECAST_LAST_DAY = 15; // Open-Meteo forecasts today plus 15 days

// WMO weather codes to the condition text the site turns into icons (weatherGlyph in src/week-days.js).
// The icons match the emoji table the weekly update uses for Year 4.
const CONDITIONS = [
  [[0, 1], 'Clear'],
  [[2], 'Partly cloudy'],
  [[3], 'Overcast'],
  [[45, 48], 'Fog'],
  [[51, 53, 55, 56, 57], 'Drizzle'],
  [[61, 63, 65, 66, 67], 'Rain'],
  [[71, 73, 75, 77, 85, 86], 'Snow'],
  [[80, 81, 82], 'Light rain showers'],
  [[95, 96, 99], 'Thunderstorm']
];

export function conditionForCode(code) {
  const hit = CONDITIONS.find(([codes]) => codes.includes(Number(code)));
  return hit ? hit[1] : 'Overcast';
}

export function weatherWindow(weekData, today = londonDateKey()) {
  const start = displayWeekMonday(weekData, today);
  const last = addDays(start, WINDOW_DAYS - 1);
  const horizon = addDays(today, FORECAST_LAST_DAY);
  return { start, end: last < horizon ? last : horizon };
}

export function forecastUrl({ start, end }) {
  const params = new URLSearchParams({
    latitude: String(LOCATION.latitude),
    longitude: String(LOCATION.longitude),
    daily: 'temperature_2m_max,weather_code',
    timezone: 'Europe/London',
    start_date: start,
    end_date: end
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

// One entry per day from start to end, or an error naming the first day Open-Meteo left out.
export function entriesFromOpenMeteo(json, { start, end }) {
  const daily = json && json.daily;
  if (!daily || !Array.isArray(daily.time)) throw new Error('Open-Meteo returned no daily forecast');
  const temps = daily.temperature_2m_max || [];
  const codes = daily.weather_code || daily.weathercode || [];
  const entries = [];
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const i = daily.time.indexOf(date);
    const temp = i >= 0 ? temps[i] : null;
    const code = i >= 0 ? codes[i] : null;
    if (temp === null || temp === undefined || Number.isNaN(Number(temp)) || code === null || code === undefined) {
      throw new Error(`Open-Meteo has no forecast for ${date}`);
    }
    entries.push({ date, temp: Math.round(Number(temp)) || 0, condition: conditionForCode(code) });
  }
  return entries;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJson(url, attempts = 4) {
  let last = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'dlphn-weather' }, signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      last = err;
      if (i < attempts - 1) await sleep(5000 * 2 ** i);
    }
  }
  throw new Error(`Open-Meteo request failed ${attempts} times: ${last && last.message}`);
}

export async function pullWeather({ today = londonDateKey(), weekData = loadIndexConfig().config.WEEK_DATA } = {}) {
  const window = weatherWindow(weekData, today);
  const json = await fetchJson(forecastUrl(window));
  // Open-Meteo sometimes has nothing yet for the last day or two of its 16-day horizon. Stop at the
  // last day it does have rather than failing the whole pull; a gap earlier on is still an error.
  const daily = (json && json.daily) || {};
  const times = Array.isArray(daily.time) ? daily.time : [];
  const temps = daily.temperature_2m_max || [];
  const codes = daily.weather_code || daily.weathercode || [];
  const has = (i) => temps[i] !== null && temps[i] !== undefined && codes[i] !== null && codes[i] !== undefined;
  let lastGood = times.length - 1;
  while (lastGood >= 0 && !has(lastGood)) lastGood--;
  const firstWeekEnd = addDays(window.start, 6);
  if (lastGood >= 0 && times[lastGood] < window.end && times[lastGood] >= firstWeekEnd) window.end = times[lastGood];
  const weather = entriesFromOpenMeteo(json, window);
  return {
    source: `Open-Meteo forecast for ${LOCATION.name} (${LOCATION.latitude}, ${LOCATION.longitude})`,
    fetchedAt: new Date().toISOString(),
    from: window.start,
    to: window.end,
    weather
  };
}

// Same layout as the hand-written file: one entry per line.
export function weatherFileText(data) {
  const head = Object.entries(data)
    .filter(([key]) => key !== 'weather')
    .map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},`);
  const rows = data.weather.map((e) => `    { "date": ${JSON.stringify(e.date)}, "temp": ${JSON.stringify(e.temp)}, "condition": ${JSON.stringify(e.condition)} }`);
  return ['{', ...head, '  "weather": [', rows.join(',\n'), '  ]', '}'].join('\n') + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const todayArg = args.indexOf('--today');
  const data = await pullWeather(todayArg >= 0 ? { today: args[todayArg + 1] } : {});
  const text = weatherFileText(data);
  if (args.includes('--dry-run')) {
    process.stdout.write(text);
  } else {
    writeFileSync(WEATHER_FILE, text, 'utf8');
    console.log(`Wrote public/data.json: ${data.from} to ${data.to} (${data.weather.length} days)`);
  }
}
