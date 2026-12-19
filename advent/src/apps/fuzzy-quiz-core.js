// Fuzzy Films: the parts with no page, so they can be unit-tested (tests/advent/fuzzy-quiz.test.js).
// The game itself is fuzzy-quiz.js. The answer box works as in the emoji quiz (emoji-quiz-core.js):
// the same search, over this game's own list of films (fuzzy-films.js).
import { FILMS, searchFilms } from './fuzzy-films.js';
import { searchIndex as emojiSearchIndex } from './emoji-quiz-core.js';

export { suggest, exactMatch, normalize } from './emoji-quiz-core.js';

export const APP_ID = 'fuzzy-films';
export const ROUND = 10;

// How many films of each difficulty a round draws (1 easy .. 3 hard), and how many Christmas films
// it has at least, whatever their difficulty. A level with too few films is topped up from others.
export const MIX = { 1: 4, 2: 4, 3: 2 };
export const CHRISTMAS_MIN = 3;

// The picture: how many blocks across at each step (null: the poster itself), and how long each
// step lasts. A guess scores the points of the step on screen when it is made: 5 while it is at
// its fuzziest, down to 1 once it is clear. The picture stops while the player types.
export const STEPS = [5, 8, 12, 18, 28, null];
export const STEP_MS = 3000;
export const POINTS = [5, 4, 3, 2, 1, 1];
export const LAST_STEP = STEPS.length - 1;
export const maxScore = (films = ROUND) => films * POINTS[0];
export const pointsAt = (step) => POINTS[Math.max(0, Math.min(LAST_STEP, step))];
/** The step showing after `ms` of picture time. */
export const stepAt = (ms) => Math.max(0, Math.min(LAST_STEP, Math.floor(ms / STEP_MS)));

/** Blocks across and down for a step on a picture `w` x `h`, or null for the picture itself. */
export function grid(step, w = 4, h = 5) {
  const across = STEPS[Math.max(0, Math.min(LAST_STEP, step))];
  if (!across) return null;
  return { across, down: Math.max(1, Math.round((across * h) / w)) };
}

/**
 * The films that have a picture behind the door: each picture's caption is its film's id. A
 * caption naming no film here is skipped, and so is a second picture of the same film.
 */
export function filmsWithPictures(items, films = FILMS) {
  const byId = new Map(films.map((f) => [f.id, f]));
  const out = new Map();
  for (const it of items || []) {
    const film = byId.get(typeof it?.caption === 'string' ? it.caption.trim() : '');
    if (!film || out.has(film.id) || it.type !== 'image' || !it.url) continue;
    out.set(film.id, { ...film, difficulty: film.difficulty ?? 2, url: it.url });
  }
  return [...out.values()];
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
 * A round: at least `christmasMin` Christmas films, then `mix` films of each difficulty counting
 * those, all at random, easiest first. Films whose ids are in `avoid` (the last round's) are used
 * only when there are too few others.
 */
export function makeRound(films, rand = Math.random, size = ROUND, { avoid = new Set(), mix = MIX, christmasMin = CHRISTMAS_MIN } = {}) {
  const freshFirst = (list) => [
    ...shuffle(list.filter((f) => !avoid.has(f.id)), rand),
    ...shuffle(list.filter((f) => avoid.has(f.id)), rand),
  ];
  const picked = [];
  const take = (list, n) => {
    for (const f of list) {
      if (n <= 0 || picked.length >= size) break;
      if (!picked.includes(f)) { picked.push(f); n--; }
    }
  };
  // Christmas films first, so the mix below cannot crowd them out: new ones before any from the
  // last round, and among those, ones that fit the mix before ones that go over it.
  const want = Math.min(christmasMin, size);
  const fits = (f) => (mix[f.difficulty] ?? 0) > picked.filter((p) => p.difficulty === f.difficulty).length;
  const xmas = films.filter((f) => f.christmas);
  for (const list of [shuffle(xmas.filter((f) => !avoid.has(f.id)), rand), shuffle(xmas.filter((f) => avoid.has(f.id)), rand)]) {
    for (const f of list) {
      if (picked.length >= want) break;
      if (fits(f)) picked.push(f);
    }
    take(list, want - picked.length);
  }
  for (const [level, n] of Object.entries(mix)) {
    const have = picked.filter((f) => f.difficulty === Number(level)).length;
    take(freshFirst(films.filter((f) => f.difficulty === Number(level))), n - have);
  }
  take(freshFirst(films), size - picked.length);
  return picked.slice(0, size).sort((a, b) => a.difficulty - b.difficulty).map((film) => ({ film }));
}

/** The answer box's list: every film this game knows, ready to search. */
export const searchIndex = (films = searchFilms()) => emojiSearchIndex(films);

/**
 * The line under the final score, by how many films the player spotted: a right answer late in the
 * sharpening scores few points, but it is still a film spotted (Mark, 19 Dec: 7 of 10 right was
 * only 16 points out of 50).
 */
export function verdict(right, films = ROUND) {
  if (!(films > 0)) return 'Good try! Have another go and see if you can beat it.';
  if (right === films) return 'Perfect! Eagle eyes, every single one.';
  if (right >= films * 0.7) return 'Brilliant! You can spot a film through the fuzz.';
  if (right >= films * 0.4) return 'Well done, some of those were really fuzzy!';
  return 'Good try! Have another go and see if you can beat it.';
}
