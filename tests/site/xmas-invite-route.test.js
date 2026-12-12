// The Year 4 Christmas invite lives at https://dlphn.app/xmas-invite and its links are already with
// parents. Hosting replaces its whole config and file list on every deploy, so a deploy without
// these routes or files sends every invite link to the games page (the "**" catch-all). That
// happened on 28 Nov 2026. Keep this passing until the invite is retired (replies close 26 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url));
const sha = (rel) => createHash('sha256').update(read(rel)).digest('hex');
const hosting = JSON.parse(read('firebase.json')).hosting;
const INVITE_FILES = ['c.html', 'c.js', 'c.css'];

test('invite routes are present and sit before the catch-all rewrite', () => {
  const sources = hosting.rewrites.map((r) => r.source);
  const catchAll = sources.indexOf('**');
  assert.notEqual(catchAll, -1, 'catch-all rewrite still exists');

  const page = hosting.rewrites.find((r) => r.source === '/xmas-invite');
  assert.deepEqual(page, { source: '/xmas-invite', destination: '/c.html' });
  assert.ok(sources.indexOf('/xmas-invite') < catchAll, '/xmas-invite is matched before "**"');

  const api = hosting.rewrites.find((r) => r.source === '/api/consent/**');
  assert.deepEqual(api, {
    source: '/api/consent/**',
    function: { functionId: 'adventConsent', region: 'europe-west2' }
  });
  assert.ok(sources.indexOf('/api/consent/**') < catchAll, '/api/consent/** is matched before "**"');
});

test('invite page is never cached and keeps its security headers', () => {
  const rule = hosting.headers.find((h) => h.source === '{/xmas-invite,/c.html,/c.js,/c.css}');
  assert.ok(rule, 'header rule for the invite page exists');
  const headers = Object.fromEntries(rule.headers.map((h) => [h.key, h.value]));
  assert.equal(headers['Cache-Control'], 'no-store, private');
  assert.equal(headers['Referrer-Policy'], 'no-referrer');
  assert.match(headers['X-Robots-Tag'], /noindex/);
  assert.match(headers['Content-Security-Policy'], /default-src 'self'/);
});

test('invite page files are in public/ (so every build carries them) and in dist/ unchanged', () => {
  for (const name of INVITE_FILES) {
    assert.ok(read(`public/${name}`).length > 0, `public/${name} exists`);
    assert.equal(sha(`dist/${name}`), sha(`public/${name}`), `dist/${name} matches public/${name}`);
  }
  const html = read('public/c.html').toString('utf8');
  assert.match(html, /c\.js/, 'page loads its script');
  assert.match(html, /c\.css/, 'page loads its stylesheet');
});
