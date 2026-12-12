import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { resolveObjectURL } from 'node:buffer';
import { spawnSync } from 'node:child_process';

import { readLinkKey, createVault, VaultError, isSilentVideo } from '../../advent/src/vault.js';
import {
  DEV_LINK_KEY,
  DEV_SERVER_SECRET,
  newLinkKey,
  buildVault,
  verifyVault,
  releaseTokenBytes,
  deriveDayKey,
  decodeLinkKey,
  decryptIndex,
  decryptMedia,
  encryptMedia,
  indexId,
  HEADER_BYTES,
  CHUNK_SIZE,
} from '../../scripts/advent-vault-lib.mjs';

const require = createRequire(import.meta.url);
const { releaseToken, londonDateKey, releasedDays, buildState, handleAdventState } = require('../../functions/advent.js');

const SECRET = 'test-secret-0123456789-abcdefghijklmnop';
const KEY = newLinkKey();
const T = (iso) => new Date(iso);

// ---- helpers ----------------------------------------------------------------

function fakeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(k, v) {
      this.headers[k.toLowerCase()] = v;
    },
    end(b) {
      this.body = b;
    },
  };
  return res;
}

function callState({ now, mode, secret = SECRET, method = 'GET' }) {
  const res = fakeRes();
  handleAdventState({ method }, res, { ADVENT_SERVER_SECRET: secret, ADVENT_MODE: mode }, now);
  return res;
}

function makeEnv(outDir, { now, mode = 'beta', secret = SECRET } = {}) {
  const env = { now, mode, secret, fetches: [], overrides: new Map() };
  env.fetchImpl = async (url) => {
    env.fetches.push(url);
    if (url === '/api/advent/state') {
      const r = callState({ now: env.now, mode: env.mode, secret: env.secret });
      return new Response(r.body, { status: r.statusCode, headers: r.headers });
    }
    if (url.startsWith('/advent/vault/')) {
      const name = url.slice('/advent/vault/'.length);
      if (env.overrides.has(name)) {
        const o = env.overrides.get(name);
        return new Response(o.body, { status: o.status ?? 200, headers: o.headers ?? {} });
      }
      const file = path.join(outDir, name);
      if (!fs.existsSync(file)) return new Response('not found', { status: 404 });
      return new Response(fs.readFileSync(file), { status: 200 });
    }
    return new Response('?', { status: 404 });
  };
  env.vault = (key = KEY) => createVault({ key, fetchImpl: env.fetchImpl });
  return env;
}

async function readBlob(url) {
  const blob = resolveObjectURL(url);
  assert.ok(blob, `object URL should resolve: ${url}`);
  return Buffer.from(await blob.arrayBuffer());
}

async function rejectsWith(promise, code) {
  await assert.rejects(promise, (e) => {
    assert.ok(e instanceof VaultError, `expected VaultError, got ${e}`);
    assert.equal(e.code, code, `expected ${code}, got ${e.code} (${e.message})`);
    return true;
  });
}

const haveMagick = spawnSync('magick', ['-version']).status === 0;
// A real 3x2 PNG when ImageMagick is around (dimension probing), otherwise opaque bytes.
const PNG_3X2 = haveMagick
  ? spawnSync('magick', ['-size', '3x2', 'xc:red', 'png:-']).stdout
  : crypto.randomBytes(80);

// ---- fixtures -----------------------------------------------------------------

let tmp;
let contentDir;
let outDir;
let content;

before(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'advent-vault-test-'));
  contentDir = path.join(tmp, 'content');
  outDir = path.join(tmp, 'vault');
  content = {
    '01/a.png': PNG_3X2,
    '01/b.jpg': crypto.randomBytes(1000),
    '02/clip.mp4': crypto.randomBytes(2 * CHUNK_SIZE + 12345), // 3 chunks
    '03/exact.webp': crypto.randomBytes(CHUNK_SIZE), // exactly one full chunk
    '04/empty.gif': Buffer.alloc(0),
    '05/x.jpg': crypto.randomBytes(50),
  };
  for (const [rel, buf] of Object.entries(content)) {
    const [d, name] = rel.split('/');
    const dir = path.join(contentDir, `day-${d}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name), buf);
  }
  fs.writeFileSync(
    path.join(contentDir, 'day-01', 'meta.json'),
    JSON.stringify({ title: 'First door', caption: 'Hello', captions: { 'a.png': 'A caption' } })
  );
  // stale file that the build must wipe, and a foreign file it must leave alone
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'stale.bin'), 'x');
  fs.writeFileSync(path.join(outDir, 'README.txt'), 'keep');
  buildVault({ contentDir, outDir, key: KEY, secret: SECRET });
});

after(() => fs.rmSync(tmp, { recursive: true, force: true }));

// ---- release schedule -------------------------------------------------------------

test('london date key follows Europe/London (GMT and BST)', () => {
  assert.equal(londonDateKey(T('2026-11-30T23:59:00Z')), '2026-11-30');
  assert.equal(londonDateKey(T('2026-12-01T00:00:00Z')), '2026-12-01');
  assert.equal(londonDateKey(T('2026-06-30T23:30:00Z')), '2026-07-01'); // BST is UTC+1
});

test('live: nothing before 1 Dec 00:00 UK, day 1 exactly at it', () => {
  assert.deepEqual(releasedDays({ now: T('2026-11-30T23:59:00Z'), mode: 'live' }), []);
  assert.deepEqual(releasedDays({ now: T('2026-01-15T12:00:00Z'), mode: 'live' }), []);
  assert.deepEqual(releasedDays({ now: T('2026-12-01T00:00:00Z'), mode: 'live' }), [1]);
  assert.deepEqual(releasedDays({ now: T('2026-12-01T23:59:59Z'), mode: 'live' }), [1]);
  assert.deepEqual(releasedDays({ now: T('2026-12-02T00:00:00Z'), mode: 'live' }), [1, 2]);
  assert.equal(releasedDays({ now: T('2026-12-10T09:00:00Z'), mode: 'live' }).length, 10);
});

test('live: everything stays open from 25 Dec 2026 onwards', () => {
  assert.equal(releasedDays({ now: T('2026-12-24T12:00:00Z'), mode: 'live' }).length, 24);
  assert.equal(releasedDays({ now: T('2026-12-25T00:00:00Z'), mode: 'live' }).length, 25);
  assert.equal(releasedDays({ now: T('2027-01-05T00:00:00Z'), mode: 'live' }).length, 25);
  assert.equal(releasedDays({ now: T('2027-11-05T00:00:00Z'), mode: 'live' }).length, 25);
});

test('beta releases all 25 days at any time', () => {
  assert.equal(releasedDays({ now: T('2026-11-01T00:00:00Z'), mode: 'beta' }).length, 25);
});

test('only exactly "beta" is beta; anything else fails closed to live', () => {
  for (const mode of [undefined, '', 'BETA', 'Beta', ' beta', 'live', 'true', 'test']) {
    assert.deepEqual(releasedDays({ now: T('2026-11-20T00:00:00Z'), mode }), [], String(mode));
    assert.equal(buildState({ now: T('2026-11-20T00:00:00Z'), mode, secret: SECRET }).mode, 'live');
  }
});

test('state endpoint: shape, headers, tokens only for released days', () => {
  const now = T('2026-12-03T10:00:00Z');
  const res = callState({ now, mode: 'live' });
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['cache-control'], 'no-store');
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  const body = JSON.parse(res.body);
  assert.equal(body.now, now.toISOString());
  assert.equal(body.today, '2026-12-03');
  assert.equal(body.mode, 'live');
  assert.deepEqual(Object.keys(body.days), ['1', '2', '3']);
  assert.equal(body.days['2'], releaseToken(SECRET, 2));
  assert.ok(!res.body.includes(releaseToken(SECRET, 4)));
  assert.match(body.days['1'], /^[A-Za-z0-9_-]{43}$/);
});

test('state endpoint: missing secret -> 503 and no tokens; bad method -> 405', () => {
  for (const secret of [null, '']) {
    const res = callState({ now: T('2026-12-30T00:00:00Z'), mode: 'beta', secret });
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.ok(!/days|[A-Za-z0-9_-]{43}/.test(res.body));
  }
  assert.equal(callState({ now: new Date(), mode: 'beta', method: 'POST' }).statusCode, 405);
});

test('release tokens are per-day HMACs of the secret', () => {
  assert.equal(
    releaseToken(SECRET, 7),
    crypto.createHmac('sha256', SECRET).update('dlphn-advent-2026/day/7').digest('base64url')
  );
  assert.notEqual(releaseToken(SECRET, 7), releaseToken(SECRET, 8));
  assert.notEqual(releaseToken(SECRET, 7), releaseToken('another-secret-0123456789', 7));
});

// ---- link key reading ---------------------------------------------------------------

test('readLinkKey: hash, query, sessionStorage fallback', () => {
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  try {
    assert.equal(readLinkKey({ hash: '', search: '' }), null);
    assert.equal(readLinkKey({ hash: '#k=abc_DEF-123', search: '?k=zzz' }), 'abc_DEF-123');
    assert.equal(store.get('dlphn-advent-k'), 'abc_DEF-123');
    assert.equal(readLinkKey({ hash: '', search: '?x=1&k=qrs' }), 'qrs');
    assert.equal(readLinkKey({ hash: '#other=1', search: '' }), 'qrs'); // falls back to session
    assert.equal(readLinkKey({ hash: '#foo=1&k=hij', search: '' }), 'hij');
    assert.equal(readLinkKey({ hash: '#k=not valid!', search: '' }), 'hij'); // invalid ignored
  } finally {
    delete globalThis.sessionStorage;
  }
  assert.equal(readLinkKey({ hash: '', search: '' }), null); // works with no sessionStorage
});

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test('readLinkKey: a key used once is still there on a later visit without it', () => {
  globalThis.localStorage = fakeStorage();
  try {
    globalThis.sessionStorage = fakeStorage();
    assert.equal(readLinkKey({ hash: '#k=first_KEY-1', search: '' }), 'first_KEY-1');
    // Next day: a new tab, so a new, empty session, and the plain address with no key in it.
    globalThis.sessionStorage = fakeStorage();
    assert.equal(readLinkKey({ hash: '', search: '' }), 'first_KEY-1');
  } finally {
    delete globalThis.localStorage;
    delete globalThis.sessionStorage;
  }
});

test('readLinkKey: a new link replaces the remembered key', () => {
  globalThis.localStorage = fakeStorage();
  try {
    readLinkKey({ hash: '#k=old_KEY', search: '' });
    assert.equal(readLinkKey({ hash: '#k=new_KEY', search: '' }), 'new_KEY');
    assert.equal(readLinkKey({ hash: '', search: '' }), 'new_KEY');
  } finally {
    delete globalThis.localStorage;
  }
});

test('readLinkKey: a browser that refuses to store anything still opens from the link', () => {
  const refuses = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  globalThis.localStorage = refuses;
  globalThis.sessionStorage = refuses;
  try {
    assert.equal(readLinkKey({ hash: '#k=abc', search: '' }), 'abc');
    assert.equal(readLinkKey({ hash: '', search: '' }), null);
  } finally {
    delete globalThis.localStorage;
    delete globalThis.sessionStorage;
  }
});

// ---- round trip -------------------------------------------------------------------------

test('build wipes stale vault files only and names everything opaquely', () => {
  const files = fs.readdirSync(outDir);
  assert.ok(!files.includes('stale.bin'));
  assert.ok(files.includes('README.txt'));
  for (const f of files.filter((n) => n !== 'README.txt')) assert.match(f, /^[0-9a-f]{32}\.(bin|idx)$/);
});

test('verify decrypts the whole vault', () => {
  const res = verifyVault({ outDir, key: KEY, secret: SECRET });
  assert.equal(res.ok, true, res.problems.join('; '));
  assert.equal(res.days.length, 5);
  assert.deepEqual(res.orphans, []);
  const bad = verifyVault({ outDir, key: newLinkKey(), secret: SECRET });
  assert.equal(bad.ok, false);
});

test('round trip through advent/src/vault.js, including multi-chunk and edge sizes', async () => {
  const env = makeEnv(outDir, { now: T('2026-11-01T00:00:00Z'), mode: 'beta' });
  const vault = env.vault();
  assert.equal(vault.hasKey, true);
  const state = await vault.refresh();
  assert.equal(state.mode, 'beta');
  assert.equal(state.released.length, 25);
  assert.equal(state.today, '2026-11-01');
  assert.ok(vault.isReleased(25));
  assert.ok(!('days' in state) && !JSON.stringify(state).includes(releaseToken(SECRET, 1)));

  const progress = [];
  const d1 = await vault.openDay(1, { onProgress: (p) => progress.push(p) });
  assert.equal(d1.day, 1);
  assert.equal(d1.title, 'First door');
  assert.equal(d1.caption, 'Hello');
  assert.equal(d1.items.length, 2);
  assert.deepEqual(d1.items.map((i) => [i.type, i.mime, i.caption]), [
    ['image', 'image/png', 'A caption'],
    ['image', 'image/jpeg', ''],
  ]);
  assert.ok(d1.items[0].url.startsWith('blob:'));
  assert.deepEqual(await readBlob(d1.items[0].url), content['01/a.png']);
  assert.deepEqual(await readBlob(d1.items[1].url), content['01/b.jpg']);
  if (haveMagick) {
    assert.equal(d1.items[0].width, 3);
    assert.equal(d1.items[0].height, 2);
  }
  assert.ok(progress.length >= 2);
  assert.equal(progress.at(-1).done, progress.at(-1).total);

  const d2 = await vault.openDay(2);
  assert.equal(d2.items[0].type, 'video');
  assert.equal(d2.items[0].mime, 'video/mp4');
  assert.deepEqual(await readBlob(d2.items[0].url), content['02/clip.mp4']);

  const d3 = await vault.openDay(3);
  assert.deepEqual(await readBlob(d3.items[0].url), content['03/exact.webp']);
  const d4 = await vault.openDay(4);
  assert.equal((await readBlob(d4.items[0].url)).length, 0);
  assert.equal(d4.title, 'Day 4');
});

test('opened days are cached; dispose revokes URLs and forces a re-decrypt', async () => {
  const env = makeEnv(outDir, { now: T('2026-11-01T00:00:00Z') });
  const vault = env.vault();
  const a = await vault.openDay(5);
  const fetched = env.fetches.length;
  const b = await vault.openDay(5);
  assert.equal(a, b);
  assert.equal(env.fetches.length, fetched, 'reopen must not hit the network');
  const [url] = a.items.map((i) => i.url);
  assert.ok(resolveObjectURL(url));
  a.dispose();
  assert.equal(resolveObjectURL(url), undefined);
  const c = await vault.openDay(5);
  assert.notEqual(c, a);
  assert.ok(resolveObjectURL(c.items[0].url));
  vault.dispose();
  assert.equal(resolveObjectURL(c.items[0].url), undefined);
});

test('multi-chunk container round trips at the library level, incl. odd chunk sizes', () => {
  const dk = deriveDayKey(decodeLinkKey(KEY), releaseTokenBytes(SECRET, 9), 9);
  for (const [size, chunk] of [[0, 8], [1, 8], [8, 8], [9, 8], [100, 8], [3 * CHUNK_SIZE + 1, CHUNK_SIZE]]) {
    const plain = crypto.randomBytes(size);
    const enc = encryptMedia(dk, 'f.bin', plain, chunk);
    assert.deepEqual(decryptMedia(dk, 'f.bin', enc), plain, `size ${size} chunk ${chunk}`);
    assert.throws(() => decryptMedia(dk, 'g.bin', enc), 'file name is bound via AAD');
  }
});

// ---- wrong key / locked / no key ------------------------------------------------------

test('no key -> no-key', async () => {
  const env = makeEnv(outDir, { now: T('2026-12-30T00:00:00Z'), mode: 'live' });
  const vault = env.vault(null);
  assert.equal(vault.hasKey, false);
  await rejectsWith(vault.openDay(1), 'no-key');
});

test('wrong key -> bad-key (valid-looking, malformed and wrong-length keys)', async () => {
  const env = makeEnv(outDir, { now: T('2026-12-30T00:00:00Z'), mode: 'live' });
  await rejectsWith(env.vault(newLinkKey()).openDay(1), 'bad-key');
  await rejectsWith(env.vault('c2hvcnQ').openDay(1), 'bad-key');
  await rejectsWith(env.vault('!!!not base64!!!').openDay(1), 'bad-key');
  assert.ok(await env.vault(KEY).openDay(1), 'right key still works');
});

test('unreleased day -> locked, no matter what the client does', async () => {
  const env = makeEnv(outDir, { now: T('2026-12-04T10:00:00Z'), mode: 'live' });
  const vault = env.vault();
  await vault.refresh();
  assert.ok(vault.isReleased(4));
  assert.ok(!vault.isReleased(5));
  assert.ok((await vault.openDay(4)).items.length > 0);
  await rejectsWith(vault.openDay(5), 'locked');
  await rejectsWith(vault.openDay(26), 'locked');
  // a client clock change is irrelevant: the vault never reads Date for release decisions
  const realNow = Date.now;
  Date.now = () => new Date('2030-01-01T00:00:00Z').getTime();
  try {
    await rejectsWith(env.vault().openDay(5), 'locked');
  } finally {
    Date.now = realNow;
  }
  // and the encrypted files for day 5 were never requested without a token
  assert.ok(!env.fetches.some((u) => u.includes(indexId(releaseTokenBytes(SECRET, 5)))));
  // server clock moves on -> day 5 opens (stale-state refresh path)
  env.now = T('2026-12-05T00:00:00Z');
  const vault2 = env.vault();
  assert.ok((await vault2.openDay(5)).items.length > 0);
});

test('live before December: everything locked', async () => {
  const env = makeEnv(outDir, { now: T('2026-11-30T23:59:00Z'), mode: 'live' });
  const vault = env.vault();
  assert.deepEqual((await vault.refresh()).released, []);
  await rejectsWith(vault.openDay(1), 'locked');
});

test('server failures -> network; missing secret -> network', async () => {
  const noSecret = makeEnv(outDir, { now: new Date(), mode: 'beta', secret: '' });
  await rejectsWith(noSecret.vault().openDay(1), 'network');
  const offline = createVault({ key: KEY, fetchImpl: async () => { throw new TypeError('offline'); } });
  await rejectsWith(offline.openDay(1), 'network');
  await rejectsWith(offline.refresh(), 'network');
});

// ---- index filename secrecy -----------------------------------------------------------

test("a day's index filename cannot be derived without R_d", async () => {
  const day = 6;
  // build a vault containing day 6 to inspect
  const dir = path.join(tmp, 'secrecy-content', 'day-06');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'a.jpg'), crypto.randomBytes(64));
  const out = path.join(tmp, 'secrecy-out');
  buildVault({ contentDir: path.join(tmp, 'secrecy-content'), outDir: out, key: KEY, secret: SECRET });
  const files = new Set(fs.readdirSync(out));
  const R = releaseTokenBytes(SECRET, day);
  const real = `${indexId(R)}.idx`;
  assert.ok(files.has(real));

  const K = decodeLinkKey(KEY);
  const hex16 = (buf) => buf.subarray(0, 16).toString('hex') + '.idx';
  const hmac = (k, m) => crypto.createHmac('sha256', k).update(m).digest();
  const guesses = [
    hex16(hmac(K, 'index')), // link key alone
    hex16(hmac(K, `index/${day}`)),
    hex16(hmac(SECRET, 'index')), // secret alone is not R_d
    hex16(hmac(releaseTokenBytes(SECRET, day + 1), 'index')), // another day's token
    hex16(hmac(Buffer.alloc(32), 'index')),
    hex16(crypto.createHash('sha256').update('index').digest()),
    hex16(crypto.createHash('sha256').update(`index${day}`).digest()),
    hex16(hmac(Buffer.from(releaseToken(SECRET, day), 'utf8'), 'index')), // base64 text, not raw bytes
  ];
  for (const g of guesses) assert.ok(!files.has(g), `guess must not match: ${g}`);

  // the link key alone (no R_d) cannot decrypt the index: wrong HKDF salt
  const idx = fs.readFileSync(path.join(out, real));
  const dkNoSalt = deriveDayKey(K, Buffer.alloc(0), day);
  assert.throws(() => decryptIndex(dkNoSalt, day, idx));
  assert.throws(() => decryptIndex(deriveDayKey(K, releaseTokenBytes(SECRET, 7), day), day, idx));
  assert.equal(decryptIndex(deriveDayKey(K, R, day), day, idx).day, day);
  // index AAD binds the day
  assert.throws(() => decryptIndex(deriveDayKey(K, R, day), day + 1, idx));

  // while the state endpoint withholds R_d, nothing public reveals the filename
  const res = callState({ now: T('2026-12-05T00:00:00Z'), mode: 'live' });
  assert.ok(!res.body.includes(releaseToken(SECRET, day)));
  assert.ok(!res.body.includes(real));
});

// ---- tamper detection -----------------------------------------------------------------------

function mediaFileFor(day) {
  const R = releaseTokenBytes(SECRET, day);
  const dk = deriveDayKey(decodeLinkKey(KEY), R, day);
  const index = decryptIndex(dk, day, fs.readFileSync(path.join(outDir, `${indexId(R)}.idx`)));
  return { name: index.items[0].file, buf: fs.readFileSync(path.join(outDir, index.items[0].file)), R };
}

async function openWithOverride(day, name, body, headers) {
  const env = makeEnv(outDir, { now: T('2026-11-01T00:00:00Z') });
  env.overrides.set(name, { body, headers });
  return env.vault().openDay(day);
}

test('tampered media -> corrupt', async () => {
  const { name, buf } = mediaFileFor(2);
  const flipped = Buffer.from(buf);
  flipped[HEADER_BYTES + 100] ^= 0x01;
  await rejectsWith(openWithOverride(2, name, flipped), 'corrupt');

  const lastFlip = Buffer.from(buf);
  lastFlip[lastFlip.length - 1] ^= 0x01; // inside the final tag
  await rejectsWith(openWithOverride(2, name, lastFlip), 'corrupt');

  const badMagic = Buffer.from(buf);
  badMagic[0] = 0x58;
  await rejectsWith(openWithOverride(2, name, badMagic), 'corrupt');

  const badNonce = Buffer.from(buf);
  badNonce[9] ^= 0xff;
  await rejectsWith(openWithOverride(2, name, badNonce), 'corrupt');
});

test('truncated media -> corrupt (mid-chunk, on a chunk boundary, header only)', async () => {
  const { name, buf } = mediaFileFor(2);
  const stride = CHUNK_SIZE + 16;
  assert.equal(Math.ceil((buf.length - HEADER_BYTES) / stride), 3, 'fixture should be 3 chunks');
  await rejectsWith(openWithOverride(2, name, buf.subarray(0, buf.length - 7)), 'corrupt');
  await rejectsWith(openWithOverride(2, name, buf.subarray(0, HEADER_BYTES + 2 * stride)), 'corrupt');
  await rejectsWith(openWithOverride(2, name, buf.subarray(0, HEADER_BYTES + stride)), 'corrupt');
  await rejectsWith(openWithOverride(2, name, buf.subarray(0, HEADER_BYTES)), 'corrupt');
  await rejectsWith(openWithOverride(2, name, Buffer.alloc(0)), 'corrupt');
});

test('reordered chunks and swapped files -> corrupt', async () => {
  const { name, buf } = mediaFileFor(2);
  const stride = CHUNK_SIZE + 16;
  const c0 = buf.subarray(HEADER_BYTES, HEADER_BYTES + stride);
  const c1 = buf.subarray(HEADER_BYTES + stride, HEADER_BYTES + 2 * stride);
  const swapped = Buffer.concat([buf.subarray(0, HEADER_BYTES), c1, c0, buf.subarray(HEADER_BYTES + 2 * stride)]);
  await rejectsWith(openWithOverride(2, name, swapped), 'corrupt');

  // a valid file of the same day served under another file's name fails (name bound in AAD)
  const other = mediaFileFor(1);
  await rejectsWith(openWithOverride(2, name, other.buf), 'corrupt');
});

test('tampered or replaced index -> bad-key; missing index / html fallback -> corrupt', async () => {
  const env0 = makeEnv(outDir, { now: T('2026-11-01T00:00:00Z') });
  const R = releaseTokenBytes(SECRET, 1);
  const idxName = `${indexId(R)}.idx`;
  const idx = fs.readFileSync(path.join(outDir, idxName));

  const flipped = Buffer.from(idx);
  flipped[20] ^= 0x01;
  env0.overrides.set(idxName, { body: flipped });
  await rejectsWith(env0.vault().openDay(1), 'bad-key');

  // a day-2 index served for day 1 fails (AAD binds the day, key binds the token)
  const env1 = makeEnv(outDir, { now: T('2026-11-01T00:00:00Z') });
  const idx2 = fs.readFileSync(path.join(outDir, `${indexId(releaseTokenBytes(SECRET, 2))}.idx`));
  env1.overrides.set(idxName, { body: idx2 });
  await rejectsWith(env1.vault().openDay(1), 'bad-key');

  // SPA catch-all serving HTML with 200, and a plain 404
  const env2 = makeEnv(outDir, { now: T('2026-11-01T00:00:00Z') });
  env2.overrides.set(idxName, { body: '<!doctype html><title>x</title>', headers: { 'content-type': 'text/html' } });
  await rejectsWith(env2.vault().openDay(1), 'corrupt');
  const env3 = makeEnv(outDir, { now: T('2026-11-01T00:00:00Z') });
  await rejectsWith(env3.vault().openDay(10), 'corrupt'); // released but never built

  const env4 = makeEnv(outDir, { now: T('2026-11-01T00:00:00Z') });
  env4.overrides.set(idxName, { body: 'oops', status: 500 });
  await rejectsWith(env4.vault().openDay(1), 'network');
});

test('failed open leaves nothing cached and no leaked object URLs', async () => {
  const { name, buf } = mediaFileFor(1);
  const env = makeEnv(outDir, { now: T('2026-11-01T00:00:00Z') });
  const truncated = buf.subarray(0, 10);
  env.overrides.set(name, { body: truncated });
  const vault = env.vault();
  await rejectsWith(vault.openDay(1), 'corrupt');
  env.overrides.delete(name);
  const ok = await vault.openDay(1); // retry succeeds, nothing stale cached
  assert.equal(ok.items.length, 2);
});

test('dev values: fixed key decodes to 32 x 0x11', () => {
  assert.deepEqual(decodeLinkKey(DEV_LINK_KEY), Buffer.alloc(32, 0x11));
  assert.equal(DEV_SERVER_SECRET, 'dev-only-advent-secret-not-for-production');
});

// ---- videos with no sound -------------------------------------------------------------
// The calendar music carries on under a video that has no audio track. These build the few MP4
// boxes that matter by hand; the last test checks real files from ffmpeg when it is installed.

const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const box = (type, ...body) => {
  const payload = Buffer.concat(body);
  return Buffer.concat([u32(payload.length + 8), Buffer.from(type, 'latin1'), payload]);
};
const track = (handler) => box('trak', box('mdia', box('hdlr', u32(0), u32(0), Buffer.from(handler, 'latin1'), Buffer.alloc(12), Buffer.from('Handler\0'))));
const fakeMp4 = (...handlers) => Buffer.concat([
  box('ftyp', Buffer.from('isom'), u32(512), Buffer.from('isomiso2avc1mp41')),
  box('moov', ...handlers.map(track)),
  box('mdat', crypto.randomBytes(4000)),
]);

test('isSilentVideo: a video track and no sound track is silent', () => {
  assert.equal(isSilentVideo([fakeMp4('vide')]), true);
});

test('isSilentVideo: a sound track means not silent, wherever it sits in the file', () => {
  assert.equal(isSilentVideo([fakeMp4('vide', 'soun')]), false);
  assert.equal(isSilentVideo([fakeMp4('soun', 'vide')]), false);
});

test('isSilentVideo: a sound track is found when the file arrives in pieces, however they are cut', () => {
  const file = fakeMp4('vide', 'soun');
  for (let cut = 1; cut < file.length; cut++) {
    assert.equal(isSilentVideo([file.subarray(0, cut), file.subarray(cut)]), false, `cut at ${cut}`);
  }
  const silent = fakeMp4('vide');
  for (let cut = 1; cut < silent.length; cut += 7) {
    assert.equal(isSilentVideo([silent.subarray(0, cut), silent.subarray(cut)]), true, `cut at ${cut}`);
  }
});

test('isSilentVideo: anything it cannot read is treated as possibly having sound', () => {
  assert.equal(isSilentVideo([crypto.randomBytes(5000)]), false); // not an MP4 at all
  assert.equal(isSilentVideo([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), crypto.randomBytes(500)]), false); // WebM
  assert.equal(isSilentVideo([fakeMp4()]), false); // an MP4 with no tracks it recognises
  assert.equal(isSilentVideo([]), false);
  assert.equal(isSilentVideo([Buffer.alloc(0)]), false);
});

test('a door video with no sound track is marked silent; one with sound, or unreadable, is not', async () => {
  const src = path.join(tmp, 'silent-content');
  const files = { '07': fakeMp4('vide'), '08': fakeMp4('vide', 'soun'), '09': crypto.randomBytes(3000) };
  for (const [d, bytes] of Object.entries(files)) {
    fs.mkdirSync(path.join(src, `day-${d}`), { recursive: true });
    fs.writeFileSync(path.join(src, `day-${d}`, 'video.mp4'), bytes);
  }
  fs.mkdirSync(path.join(src, 'day-10'), { recursive: true });
  fs.writeFileSync(path.join(src, 'day-10', 'a.jpg'), crypto.randomBytes(64));
  const out = path.join(tmp, 'silent-out');
  buildVault({ contentDir: src, outDir: out, key: KEY, secret: SECRET });
  const vault = makeEnv(out, { now: T('2026-11-01T00:00:00Z'), mode: 'beta' }).vault();
  await vault.refresh();
  assert.equal((await vault.openDay(7)).items[0].silent, true);
  assert.equal((await vault.openDay(8)).items[0].silent, false);
  assert.equal((await vault.openDay(9)).items[0].silent, false);
  assert.equal((await vault.openDay(10)).items[0].silent, false); // a picture
});

test('a game door: meta.json "app" with no media builds, verifies and opens as an app with no items', async () => {
  const src = path.join(tmp, 'app-content');
  fs.mkdirSync(path.join(src, 'day-06'), { recursive: true });
  fs.writeFileSync(path.join(src, 'day-06', 'meta.json'), JSON.stringify({ title: 'Guess the carol', app: 'carol-quiz' }));
  fs.mkdirSync(path.join(src, 'day-07'), { recursive: true }); // no media, no app: skipped as before
  const out = path.join(tmp, 'app-out');
  const warnings = [];
  const summary = buildVault({ contentDir: src, outDir: out, key: KEY, secret: SECRET, warn: (m) => warnings.push(m) });
  assert.deepEqual(summary.map((s) => [s.day, s.items, s.app]), [[6, 0, 'carol-quiz']]);
  assert.ok(warnings.some((w) => /day 7: no media/.test(w)));
  const res = verifyVault({ outDir: out, key: KEY, secret: SECRET });
  assert.equal(res.ok, true, res.problems.join('; '));
  assert.equal(res.days[0].app, 'carol-quiz');

  const env = makeEnv(out, { now: T('2026-12-06T00:00:01Z'), mode: 'live' });
  const vault = env.vault();
  await vault.refresh();
  const opened = await vault.openDay(6);
  assert.equal(opened.app, 'carol-quiz');
  assert.equal(opened.title, 'Guess the carol');
  assert.deepEqual(opened.items, []);
  // A media door says app: null.
  assert.equal((await makeEnv(outDir, { now: T('2026-11-01T00:00:00Z'), mode: 'beta' }).vault().openDay(1)).app, null);

  // Still locked the day before, like any door.
  const early = makeEnv(out, { now: T('2026-12-05T23:59:00Z'), mode: 'live' }).vault();
  await rejectsWith(early.openDay(6), 'locked');
});

test('a game door with a malformed app name is refused at build time', () => {
  for (const bad of ['Carol Quiz', '../x', '', 7, 'a'.repeat(41)]) {
    const src = path.join(tmp, 'bad-app-content');
    fs.rmSync(src, { recursive: true, force: true });
    fs.mkdirSync(path.join(src, 'day-06'), { recursive: true });
    fs.writeFileSync(path.join(src, 'day-06', 'meta.json'), JSON.stringify({ app: bad }));
    assert.throws(() => buildVault({ contentDir: src, outDir: path.join(tmp, 'bad-app-out'), key: KEY, secret: SECRET, warn: () => {} }), /"app" must match/);
  }
});

const haveFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;
test('isSilentVideo: real files from ffmpeg, with and without an audio track', { skip: !haveFfmpeg && 'ffmpeg is not installed' }, () => {
  const make = (name, extra) => {
    const file = path.join(tmp, name);
    const r = spawnSync('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=64x64:rate=10:duration=1', ...extra, '-pix_fmt', 'yuv420p', file]);
    assert.equal(r.status, 0, String(r.stderr));
    return fs.readFileSync(file);
  };
  const withSound = ['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', '-shortest', '-c:a', 'aac'];
  assert.equal(isSilentVideo([make('quiet.mp4', ['-movflags', '+faststart'])]), true);
  assert.equal(isSilentVideo([make('quiet-moov-last.mp4', [])]), true);
  assert.equal(isSilentVideo([make('loud.mp4', [...withSound, '-movflags', '+faststart'])]), false);
  assert.equal(isSilentVideo([make('loud-moov-last.mp4', withSound)]), false);
  assert.equal(isSilentVideo([make('loud.mov', withSound)]), false);
});
