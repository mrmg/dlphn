// Weekly weather publish for dlphn.app. The Hermes job "dlphn-weekly-weather" (profile scholar)
// runs it every Saturday at 00:10 London, just after the site rolls over to the next week.
//
// 1. Pulls the forecast into public/data.json (scripts/pull-weather.mjs).
// 2. Builds the site into a scratch folder, which also rebuilds content-feed.json.
// 3. Checks every other built file against https://dlphn.app byte for byte. It deploys only when
//    they all match, so the deploy changes /data.json and /content-feed.json and nothing else.
//    Undeployed work in the checkout, or a live deploy that differs from it, stops the run before
//    deploying: the checkout is put back as it was and the run exits 1 with the reason.
// 4. Deploys Hosting from the scratch folder, checks the live files, then commits the four weather
//    files (public/ and dist/ data.json and content-feed.json, nothing else) when the checkout is on main.
//
//   node scripts/publish-weather.mjs            do it
//   node scripts/publish-weather.mjs --dry-run  pull, build and check against live; no deploy, no commit
//   node scripts/publish-weather.mjs --force    deploy even when the live weather is already the same
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pullWeather, weatherFileText, WEATHER_FILE } from './pull-weather.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const SITE = 'https://dlphn.app';
const PROJECT = 'dolphin-thursday';
const OWNED = new Set(['data.json', 'content-feed.json']); // the only files this job may change
const CATCH_ALL = 'games.html'; // firebase.json rewrites unknown paths ("**") to this page
const FEED_FILE = path.join(root, 'public', 'content-feed.json');
const COMMIT_PATHS = ['public/data.json', 'public/content-feed.json', 'dist/data.json', 'dist/content-feed.json'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// 'same', 'absent' (not on the live site) or 'different', for a built file and the live response.
export function liveStatus(rel, local, live, catchAllBody) {
  if (!live || live.status === 404 || live.status === 410) return 'absent';
  if (live.status !== 200) return 'different';
  if (Buffer.compare(local, live.body) === 0) return 'same';
  const isHtml = /\.html?$/i.test(rel);
  // A missing path is answered by a rewrite: an HTML page where a non-HTML file was asked for,
  // or the catch-all page itself.
  if (!isHtml && /text\/html/i.test(live.contentType || '')) return 'absent';
  if (isHtml && rel !== CATCH_ALL && catchAllBody && Buffer.compare(live.body, catchAllBody) === 0) return 'absent';
  return 'different';
}

export function sameWeather(a, b) {
  const rows = (d) => (d && Array.isArray(d.weather) ? d.weather.map((e) => [e.date, Number(e.temp), e.condition]) : null);
  const ra = rows(a);
  const rb = rows(b);
  return Boolean(ra && rb) && JSON.stringify(ra) === JSON.stringify(rb);
}

function rangeLabel(from, to) {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  if (fy === ty && fm === tm) return `${fd}-${td} ${MONTHS[tm - 1]} ${ty}`;
  if (fy === ty) return `${fd} ${MONTHS[fm - 1]}-${td} ${MONTHS[tm - 1]} ${ty}`;
  return `${fd} ${MONTHS[fm - 1]} ${fy}-${td} ${MONTHS[tm - 1]} ${ty}`;
}

function listFiles(dir, base = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return listFiles(full, base);
    return entry.isFile() ? [path.relative(base, full).split(path.sep).join('/')] : [];
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchLive(rel, attempts = 3) {
  const url = `${SITE}/${rel.split('/').map(encodeURIComponent).join('/')}?weather-check=${Date.now()}`;
  let last = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(120000) });
      return { status: res.status, contentType: res.headers.get('content-type') || '', body: Buffer.from(await res.arrayBuffer()) };
    } catch (err) {
      last = err;
      if (i < attempts - 1) await sleep(3000 * (i + 1));
    }
  }
  throw new Error(`Could not fetch ${url}: ${last && last.message}`);
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

function git(args) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
}

function firebase(args, options = {}) {
  return execFileSync(process.env.FIREBASE_BIN || 'firebase', args, { encoding: 'utf8', ...options });
}

function liveVersion() {
  try {
    const out = JSON.parse(firebase(['hosting:channel:list', '--project', PROJECT, '--json']));
    const channels = out.result?.channels || out.result || [];
    const live = channels.find((c) => String(c.name || '').endsWith('/channels/live'));
    return live?.release?.version?.name?.split('/').pop() || null;
  } catch {
    return null;
  }
}

async function main({ dryRun, force }) {
  const log = (line) => console.log(line);
  if (git(['status', '--porcelain', '--', 'firebase.json'])) {
    throw new Error('firebase.json has uncommitted changes; not deploying Hosting config that may not be live.');
  }

  const saved = new Map([WEATHER_FILE, FEED_FILE].map((f) => [f, existsSync(f) ? readFileSync(f) : null]));
  const restore = () => saved.forEach((bytes, file) => (bytes === null ? rmSync(file, { force: true }) : writeFileSync(file, bytes)));
  const scratch = mkdtempSync(path.join(tmpdir(), 'dlphn-weather-'));
  const stage = path.join(scratch, 'public');
  let deployed = false;

  try {
    const data = await pullWeather();
    const range = rangeLabel(data.from, data.to);
    const liveData = await fetchLive('data.json');
    let liveJson = null;
    try { liveJson = JSON.parse(liveData.body.toString('utf8')); } catch { liveJson = null; }
    if (!force && liveData.status === 200 && sameWeather(liveJson, data)) {
      log(`Weather for ${range} is already live; nothing to deploy.`);
      return;
    }
    writeFileSync(WEATHER_FILE, weatherFileText(data), 'utf8');
    log(`Pulled ${data.weather.length} days of weather, ${range}.`);

    const { build } = await import('vite');
    await build({ root, configFile: path.join(root, 'vite.config.js'), logLevel: 'error', build: { outDir: stage, emptyOutDir: true } });

    const built = listFiles(stage).filter((rel) => !OWNED.has(rel));
    const catchAll = await fetchLive(CATCH_ALL);
    const catchAllBody = catchAll.status === 200 ? catchAll.body : null;
    const statuses = await mapLimit(built, 6, async (rel) => liveStatus(rel, readFileSync(path.join(stage, rel)), await fetchLive(rel), catchAllBody));
    const different = built.filter((_, i) => statuses[i] === 'different');
    const absent = built.filter((_, i) => statuses[i] === 'absent');
    if (different.length) {
      throw new Error(
        `The checkout does not match the live site, so a deploy would publish more than the weather. ` +
        `Differs from live: ${different.slice(0, 20).join(', ')}${different.length > 20 ? ` (+${different.length - 20} more)` : ''}. ` +
        'Deploy or commit that work first, then run: npm run weather:publish'
      );
    }
    absent.forEach((rel) => rmSync(path.join(stage, rel)));

    // Live files the scratch build no longer has (only dist/ does) stay live.
    const distDir = path.join(root, 'dist');
    const builtSet = new Set(listFiles(stage));
    const distOnly = listFiles(distDir).filter((rel) => !builtSet.has(rel) && !OWNED.has(rel));
    const kept = [];
    await mapLimit(distOnly, 6, async (rel) => {
      const local = readFileSync(path.join(distDir, rel));
      if (liveStatus(rel, local, await fetchLive(rel), catchAllBody) === 'same') {
        mkdirSync(path.dirname(path.join(stage, rel)), { recursive: true });
        copyFileSync(path.join(distDir, rel), path.join(stage, rel));
        kept.push(rel);
      }
    });
    log(`Checked ${built.length} files against ${SITE}: all match.` +
      (absent.length ? ` Left out ${absent.length} not live yet: ${absent.join(', ')}.` : '') +
      (kept.length ? ` Kept ${kept.length} live files the build no longer makes: ${kept.join(', ')}.` : ''));

    if (dryRun) {
      log(`Dry run: would deploy data.json and content-feed.json for ${range}.`);
      return;
    }

    const hosting = JSON.parse(readFileSync(path.join(root, 'firebase.json'), 'utf8')).hosting;
    writeFileSync(path.join(scratch, 'firebase.json'), JSON.stringify({ hosting: { ...hosting, public: 'public' } }, null, 2) + '\n');
    const before = liveVersion();
    firebase(['deploy', '--only', 'hosting', '--project', PROJECT, '--config', path.join(scratch, 'firebase.json'), '--non-interactive', '-m', `Weekly weather ${range}`], { cwd: scratch, stdio: ['ignore', 'pipe', 'pipe'] });
    deployed = true;
    log(`Deployed Hosting (weather ${range}).${before ? ` Rollback: firebase hosting:clone ${PROJECT}@${before} ${PROJECT}:live --project ${PROJECT}` : ''}`);

    for (const rel of OWNED) {
      const want = readFileSync(path.join(stage, rel));
      let ok = false;
      for (let i = 0; i < 6 && !ok; i++) {
        if (i) await sleep(10000);
        const live = await fetchLive(rel);
        ok = live.status === 200 && Buffer.compare(live.body, want) === 0;
      }
      if (!ok) throw new Error(`Deployed, but live /${rel} does not match what was deployed yet.`);
    }
    log('Live /data.json and /content-feed.json match the deploy.');

    if (existsSync(distDir)) OWNED.forEach((rel) => copyFileSync(path.join(stage, rel), path.join(distDir, rel)));
    const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
    const busy = ['MERGE_HEAD', 'REBASE_HEAD', 'CHERRY_PICK_HEAD'].some((f) => existsSync(path.join(root, '.git', f)));
    if (branch !== 'main' || busy) {
      log(`Not committing: the checkout is on ${branch}${busy ? ' with a merge or rebase in progress' : ''}. The weather files are updated in place.`);
      return;
    }
    const changed = COMMIT_PATHS.filter((p) => git(['status', '--porcelain', '--', p]));
    if (changed.length) {
      git(['commit', '--only', '-m', `Weather for ${range} (weekly pull)`, '-m',
        `Open-Meteo forecast for Wokingham, fetched ${data.fetchedAt} and deployed by scripts/publish-weather.mjs.`, '--', ...changed]);
      log(`Committed ${changed.join(', ')} (${git(['rev-parse', '--short', 'HEAD'])}).`);
    }
  } finally {
    if (!deployed) restore();
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main({ dryRun: process.argv.includes('--dry-run'), force: process.argv.includes('--force') }).catch((err) => {
    console.error(`Weather publish failed: ${err.message}`);
    process.exit(1);
  });
}
