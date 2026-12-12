import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_ID, ROUND, MIX, POINTS, quizFilms, makeRound, maxScore, pointsFor, verdict,
  normalize, searchIndex, suggest, exactMatch, hintWords,
} from '../../advent/src/apps/emoji-quiz-core.js';
import { FILMS, OTHER_FILMS } from '../../advent/src/apps/emoji-films.js';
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

// Emoji added in Emoji 14 (2021) or later, which older phones draw as an empty box. In the
// U+1FA70..U+1FAFF block only these ranges are Emoji 13 or earlier.
const OLD_IN_1FA70 = [[0x1fa70, 0x1fa74], [0x1fa78, 0x1fa7a], [0x1fa80, 0x1fa86], [0x1fa90, 0x1faa8], [0x1fab0, 0x1fab6], [0x1fac0, 0x1fac2], [0x1fad0, 0x1fad6]];
const NEW_ELSEWHERE = [[0x1f6dd, 0x1f6df], [0x1f7f0, 0x1f7f0], [0x1f979, 0x1f979], [0x1f9cc, 0x1f9cc]];
function newEmoji(text) {
  return [...text].filter((ch) => {
    const cp = ch.codePointAt(0);
    if (cp >= 0x1fa70 && cp <= 0x1faff) return !OLD_IN_1FA70.some(([a, b]) => cp >= a && cp <= b);
    return NEW_ELSEWHERE.some(([a, b]) => cp >= a && cp <= b);
  });
}

const INDEX = searchIndex();
const ids = (query) => suggest(INDEX, query).map((s) => s.id);

test('the quiz is a known app, with a list of films longer than a round', () => {
  assert.equal(hasApp(APP_ID), true);
  assert.equal(hasApp('carol-quiz'), true);
  const films = quizFilms();
  assert.equal(films.length, FILMS.length);
  assert.ok(films.length > ROUND, 'more films than a round, so rounds differ');
  assert.equal(new Set(films.map((f) => f.emoji)).size, films.length, 'clues are unique');
  assert.equal(Object.values(MIX).reduce((a, b) => a + b, 0), ROUND, 'the mix fills a round');
  for (const [level, n] of Object.entries(MIX)) assert.ok(films.filter((f) => f.difficulty === Number(level)).length >= n * 2, `enough level ${level} films for Play again`);
  for (const f of films) {
    assert.ok([1, 2, 3].includes(f.difficulty), `${f.id} difficulty`);
    assert.ok(f.emoji && !/[\p{L}\p{N}]/u.test(f.emoji.replace(/[0-9]️⃣/gu, '')), `${f.id}: the clue is emoji only`);
    assert.deepEqual(newEmoji(f.emoji), [], `${f.id}: no emoji newer than Emoji 13`);
    assert.match(f.why || '', /[.!]$/, `${f.id}: explains the clue`);
    assert.doesNotMatch(f.why, /[–—]/, `${f.id}: no dashes in site copy`);
  }
});

test('the search list: quiz films plus films that are never answers, every name different', () => {
  assert.ok(OTHER_FILMS.length >= 30, 'enough other films that the list gives nothing away');
  const all = [...FILMS, ...OTHER_FILMS];
  assert.equal(new Set(all.map((f) => f.id)).size, all.length, 'ids are unique');
  const names = all.flatMap((f) => [f.title, ...(f.aka || [])].map((n) => normalize(n).replace(/^(the|a|an) /, '')));
  assert.equal(new Set(names).size, names.length, 'no two films (or other names) look the same once typed');
  for (const f of all) {
    assert.match(f.id, /^[a-z0-9-]+$/, `${f.id} id`);
    assert.ok(f.title && !f.title.includes('_'), `${f.id} title`);
    assert.doesNotMatch(f.title, /[–—]/, `${f.id}: no dashes in site copy`);
  }
  for (const f of OTHER_FILMS) assert.equal(f.emoji, undefined, `${f.id} is only a name in the list`);
});

test('a round: ten different films in the set mix, easiest first', () => {
  const films = quizFilms();
  for (let seed = 1; seed <= 50; seed++) {
    const round = makeRound(films, seeded(seed));
    assert.equal(round.length, ROUND);
    assert.equal(new Set(round.map((q) => q.film.id)).size, ROUND);
    for (const [level, n] of Object.entries(MIX)) assert.equal(round.filter((q) => q.film.difficulty === Number(level)).length, n, `level ${level}`);
    for (let i = 1; i < round.length; i++) assert.ok(round[i - 1].film.difficulty <= round[i].film.difficulty);
  }
});

test('rounds differ from player to player, and Play again avoids the last round while it can', () => {
  const films = quizFilms();
  const sets = new Set();
  for (let seed = 1; seed <= 20; seed++) sets.add(makeRound(films, seeded(seed)).map((q) => q.film.id).sort().join());
  assert.ok(sets.size >= 18, `${sets.size} different sets in 20 rounds`);
  for (let seed = 1; seed <= 30; seed++) {
    const first = makeRound(films, seeded(seed));
    const avoid = new Set(first.map((q) => q.film.id));
    const second = makeRound(films, seeded(seed + 1000), ROUND, { avoid });
    for (const [level, n] of Object.entries(MIX)) {
      const pool = films.filter((f) => f.difficulty === Number(level));
      const fresh = pool.filter((f) => !avoid.has(f.id)).length;
      const repeats = second.filter((q) => q.film.difficulty === Number(level) && avoid.has(q.film.id)).length;
      assert.equal(repeats, Math.max(0, n - fresh), `level ${level}: repeats only when there are too few fresh films`);
    }
  }
});

test('a cut-down list still makes full rounds, topping up a short level from the others', () => {
  const films = quizFilms().filter((f) => f.difficulty !== 3).slice(0, 12);
  for (let seed = 1; seed <= 20; seed++) {
    const round = makeRound(films, seeded(seed));
    assert.equal(round.length, ROUND);
    assert.equal(new Set(round.map((q) => q.film.id)).size, ROUND);
  }
  assert.equal(makeRound(quizFilms().slice(0, 5), seeded(3)).length, 5);
});

test('every quiz film can be found by typing its name, and the name typed in full counts as picking it', () => {
  for (const f of FILMS) {
    assert.equal(ids(f.title)[0], f.id, `${f.title} comes first for its own name`);
    assert.equal(exactMatch(INDEX, f.title)?.id, f.id, `${f.title} typed in full`);
    assert.equal(exactMatch(INDEX, f.title.toUpperCase())?.id, f.id, 'any case');
    for (const aka of f.aka || []) assert.ok(ids(aka).includes(f.id), `${f.id} by ${aka}`);
  }
  for (const f of OTHER_FILMS) assert.equal(ids(f.title)[0], f.id, `${f.title} comes first for its own name`);
});

test('suggestions: any word of the title, small spelling slips, words run together', () => {
  const finds = (query, id) => assert.ok(ids(query).includes(id), `"${query}" finds ${id}: ${ids(query)}`);
  finds('grinch', 'grinch');
  finds('how the grinch', 'grinch');
  finds('narnia', 'lion-witch-wardrobe');
  finds('wardrobe', 'lion-witch-wardrobe');
  finds('wallace & gromit', 'vengeance-most-fowl');
  finds('wallace and gromit', 'vengeance-most-fowl');
  finds('shaun the sheep', 'shaun-flight-before-christmas');
  finds('rudolf', 'rudolph');
  finds('grufalo', 'gruffalo');
  finds('nutcraker', 'nutcracker');
  finds('nut cracker', 'nutcracker');
  finds('stickman', 'stick-man');
  finds('snow dog', 'snowman-and-snowdog');
  finds('santa claus', 'santa-clause');
  finds('home alone 2', 'home-alone-2');
  finds('miracle on 34', 'miracle-34th-street');
  finds('were going on a bear hunt', 'bear-hunt');
  finds('muppets christmas', 'muppet-christmas-carol');
  finds('the tiger who', 'tiger-who-came-to-tea');
  finds('nightmare', 'nightmare-before-christmas');
  finds('Nativity', 'nativity');
  // Still typing "the": the films already found stay in the list.
  assert.ok(ids('snowman and th').includes('snowman-and-snowdog'));
  // Short words must be spelt right, so the list stays sensible.
  assert.deepEqual(ids('star'), ['the-star']);
  assert.ok(!ids('grin').includes('bear-hunt'));
  // A film's own title before its other names.
  assert.deepEqual(ids('ho').slice(0, 4), ['holiday-inn', 'home', 'home-alone', 'home-alone-2']);
});

test('suggestions never point at the answer: other films come up alongside, in the same order rules', () => {
  const snow = ids('snow');
  for (const id of ['snowman', 'snowman-and-snowdog', 'frosty', 'snow-white']) assert.ok(snow.includes(id), `snow: ${snow}`);
  assert.deepEqual(snow.slice(0, 3), ['snow-dogs', 'snow-white', 'snowman'], 'names that start with it first, then A to Z');
  // Words a player takes from a clue (🔴 red, 🦌 reindeer, 🐻 bear ...) bring up other films too, so
  // typing one when unsure does not hand over the answer (Mark, 12 Dec: "red" offered only Rudolph).
  const clueWords = ['red', 'reindeer', 'polar', 'bear', 'home', 'muppet', 'carol', 'stick', 'man', 'santa', 'snow',
    'arthur', 'paws', 'night', 'before', 'nativity', 'lion', 'witch', 'boy', 'miracle', 'street', 'lost', 'new',
    'broom', 'whale', 'super', 'tiger', 'tea', 'who', 'hunt', 'sheep', 'flight', 'robin', 'nut'];
  for (const q of ['muppet', 'lion', 'jingle', 'santa', 'christmas', 'home', 'night', 'robin', 'tig', ...clueWords]) {
    const found = suggest(INDEX, q);
    assert.ok(found.length >= 2, `"${q}" offers more than one film: ${found.map((s) => s.id)}`);
    assert.ok(found.some((s) => OTHER_FILMS.some((f) => f.id === s.id)), `"${q}" includes a film that is never an answer`);
  }
  assert.ok(suggest(INDEX, 'christmas').length <= 5, 'at most five at a time');
  // Whether a film is in the quiz plays no part in the order.
  const flipped = searchIndex([...OTHER_FILMS, ...FILMS].reverse());
  for (const q of ['snow', 'christmas', 'santa', 'the', 'muppet', 'home alone']) assert.deepEqual(suggest(flipped, q), suggest(INDEX, q), q);
});

test('nothing is suggested until there is something to go on', () => {
  for (const q of ['', ' ', 'a', 'z', 'th', 'the', 'the ', 'a ', '!!']) assert.deepEqual(ids(q), [], JSON.stringify(q));
  assert.deepEqual(ids('qqqqqq'), []);
  assert.equal(exactMatch(INDEX, ''), null);
  assert.equal(exactMatch(INDEX, 'the'), null);
  assert.equal(exactMatch(INDEX, 'snow'), null, 'part of a name is not an answer');
  assert.equal(exactMatch(INDEX, 'rudolph')?.id, 'rudolph', 'a short name the film is known by');
  assert.equal(exactMatch(INDEX, 'snowman')?.id, 'snowman', '"The" can be left off');
  assert.equal(exactMatch(INDEX, 'how the grinch stole christmas')?.id, 'grinch');
});

test('the hint: the first letter of each word, a space for each other letter, punctuation kept', () => {
  assert.deepEqual(hintWords('The Snowman'), ['T__', 'S______']);
  assert.deepEqual(hintWords("We're Going on a Bear Hunt"), ["W_'__", 'G____', 'o_', 'a', 'B___', 'H___']);
  assert.deepEqual(hintWords('Home Alone 2: Lost in New York'), ['H___', 'A____', '2:', 'L___', 'i_', 'N__', 'Y___']);
  assert.deepEqual(hintWords('Wallace & Gromit: Vengeance Most Fowl'), ['W______', '&', 'G_____:', 'V________', 'M___', 'F___']);
  assert.deepEqual(hintWords('Nativity!'), ['N_______!']);
  assert.deepEqual(hintWords('Miracle on 34th Street'), ['M______', 'o_', '3___', 'S_____']);
  for (const f of FILMS) assert.equal(hintWords(f.title).join(' ').length, f.title.replace(/\s+/g, ' ').length, `${f.id}: one mark per letter`);
});

test('scoring: 2 points, 1 with the hint, nothing for a wrong answer or a pass', () => {
  assert.deepEqual(POINTS, { right: 2, hint: 1 });
  assert.equal(pointsFor({ right: true, hint: false }), 2);
  assert.equal(pointsFor({ right: true, hint: true }), 1);
  assert.equal(pointsFor({ right: false, hint: false }), 0);
  assert.equal(pointsFor({ right: false, hint: true }), 0);
  assert.equal(maxScore(ROUND), 20);
});

test('verdict lines', () => {
  assert.match(verdict(20, 20), /Perfect/);
  assert.match(verdict(16, 20), /Brilliant/);
  assert.match(verdict(10, 20), /Well done/);
  assert.match(verdict(0, 20), /Good try/);
  for (let s = 0; s <= 20; s++) assert.doesNotMatch(verdict(s, 20), /[–—]/);
});
