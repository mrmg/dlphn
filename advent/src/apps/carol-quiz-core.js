// Guess the carol: the parts with no page or sound, so they can be unit-tested
// (tests/advent/carol-quiz.test.js). The game itself is carol-quiz.js.
import { SONGS } from '../audio.js';
import { NEW_SONGS, CLIPS, DIFFICULTY } from './carol-songs.js';

export const APP_ID = 'carol-quiz';
export const ROUND = 10;

// How many carols of each difficulty a round draws (1 easy .. 3 hard), at random from the whole
// list, so each player (and each "Play again") gets a different set. A level with too few carols is
// topped up from the others.
export const MIX = { 1: 2, 2: 4, 3: 4 };

/** The quiz's songs: every song that has a clip, with its clip window and difficulty. */
export function quizSongs(all = [...SONGS, ...NEW_SONGS], clips = CLIPS, difficulty = DIFFICULTY) {
  return all
    .filter((s) => clips[s.id])
    .map((s) => ({ ...s, clip: clips[s.id], difficulty: difficulty[s.id] ?? 2 }));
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
 * A round: `mix` carols of each difficulty drawn at random, easiest first, each with four titles in
 * random order. Carols whose ids are in `avoid` (the last round's) are used only when a level has
 * too few others.
 */
export function makeRound(songs, rand = Math.random, size = ROUND, { avoid = new Set(), mix = MIX } = {}) {
  const freshFirst = (list) => [
    ...shuffle(list.filter((s) => !avoid.has(s.id)), rand),
    ...shuffle(list.filter((s) => avoid.has(s.id)), rand),
  ];
  const picked = [];
  for (const [level, n] of Object.entries(mix)) {
    picked.push(...freshFirst(songs.filter((s) => s.difficulty === Number(level))).slice(0, n));
  }
  picked.push(...freshFirst(songs.filter((s) => !picked.includes(s))));
  const order = picked.slice(0, size).sort((a, b) => a.difficulty - b.difficulty);
  return order.map((song) => {
    const others = shuffle(songs.filter((s) => s.id !== song.id), rand).slice(0, 3);
    return { song, choices: shuffle([song, ...others], rand).map((s) => ({ id: s.id, title: s.title })) };
  });
}

/** The line under the final score. */
export function verdict(score, total) {
  if (score === total) return 'Perfect! You are a true carol champion.';
  if (score >= total * 0.8) return 'Brilliant ears!';
  if (score >= total * 0.5) return 'Well done, some of those were tricky!';
  return 'Good try! Have another go and see if you can beat it.';
}

/** 16-bit mono WAV from float samples, peak-normalised so every tune plays at the same loudness. */
export function encodeWav(samples, sampleRate, peak = 0.89) {
  let max = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > max) max = a;
  }
  const gain = max > 0 ? peak / max : 1;
  const n = samples.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const dv = new DataView(buf);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, sampleRate, true); dv.setUint32(28, sampleRate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  str(36, 'data'); dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, samples[i] * gain));
    dv.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return buf;
}

