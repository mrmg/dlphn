// Guess the film: the parts with no page, so they can be unit-tested
// (tests/advent/emoji-quiz.test.js). The game itself is emoji-quiz.js.
//
// The player types the film's name and picks it from a list of suggestions. The list draws on the
// quiz films and on films that are never answers (OTHER_FILMS), ordered by how well they match the
// typing and never by whether they are in the quiz, so the list does not give the answer away.
import { FILMS, OTHER_FILMS } from './emoji-films.js';

export const APP_ID = 'emoji-quiz';
export const ROUND = 10;

// How many films of each difficulty a round draws (1 easy .. 3 hard), at random from the whole
// list, so each player (and each "Play again") gets a different set. A level with too few films is
// topped up from the others.
export const MIX = { 1: 3, 2: 4, 3: 3 };

// One go at each film: 2 points if right, 1 if right after the hint, nothing if wrong or passed.
export const POINTS = { right: 2, hint: 1 };
export const maxScore = (films = ROUND) => films * POINTS.right;
export const pointsFor = ({ right, hint }) => (right ? (hint ? POINTS.hint : POINTS.right) : 0);

/** The quiz's films. */
export function quizFilms(all = FILMS) {
  return all.map((f) => ({ ...f, difficulty: f.difficulty ?? 2 }));
}

function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * A round: `mix` films of each difficulty drawn at random, easiest first. Films whose ids are in
 * `avoid` (the last round's) are used only when a level has too few others.
 */
export function makeRound(films, rand = Math.random, size = ROUND, { avoid = new Set(), mix = MIX } = {}) {
  const freshFirst = (list) => [
    ...shuffle(list.filter((f) => !avoid.has(f.id)), rand),
    ...shuffle(list.filter((f) => avoid.has(f.id)), rand),
  ];
  const picked = [];
  for (const [level, n] of Object.entries(mix)) {
    picked.push(...freshFirst(films.filter((f) => f.difficulty === Number(level))).slice(0, n));
  }
  picked.push(...freshFirst(films.filter((f) => !picked.includes(f))));
  return picked.slice(0, size).sort((a, b) => a.difficulty - b.difficulty).map((film) => ({ film }));
}

// ---- search ----

// Small words a player may or may not type ("the snowman", "snowman"): they never decide a match.
const STOP = new Set(['the', 'a', 'an', 'and', 'of', 'on', 'in', 'to']);

/** Lower case, no accents or apostrophes, & as "and", other punctuation as spaces. */
export function normalize(text) {
  return String(text ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’‘`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const wordsOf = (text) => normalize(text).split(' ').filter(Boolean);

function nameEntry(name) {
  const words = wordsOf(name).filter((w) => !STOP.has(w));
  return { words, key: words.join(' '), runs: words.map((_, i) => words.slice(i).join('')) };
}

/** The list a player searches: every film's title and other names, ready to match. */
export function searchIndex(films = [...FILMS, ...OTHER_FILMS]) {
  return films.map((f) => ({
    id: f.id,
    title: f.title,
    sort: normalize(f.title).replace(/^(the|a|an) /, ''),
    names: [f.title, ...(f.aka || [])].map((name, i) => ({ ...nameEntry(name), title: i === 0 })),
  }));
}

/** The words that count in what the player typed. A small word, or the start of one still being typed, is left out. */
function queryWords(text) {
  const words = wordsOf(text);
  const typing = !/\s$/.test(String(text ?? ''));
  return words.filter((w, i) => {
    if (STOP.has(w)) return false;
    if (typing && i === words.length - 1 && [...STOP].some((s) => s.startsWith(w))) return false;
    return true;
  });
}

// Spelling slips allowed in a word typed: none in short words, one from 5 letters, two from 8.
const slipsAllowed = (n) => (n >= 8 ? 2 : n >= 5 ? 1 : 0);

// Optimal string alignment distance: letters added, dropped, changed or swapped.
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** How many slips turn `typed` into the start of `word` (Infinity if too many). */
function slips(typed, word) {
  if (word.startsWith(typed)) return 0;
  const max = slipsAllowed(typed.length);
  let best = Infinity;
  for (let n = Math.max(1, typed.length - max); n <= Math.min(word.length, typed.length + max); n++) {
    best = Math.min(best, distance(typed, word.slice(0, n)));
  }
  return best <= max ? best : Infinity;
}

/** How well a name matches: every word typed starts a word of the name, or the typing run together starts the name from one of its words. */
function matchName(name, query) {
  let byWord = 0;
  for (const q of query) {
    let best = Infinity;
    for (const w of name.words) best = Math.min(best, slips(q, w));
    byWord += best;
    if (byWord === Infinity) break;
  }
  const joined = query.join('');
  let run = Infinity;
  for (const r of name.runs) run = Math.min(run, slips(joined, r));
  const edits = Math.min(byWord, run);
  if (edits === Infinity) return null;
  return {
    exact: name.key === query.join(' '),
    edits,
    starts: (name.runs[0] || '').startsWith(joined) || (name.words[0] || '').startsWith(query[0]),
    title: name.title,
  };
}

// Which of two matches is better: the name typed in full, then the fewest slips, then a name that
// starts with the typing, then the film's title rather than another name. Positive if a is better.
const RANK = [['exact', 1], ['edits', -1], ['starts', 1], ['title', 1]];
function rank(a, b) {
  for (const [key, dir] of RANK) if (a[key] !== b[key]) return (a[key] > b[key] ? 1 : -1) * dir;
  return 0;
}

/**
 * Up to `limit` films for what the player has typed, best match first, then A to Z. Nothing until
 * there are two letters to go on.
 */
export function suggest(index, text, limit = 5) {
  const query = queryWords(text);
  if (query.join('').length < 2) return [];
  const found = [];
  for (const film of index) {
    let best = null;
    for (const name of film.names) {
      const m = matchName(name, query);
      if (m && (!best || rank(m, best) > 0)) best = m;
    }
    if (best) found.push({ film, ...best });
  }
  found.sort((a, b) =>
    -rank(a, b) ||
    (a.film.sort < b.film.sort ? -1 : a.film.sort > b.film.sort ? 1 : 0) || (a.film.id < b.film.id ? -1 : 1));
  return found.slice(0, limit).map(({ film }) => ({ id: film.id, title: film.title }));
}

/** The film whose name (or other name) the player has typed in full, if any. */
export function exactMatch(index, text) {
  const key = queryWords(`${text} `).join(' ');
  if (!key) return null;
  const film = index.find((f) => f.names.some((n) => n.key === key));
  return film ? { id: film.id, title: film.title } : null;
}

/** The hint: each word of the title with its first letter shown and "_" for each other letter. */
export function hintWords(title) {
  return String(title).split(/\s+/).filter(Boolean).map((word) => {
    let shown = false;
    return [...word].map((ch) => {
      if (!/[\p{L}\p{N}]/u.test(ch)) return ch;
      if (shown) return '_';
      shown = true;
      return ch;
    }).join('');
  });
}

/** The line under the final score. */
export function verdict(score, max) {
  if (score === max) return 'Perfect! You are a Christmas film champion.';
  if (score >= max * 0.8) return 'Brilliant! You know your Christmas films.';
  if (score >= max * 0.5) return 'Well done, some of those were tricky!';
  return 'Good try! Have another go and see if you can beat it.';
}
