import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_ID, ROUND, MIX, CHRISTMAS_MIN, STEPS, STEP_MS, POINTS, LAST_STEP,
  maxScore, pointsAt, stepAt, grid, filmsWithPictures, makeRound, searchIndex, suggest, exactMatch,
  normalize, verdict,
} from '../../advent/src/apps/fuzzy-quiz-core.js';
import { FILMS, searchFilms } from '../../advent/src/apps/fuzzy-films.js';
import { hasApp } from '../../advent/src/apps/index.js';

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Every film with a picture, as the vault would hand them over.
const items = (films = FILMS) => films.map((f, i) => ({ type: 'image', caption: f.id, url: `blob:${i}` }));
const ALL = filmsWithPictures(items());
const INDEX = searchIndex();

test('the game is a known app, with more films than a round', () => {
  assert.equal(hasApp(APP_ID), true);
  assert.ok(FILMS.length >= ROUND * 2, 'enough films that rounds differ');
  assert.equal(new Set(FILMS.map((f) => f.id)).size, FILMS.length, 'ids are unique');
  assert.equal(Object.values(MIX).reduce((a, b) => a + b, 0), ROUND, 'the mix fills a round');
  for (const f of FILMS) assert.ok([1, 2, 3].includes(f.difficulty), `${f.id} difficulty`);
  assert.ok(FILMS.filter((f) => f.christmas).length >= CHRISTMAS_MIN * 2, 'enough Christmas films for Play again');
});

test('pictures: a caption names the film; unknown, repeated, video or url-less items are skipped', () => {
  const got = filmsWithPictures([
    { type: 'image', caption: 'elf', url: 'blob:a' },
    { type: 'image', caption: ' frozen ', url: 'blob:b' },
    { type: 'image', caption: 'elf', url: 'blob:c' },
    { type: 'image', caption: 'not-a-film', url: 'blob:d' },
    { type: 'video', caption: 'shrek', url: 'blob:e' },
    { type: 'image', caption: 'moana' },
    { type: 'image', url: 'blob:f' },
  ]);
  assert.deepEqual(got.map((f) => [f.id, f.url]), [['elf', 'blob:a'], ['frozen', 'blob:b']]);
  assert.deepEqual(filmsWithPictures(undefined), []);
});

test('a round: ten different films, the set mix, at least three Christmas films, easiest first', () => {
  for (let s = 1; s <= 200; s++) {
    const round = makeRound(ALL, seeded(s));
    assert.equal(round.length, ROUND);
    assert.equal(new Set(round.map((q) => q.film.id)).size, ROUND, 'no film twice');
    for (const [level, n] of Object.entries(MIX)) {
      assert.equal(round.filter((q) => q.film.difficulty === Number(level)).length, n, `seed ${s}: level ${level}`);
    }
    assert.ok(round.filter((q) => q.film.christmas).length >= CHRISTMAS_MIN, `seed ${s}: Christmas films`);
    const d = round.map((q) => q.film.difficulty);
    assert.deepEqual(d, [...d].sort((a, b) => a - b), 'easiest first');
  }
});

test('rounds differ, and Play again avoids the last round while it can', () => {
  const a = makeRound(ALL, seeded(1));
  const b = makeRound(ALL, seeded(2));
  assert.notDeepEqual(a.map((q) => q.film.id), b.map((q) => q.film.id));
  const again = makeRound(ALL, seeded(3), ROUND, { avoid: new Set(a.map((q) => q.film.id)) });
  const repeats = again.filter((q) => a.some((p) => p.film.id === q.film.id)).length;
  assert.ok(repeats <= 2, `at most a couple repeat (got ${repeats})`);
});

test('fewer pictures than planned still make the fullest round possible', () => {
  const few = ALL.filter((f) => f.difficulty !== 3).slice(0, 12);
  const round = makeRound(few, seeded(7));
  assert.equal(round.length, ROUND, 'topped up from the other levels');
  assert.equal(new Set(round.map((q) => q.film.id)).size, ROUND);
  assert.equal(makeRound(ALL.slice(0, 4), seeded(7)).length, 4, 'a short list gives a short round');
  assert.equal(makeRound([], seeded(7)).length, 0);
});

test('the picture: fuzzy steps that sharpen, then the poster itself', () => {
  assert.equal(STEPS.at(-1), null, 'ends clear');
  for (let i = 1; i < LAST_STEP; i++) assert.ok(STEPS[i] > STEPS[i - 1], 'each step sharper');
  assert.deepEqual(grid(0, 400, 500), { across: 5, down: 6 });
  assert.deepEqual(grid(1, 200, 250), { across: 8, down: 10 });
  assert.equal(grid(LAST_STEP), null);
  assert.equal(grid(99), null, 'past the end is clear');
  assert.deepEqual(grid(-1, 4, 5), grid(0, 4, 5));
  assert.equal(stepAt(0), 0);
  assert.equal(stepAt(STEP_MS - 1), 0);
  assert.equal(stepAt(STEP_MS), 1);
  assert.equal(stepAt(STEP_MS * 100), LAST_STEP, 'stays clear');
});

test('scoring: 5 points at the fuzziest, down to 1 once clear', () => {
  assert.deepEqual(STEPS.map((_, i) => pointsAt(i)), POINTS);
  assert.equal(pointsAt(0), 5);
  assert.equal(pointsAt(LAST_STEP), 1);
  assert.equal(pointsAt(99), 1);
  for (let i = 1; i < POINTS.length; i++) assert.ok(POINTS[i] <= POINTS[i - 1]);
  assert.equal(maxScore(), 50);
  assert.equal(maxScore(4), 20);
});

test('the answer list: every name different, every quiz film found by its name and other names', () => {
  const all = searchFilms();
  assert.equal(new Set(all.map((f) => f.id)).size, all.length, 'ids are unique');
  const names = all.flatMap((f) => [f.title, ...(f.aka || [])].map((n) => normalize(n).replace(/^(the|a|an) /, '')));
  assert.equal(new Set(names).size, names.length, 'no two names look the same once typed');
  assert.ok(all.length - FILMS.length >= 80, 'plenty of films that are never answers');
  for (const f of FILMS) {
    for (const name of [f.title, ...(f.aka || [])]) {
      assert.equal(exactMatch(INDEX, name)?.id, f.id, `"${name}" typed in full picks ${f.id}`);
    }
  }
});

test('the answer list has no other part of a series that a quiz film is in', () => {
  const titles = searchFilms().filter((f) => !FILMS.includes(f)).map((f) => normalize(f.title));
  for (const bad of ['home alone 2', 'snowman and the snowdog', 'shrek the halls', 'kung fu panda holiday',
    'toy story that time forgot', 'puss in boots', 'wizard of oz', 'frozen ii', 'finding dory']) {
    assert.ok(!titles.some((t) => t.includes(bad)), `${bad} is not offered`);
  }
});

test('suggestions offer other films beside the answer', () => {
  const ids = (q) => suggest(INDEX, q).map((s) => s.id);
  assert.ok(ids('frozen').includes('frozen'));
  assert.ok(ids('the').length === 0, 'small words alone find nothing');
  for (const q of ['king', 'dragon', 'christmas', 'snow', 'monster']) {
    assert.ok(ids(q).length >= 2, `"${q}" offers more than one film`);
  }
  assert.equal(suggest(INDEX, 'vaiana')[0]?.id, 'moana');
  assert.equal(suggest(INDEX, 'minions')[0]?.id, 'despicable-me');
  assert.equal(suggest(INDEX, 'harry potter')[0]?.id, 'harry-potter');
});

test('verdict lines go by films spotted, not points', () => {
  assert.match(verdict(10, 10), /Perfect/);
  assert.match(verdict(7, 10), /Brilliant/, '7 of 10 is brilliant, however few points it scored');
  assert.match(verdict(4, 10), /Well done/);
  assert.match(verdict(3, 10), /Good try/);
  assert.match(verdict(0, 0), /Good try/);
  for (const s of [0, 4, 7, 10]) assert.doesNotMatch(verdict(s, 10), /[–—]/, 'no dashes in site copy');
});

test('the 33 films with a usable poster on 19 Dec make full, varied rounds', () => {
  const POSTERS = ['elf', 'home-alone', 'polar-express', 'arthur-christmas', 'klaus', 'grinch', 'snowman',
    'muppet-christmas-carol', 'nightmare', 'stick-man', 'santa-clause', 'frozen', 'toy-story', 'moana', 'encanto',
    'despicable-me', 'wonka', 'lion-king', 'mario', 'inside-out', 'zootropolis', 'finding-nemo', 'kung-fu-panda',
    'wild-robot', 'kpop-demon-hunters', 'how-to-train-your-dragon', 'lilo-stitch', 'sing', 'up', 'coco',
    'monsters-inc', 'cars', 'spider-verse'];
  const films = filmsWithPictures(POSTERS.map((id, i) => ({ type: 'image', caption: id, url: `blob:${i}` })));
  assert.equal(films.length, POSTERS.length, 'every poster names a film');
  for (const [level, n] of Object.entries(MIX)) {
    assert.ok(films.filter((f) => f.difficulty === Number(level)).length >= n * 2, `enough level ${level} posters for Play again`);
  }
  for (let s = 1; s <= 100; s++) {
    const a = makeRound(films, seeded(s));
    assert.equal(a.length, ROUND);
    assert.ok(a.filter((q) => q.film.christmas).length >= CHRISTMAS_MIN);
    const b = makeRound(films, seeded(s + 1000), ROUND, { avoid: new Set(a.map((q) => q.film.id)) });
    assert.equal(b.filter((q) => a.some((p) => p.film.id === q.film.id)).length, 0, 'Play again shows ten new posters');
  }
});
