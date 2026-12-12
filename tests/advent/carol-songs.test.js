import test from 'node:test';
import assert from 'node:assert/strict';

import { CHORDS, PATTERNS, SONGS, barBeats, songBars, songBeats, songEvents } from '../../advent/src/audio.js';
import { CLIPS, DIFFICULTY, NEW_SONGS } from '../../advent/src/apps/carol-songs.js';

const ALL = [...SONGS, ...NEW_SONGS];
const near = (a, b) => Math.abs(a - b) < 1e-9;
const sum = (bar) => bar.reduce((s, n) => s + n.dur, 0);
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nameOf = (m) => `${NAMES[m % 12]}${Math.floor(m / 12) - 1}`;

/** Length in beats of each chord bar (the bars after the pickup). */
const barLengths = (song) => songBars(song).chords.map((_, i) => (song.barBeats ? song.barBeats[i] : barBeats(song.meter)));

/** Melody notes (rests left out) with their start beat. */
function melodyNotes(song) {
  const out = [];
  let beat = 0;
  for (const n of songBars(song).melody.flat()) {
    if (n.midi !== null) out.push({ ...n, beat });
    beat += n.dur;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Chords and the optional per-bar lengths in songEvents
// ---------------------------------------------------------------------------

test('CHORDS: the original four are unchanged and every chord is a root-position triad rooted A2..G3', () => {
  assert.deepEqual(CHORDS.C, [48, 52, 55]);
  assert.deepEqual(CHORDS.D, [50, 54, 57]);
  assert.deepEqual(CHORDS.F, [53, 57, 60]);
  assert.deepEqual(CHORDS.G, [55, 59, 62]);
  for (const [name, [root, third, fifth]] of Object.entries(CHORDS)) {
    assert.ok(root >= 45 && root <= 55, `${name} rooted at ${root}`);
    assert.equal(fifth - root, 7, `${name} has a perfect fifth`);
    assert.equal(third - root, name.endsWith('m') ? 3 : 4, `${name} third`);
    assert.equal(NAMES[root % 12].replace('A#', 'Bb'), name.replace(/m$/, ''), `${name} root name`);
  }
});

test('songEvents without barBeats places chords exactly as before (pickup + i * bar length)', () => {
  for (const song of SONGS) {
    const len = barBeats(song.meter);
    const { chords } = songBars(song);
    const expected = [];
    chords.forEach((barChords, i) => {
      for (const [off, spec] of PATTERNS[song.pattern]) {
        if (off >= len) continue;
        const n = spec === 'c' ? 2 : 1; // 'c' plays a dyad
        for (let k = 0; k < n; k++) expected.push(song.pickup + i * len + off);
      }
    });
    const got = songEvents(song).filter((e) => e.track === 'bass').map((e) => e.beat);
    assert.deepEqual(got, expected, song.id);
  }
});

test('songEvents with barBeats: chord bars follow the given lengths; nothing plays after the melody ends', () => {
  const mixed = {
    id: 'mixed', title: 'Mixed', bpm: 60, meter: [4, 4], pickup: 1, pattern: 'oompah',
    barBeats: [4, 3, 4],
    melody: 'C4:1 | C4:4 | D4:3 | E4:3',
    chords: 'C | G | F',
  };
  const ev = songEvents(mixed);
  const roots = ev.filter((e) => e.track === 'bass' && e.vel > 0.5);
  assert.deepEqual(roots.map((e) => e.beat), [1, 5, 8], 'one root per bar, at 1, 1+4 and 1+4+3');
  assert.deepEqual(roots.map((e) => e.midi), [CHORDS.C[0], CHORDS.G[0], CHORDS.F[0]]);
  const bass = ev.filter((e) => e.track === 'bass');
  assert.deepEqual([...new Set(bass.map((e) => e.beat))], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], '3/4 bar has no 4th beat; nothing at the end (11)');
  assert.ok(bass.filter((e) => e.beat >= 5 && e.beat < 8).every((e) => CHORDS.G.some((m) => (e.midi - m) % 12 === 0)), 'the 3-beat bar is all G');
  assert.throws(() => songEvents({ ...mixed, barBeats: [4, 3] }), /barBeats/);
});

// ---------------------------------------------------------------------------
// All twenty-four songs
// ---------------------------------------------------------------------------

test('twenty-four songs with unique ids and titles; clips and difficulty for exactly those ids', () => {
  assert.equal(NEW_SONGS.length, 20);
  const ids = ALL.map((s) => s.id);
  assert.equal(new Set(ids).size, 24, 'ids unique');
  for (const s of ALL) assert.ok(typeof s.title === 'string' && s.title.trim().length > 0, `${s.id} title`);
  assert.equal(new Set(ALL.map((s) => s.title)).size, 24, 'titles unique');
  for (const s of ALL) assert.doesNotMatch(s.title, /[–—]/, `${s.id}: no dashes in site copy`);
  assert.deepEqual(Object.keys(CLIPS).sort(), [...ids].sort());
  assert.deepEqual(Object.keys(DIFFICULTY).sort(), [...ids].sort());
});

for (const song of ALL) {
  test(`"${song.id}": bars fit the metre, chords exist, range A3..F5, length 25-65 s`, () => {
    const { melody, chords } = songBars(song);
    assert.ok(PATTERNS[song.pattern], 'pattern exists');
    const lens = barLengths(song);
    if (song.barBeats) assert.equal(song.barBeats.length, chords.length, 'one barBeats entry per chord bar');
    const fullBars = melody.length - (song.pickup > 0 ? 1 : 0);
    assert.equal(chords.length, fullBars, 'one chord entry per melody bar after the pickup');

    const body = song.pickup > 0 ? melody.slice(1) : melody;
    if (song.pickup > 0) assert.ok(near(sum(melody[0]), song.pickup), `pickup bar is ${sum(melody[0])} beats`);
    body.forEach((bar, i) => {
      const last = i === body.length - 1;
      if (!last || song.pickup === 0) {
        assert.ok(near(sum(bar), lens[i]), `bar ${i + 1} is ${sum(bar)} beats, expected ${lens[i]}`);
      } else {
        // The final bar completes the pickup bar (or holds a full bar, as We Wish You and
        // O Come, All Ye Faithful do in their sources).
        assert.ok(near(sum(bar) + song.pickup, lens[i]) || near(sum(bar), lens[i]), `final bar is ${sum(bar)} beats`);
      }
    });
    for (const barChords of chords) for (const c of barChords) assert.ok(CHORDS[c], `unknown chord "${c}"`);

    for (const n of melodyNotes(song)) assert.ok(n.midi >= 57 && n.midi <= 77, `${nameOf(n.midi)} at beat ${n.beat} outside A3..F5`);

    const events = songEvents(song);
    const beats = songBeats(song);
    assert.ok(events.some((e) => e.track === 'melody') && events.some((e) => e.track === 'bass'));
    assert.ok(events.every((e) => e.beat >= 0 && e.beat < beats - 1e-9), 'every note starts inside the song');
    const seconds = (beats * 60) / song.bpm;
    assert.ok(seconds >= 25 && seconds <= 65, `${seconds.toFixed(1)} s`);
  });

  test(`"${song.id}": clip is a 6-12 s phrase inside the song; difficulty 1-3`, () => {
    const clip = CLIPS[song.id];
    const beats = songBeats(song);
    assert.ok(clip && clip.from >= 0 && clip.to <= beats + 1e-9 && clip.to > clip.from, 'inside the song');
    const secs = ((clip.to - clip.from) * 60) / song.bpm;
    assert.ok(secs >= 6 && secs <= 12, `clip lasts ${secs.toFixed(2)} s`);
    const notes = melodyNotes(song);
    assert.ok(notes.some((n) => near(n.beat, clip.from)), `clip starts on a melody note (beat ${clip.from})`);
    assert.ok(notes.some((n) => near(n.beat + n.dur, clip.to)), `clip ends where a melody note ends (beat ${clip.to})`);
    assert.ok(!notes.some((n) => n.beat < clip.to - 1e-9 && n.beat + n.dur > clip.to + 1e-9), 'no note is cut off at the end');
    assert.ok([1, 2, 3].includes(DIFFICULTY[song.id]), 'difficulty');
  });
}

// Pin each new tune's opening and its last note, so a stray edit is noticed.
const OPENINGS = {
  'away-in-a-manger': ['C4 F4 F4 G4 A4 F4 F4 A4 Bb4 C5 C5 D5 Bb4', 'F4'],
  'o-come-all-ye-faithful': ['G4 G4 D4 G4 A4 D4 B4 A4 B4 C5 B4 A4 G4', 'G4'],
  'hark-the-herald': ['C4 F4 F4 E4 F4 A4 A4 G4 C5 C5 C5 Bb4 A4 G4 A4', 'F4'],
  'ding-dong-merrily': ['G4 G4 A4 G4 F#4 E4 D4 D4 E4 G4 G4 F#4 G4 G4', 'G4'],
  'good-king-wenceslas': ['G4 G4 G4 A4 G4 G4 D4 E4 D4 E4 F#4 G4 G4', 'G4'],
  'twelve-days': ['C4 C4 C4 F4 F4 F4 E4 F4 G4 A4 Bb4 G4 A4', 'F4'],
  'god-rest-ye': ['E4 E4 B4 B4 A4 G4 F#4 E4 D4 E4 F#4 G4 A4 B4', 'E4'],
  'holly-and-the-ivy': ['G4 G4 G4 G4 E5 D5 B4 G4 G4 G4 G4 E5 D5', 'G4'],
  'we-three-kings': ['B4 A4 G4 E4 F#4 G4 F#4 E4 B4 A4 G4 E4 F#4', 'G4'],
  // The First Nowell ends on the third of the key, as it is sung ("Is-ra-el").
  'the-first-nowell': ['E4 D4 C4 D4 E4 F4 G4 A4 B4 C5 B4 A4 G4', 'E4'],
  'joy-to-the-world': ['D5 C#5 B4 A4 G4 F#4 E4 D4 A4 B4 B4 C#5 C#5', 'D4'],
  'o-christmas-tree': ['D4 G4 G4 G4 A4 B4 B4 B4 B4 A4 B4 C5 F#4', 'G4'],
  'o-little-town': ['C4 F4 F4 F4 G4 A4 G4 A4 Bb4 C5 A4 Bb4 A4', 'F4'],
  'once-in-royal': ['C4 E4 F4 F4 F4 E4 F4 G4 G4 F4 F4 A4 C5', 'F4'],
  'i-saw-three-ships': ['D4 G4 G4 A4 B4 D5 B4 A4 C5 B4 G4 G4 B4', 'G4'],
  'while-shepherds': ['F4 A4 A4 G4 F4 Bb4 Bb4 A4 G4 A4 C5 C5 B4', 'F4'],
  'in-the-bleak-midwinter': ['A4 Bb4 C5 A4 G4 F4 G4 A4 G4 D4 G4 A4 Bb4', 'F4'],
  'o-come-o-come-emmanuel': ['E4 G4 B4 B4 B4 A4 C5 B4 A4 G4 A4 B4 G4', 'E4'],
  'sussex-carol': ['D5 D5 B4 C5 D5 B4 A4 G4 A4 F#4 G4 G4 A4', 'G4'],
  'here-we-come-a-wassailing': ['D4 E4 F#4 E4 D4 E4 F#4 E4 D4 A4 A4 A4 A4', 'D4'],
};
const flatName = (m) => nameOf(m).replace('A#', 'Bb');
for (const song of NEW_SONGS) {
  test(`"${song.id}": recognisable opening and final note`, () => {
    const [opening, tonic] = OPENINGS[song.id];
    const notes = melodyNotes(song).map((n) => flatName(n.midi));
    assert.deepEqual(notes.slice(0, opening.split(' ').length), opening.split(' '));
    assert.equal(notes[notes.length - 1], tonic);
  });
}

test('Ding Dong clip is the whole "Gloria" melisma; Twelve Days has five gold rings with the B natural', () => {
  const ding = NEW_SONGS.find((s) => s.id === 'ding-dong-merrily');
  const gloria = melodyNotes(ding).filter((n) => n.beat >= CLIPS[ding.id].from && n.beat < CLIPS[ding.id].to);
  assert.equal(gloria.length, 33);
  assert.equal(flatName(gloria[0].midi), 'D5');
  const twelve = NEW_SONGS.find((s) => s.id === 'twelve-days');
  const names = melodyNotes(twelve).map((n) => flatName(n.midi)).join(' ');
  assert.ok(names.includes('C5 D5 B4 C5 C5 Bb4 A4 G4 F4 Bb4 D4 F4'), 'five gold rings, four calling birds, three French hens');
});
