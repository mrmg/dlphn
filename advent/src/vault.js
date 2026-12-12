// Client side of the advent vault (WebCrypto only; no app imports).
// Format and protocol: advent/VAULT.md and scripts/advent-vault-lib.mjs.
//
//   DK_d  = HKDF-SHA256(ikm = K, salt = R_d, info = "dlphn-advent/day/" + d)
//   index = <base>/<hex(HMAC-SHA256(R_d, "index")[0..16])>.idx
//   R_d only exists in the server's /api/advent/state response, and only once
//   day d has been released by the server clock.

const SAVED_KEY = 'dlphn-advent-k';
const MAGIC = [0x44, 0x4c, 0x41, 0x31]; // "DLA1"
const HEADER_BYTES = 16;
const TAG_BYTES = 16;
const DAYS = 25;
const STALE_STATE_MS = 30000;

const enc = new TextEncoder();
const dec = new TextDecoder();

export class VaultError extends Error {
  /** @param {'no-key'|'locked'|'bad-key'|'network'|'corrupt'} code */
  constructor(code, message, cause) {
    super(message || code);
    this.name = 'VaultError';
    this.code = code;
    if (cause !== undefined) this.cause = cause;
  }
}

const B64URL = /^[A-Za-z0-9_-]+$/;

function b64urlToBytes(str) {
  if (typeof str !== 'string' || !B64URL.test(str)) throw new Error('not base64url');
  const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function toHex(bytes) {
  let s = '';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return s;
}

/** Where the key is remembered: localStorage (survives closing the tab), then this tab's session. */
function keyStores() {
  const stores = [];
  for (const name of ['localStorage', 'sessionStorage']) {
    try {
      if (globalThis[name]) stores.push(globalThis[name]);
    } catch {
      /* storage blocked */
    }
  }
  return stores;
}

function validKey(k) {
  return typeof k === 'string' && k.length > 0 && k.length <= 128 && B64URL.test(k);
}

/**
 * Link key from `#k=` then `?k=`. A key in the link is remembered on the device, so a family needs
 * the link only once; a different key in a later link replaces it.
 */
export function readLinkKey(location = window.location) {
  let key = null;
  try {
    const fromHash = new URLSearchParams(String(location.hash || '').replace(/^#/, '')).get('k');
    const fromQuery = new URLSearchParams(String(location.search || '')).get('k');
    key = validKey(fromHash) ? fromHash : validKey(fromQuery) ? fromQuery : null;
  } catch {
    key = null;
  }
  const stores = keyStores();
  if (key) {
    for (const store of stores) {
      try {
        store.setItem(SAVED_KEY, key);
      } catch {
        /* private mode etc. */
      }
    }
    return key;
  }
  for (const store of stores) {
    try {
      const saved = store.getItem(SAVED_KEY);
      if (validKey(saved)) return saved;
    } catch {
      /* try the next one */
    }
  }
  return null;
}

function aesGcmParams(iv, aad) {
  return { name: 'AES-GCM', iv, additionalData: aad, tagLength: 128 };
}

async function deriveDayKey(linkKeyBytes, tokenBytes, day) {
  const subtle = globalThis.crypto.subtle;
  const ikm = await subtle.importKey('raw', linkKeyBytes, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: tokenBytes, info: enc.encode(`dlphn-advent/day/${day}`) },
    ikm,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );
}

async function indexId(tokenBytes) {
  const subtle = globalThis.crypto.subtle;
  const hmacKey = await subtle.importKey('raw', tokenBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await subtle.sign('HMAC', hmacKey, enc.encode('index')));
  return toHex(mac.subarray(0, 16));
}

function chunkIv(prefix, counter) {
  const iv = new Uint8Array(12);
  iv.set(prefix, 0);
  new DataView(iv.buffer).setUint32(8, counter, false);
  return iv;
}

function looksLikeHtml(res) {
  const type = res.headers && typeof res.headers.get === 'function' ? res.headers.get('content-type') : '';
  return /text\/html/i.test(type || '');
}

/**
 * Decrypt a DLA1 container into an array of plaintext chunks.
 * `onChunk(plainBytes)` is called after every chunk.
 */
async function decryptMedia(dayKey, fileName, data, onChunk) {
  if (data.length < HEADER_BYTES + TAG_BYTES) throw new VaultError('corrupt', 'media file too short');
  for (let i = 0; i < 4; i++) if (data[i] !== MAGIC[i]) throw new VaultError('corrupt', 'media file has a bad header');
  const chunkSize = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint32(4, false);
  if (chunkSize < 1 || chunkSize > 64 * 1024 * 1024) throw new VaultError('corrupt', 'media file has a bad chunk size');
  const prefix = data.subarray(8, 16);
  const body = data.subarray(HEADER_BYTES);
  const stride = chunkSize + TAG_BYTES;
  const count = Math.ceil(body.length / stride);
  const parts = [];
  for (let i = 0; i < count; i++) {
    const last = i === count - 1;
    const slice = body.subarray(i * stride, Math.min(body.length, (i + 1) * stride));
    if (slice.length < TAG_BYTES) throw new VaultError('corrupt', 'media file is truncated');
    let plain;
    try {
      plain = new Uint8Array(
        await globalThis.crypto.subtle.decrypt(
          aesGcmParams(chunkIv(prefix, i), enc.encode(`${fileName}/${i}/${last ? '1' : '0'}`)),
          dayKey,
          slice
        )
      );
    } catch (err) {
      throw new VaultError('corrupt', 'media file failed authentication', err);
    }
    parts.push(plain);
    if (onChunk) onChunk(plain);
  }
  return parts;
}

/**
 * @param {object} opts
 * @param {string|null} opts.key  link key (base64url)
 */
export function createVault({
  key,
  stateUrl = '/api/advent/state',
  base = '/advent/vault/',
  fetchImpl = (...args) => fetch(...args),
} = {}) {
  const hasKey = typeof key === 'string' && key.length > 0;
  const baseUrl = base.endsWith('/') ? base : `${base}/`;
  let tokens = new Map(); // day -> Uint8Array R_d (kept private)
  let stateAt = 0;
  let lastState = null;
  let inflightRefresh = null;
  const cache = new Map(); // day -> { promise, opened }

  async function fetchBytes(url, what) {
    let res;
    try {
      res = await fetchImpl(url, { credentials: 'omit' });
    } catch (err) {
      throw new VaultError('network', `could not load ${what}`, err);
    }
    if (res.status === 404 || (res.ok && looksLikeHtml(res))) {
      throw new VaultError('corrupt', `${what} is missing`);
    }
    if (!res.ok) throw new VaultError('network', `${what} responded ${res.status}`);
    try {
      return new Uint8Array(await res.arrayBuffer());
    } catch (err) {
      throw new VaultError('network', `could not read ${what}`, err);
    }
  }

  async function doRefresh() {
    let res;
    try {
      res = await fetchImpl(stateUrl, { cache: 'no-store', credentials: 'omit' });
    } catch (err) {
      throw new VaultError('network', 'could not reach the calendar', err);
    }
    if (!res.ok) throw new VaultError('network', `calendar state responded ${res.status}`);
    let state;
    try {
      state = await res.json();
    } catch (err) {
      throw new VaultError('network', 'calendar state was not valid JSON', err);
    }
    if (!state || typeof state !== 'object' || !state.days || typeof state.days !== 'object') {
      throw new VaultError('network', 'calendar state has an unexpected shape');
    }
    const next = new Map();
    for (const [k, v] of Object.entries(state.days)) {
      const day = Number(k);
      if (!Number.isInteger(day) || day < 1 || day > DAYS) continue;
      try {
        next.set(day, b64urlToBytes(v));
      } catch {
        throw new VaultError('network', 'calendar state has a malformed token');
      }
    }
    tokens = next;
    stateAt = Date.now();
    lastState = { today: String(state.today ?? ''), mode: state.mode === 'beta' ? 'beta' : 'live' };
    return { ...lastState, released: [...next.keys()].sort((a, b) => a - b) };
  }

  function refresh() {
    if (!inflightRefresh) inflightRefresh = doRefresh().finally(() => (inflightRefresh = null));
    return inflightRefresh;
  }

  async function ensureReleased(day) {
    if (!lastState) await refresh();
    if (!tokens.has(day) && Date.now() - stateAt > STALE_STATE_MS) await refresh();
    if (!tokens.has(day)) throw new VaultError('locked', `day ${day} is not open yet`);
    return tokens.get(day);
  }

  async function load(day, onProgress) {
    let linkKeyBytes;
    try {
      linkKeyBytes = b64urlToBytes(key);
      if (linkKeyBytes.length !== 32) throw new Error('wrong length');
    } catch (err) {
      throw new VaultError('bad-key', 'the calendar link key is malformed', err);
    }
    const token = await ensureReleased(day);
    const dayKey = await deriveDayKey(linkKeyBytes, token, day);

    const idxBytes = await fetchBytes(`${baseUrl}${await indexId(token)}.idx`, `day ${day}`);
    let index;
    try {
      if (idxBytes.length < 12 + TAG_BYTES) throw new Error('index too short');
      const pt = await globalThis.crypto.subtle.decrypt(
        aesGcmParams(idxBytes.subarray(0, 12), enc.encode(`idx/${day}`)),
        dayKey,
        idxBytes.subarray(12)
      );
      index = JSON.parse(dec.decode(pt));
    } catch (err) {
      throw new VaultError('bad-key', 'this link key does not open the calendar', err);
    }
    if (!index || index.v !== 1 || index.day !== day || !Array.isArray(index.items)) {
      throw new VaultError('corrupt', `day ${day} has an unreadable index`);
    }
    // A door may hold a small game instead of media (scripts/advent-vault-lib.mjs, APP_ID).
    const app = index.app === undefined ? null : index.app;
    if (app !== null && (typeof app !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(app))) {
      throw new VaultError('corrupt', `day ${day} names an invalid app`);
    }
    if (!index.items.length && !app) throw new VaultError('corrupt', `day ${day} is empty`);

    const total = index.items.reduce((n, it) => n + (Number(it.bytes) || 0), 0);
    let done = 0;
    const urls = [];
    const items = [];
    try {
      for (const it of index.items) {
        if (!it || typeof it.file !== 'string' || !/^[0-9a-f]{32}\.bin$/.test(it.file)) {
          throw new VaultError('corrupt', 'index lists an invalid file');
        }
        if (typeof it.mime !== 'string' || !/^(image|video)\/[A-Za-z0-9.+-]+$/.test(it.mime)) {
          throw new VaultError('corrupt', 'index lists an invalid media type');
        }
        const data = await fetchBytes(`${baseUrl}${it.file}`, 'a picture');
        const parts = await decryptMedia(dayKey, it.file, data, (plain) => {
          done += plain.length;
          if (onProgress) onProgress({ done, total, loaded: done });
        });
        const size = parts.reduce((n, p) => n + p.length, 0);
        if (Number.isFinite(it.bytes) && size !== it.bytes) throw new VaultError('corrupt', 'media size mismatch');
        const url = URL.createObjectURL(new Blob(parts, { type: it.mime }));
        urls.push(url);
        items.push({
          type: it.type === 'video' ? 'video' : 'image',
          mime: it.mime,
          caption: typeof it.caption === 'string' ? it.caption : '',
          width: Number.isFinite(it.width) ? it.width : null,
          height: Number.isFinite(it.height) ? it.height : null,
          // A video with no sound track: the viewer leaves the music playing under it.
          silent: it.type === 'video' && isSilentVideo(parts),
          url,
        });
      }
    } catch (err) {
      for (const u of urls) URL.revokeObjectURL(u);
      throw err;
    }

    const opened = {
      day,
      title: typeof index.title === 'string' ? index.title : `Day ${day}`,
      caption: typeof index.caption === 'string' ? index.caption : '',
      app,
      items,
      dispose() {
        for (const u of urls.splice(0)) URL.revokeObjectURL(u);
        if (cache.get(day)?.opened === opened) cache.delete(day);
      },
    };
    return opened;
  }

  async function openDay(day, { onProgress } = {}) {
    day = Number(day);
    if (!Number.isInteger(day) || day < 1 || day > DAYS) throw new VaultError('locked', `no such day: ${day}`);
    if (!hasKey) throw new VaultError('no-key', 'this calendar link has no key');
    const hit = cache.get(day);
    if (hit) return hit.promise;
    const entry = { promise: load(day, onProgress), opened: null };
    cache.set(day, entry);
    try {
      entry.opened = await entry.promise;
      return entry.opened;
    } catch (err) {
      if (cache.get(day) === entry) cache.delete(day);
      throw err;
    }
  }

  return {
    hasKey,
    refresh,
    isReleased: (day) => tokens.has(Number(day)),
    openDay,
    /** Revoke every cached day's object URLs. */
    dispose() {
      for (const e of [...cache.values()]) e.opened?.dispose();
      cache.clear();
    },
  };
}

/**
 * True only when a decrypted video is an MP4 or MOV with a picture track and no sound track, so
 * the calendar music can carry on under it. Anything it cannot read counts as possibly having sound.
 *
 * Every track in such a file has a handler box: the letters "hdlr", eight more bytes, then "vide"
 * for pictures or "soun" for sound. The file arrives as chunks, so the end of each chunk is carried
 * into the next to catch a handler that straddles two of them.
 *
 * @param {Uint8Array[]} parts the file's bytes, in order
 */
export function isSilentVideo(parts) {
  const REACH = 16; // "hdlr" (4) + version, flags and a reserved word (8) + the handler type (4)
  const is = (b, i, word) => b[i] === word.charCodeAt(0) && b[i + 1] === word.charCodeAt(1) && b[i + 2] === word.charCodeAt(2) && b[i + 3] === word.charCodeAt(3);
  const join = (a, b) => { const out = new Uint8Array(a.length + b.length); out.set(a); out.set(b, a.length); return out; };

  let head = new Uint8Array(0); // the first 8 bytes: an MP4 or MOV starts with an "ftyp" box
  let carry = new Uint8Array(0);
  let picture = false;
  for (const part of parts) {
    if (!part || !part.length) continue;
    if (head.length < 8) head = join(head, part.subarray(0, 8 - head.length));
    const bytes = carry.length ? join(carry, part) : part;
    // indexOf is a native search for the letter "h", so a large video costs milliseconds, not seconds.
    const last = bytes.length - REACH;
    for (let i = bytes.indexOf(0x68); i !== -1 && i <= last; i = bytes.indexOf(0x68, i + 1)) {
      if (!is(bytes, i, 'hdlr')) continue;
      if (is(bytes, i + 12, 'soun')) return false;
      if (is(bytes, i + 12, 'vide')) picture = true;
    }
    carry = bytes.subarray(Math.max(0, bytes.length - (REACH - 1)));
  }
  return picture && head.length === 8 && is(head, 4, 'ftyp');
}
