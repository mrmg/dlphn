'use strict';

/**
 * Advent calendar release gate (server side).
 *
 * GET /api/advent/state returns the per-day release tokens R_d for the days
 * that are released *according to the server clock* (Europe/London). Without
 * R_d a day's content index cannot be located and its key cannot be derived,
 * so the client clock is irrelevant.
 *
 *   R_d = base64url( HMAC-SHA256(S, "dlphn-advent-2026/day/" + d) )
 *
 * Configuration
 *   ADVENT_SERVER_SECRET  secret (firebase functions:secrets:set). Missing -> 503.
 *   ADVENT_MODE           "beta" releases all 25 days. ANYTHING else (including
 *                         unset) is live mode: fail closed. Set it for deploys
 *                         in functions/.env, e.g.  ADVENT_MODE=beta
 *                         (functions/.env is git-ignored; remove the line or set
 *                         ADVENT_MODE=live to go live).
 */

const crypto = require('node:crypto');

const DAYS = 25;
const YEAR = 2026;
const MONTH = 12;
const TOKEN_PREFIX = 'dlphn-advent-2026/day/';

function releaseToken(secret, day) {
  return crypto
    .createHmac('sha256', secret)
    .update(TOKEN_PREFIX + day)
    .digest('base64url');
}

const londonFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Europe/London calendar date of `date` as "YYYY-MM-DD". */
function londonDateKey(date) {
  const parts = {};
  for (const p of londonFormatter.formatToParts(date)) parts[p.type] = p.value;
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Days (1..25) released at `now` for `mode`. Only exactly "beta" is beta. */
function releasedDays({ now, mode }) {
  const all = Array.from({ length: DAYS }, (_, i) => i + 1);
  if (mode === 'beta') return all;
  const today = londonDateKey(now);
  // ISO dates compare correctly as strings; later years/months release everything.
  return all.filter((d) => today >= `${YEAR}-${MONTH}-${pad2(d)}`);
}

function buildState({ now, mode, secret }) {
  const days = {};
  for (const d of releasedDays({ now, mode })) days[String(d)] = releaseToken(secret, d);
  return {
    now: now.toISOString(),
    today: londonDateKey(now),
    mode: mode === 'beta' ? 'beta' : 'live',
    days,
  };
}

function send(res, status, body, headOnly) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(headOnly ? undefined : JSON.stringify(body));
}

function handleAdventState(req, res, env = process.env, now = new Date()) {
  const method = req && req.method ? String(req.method).toUpperCase() : 'GET';
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return send(res, 405, { error: 'method-not-allowed' });
  }
  const secret = env && typeof env.ADVENT_SERVER_SECRET === 'string' ? env.ADVENT_SERVER_SECRET : '';
  if (!secret) return send(res, 503, { error: 'unavailable' }, method === 'HEAD');
  const state = buildState({ now, mode: env.ADVENT_MODE, secret });
  return send(res, 200, state, method === 'HEAD');
}

// Cloud Function. firebase-functions is resolved lazily so this file can be
// required in tests/dev tooling where it is not installed.
let adventState;
try {
  const { onRequest } = require('firebase-functions/v2/https');
  adventState = onRequest(
    {
      region: 'europe-west2',
      secrets: ['ADVENT_SERVER_SECRET'],
      maxInstances: 5,
      cors: false,
    },
    (req, res) => handleAdventState(req, res)
  );
} catch (err) {
  if (!err || err.code !== 'MODULE_NOT_FOUND') throw err;
  adventState = undefined;
}

module.exports = {
  DAYS,
  releaseToken,
  londonDateKey,
  releasedDays,
  buildState,
  handleAdventState,
  adventState,
};
