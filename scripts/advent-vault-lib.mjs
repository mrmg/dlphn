// Shared helpers for the advent vault: crypto format, build and verify.
// The browser counterpart is advent/src/vault.js (keep both in sync; see advent/VAULT.md).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { releaseToken } = require('../functions/advent.js');
export { releaseToken };

// ---- DEV ONLY ---------------------------------------------------------------
// Fixed, public values for local development and the placeholder build. Anything
// encrypted with them is readable by anyone who reads this file. NEVER use them
// for real content or in production.
export const DEV_LINK_KEY = Buffer.alloc(32, 0x11).toString('base64url');
export const DEV_SERVER_SECRET = 'dev-only-advent-secret-not-for-production';
// -----------------------------------------------------------------------------

export const DAYS = 25;
/** Allowed values of a door's "app" (a game shown instead of media). Same rule in advent/src/vault.js. */
export const APP_ID = /^[a-z][a-z0-9-]{0,39}$/;
export const CHUNK_SIZE = 1024 * 1024;
export const MAGIC = Buffer.from('DLA1', 'latin1');
export const HEADER_BYTES = 4 + 4 + 8;
const TAG_BYTES = 16;

export const MEDIA_TYPES = {
  '.jpg': { type: 'image', mime: 'image/jpeg' },
  '.jpeg': { type: 'image', mime: 'image/jpeg' },
  '.png': { type: 'image', mime: 'image/png' },
  '.webp': { type: 'image', mime: 'image/webp' },
  '.gif': { type: 'image', mime: 'image/gif' },
  '.mp4': { type: 'video', mime: 'video/mp4' },
  '.webm': { type: 'video', mime: 'video/webm' },
  '.mov': { type: 'video', mime: 'video/quicktime' },
};

export const pad2 = (n) => String(n).padStart(2, '0');

export function newLinkKey() {
  return crypto.randomBytes(32).toString('base64url');
}

export function newServerSecret() {
  return crypto.randomBytes(48).toString('base64url');
}

export function decodeLinkKey(key) {
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]+$/.test(key)) throw new Error('link key must be base64url');
  const buf = Buffer.from(key, 'base64url');
  if (buf.length !== 32) throw new Error(`link key must decode to 32 bytes (got ${buf.length})`);
  return buf;
}

export function checkSecret(secret) {
  if (typeof secret !== 'string' || secret.length < 16) throw new Error('server secret must be at least 16 characters');
  return secret;
}

/** R_d as raw bytes. */
export function releaseTokenBytes(secret, day) {
  return Buffer.from(releaseToken(secret, day), 'base64url');
}

/** DK_d = HKDF-SHA256(ikm = K, salt = R_d, info = "dlphn-advent/day/" + d) -> 32 bytes. */
export function deriveDayKey(linkKeyBytes, tokenBytes, day) {
  return Buffer.from(crypto.hkdfSync('sha256', linkKeyBytes, tokenBytes, `dlphn-advent/day/${day}`, 32));
}

/** Index file id: lowercase hex of the first 16 bytes of HMAC-SHA256(R_d, "index"). */
export function indexId(tokenBytes) {
  return crypto.createHmac('sha256', tokenBytes).update('index').digest().subarray(0, 16).toString('hex');
}

export function encryptIndex(dayKey, day, json) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', dayKey, iv);
  cipher.setAAD(Buffer.from(`idx/${day}`));
  const ct = Buffer.concat([cipher.update(Buffer.from(JSON.stringify(json), 'utf8')), cipher.final()]);
  return Buffer.concat([iv, ct, cipher.getAuthTag()]);
}

export function decryptIndex(dayKey, day, data) {
  if (data.length < 12 + TAG_BYTES) throw new Error('index too short');
  const decipher = crypto.createDecipheriv('aes-256-gcm', dayKey, data.subarray(0, 12));
  decipher.setAAD(Buffer.from(`idx/${day}`));
  decipher.setAuthTag(data.subarray(data.length - TAG_BYTES));
  const pt = Buffer.concat([decipher.update(data.subarray(12, data.length - TAG_BYTES)), decipher.final()]);
  return JSON.parse(pt.toString('utf8'));
}

function chunkIv(prefix, counter) {
  const iv = Buffer.alloc(12);
  prefix.copy(iv, 0);
  iv.writeUInt32BE(counter, 8);
  return iv;
}

function chunkAad(fileName, counter, last) {
  return Buffer.from(`${fileName}/${counter}/${last ? '1' : '0'}`, 'utf8');
}

/** Encrypt `plain` into the DLA1 chunked container. `fileName` is e.g. "<32 hex>.bin". */
export function encryptMedia(dayKey, fileName, plain, chunkSize = CHUNK_SIZE) {
  const prefix = crypto.randomBytes(8);
  const header = Buffer.alloc(HEADER_BYTES);
  MAGIC.copy(header, 0);
  header.writeUInt32BE(chunkSize, 4);
  prefix.copy(header, 8);
  const count = Math.max(1, Math.ceil(plain.length / chunkSize));
  const parts = [header];
  for (let i = 0; i < count; i++) {
    const last = i === count - 1;
    const cipher = crypto.createCipheriv('aes-256-gcm', dayKey, chunkIv(prefix, i));
    cipher.setAAD(chunkAad(fileName, i, last));
    const slice = plain.subarray(i * chunkSize, Math.min(plain.length, (i + 1) * chunkSize));
    parts.push(cipher.update(slice), cipher.final(), cipher.getAuthTag());
  }
  return Buffer.concat(parts);
}

/** Decrypt a DLA1 container; throws on any tamper, truncation or reorder. */
export function decryptMedia(dayKey, fileName, data) {
  if (data.length < HEADER_BYTES + TAG_BYTES) throw new Error('media too short');
  if (!data.subarray(0, 4).equals(MAGIC)) throw new Error('bad magic');
  const chunkSize = data.readUInt32BE(4);
  if (chunkSize < 1 || chunkSize > 64 * 1024 * 1024) throw new Error('bad chunk size');
  const prefix = data.subarray(8, 16);
  const body = data.subarray(HEADER_BYTES);
  const stride = chunkSize + TAG_BYTES;
  const count = Math.ceil(body.length / stride);
  const out = [];
  for (let i = 0; i < count; i++) {
    const last = i === count - 1;
    const slice = body.subarray(i * stride, Math.min(body.length, (i + 1) * stride));
    if (slice.length < TAG_BYTES) throw new Error('truncated chunk');
    const decipher = crypto.createDecipheriv('aes-256-gcm', dayKey, chunkIv(prefix, i));
    decipher.setAAD(chunkAad(fileName, i, last));
    decipher.setAuthTag(slice.subarray(slice.length - TAG_BYTES));
    out.push(decipher.update(slice.subarray(0, slice.length - TAG_BYTES)), decipher.final());
  }
  return Buffer.concat(out);
}

function magickAvailable() {
  try {
    execFileSync('magick', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

/** Image dimensions via ImageMagick, or null if unavailable / unreadable. */
export function imageSize(file, haveMagick = magickAvailable()) {
  if (!haveMagick) return null;
  try {
    const out = execFileSync('magick', ['identify', '-format', '%w %h', `${file}[0]`], {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
    const [w, h] = out.split(/\s+/).map(Number);
    return w > 0 && h > 0 ? { width: w, height: h } : null;
  } catch {
    return null;
  }
}

function listVaultFiles(dir) {
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.(idx|bin)$/.test(f)) : [];
}

/**
 * Encrypt a content dir (day-01 .. day-25) into `outDir`.
 * Returns [{ day, title, items, bytes, indexFile }]. Wipes only *.idx / *.bin in outDir.
 */
export function buildVault({ contentDir, outDir, key, secret, log = () => {}, warn = log }) {
  const linkKey = decodeLinkKey(key);
  checkSecret(secret);
  if (!fs.existsSync(contentDir)) throw new Error(`content dir not found: ${contentDir}`);
  fs.mkdirSync(outDir, { recursive: true });
  for (const f of listVaultFiles(outDir)) fs.rmSync(path.join(outDir, f));

  const haveMagick = magickAvailable();
  const summary = [];
  for (let day = 1; day <= DAYS; day++) {
    const dayDir = path.join(contentDir, `day-${pad2(day)}`);
    if (!fs.existsSync(dayDir) || !fs.statSync(dayDir).isDirectory()) {
      warn(`day ${day}: ${dayDir} missing, skipped`);
      continue;
    }
    let meta = {};
    const metaPath = path.join(dayDir, 'meta.json');
    if (fs.existsSync(metaPath)) meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    const captions = meta.captions && typeof meta.captions === 'object' ? meta.captions : {};

    // A door can hold a small game instead of media: meta.json { "app": "carol-quiz" }.
    let app = null;
    if (meta.app !== undefined) {
      if (typeof meta.app !== 'string' || !APP_ID.test(meta.app)) throw new Error(`day ${day}: meta.json "app" must match ${APP_ID}`);
      app = meta.app;
    }
    const names = fs
      .readdirSync(dayDir)
      .filter((n) => MEDIA_TYPES[path.extname(n).toLowerCase()])
      .sort();
    if (!names.length && !app) {
      warn(`day ${day}: no media files in ${dayDir}, skipped`);
      continue;
    }

    const tokenBytes = releaseTokenBytes(secret, day);
    const dayKey = deriveDayKey(linkKey, tokenBytes, day);
    const items = [];
    let bytes = 0;
    for (const name of names) {
      const info = MEDIA_TYPES[path.extname(name).toLowerCase()];
      const src = path.join(dayDir, name);
      const plain = fs.readFileSync(src);
      const file = `${crypto.randomBytes(16).toString('hex')}.bin`;
      fs.writeFileSync(path.join(outDir, file), encryptMedia(dayKey, file, plain));
      const item = { type: info.type, file, mime: info.mime, bytes: plain.length };
      if (info.type === 'image') {
        const size = imageSize(src, haveMagick);
        if (size) Object.assign(item, size);
      }
      if (typeof captions[name] === 'string' && captions[name]) item.caption = captions[name];
      items.push(item);
      bytes += plain.length;
    }

    const index = { v: 1, day, title: typeof meta.title === 'string' && meta.title ? meta.title : `Day ${day}` };
    if (typeof meta.caption === 'string' && meta.caption) index.caption = meta.caption;
    if (app) index.app = app;
    index.items = items;
    const indexFile = `${indexId(tokenBytes)}.idx`;
    fs.writeFileSync(path.join(outDir, indexFile), encryptIndex(dayKey, day, index));
    summary.push({ day, title: index.title, items: items.length, bytes, indexFile, ...(app ? { app } : {}) });
    log(`day ${pad2(day)}  ${String(items.length).padStart(2)} item(s)  ${(bytes / 1024).toFixed(0).padStart(8)} KiB  ${index.title}${app ? `  [app: ${app}]` : ''}`);
  }
  return summary;
}

/** Decrypt everything in `outDir`; returns { ok, days, problems[], orphans[] }. */
export function verifyVault({ outDir, key, secret, log = () => {} }) {
  const linkKey = decodeLinkKey(key);
  checkSecret(secret);
  const problems = [];
  const referenced = new Set();
  const days = [];
  for (let day = 1; day <= DAYS; day++) {
    const tokenBytes = releaseTokenBytes(secret, day);
    const indexFile = `${indexId(tokenBytes)}.idx`;
    const indexPath = path.join(outDir, indexFile);
    if (!fs.existsSync(indexPath)) continue;
    referenced.add(indexFile);
    const dayKey = deriveDayKey(linkKey, tokenBytes, day);
    let index;
    try {
      index = decryptIndex(dayKey, day, fs.readFileSync(indexPath));
      if (index.v !== 1 || index.day !== day) throw new Error('index header mismatch');
    } catch (e) {
      problems.push(`day ${day}: index ${indexFile} failed to decrypt (${e.message})`);
      continue;
    }
    let n = 0;
    for (const item of index.items) {
      referenced.add(item.file);
      try {
        const plain = decryptMedia(dayKey, item.file, fs.readFileSync(path.join(outDir, item.file)));
        if (plain.length !== item.bytes) throw new Error(`size ${plain.length} != ${item.bytes}`);
        n++;
      } catch (e) {
        problems.push(`day ${day}: ${item.file} failed (${e.message})`);
      }
    }
    if (index.app !== undefined && (typeof index.app !== 'string' || !APP_ID.test(index.app))) {
      problems.push(`day ${day}: index has an invalid app`);
    }
    if (!index.items.length && !index.app) problems.push(`day ${day}: index has neither media nor an app`);
    days.push({ day, title: index.title, items: index.items.length, okItems: n, ...(index.app ? { app: index.app } : {}) });
    log(`day ${pad2(day)}  ${n}/${index.items.length} item(s) ok  ${index.title}${index.app ? `  [app: ${index.app}]` : ''}`);
  }
  const orphans = listVaultFiles(outDir).filter((f) => !referenced.has(f));
  return { ok: problems.length === 0 && days.length > 0, days, problems, orphans };
}

const GRADIENTS = [
  ['#b3202e', '#4d0b14'], // red
  ['#1f6b3a', '#0b2e1a'], // green
  ['#1d3a73', '#0a1530'], // navy
];

/** Write day-01..day-25 placeholder content (one festive JPG + meta.json each). */
export function makePlaceholders({ outDir, log = () => {} }) {
  if (!magickAvailable()) throw new Error('ImageMagick (magick) is required for placeholders');
  for (let day = 1; day <= DAYS; day++) {
    const dir = path.join(outDir, `day-${pad2(day)}`);
    fs.mkdirSync(dir, { recursive: true });
    const [top, bottom] = GRADIENTS[(day - 1) % GRADIENTS.length];
    execFileSync('magick', [
      '-size', '1600x1200', `gradient:${top}-${bottom}`,
      '-gravity', 'center', '-font', 'DejaVu-Sans-Bold', '-fill', '#f6ecd2',
      '-pointsize', '260', '-annotate', '+0-60', `Day ${day}`,
      '-pointsize', '46', '-gravity', 'south', '-annotate', '+0+90', 'Dolphin School Advent – placeholder',
      '-quality', '85', path.join(dir, '01.jpg'),
    ]);
    fs.writeFileSync(
      path.join(dir, 'meta.json'),
      JSON.stringify({ title: `Day ${day}`, caption: `Placeholder content for day ${day}` }, null, 2) + '\n'
    );
  }
  log(`wrote 25 placeholder days to ${outDir}`);
}
