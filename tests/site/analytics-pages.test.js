import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MEASUREMENT_ID, PREF_KEY, NOTICE_KEY } from '../../src/analytics.js';

// Visit counting is required on every dlphn page (Mark, 3 Dec 2026). Each page built by Vite loads the
// shared module once from its head; pages that only redirect are left out so a visit is not counted twice.
const read = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
const TAG = '<script type="module" src="/src/analytics.js"></script>';
const NOT_COUNTED = new Map([
  ['horrid.html', 'redirects to /horrid/horrid.html'],
  ['horrid-gallery.html', 'redirects to /horrid/gallery.html'],
  ['horrid/gallery/index.html', 'redirects to /horrid/gallery.html']
]);

function viteInputs() {
  const config = read('vite.config.js');
  const block = config.match(/input:\s*\{([\s\S]*?)\}/);
  assert.ok(block, 'vite.config.js: build.rollupOptions.input not found');
  return [...block[1].matchAll(/:\s*'([^']+\.html)'/g)].map((m) => m[1]);
}

test('every page Vite builds loads the analytics module exactly once', () => {
  const pages = viteInputs();
  assert.ok(pages.length >= 10, `expected the site's pages, found ${pages.length}`);
  for (const page of pages) {
    if (NOT_COUNTED.has(page)) continue;
    const html = read(page);
    // One script tag; an inline `import { track } from '/src/analytics.js'` is the same module instance.
    const count = html.split(TAG).length - 1;
    assert.equal(count, 1, `${page}: has ${count} analytics script tags, expected one`);
    assert.ok(html.indexOf(TAG) < html.indexOf('</head>'), `${page}: the analytics tag belongs in the head`);
  }
});

test('redirect pages do not count a visit of their own', () => {
  for (const page of ['horrid.html', 'horrid-gallery.html', 'horrid/gallery/index.html']) {
    assert.doesNotMatch(read(page), /analytics/, page);
  }
});

test('no page still loads the Firebase Analytics SDK (it would count every visit twice)', () => {
  const sources = [
    'card/index.html', 'card/main.js',
    'horrid/src/character.js', 'horrid/src/characterGallery.js',
    'monster/src/monster.js', 'monster/src/gallery.js'
  ];
  for (const file of sources) {
    const text = read(file);
    assert.doesNotMatch(text, /firebase\/analytics|firebase-analytics\.js|getAnalytics|logEvent\(/, file);
  }
});

test('the weekly data block on the homepage stays a classic script', () => {
  const html = read('index.html');
  const first = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(first && /const WEEK_DATA =/.test(first[1]), 'index.html: the first <script> must be the classic WEEK_DATA block');
});

test('/xmas-invite never loads analytics', () => {
  for (const file of ['public/c.html', 'public/c.js']) {
    assert.doesNotMatch(read(file), /analytics|googletagmanager|gtag/, file);
  }
});

test('the static swimming page counts visits with the same ID and the same opt-out keys', () => {
  const html = read('public/is-it-swimming-today/index.html');
  assert.match(html, new RegExp(`'${MEASUREMENT_ID}'`));
  assert.match(html, new RegExp(`PREF = '${PREF_KEY}'`));
  assert.match(html, new RegExp(`NOTICE = '${NOTICE_KEY}'`));
  assert.match(html, /allow_ad_personalization_signals: false/);
  assert.match(html, /location\.origin \+ location\.pathname/, 'must not send the query or fragment');
});
