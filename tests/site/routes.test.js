import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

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

test('the Reception homepage strip links to the quiz, Reception only, and the quiz links back', () => {
  const home = read('index.html');
  const strip = home.match(/<aside class="quiz-promo" id="quizPromo"[\s\S]*?<\/aside>/);
  assert.ok(strip, 'quiz strip on the homepage');
  assert.match(strip[0], /href="\/emoji-quiz\?reception"/);
  assert.match(strip[0], /Play the Christmas Movie Quiz/);
  const css = read('src/advent-promo.css');
  assert.match(css, /\.quiz-promo\{display:none\}/, 'hidden by default (Year 4)');
  assert.match(css, /\[data-year="reception"\] \.quiz-promo\{display:flex\}/, 'shown on Reception');
  assert.match(read('emoji-quiz/src/main.js'), /has\('reception'\)[\s\S]*back\.href = '\/\?reception'/);
});
