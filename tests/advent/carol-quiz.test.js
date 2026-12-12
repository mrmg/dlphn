import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_ID, ROUND, MIX, quizSongs, makeRound, verdict, encodeWav } from '../../advent/src/apps/carol-quiz-core.js';
import { NEW_SONGS } from '../../advent/src/apps/carol-songs.js';
import { hasApp } from '../../advent/src/apps/index.js';
import { SONGS, songEvents, songBeats, songPart } from '../../advent/src/audio.js';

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

test('the quiz is a known app and uses every carol, each with a clip inside the song', () => {
  assert.equal(hasApp(APP_ID), true);
  assert.equal(hasApp('nope'), false);
  assert.equal(hasApp('__proto__'), false);
  const songs = quizSongs();
  const total = SONGS.length + NEW_SONGS.length;
  assert.equal(songs.length, total);
  assert.ok(total > ROUND, 'more carols than a round, so rounds differ');
  assert.equal(new Set(songs.map((s) => s.id)).size, total);
  assert.equal(new Set(songs.map((s) => s.title)).size, total);
  assert.equal(Object.values(MIX).reduce((a, b) => a + b, 0), ROUND, 'the mix fills a round');
  for (const [level, n] of Object.entries(MIX)) assert.ok(songs.filter((s) => s.difficulty === Number(level)).length >= n, `enough level ${level} carols`);
  for (const s of songs) {
    const beats = songBeats(s);
    assert.ok(s.clip.from >= 0 && s.clip.to <= beats + 1e-9 && s.clip.to > s.clip.from, `${s.id} clip inside the song`);
    const secs = ((s.clip.to - s.clip.from) * 60) / s.bpm;
    assert.ok(secs >= 5 && secs <= 13, `${s.id} clip lasts ${secs.toFixed(1)} s`);
    assert.ok(songPart(songEvents(s), s.clip.from, s.clip.to).some((e) => e.track === 'melody' && e.beat < 1e-9), `${s.id} clip starts on a note`);
    assert.ok([1, 2, 3].includes(s.difficulty), `${s.id} difficulty`);
  }
});

test('a round: ten different carols in the set mix, easiest first, four different titles each including the answer', () => {
  const songs = quizSongs();
  for (let seed = 1; seed <= 50; seed++) {
    const round = makeRound(songs, seeded(seed));
    assert.equal(round.length, ROUND);
    assert.equal(new Set(round.map((q) => q.song.id)).size, ROUND);
    for (const [level, n] of Object.entries(MIX)) assert.equal(round.filter((q) => q.song.difficulty === Number(level)).length, n, `level ${level}`);
    for (let i = 1; i < round.length; i++) assert.ok(round[i - 1].song.difficulty <= round[i].song.difficulty);
    for (const q of round) {
      assert.equal(q.choices.length, 4);
      assert.equal(new Set(q.choices.map((c) => c.id)).size, 4);
      assert.ok(q.choices.some((c) => c.id === q.song.id && c.title === q.song.title));
    }
  }
  // The right answer is not always in the same place.
  const places = new Set();
  for (let seed = 1; seed <= 40; seed++) for (const q of makeRound(songs, seeded(seed))) places.add(q.choices.findIndex((c) => c.id === q.song.id));
  assert.deepEqual([...places].sort(), [0, 1, 2, 3]);
});

test('rounds differ from player to player, and Play again avoids the last round while it can', () => {
  const songs = quizSongs();
  const sets = new Set();
  for (let seed = 1; seed <= 20; seed++) sets.add(makeRound(songs, seeded(seed)).map((q) => q.song.id).sort().join());
  assert.ok(sets.size >= 18, `${sets.size} different sets in 20 rounds`);
  for (let seed = 1; seed <= 30; seed++) {
    const first = makeRound(songs, seeded(seed));
    const avoid = new Set(first.map((q) => q.song.id));
    const second = makeRound(songs, seeded(seed + 1000), ROUND, { avoid });
    for (const [level, n] of Object.entries(MIX)) {
      const pool = songs.filter((s) => s.difficulty === Number(level));
      const fresh = pool.filter((s) => !avoid.has(s.id)).length;
      const repeats = second.filter((q) => q.song.difficulty === Number(level) && avoid.has(q.song.id)).length;
      assert.equal(repeats, Math.max(0, n - fresh), `level ${level}: repeats only when there are too few fresh carols`);
    }
  }
});

test('a level with too few carols is topped up from the others', () => {
  const pool = [...Array(12)].map((_, i) => ({ id: `s${i}`, title: `Song ${i}`, difficulty: i < 1 ? 1 : i < 8 ? 2 : 3 }));
  for (let seed = 1; seed <= 20; seed++) {
    const round = makeRound(pool, seeded(seed));
    assert.equal(round.length, ROUND);
    assert.equal(new Set(round.map((q) => q.song.id)).size, ROUND);
    assert.equal(round.filter((q) => q.song.difficulty === 1).length, 1);
    for (let i = 1; i < round.length; i++) assert.ok(round[i - 1].song.difficulty <= round[i].song.difficulty);
  }
});

test('makeRound copes with fewer songs than a round', () => {
  const few = [1, 2, 3, 4, 5].map((n) => ({ id: `s${n}`, title: `Song ${n}`, difficulty: (n % 3) + 1 }));
  const round = makeRound(few, seeded(3));
  assert.equal(round.length, 5);
  for (const q of round) assert.equal(q.choices.length, 4);
});

test('verdict lines', () => {
  assert.match(verdict(10, 10), /Perfect/);
  assert.match(verdict(8, 10), /Brilliant/);
  assert.match(verdict(5, 10), /Well done/);
  assert.match(verdict(0, 10), /Good try/);
  for (let s = 0; s <= 10; s++) assert.doesNotMatch(verdict(s, 10), /[–—]/); // no dashes in site copy
});

test('encodeWav: a valid 16-bit mono WAV, peak-normalised', () => {
  const samples = new Float32Array([0, 0.25, -0.5, 0.1]);
  const buf = encodeWav(samples, 44100);
  const dv = new DataView(buf);
  const str = (o, n) => String.fromCharCode(...new Uint8Array(buf, o, n));
  assert.equal(str(0, 4), 'RIFF');
  assert.equal(str(8, 4), 'WAVE');
  assert.equal(dv.getUint16(22, true), 1); // mono
  assert.equal(dv.getUint32(24, true), 44100);
  assert.equal(dv.getUint16(34, true), 16);
  assert.equal(dv.getUint32(40, true), samples.length * 2);
  assert.equal(buf.byteLength, 44 + samples.length * 2);
  const peak = Math.max(...[0, 1, 2, 3].map((i) => Math.abs(dv.getInt16(44 + i * 2, true))));
  assert.ok(Math.abs(peak - 0.89 * 0x8000) <= 1, `peak ${peak}`); // the -0.5 sample becomes the 0.89 peak
  assert.equal(encodeWav(new Float32Array(10), 8000).byteLength, 64); // silence does not divide by zero
});

test('songPart: the notes of a stretch, moved to start at beat 0 and cut off at its end', () => {
  const events = [
    { beat: 0, dur: 2, midi: 60, track: 'melody' },
    { beat: 2, dur: 2, midi: 62, track: 'melody' },
    { beat: 3, dur: 3, midi: 64, track: 'melody' },
    { beat: 6, dur: 1, midi: 65, track: 'melody' },
  ];
  assert.deepEqual(songPart(events, 2, 5), [
    { beat: 0, dur: 2, midi: 62, track: 'melody' },
    { beat: 1, dur: 2, midi: 64, track: 'melody' },
  ]);
});
