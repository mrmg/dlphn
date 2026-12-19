import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { pickQuizPromo, quizPromoKey } from '../../src/quiz-promo.js';

// Every link in the site menus and on the Games page reaches its own page on dlphn.app (a Firebase
// rewrite, or a folder's index.html served as it is) and on the dev server, and never falls through
// to the catch-all, which shows the Games page instead. Mark, 12 Dec 2026, adding /emoji-quiz: "Check
// the routing to ensure it's correct as the other links."
const read = (rel) => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
const firebase = JSON.parse(read('firebase.json')).hosting;
const rewrites = firebase.rewrites.map((r) => r.source);
const catchAll = rewrites.indexOf('**');
const vite = read('vite.config.js');
const inputs = [...vite.match(/input:\s*\{([\s\S]*?)\}/)[1].matchAll(/:\s*'([^']+\.html)'/g)].map((m) => m[1]);
const cleanUrls = Object.fromEntries([...vite.match(/const CLEAN_URLS = \{([\s\S]*?)\};/)[1].matchAll(/'([^']+)':\s*'([^']+)'/g)].map((m) => [m[1], m[2]]));

const pathOf = (href) => href.split(/[?#]/)[0];
const menuLinks = () => [...read('src/site.js').match(/const PROJECTS = \{([\s\S]*?)\n\};/)[1].matchAll(/href: '([^']+)'/g)].map((m) => m[1]);
const gamesLinks = () => [...read('games.html').matchAll(/class="hub-game" href="([^"]+)"/g)].map((m) => m[1]);

function servedLive(path) {
  const i = rewrites.indexOf(path.replace(/\/$/, '') || '/');
  if (i >= 0) return i < catchAll;
  // A folder link ("/advent/") is served from the folder's index.html before any rewrite applies.
  return path.endsWith('/') && inputs.includes(`${path.slice(1)}index.html`);
}

function servedInDev(path) {
  const clean = path.replace(/\/$/, '');
  if (cleanUrls[clean]) return existsSync(new URL(`../../${cleanUrls[clean].slice(1)}`, import.meta.url));
  if (path.endsWith('/')) return existsSync(new URL(`../../${path.slice(1)}index.html`, import.meta.url));
  // Pages the dev middleware maps by hand (swimming, kids vs parents, half term fighter).
  return vite.includes(`requestPath === '${clean}'`);
}

test('every menu and Games-page link has its own route, live and in dev', () => {
  const links = [...new Set([...menuLinks(), ...gamesLinks()])];
  assert.ok(links.length >= 9, `found ${links.length} links`);
  for (const href of links) {
    const path = pathOf(href);
    assert.ok(servedLive(path), `${href}: no Firebase rewrite before the catch-all (it would show the Games page)`);
    assert.ok(servedInDev(path), `${href}: the dev server does not map it to a page`);
  }
});

test('the emoji quiz page is routed like Splat Range', () => {
  assert.ok(inputs.includes('emoji-quiz/index.html'), 'built by Vite');
  assert.equal(cleanUrls['/emoji-quiz'], '/emoji-quiz/index.html', 'dev clean URL');
  for (const source of ['/emoji-quiz', '/emoji-quiz/**']) {
    const r = firebase.rewrites.find((x) => x.source === source);
    assert.equal(r?.destination, '/emoji-quiz/index.html', source);
    assert.ok(rewrites.indexOf(source) < catchAll, `${source} comes before the catch-all`);
  }
  assert.ok(menuLinks().includes('/emoji-quiz?reception'), 'in the Reception menu');
  assert.ok(gamesLinks().includes('/emoji-quiz'), 'on the Games page');
  assert.match(read('emoji-quiz/index.html'), /<script type="module" src="\/emoji-quiz\/src\/main.js"><\/script>/);
});

test('the Fuzzy Films page is routed like the emoji quiz, and its posters stay out of git', () => {
  assert.ok(inputs.includes('fuzzy-films/index.html'), 'built by Vite');
  assert.equal(cleanUrls['/fuzzy-films'], '/fuzzy-films/index.html', 'dev clean URL');
  for (const source of ['/fuzzy-films', '/fuzzy-films/**']) {
    const r = firebase.rewrites.find((x) => x.source === source);
    assert.equal(r?.destination, '/fuzzy-films/index.html', source);
    assert.ok(rewrites.indexOf(source) < catchAll, `${source} comes before the catch-all`);
  }
  assert.ok(menuLinks().includes('/fuzzy-films?reception'), 'in the Reception menu');
  assert.ok(gamesLinks().includes('/fuzzy-films'), 'on the Games page');
  assert.match(read('fuzzy-films/index.html'), /<script type="module" src="\/fuzzy-films\/src\/main.js"><\/script>/);
  assert.match(read('fuzzy-films/index.html'), /<script type="module" src="\/src\/analytics.js"><\/script>/);
  const main = read('fuzzy-films/src/main.js');
  assert.match(main, /OPENS = Date\.UTC\(2026, 11, 20, 0, 0\)/, 'opens with door 20 at midnight');
  assert.match(main, /has\('reception'\)[\s\S]*back\.href = '\/\?reception'/);
  const ignore = read('.gitignore');
  for (const dir of ['public/fuzzy-films/p/', 'dist/fuzzy-films/p/']) assert.ok(ignore.split('\n').includes(dir), `${dir} is git-ignored`);
});

test('the Reception homepage strip: Reception only, Fuzzy Films from 20 Dec, the Movie Quiz before', () => {
  const home = read('index.html');
  const strip = home.match(/<aside class="quiz-promo" id="quizPromo"[\s\S]*?<\/aside>/);
  assert.ok(strip, 'game strip on the homepage');
  const links = [...strip[0].matchAll(/<a class="advent-promo-link quiz-promo-link" href="([^"]+)" data-game="([^"]+)"(?: data-from="([^"]+)")?/g)]
    .map(([, href, game, from]) => ({ href, dataset: { game, ...(from ? { from } : {}) } }));
  assert.deepEqual(links.map((l) => l.href), ['/fuzzy-films?reception', '/emoji-quiz?reception'], 'newest first');
  assert.match(strip[0], /Play Fuzzy Films/);
  assert.match(strip[0], /Play the Christmas Movie Quiz/);
  assert.equal(pickQuizPromo(links, Date.UTC(2026, 11, 19, 23, 59)).dataset.game, 'emoji-quiz', 'Saturday night: the Movie Quiz');
  assert.equal(pickQuizPromo(links, Date.UTC(2026, 11, 20, 0, 0)).dataset.game, 'fuzzy-films', 'from midnight: Fuzzy Films');
  assert.equal(pickQuizPromo(links, Date.UTC(2027, 0, 5)).dataset.game, 'fuzzy-films');
  assert.equal(quizPromoKey('emoji-quiz'), 'dlphn:quiz-promo-dismissed-2026', 'the Movie Quiz keeps its old key');
  assert.notEqual(quizPromoKey('fuzzy-films'), quizPromoKey('emoji-quiz'), 'closing one game does not close the next');
  const css = read('src/advent-promo.css');
  assert.match(css, /\.quiz-promo\{display:none\}/, 'hidden by default (Year 4)');
  assert.match(css, /\[data-year="reception"\] \.quiz-promo\{display:flex\}/, 'shown on Reception');
  assert.match(css, /\.quiz-promo-link\[hidden\]\{display:none\}/, 'a hidden game link stays hidden');
  assert.match(read('emoji-quiz/src/main.js'), /has\('reception'\)[\s\S]*back\.href = '\/\?reception'/);
});
