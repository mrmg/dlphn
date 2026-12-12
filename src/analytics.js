// Site-wide visit counting for dlphn.app: Google Analytics 4, the same property Firebase shows for
// the dolphin-thursday project (measurement ID G-2QQ9R9ZEHX).
//
//   import { track } from '/src/analytics.js';   // importing it once also counts the page view
//   track('door_open', { day: 4 });
//
// Rules this file enforces for every page:
// - Never send the advent link key or anything after '#': page_location and page_referrer are sent
//   without the fragment, and query keys that could carry a key, token or name are dropped.
// - No names: event parameters are numbers, booleans or short strings, and the caller passes only
//   things like a door number or a score.
// - No ad features: Google signals and ad personalisation are off.
// - UK rules (PECR as amended by the Data (Use and Access) Act 2025, statistical purposes exception):
//   a short notice the first time, and a one-tap way to turn it off that is remembered.
// - Only dlphn.app (and the Firebase hosting domains) send anything. Anywhere else, events are kept
//   in window.__dlphnAnalytics and logged to the console, so dev servers and tests send nothing.
//
// /xmas-invite does not use this file on purpose (its CSP blocks outside scripts).

export const MEASUREMENT_ID = 'G-2QQ9R9ZEHX';
export const PREF_KEY = 'dlphn-analytics';
export const NOTICE_KEY = 'dlphn-analytics-notice';
const LIVE_HOSTS = new Set(['dlphn.app', 'www.dlphn.app', 'dolphin-thursday.web.app', 'dolphin-thursday.firebaseapp.com']);
// Query keys that might carry a secret or a person: dropped from every URL we report.
const RISKY_KEYS = /^(k|key|t|token|code|id|ref|child|childref|name|first|firstname|email|e|invite|secret|s|sig|auth)$/i;

// A path segment or query value that looks like a database id (a Kids vs Parents result link carries
// the submission id, a horrid character link the character id). Slugs with hyphens are left alone.
const ID_LIKE = /^[A-Za-z0-9]{16,}$/;

/**
 * A URL safe to report: no fragment, no risky query keys, and id-like path segments and query
 * values replaced by ':id'. Returns '' for anything unparsable.
 */
export function cleanUrl(href, base) {
  try {
    const u = new URL(href, base);
    u.hash = '';
    u.pathname = u.pathname.split('/').map((seg) => (ID_LIKE.test(decodeURIComponent(seg)) ? ':id' : seg)).join('/');
    for (const k of [...u.searchParams.keys()]) if (RISKY_KEYS.test(k)) u.searchParams.delete(k);
    for (const [k, v] of [...u.searchParams.entries()]) if (ID_LIKE.test(v)) u.searchParams.set(k, ':id');
    u.username = '';
    u.password = '';
    return u.toString();
  } catch {
    return '';
  }
}

/** Same-site referrers are cleaned like page URLs; other sites are cut down to their origin. */
export function cleanReferrer(referrer, here) {
  if (!referrer) return '';
  try {
    const r = new URL(referrer);
    const h = new URL(here);
    if (r.origin === h.origin) return cleanUrl(referrer);
    return r.origin + '/';
  } catch {
    return '';
  }
}

/** Keep only plain values; drop anything long enough to be a key or a pasted message. */
export function cleanParams(params) {
  const out = {};
  if (!params || typeof params !== 'object') return out;
  for (const [k, v] of Object.entries(params)) {
    if (!/^[a-z][a-z0-9_]{0,39}$/.test(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string' && v.length <= 60 && !/[#?]|k=/.test(v)) out[k] = v;
  }
  return out;
}

function storage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export function isOptedOut() {
  try { return storage()?.getItem(PREF_KEY) === 'off'; } catch { return false; }
}

/** Turn visit counting off (true) or back on (false) for this browser. */
export function setOptOut(off) {
  try {
    if (off) storage()?.setItem(PREF_KEY, 'off');
    else storage()?.removeItem(PREF_KEY);
    storage()?.setItem(NOTICE_KEY, '1');
  } catch { /* private mode: it still applies to this page */ }
  if (typeof window !== 'undefined') window[`ga-disable-${MEASUREMENT_ID}`] = !!off;
  state.off = !!off;
  if (!off) start();
}

const state = { started: false, live: false, off: false, gtag: null, queue: [] };

function isLiveHost() {
  if (typeof location === 'undefined') return false;
  if (globalThis.__dlphnAnalyticsForce === true) return true; // tests that want the real request
  return LIVE_HOSTS.has(location.hostname);
}

function debugLog(name, params) {
  const log = (globalThis.__dlphnAnalytics ||= []);
  log.push({ name, params });
  if (typeof console !== 'undefined') console.debug('[analytics]', name, params);
}

function start() {
  if (state.started || state.off || typeof document === 'undefined') return;
  state.started = true;
  state.live = isLiveHost();
  const page_location = cleanUrl(location.href);
  const page_referrer = cleanReferrer(document.referrer, location.href);
  if (!state.live) {
    debugLog('page_view', { page_location, page_referrer });
    return;
  }
  window.dataLayer = window.dataLayer || [];
  // gtag must push the arguments object itself.
  // eslint-disable-next-line prefer-rest-params
  const gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag = window.gtag || gtag;
  state.gtag = gtag;
  const fields = { page_location, page_referrer, allow_google_signals: false, allow_ad_personalization_signals: false };
  gtag('js', new Date());
  gtag('set', fields);
  gtag('config', MEASUREMENT_ID, { ...fields, page_title: document.title });
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
  document.head.append(s);
  for (const [name, params] of state.queue.splice(0)) gtag('event', name, params);
}

/** Record one event. Safe to call before the page view has gone, or when counting is off. */
export function track(name, params = {}) {
  if (state.off || typeof name !== 'string' || !/^[a-z][a-z0-9_]{0,39}$/.test(name)) return;
  const clean = cleanParams(params);
  if (!state.started) { state.queue.push([name, clean]); return; }
  if (!state.live) { debugLog(name, clean); return; }
  // Keep the cleaned page address on every hit (the advent page keeps its key in the fragment).
  state.gtag('event', name, { ...clean, page_location: cleanUrl(location.href) });
}

// ---- the notice ----

const NOTICE_CSS = `
.dlphn-notice{position:fixed;left:12px;right:12px;bottom:max(12px,env(safe-area-inset-bottom));z-index:2147483000;
  max-width:460px;margin:0 auto;display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:12px 14px;
  border-radius:14px;background:rgba(17,24,39,.94);color:#f9fafb;box-shadow:0 8px 28px rgba(0,0,0,.35);
  font:14px/1.4 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;}
.dlphn-notice p{margin:0;flex:1 1 220px}
.dlphn-notice div{display:flex;gap:8px;margin-left:auto}
.dlphn-notice button{font:inherit;font-weight:600;border-radius:999px;padding:7px 14px;min-height:36px;cursor:pointer;
  border:1px solid rgba(255,255,255,.35);background:transparent;color:inherit}
.dlphn-notice button.ok{background:#f9fafb;color:#111827;border-color:#f9fafb}
.dlphn-notice button:focus-visible{outline:2px solid #93c5fd;outline-offset:2px}`;

/** Show the one-time notice (once per browser). Pages with their own UI may call it later. */
export function showNotice({ force = false } = {}) {
  if (typeof document === 'undefined' || document.querySelector('.dlphn-notice')) return;
  let seen = false;
  try { seen = storage()?.getItem(NOTICE_KEY) === '1'; } catch { /* ignore */ }
  if (seen && !force) return;
  const style = document.createElement('style');
  style.textContent = NOTICE_CSS;
  const box = document.createElement('div');
  box.className = 'dlphn-notice';
  box.setAttribute('role', 'region');
  box.setAttribute('aria-label', 'Visit counting');
  box.innerHTML = '<p>We count visits with Google Analytics to see what gets used. No names, no ads.</p>'
    + '<div><button type="button" class="off">Turn off</button><button type="button" class="ok">OK</button></div>';
  const done = (off) => {
    setOptOut(off);
    if (!off) { try { storage()?.setItem(NOTICE_KEY, '1'); } catch { /* ignore */ } }
    box.remove();
    style.remove();
  };
  box.querySelector('.ok').addEventListener('click', () => done(false));
  box.querySelector('.off').addEventListener('click', () => {
    // Record the choice itself before switching off, so the count of people who said no is known.
    track('analytics_off');
    done(true);
  });
  document.head.append(style);
  document.body.append(box);
}

// ---- boot: importing this file counts the page view and shows the notice once ----

if (typeof window !== 'undefined' && typeof document !== 'undefined' && !globalThis.__dlphnAnalyticsNoAuto) {
  state.off = isOptedOut();
  if (state.off) window[`ga-disable-${MEASUREMENT_ID}`] = true;
  start();
  // A page that explains visit counting in its own UI says so with
  // <meta name="dlphn-analytics-notice" content="inline"> (the advent calendar's start screen).
  const inline = document.querySelector('meta[name="dlphn-analytics-notice"][content="inline"]');
  const notice = () => { if (!inline) showNotice(); };
  if (document.body) notice();
  else document.addEventListener('DOMContentLoaded', notice, { once: true });
}
