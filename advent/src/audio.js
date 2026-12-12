// Audio for the wooden advent calendar.
//
// Everything is synthesised at runtime with the Web Audio API: no sample files.
//
//   voices -> sfx bus / music bus -> master gain -> compressor -> soft limiter -> destination
//                    \                 \
//                     +--- reverb sends (shared generated convolution reverb) --+
//
// Public surface:
//   createAudio(options?)  browser-facing controller (lazy AudioContext, prefs, visibility)
//   createEngine(ctx)      builds the graph on ANY BaseAudioContext (also OfflineAudioContext)
//   SFX_NAMES, SONGS, and the pure note helpers (noteToMidi, midiToFreq, noteToFreq,
//   parseTrack, songBars, songEvents, ...) so they can be unit-tested without audio.

// ---------------------------------------------------------------------------
// Tiny utilities
// ---------------------------------------------------------------------------

const TAU = Math.PI * 2;
const EPS = 0.0001;
const rnd = (a, b) => a + Math.random() * (b - a);
const jit = (x, pct) => x * (1 + (Math.random() * 2 - 1) * pct);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Note data (pure)
// ---------------------------------------------------------------------------

const NOTE_OFFSETS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** 'F#4' / 'Bb3' / 'C4' -> MIDI number (C4 = 60). Throws on bad input. */
export function noteToMidi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(String(name).trim());
  if (!m) throw new Error(`Bad note name: ${name}`);
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + NOTE_OFFSETS[m[1]] + acc;
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Note name ('A4') or MIDI number -> frequency in Hz. */
export function noteToFreq(note) {
  return midiToFreq(typeof note === 'number' ? note : noteToMidi(note));
}

/** Length of one bar in quarter-note beats: [6, 8] -> 3, [4, 4] -> 4, [3, 4] -> 3. */
export function barBeats(meter) {
  return (meter[0] * 4) / meter[1];
}

/**
 * Parse one track string into bars.
 *   'E4:1 G4:.5 r:.5 | C4:2'  ->  [[{midi:64,dur:1},{midi:67,dur:.5},{midi:null,dur:.5}],[{midi:60,dur:2}]]
 * Durations are in quarter-note beats. 'r' is a rest. '|' separates bars.
 */
export function parseTrack(text) {
  return String(text)
    .split('|')
    .map((bar) => bar.trim())
    .filter((bar) => bar.length > 0)
    .map((bar) =>
      bar.split(/\s+/).map((tok) => {
        const [name, durText] = tok.split(':');
        const dur = Number(durText);
        if (!(dur > 0) || !Number.isFinite(dur)) throw new Error(`Bad duration in "${tok}"`);
        return { midi: name === 'r' ? null : noteToMidi(name), dur };
      }),
    );
}

const sumDur = (bar) => bar.reduce((s, n) => s + n.dur, 0);

// Triads, rooted around C3..G3 so the accompaniment sits under the melody.
// (A, Bb and B are rooted just below C3, in the second octave, to stay in the same register.)
export const CHORDS = {
  C: [48, 52, 55],
  D: [50, 54, 57],
  F: [53, 57, 60],
  G: [55, 59, 62],
  A: [45, 49, 52],
  Am: [45, 48, 52],
  Bb: [46, 50, 53],
  B: [47, 51, 54],
  Bm: [47, 50, 54],
  Dm: [50, 53, 57],
  Em: [52, 55, 59],
  Gm: [55, 58, 62],
};

// Accompaniment patterns: [offset in beats within the bar, what to play].
//   r = root, f = fifth (same octave), t1/f1 = third/fifth one octave up, c = third+fifth dyad up an octave
export const PATTERNS = {
  oompah: [[0, 'r'], [1, 'c'], [2, 'f'], [3, 'c']], // 4/4
  waltz: [[0, 'r'], [1, 'c'], [2, 'c']], // 3/4
  lullaby: [[0, 'r'], [1, 't1'], [1.5, 'f1'], [2, 't1'], [2.5, 'f1']], // 6/8
};

function chordSpec(chord, spec) {
  switch (spec) {
    case 'r': return [chord[0]];
    case 'f': return [chord[2]];
    case 't1': return [chord[1] + 12];
    case 'f1': return [chord[2] + 12];
    case 'c': return [chord[1] + 12, chord[2] + 12];
    default: throw new Error(`Bad pattern spec ${spec}`);
  }
}

// All four are public-domain tunes. Melodies were checked against MIDI transcriptions
// (Wikimedia Commons) bar by bar; see tests/advent/audio.test.js for the structural checks.
export const SONGS = [
  {
    id: 'jingle-bells',
    title: 'Jingle Bells',
    bpm: 126,
    meter: [4, 4],
    pickup: 0,
    pattern: 'oompah',
    melody: `
      E4:1 E4:1 E4:2 | E4:1 E4:1 E4:2 | E4:1 G4:1 C4:1.5 D4:.5 | E4:4 |
      F4:1 F4:1 F4:1.5 F4:.5 | F4:1 E4:1 E4:1 E4:.5 E4:.5 | E4:1 D4:1 D4:1 E4:1 | D4:2 G4:2 |
      E4:1 E4:1 E4:2 | E4:1 E4:1 E4:2 | E4:1 G4:1 C4:1.5 D4:.5 | E4:4 |
      F4:1 F4:1 F4:1.5 F4:.5 | F4:1 E4:1 E4:1 E4:.5 E4:.5 | G4:1 G4:1 F4:1 D4:1 | C4:4`,
    chords: 'C | C | C | C | F | C | G | G | C | C | C | C | F | C | G | C',
  },
  {
    id: 'deck-the-halls',
    title: 'Deck the Halls',
    bpm: 112,
    meter: [4, 4],
    pickup: 0,
    pattern: 'oompah',
    melody: `
      G4:1.5 F4:.5 E4:1 D4:1 | C4:1 D4:1 E4:1 C4:1 | D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 | C4:1 B3:1 C4:2 |
      G4:1.5 F4:.5 E4:1 D4:1 | C4:1 D4:1 E4:1 C4:1 | D4:.5 E4:.5 F4:.5 D4:.5 E4:1.5 D4:.5 | C4:1 B3:1 C4:2 |
      D4:1.5 E4:.5 F4:1 D4:1 | E4:1.5 F4:.5 G4:1 D4:1 | E4:.5 F4:.5 G4:1 A4:.5 B4:.5 C5:1 | B4:1 A4:1 G4:2 |
      G4:1.5 F4:.5 E4:1 D4:1 | C4:1 D4:1 E4:1 C4:1 | A4:.5 A4:.5 A4:.5 A4:.5 G4:1.5 F4:.5 | E4:1 D4:1 C4:2`,
    chords: 'C | C | G,C | C | C | C | G,C | C | G | C | C,G | G | C | C | F,C | G,C',
  },
  {
    id: 'we-wish-you',
    title: 'We Wish You a Merry Christmas',
    bpm: 138,
    meter: [3, 4],
    pickup: 1,
    pattern: 'waltz',
    melody: `
      D4:1 |
      G4:1 G4:.5 A4:.5 G4:.5 F#4:.5 | E4:1 E4:1 E4:1 | A4:1 A4:.5 B4:.5 A4:.5 G4:.5 | F#4:1 D4:1 F#4:1 |
      B4:1 B4:.5 C5:.5 B4:.5 A4:.5 | G4:1 E4:1 D4:.5 D4:.5 | E4:1 A4:1 F#4:1 | G4:2 D4:1 |
      G4:1 G4:1 G4:1 | F#4:2 F#4:1 | G4:1 F#4:1 E4:1 | D4:2 A4:1 |
      B4:1 A4:.5 A4:.5 G4:.5 G4:.5 | r:1 D4:1 D4:.5 D4:.5 | E4:1 A4:1 F#4:1 | G4:2 D4:1 |
      G4:1 G4:.5 A4:.5 G4:.5 F#4:.5 | E4:1 E4:1 E4:1 | A4:1 A4:.5 B4:.5 A4:.5 G4:.5 | F#4:1 D4:1 F#4:1 |
      B4:1 B4:.5 C5:.5 B4:.5 A4:.5 | G4:1 E4:1 D4:.5 D4:.5 | E4:1 A4:1 F#4:1 | G4:3`,
    chords:
      'G | C | D | D | G | C | D | G | ' +
      'G | D | G | D | G | G | D | G | ' +
      'G | C | D | D | G | C | D | G',
  },
  {
    id: 'silent-night',
    title: 'Silent Night',
    bpm: 66,
    meter: [6, 8],
    pickup: 0,
    pattern: 'lullaby',
    melody: `
      G4:1.5 A4:.5 G4:1 | E4:3 | G4:1.5 A4:.5 G4:1 | E4:3 |
      D5:2 D5:1 | B4:3 | C5:2 C5:1 | G4:3 |
      A4:2 A4:1 | C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 | E4:3 |
      A4:2 A4:1 | C5:1.5 B4:.5 A4:1 | G4:1.5 A4:.5 G4:1 | E4:3 |
      D5:2 D5:1 | F5:1.5 D5:.5 B4:1 | C5:3 | E5:3 |
      C5:1.5 G4:.5 E4:1 | G4:1.5 F4:.5 D4:1 | C4:3`,
    chords: 'C | C | C | C | G | G | C | C | F | F | C | C | F | F | C | C | G | G | C | C | C | G | C',
  },
];

/** Melody bars and accompaniment chord bars for a song. */
export function songBars(song) {
  return {
    melody: parseTrack(song.melody),
    chords: song.chords.split('|').map((b) => b.trim().split(',').map((c) => c.trim())),
  };
}

/** Total length in beats (melody track). */
export function songBeats(song) {
  return songBars(song).melody.reduce((s, bar) => s + sumDur(bar), 0);
}

/**
 * Flatten a song to a sorted list of timed notes:
 *   { beat, dur, midi, track: 'melody' | 'bass', vel }
 * The melody is lifted one octave (music-box register); accompaniment stays low.
 *
 * Optional `song.barBeats`: the length in beats of each chord bar (after the pickup), for a tune
 * that changes metre (The Twelve Days of Christmas alternates 4/4 and 3/4). Without it every bar
 * is one bar of `song.meter`. Accompaniment never starts after the melody has ended, so a short
 * final bar (one that completes the pickup) gets no trailing chord.
 */
export function songEvents(song, { melodyShift = 12 } = {}) {
  const { melody, chords } = songBars(song);
  const events = [];
  let beat = 0;
  for (const bar of melody) {
    for (const n of bar) {
      if (n.midi !== null) events.push({ beat, dur: n.dur, midi: n.midi + melodyShift, track: 'melody', vel: 1 });
      beat += n.dur;
    }
  }
  const end = beat;
  const meterLen = barBeats(song.meter);
  const steps = PATTERNS[song.pattern];
  let barStart = song.pickup;
  chords.forEach((barChords, i) => {
    const len = song.barBeats ? song.barBeats[i] : meterLen;
    if (!(len > 0)) throw new Error(`Bad barBeats entry ${i} in ${song.id}`);
    for (const [off, spec] of steps) {
      if (off >= len || barStart + off >= end - EPS) continue;
      const which = Math.min(barChords.length - 1, Math.floor((off / len) * barChords.length));
      const chord = CHORDS[barChords[which]];
      if (!chord) throw new Error(`Unknown chord ${barChords[which]} in ${song.id}`);
      for (const midi of chordSpec(chord, spec)) {
        events.push({ beat: barStart + off, dur: 1, midi, track: 'bass', vel: spec === 'r' ? 0.62 : 0.4 });
      }
    }
    barStart += len;
  });
  return events.sort((a, b) => a.beat - b.beat);
}

// ---------------------------------------------------------------------------
// Levels
// ---------------------------------------------------------------------------

const MASTER_LEVEL = 0.9;
const SFX_LEVEL = 0.85;
const MUSIC_LEVEL = 0.035; // lands ~ -16..-20 dB (rms) under the sfx, measured offline
const MUSIC_REVERB_SEND = 0.4;
const REVERB_RETURN = 0.85;

// ---------------------------------------------------------------------------
// Buffers
// ---------------------------------------------------------------------------

function makeNoiseBuffers(ctx) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 2);
  const white = ctx.createBuffer(1, len, sr);
  const w = white.getChannelData(0);
  for (let i = 0; i < len; i++) w[i] = Math.random() * 2 - 1;

  const brown = ctx.createBuffer(1, len, sr);
  const b = brown.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    b[i] = last;
  }
  // make the loop seam continuous, then normalise to rms 0.5
  const tilt = b[len - 1] - b[0];
  let sum = 0;
  for (let i = 0; i < len; i++) {
    b[i] -= (tilt * i) / len;
    sum += b[i] * b[i];
  }
  const scale = 0.5 / Math.sqrt(sum / len);
  for (let i = 0; i < len; i++) b[i] *= scale;
  return { white, brown };
}

/** Warm small-room impulse response, ~1.4 s RT60, darkening as it decays. */
function makeImpulse(ctx, seconds = 1.45) {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * seconds);
  const buf = ctx.createBuffer(2, len, sr);
  const rng = mulberry32(0xd1f4);
  const pre = Math.floor(sr * 0.007);
  const taps = [0.011, 0.017, 0.023, 0.031, 0.043, 0.057];
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = pre; i < len; i++) {
      const x = (i - pre) / sr;
      const env = Math.exp(-x * 4.9) * Math.min(1, x / 0.012);
      const k = 0.75 - 0.62 * Math.min(1, x / 1.1);
      lp += ((rng() * 2 - 1) - lp) * k;
      d[i] = lp * env;
    }
    taps.forEach((tap, j) => {
      const i = Math.floor(tap * sr) + (ch ? 7 : 0);
      if (i < len) d[i] += (ch === j % 2 ? 0.9 : 0.5) * Math.pow(0.82, j);
    });
  }
  return buf;
}

function makeLimiterCurve() {
  // linear to 0.6, then a soft knee that tops out below 0.9: safety net for kids' speakers
  const n = 2048;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    const y = a < 0.6 ? a : 0.6 + 0.3 * Math.tanh((a - 0.6) / 0.3);
    c[i] = Math.sign(x) * y;
  }
  return c;
}

// ---------------------------------------------------------------------------
// Synthesis primitives. `k` is a per-voice kit: { ctx, out, pitch, bufs, panner }
// All frequencies given to primitives are multiplied by k.pitch.
// ---------------------------------------------------------------------------

function envelope(param, t, peak, a, d, hold = 0) {
  param.setValueAtTime(EPS, t);
  param.linearRampToValueAtTime(Math.max(peak, EPS * 2), t + a);
  if (hold > 0) param.setValueAtTime(Math.max(peak, EPS * 2), t + a + hold);
  param.exponentialRampToValueAtTime(EPS, t + a + hold + d);
}

const safeFreq = (k, f) => clamp(f, 20, k.ctx.sampleRate * 0.45);

/** Oscillator with attack/exp-decay envelope and optional exponential pitch glide + vibrato. */
function tone(k, t, o) {
  const { ctx } = k;
  const a = o.a ?? 0.003;
  const d = o.d ?? 0.1;
  const hold = o.hold ?? 0;
  const osc = ctx.createOscillator();
  osc.type = o.type || 'sine';
  const f = safeFreq(k, o.f * k.pitch);
  osc.frequency.setValueAtTime(f, t);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(safeFreq(k, o.f2 * k.pitch), t + (o.glide ?? a + hold + d));
  const g = ctx.createGain();
  envelope(g.gain, t, o.peak ?? 0.3, a, d, hold);
  osc.connect(g);
  g.connect(o.dest || k.out);
  const end = t + a + hold + d + 0.04;
  osc.start(t);
  osc.stop(end);
  if (o.vib) {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = o.vib.rate;
    const lg = ctx.createGain();
    lg.gain.value = f * o.vib.depth;
    lfo.connect(lg);
    lg.connect(osc.frequency);
    lfo.start(t);
    lfo.stop(end);
  }
  return { osc, g, end };
}

function bandCompensation(type, f, q, sr) {
  const nyq = sr / 2;
  let bw = nyq;
  if (type === 'bandpass') bw = (f / (q || 1)) * 1.57;
  else if (type === 'lowpass') bw = f * 1.2;
  else if (type === 'highpass') bw = Math.max(nyq - f, nyq * 0.1);
  return clamp(Math.sqrt(nyq / bw), 1, 12);
}

/**
 * Filtered noise burst. filters: [{ type, f, f2?, q?, q2?, sweep? }] chained in order.
 * White noise is gain-compensated for the filter bandwidth so `peak` is roughly the loudness
 * you would get from unfiltered noise.
 */
function noise(k, t, o) {
  const { ctx } = k;
  const a = o.a ?? 0.003;
  const d = o.d ?? 0.1;
  const hold = o.hold ?? 0;
  const end = t + a + hold + d;
  const src = ctx.createBufferSource();
  src.buffer = k.bufs[o.kind || 'white'];
  src.loop = true;
  let node = src;
  let comp = 1;
  for (const fl of o.filters || []) {
    const bq = ctx.createBiquadFilter();
    bq.type = fl.type;
    const f1 = safeFreq(k, fl.f * k.pitch);
    bq.frequency.setValueAtTime(f1, t);
    let f2 = f1;
    if (fl.f2) {
      f2 = safeFreq(k, fl.f2 * k.pitch);
      bq.frequency.exponentialRampToValueAtTime(f2, t + (fl.sweep ?? a + hold + d));
    }
    bq.Q.setValueAtTime(fl.q ?? 1, t);
    if (fl.q2) bq.Q.linearRampToValueAtTime(fl.q2, t + (fl.sweep ?? a + hold + d));
    node.connect(bq);
    node = bq;
    if (o.kind !== 'brown' && o.comp !== false) {
      comp *= bandCompensation(fl.type, Math.sqrt(f1 * f2), fl.q, ctx.sampleRate);
    }
  }
  const g = ctx.createGain();
  envelope(g.gain, t, (o.peak ?? 0.3) * comp, a, d, hold);
  node.connect(g);
  g.connect(o.dest || k.out);
  src.start(t, Math.random() * 1.2);
  src.stop(end + 0.04);
  return { g, end };
}

// [frequency ratio, amplitude, decay multiplier]
const MUSIC_BOX = [[1, 1, 1], [2.0, 0.3, 0.55], [3.0, 0.1, 0.32], [5.43, 0.06, 0.12]];
const GLOCK = [[1, 1, 1], [2.756, 0.32, 0.5], [5.404, 0.12, 0.28], [8.93, 0.05, 0.16]];
const CHIME = [[1, 1, 1], [2.01, 0.34, 0.6], [3.99, 0.14, 0.35], [2.76, 0.1, 0.4]];

/** A struck bell / celesta / music-box tooth: a few sine partials, fast attack, long decay. */
function bell(k, t, f, { peak = 0.3, decay = 1, parts = GLOCK, attack = 0.002 } = {}) {
  const { ctx } = k;
  for (const [ratio, amp, dm] of parts) {
    const pf = f * ratio * k.pitch;
    if (pf > ctx.sampleRate * 0.42) continue;
    const osc = ctx.createOscillator();
    osc.frequency.value = pf * (1 + (Math.random() - 0.5) * 0.0012);
    const g = ctx.createGain();
    const d = decay * dm;
    envelope(g.gain, t, peak * amp, attack, d);
    osc.connect(g);
    g.connect(k.out);
    osc.start(t);
    osc.stop(t + attack + d + 0.04);
  }
}

// --- reusable physical sounds ----------------------------------------------

/** One knuckle-on-wood knock: hollow body thump + click + resonant ring. */
function woodKnock(k, t, { level = 1, f = jit(190, 0.1), decay = 0.09 } = {}) {
  tone(k, t, { f: f * 1.3, f2: f * 0.78, glide: 0.05, d: decay, peak: 0.5 * level, a: 0.001 });
  tone(k, t, { type: 'triangle', f: f * 2.35, f2: f * 2.0, glide: 0.04, d: decay * 0.45, peak: 0.14 * level, a: 0.001 });
  noise(k, t, { a: 0.0006, d: 0.028, peak: 0.16 * level, filters: [{ type: 'bandpass', f: jit(1300, 0.15), q: 1.4 }] });
  noise(k, t, { a: 0.001, d: decay * 1.3, peak: 0.1 * level, filters: [{ type: 'bandpass', f: f * 3.4, q: 9 }] });
}

/** Tiny brass latch/hinge clink: inharmonic metal partials + a hard click. */
function clink(k, t, level = 1) {
  const base = jit(3150, 0.05);
  tone(k, t, { f: base, d: 0.11, peak: 0.1 * level, a: 0.0006 });
  tone(k, t, { f: base * 1.52, d: 0.075, peak: 0.07 * level, a: 0.0006 });
  tone(k, t, { f: base * 2.19, d: 0.05, peak: 0.04 * level, a: 0.0006 });
  noise(k, t, { a: 0.0004, d: 0.008, peak: 0.12 * level, filters: [{ type: 'highpass', f: 4200, q: 0.7 }] });
}

/** Sleigh-bell shake: many short strikes of detuned, inharmonic high bell partials. */
function jingleShake(k, t, { strikes = 18, span = 0.5, level = 1 } = {}) {
  const bases = [2380, 2790, 3260, 3810];
  const parts = [[1, 1, 0.16], [1.51, 0.6, 0.11], [2.27, 0.35, 0.08], [3.4, 0.18, 0.05]];
  for (let i = 0; i < strikes; i++) {
    const x = clamp((i + rnd(-0.3, 0.3)) / strikes, 0, 1);
    const ti = t + x * span;
    const swell = Math.pow(Math.sin(Math.PI * clamp(x * 0.9 + 0.05, 0, 1)), 0.6);
    const lvl = level * swell * rnd(0.45, 1);
    const base = pick(bases) * jit(1, 0.012);
    const ring = i >= strikes - 3 ? 1.8 : 1;
    for (const [r, a, d] of parts) {
      tone(k, ti, { f: base * r, d: d * ring * rnd(0.8, 1.4), peak: 0.07 * lvl * a, a: 0.0008 });
    }
    noise(k, ti, { a: 0.0004, d: 0.014, peak: 0.05 * lvl, filters: [{ type: 'highpass', f: 5500, q: 0.7 }] });
  }
}

function twinkle(k, t, level = 1) {
  tone(k, t, { f: rnd(3200, 7200), d: rnd(0.05, 0.13), peak: 0.035 * level, a: 0.001 });
}

/** Stick-slip door-hinge creak: saw pulse train (irregular rate) through a moving resonant band-pass. */
function creakSound(k, t, o) {
  const { ctx } = k;
  const p = k.pitch;
  const dur = o.dur;
  const n = Math.max(4, Math.round(dur / 0.024));

  const saw = ctx.createOscillator();
  saw.type = 'sawtooth';
  for (let i = 0; i <= n; i++) {
    const x = i / n;
    const base = o.r0 * Math.pow(o.r1 / o.r0, Math.pow(x, 1.2));
    const slip = Math.random() < 0.08 ? 0.5 : 1;
    saw.frequency.setValueAtTime(safeFreq(k, base * (1 + rnd(-0.3, 0.3)) * slip * p), t + x * dur);
  }

  const breath = ctx.createBufferSource();
  breath.buffer = k.bufs.white;
  breath.loop = true;
  const breathGain = ctx.createGain();
  breathGain.gain.value = 0.35;
  breath.connect(breathGain);

  const pre = ctx.createGain();
  saw.connect(pre);
  breathGain.connect(pre);

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = o.q ?? 7;
  bp.frequency.setValueAtTime(safeFreq(k, o.f0 * p), t);
  bp.frequency.exponentialRampToValueAtTime(safeFreq(k, o.f1 * p), t + dur);

  const bp2 = ctx.createBiquadFilter(); // brassy hinge squeak above the wood
  bp2.type = 'bandpass';
  bp2.Q.value = 14;
  bp2.frequency.setValueAtTime(safeFreq(k, o.f0 * 2.7 * p), t);
  bp2.frequency.exponentialRampToValueAtTime(safeFreq(k, o.f1 * 2.7 * p), t + dur);
  const squeak = ctx.createGain();
  squeak.gain.value = o.squeak ?? 0.45;

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(EPS, t);
  const seg = 0.055;
  const m = Math.max(3, Math.floor(dur / seg));
  for (let j = 1; j <= m; j++) {
    const x = j / m;
    const shape = Math.min(1, x / 0.1) * Math.min(1, (1 - x) / (o.tail ?? 0.25));
    amp.gain.linearRampToValueAtTime(Math.max(EPS, o.level * shape * rnd(0.35, 1)), t + x * dur);
  }
  amp.gain.linearRampToValueAtTime(EPS, t + dur + 0.02);

  pre.connect(bp);
  bp.connect(amp);
  pre.connect(bp2);
  bp2.connect(squeak);
  squeak.connect(amp);
  amp.connect(k.out);

  const end = t + dur + 0.06;
  saw.start(t);
  saw.stop(end);
  breath.start(t, Math.random());
  breath.stop(end);
  return end;
}

// ---------------------------------------------------------------------------
// The sound effects. Each entry: { send (reverb), gain (loudness trim), play(k, t) }
// ---------------------------------------------------------------------------

const VOICES = {
  creak: {
    send: 0.18,
    gain: 2.8,
    play(k, t) {
      const dur = jit(0.7, 0.1);
      creakSound(k, t, { dur, r0: jit(62, 0.15), r1: jit(105, 0.15), f0: jit(520, 0.1), f1: jit(930, 0.1), level: 1.1 });
      woodKnock(k, t + dur - 0.03, { level: 0.5, f: jit(215, 0.08), decay: 0.07 });
    },
  },

  creakSlow: {
    send: 0.3,
    gain: 2.6,
    play(k, t) {
      const dur = jit(1.8, 0.06);
      creakSound(k, t, { dur, r0: jit(36, 0.1), r1: jit(135, 0.1), f0: jit(290, 0.08), f1: jit(1500, 0.08), level: 1.2, tail: 0.3, q: 8 });
      // comedic rising squeal over the last third
      tone(k, t + dur * 0.62, { f: 1700, f2: 2900, glide: dur * 0.4, a: dur * 0.2, d: dur * 0.2, peak: 0.035, vib: { rate: 6.5, depth: 0.012 } });
      woodKnock(k, t + dur - 0.03, { level: 0.3, f: jit(230, 0.06), decay: 0.06 });
    },
  },

  rattle: {
    send: 0.15,
    gain: 1.5,
    play(k, t) {
      const levels = [0.8, 1, 0.85];
      let at = t;
      for (let i = 0; i < 3; i++) {
        woodKnock(k, at, { level: levels[i] * rnd(0.85, 1), f: jit(205, 0.08) * (i === 1 ? 1.07 : 1), decay: 0.07 });
        noise(k, at + 0.012, { a: 0.002, d: 0.05, peak: 0.05, filters: [{ type: 'bandpass', f: jit(2400, 0.2), q: 4 }] });
        at += rnd(0.075, 0.11);
      }
      clink(k, at + rnd(0.02, 0.05), 0.9);
    },
  },

  thud: {
    send: 0.18,
    gain: 2.6,
    play(k, t) {
      tone(k, t, { f: jit(110, 0.08), f2: 48, glide: 0.14, d: 0.24, peak: 0.55, a: 0.002 });
      noise(k, t, { kind: 'brown', a: 0.001, d: 0.15, peak: 0.55, filters: [{ type: 'lowpass', f: 420, q: 0.7 }] });
      woodKnock(k, t, { level: 0.55, f: jit(170, 0.1), decay: 0.08 });
      woodKnock(k, t + 0.085, { level: 0.18, f: jit(180, 0.1), decay: 0.05 });
    },
  },

  crash: {
    send: 0.22,
    gain: 1.2,
    play(k, t) {
      // hinge gives way, then slab hits the floor and bounces with ever shorter gaps
      noise(k, t, { a: 0.0005, d: 0.02, peak: 0.25, filters: [{ type: 'highpass', f: 1800, q: 0.7 }] });
      let at = t + 0.06;
      let gap = rnd(0.16, 0.19);
      let lvl = 1;
      tone(k, at, { f: 85, f2: 45, glide: 0.2, d: 0.34, peak: 0.55, a: 0.002 });
      [168, 291, 455].forEach((f, i) => tone(k, at, { f: jit(f, 0.04), d: 0.16 - i * 0.03, peak: 0.1 - i * 0.02, a: 0.001 }));
      for (let i = 0; i < 7; i++) {
        woodKnock(k, at, { level: lvl * rnd(0.85, 1), f: rnd(130, 220), decay: 0.06 + 0.05 * lvl });
        noise(k, at + 0.02, { a: 0.003, d: 0.08, peak: 0.07 * lvl, filters: [{ type: 'bandpass', f: rnd(900, 1800), q: 1.2 }] });
        at += gap;
        gap *= rnd(0.66, 0.74);
        lvl *= rnd(0.58, 0.66);
      }
      for (let i = 0; i < 5; i++) { // final skitter
        woodKnock(k, at, { level: 0.1 * Math.pow(0.8, i), f: rnd(300, 480), decay: 0.03 });
        at += 0.035 * Math.pow(0.8, i) + 0.012;
      }
    },
  },

  boing: {
    send: 0.22,
    gain: 1.7,
    play(k, t) {
      const dur = 0.85;
      const N = 220;
      const f0 = jit(150, 0.08) * k.pitch;
      const rate = jit(8.5, 0.08);
      const freq = new Float32Array(N);
      const amp = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const x = (i / (N - 1)) * dur;
        const oct = 1.25 * Math.exp(-x / 0.3) * Math.sin(TAU * rate * x - 0.5);
        freq[i] = clamp(f0 * Math.pow(2, oct) * (1 + 0.2 * (1 - Math.exp(-x / 0.2))), 40, 4000);
        const wob = 1 + 0.3 * Math.sin(TAU * rate * x - 0.5);
        amp[i] = Math.max(EPS, 0.42 * Math.exp(-x / 0.4) * wob * Math.min(1, (dur - x) / 0.09) * Math.min(1, x / 0.004));
      }
      const { ctx } = k;
      const o1 = ctx.createOscillator();
      o1.type = 'triangle';
      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o1.frequency.setValueCurveAtTime(freq, t, dur);
      const freq2 = freq.map((v) => v * 2.003);
      o2.frequency.setValueCurveAtTime(freq2, t, dur);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 3;
      lp.frequency.setValueAtTime(900, t);
      lp.frequency.exponentialRampToValueAtTime(2600, t + 0.25);
      lp.frequency.exponentialRampToValueAtTime(1400, t + dur);
      const g = ctx.createGain();
      g.gain.setValueCurveAtTime(amp, t, dur);
      const g2 = ctx.createGain();
      g2.gain.value = 0.3;
      o1.connect(lp);
      o2.connect(g2);
      g2.connect(lp);
      lp.connect(g);
      g.connect(k.out);
      o1.start(t); o1.stop(t + dur + 0.03);
      o2.start(t); o2.stop(t + dur + 0.03);
      noise(k, t, { a: 0.001, d: 0.02, peak: 0.07, filters: [{ type: 'bandpass', f: 1800, q: 3 }] });
    },
  },

  pop: {
    send: 0.2,
    gain: 3.8,
    play(k, t) {
      tone(k, t, { f: jit(780, 0.06), f2: jit(300, 0.06), glide: 0.045, d: 0.1, peak: 0.45, a: 0.001 });
      tone(k, t, { f: jit(1250, 0.06), f2: 520, glide: 0.03, d: 0.05, peak: 0.16, a: 0.001 });
      noise(k, t, { a: 0.0005, d: 0.014, peak: 0.2, filters: [{ type: 'bandpass', f: 2400, q: 0.9 }] });
      noise(k, t + 0.006, { a: 0.001, d: 0.12, peak: 0.1, filters: [{ type: 'bandpass', f: jit(650, 0.1), q: 10 }] });
    },
  },

  whoosh: {
    send: 0.12,
    gain: 1.2,
    play(k, t) {
      noise(k, t, { a: 0.26, d: 0.34, peak: 0.3, filters: [{ type: 'bandpass', f: 260, f2: 3400, q: 1.0, q2: 2.0 }] });
      noise(k, t, { kind: 'brown', a: 0.22, d: 0.38, peak: 0.35, filters: [{ type: 'lowpass', f: 500, f2: 1400, q: 0.7 }] });
      noise(k, t + 0.04, { a: 0.3, d: 0.26, peak: 0.12, filters: [{ type: 'highpass', f: 2500, f2: 5200, q: 0.7 }] });
      if (k.panner) {
        const base = k.panner.pan.value;
        k.panner.pan.setValueAtTime(clamp(base - 0.35, -1, 1), t);
        k.panner.pan.linearRampToValueAtTime(clamp(base + 0.35, -1, 1), t + 0.65);
      }
    },
  },

  sparkle: {
    send: 0.45,
    gain: 1.5,
    play(k, t) {
      const penta = [0, 2, 4, 7, 9];
      const root = pick([72, 74, 76, 69]);
      const n = 9;
      let at = t;
      for (let i = 0; i < n; i++) {
        const midi = root + penta[i % 5] + 12 * Math.floor(i / 5);
        const last = i === n - 1;
        bell(k, at, midiToFreq(midi), { peak: (0.16 + 0.012 * i) * rnd(0.85, 1), decay: last ? 1.0 : rnd(0.45, 0.8), parts: CHIME });
        at += rnd(0.058, 0.085) * (1 - 0.03 * i);
      }
      for (let i = 0; i < 8; i++) twinkle(k, t + rnd(0.05, 1.0), 1 - i * 0.07);
    },
  },

  jingle: {
    send: 0.35,
    gain: 5,
    play(k, t) {
      jingleShake(k, t, { strikes: 18, span: jit(0.5, 0.1), level: 1 });
    },
  },

  magic: {
    send: 0.5,
    gain: 1.2,
    play(k, t) {
      const hit = 1.15;
      // 1. rising shimmer
      noise(k, t, { a: hit - 0.03, d: 0.05, peak: 0.16, filters: [{ type: 'bandpass', f: 900, f2: 7000, q: 1.8, q2: 3, sweep: hit }] });
      [262, 330, 392].forEach((f, i) => {
        const { osc } = tone(k, t, { f: f * jit(1, 0.003), f2: f * 2, glide: hit, a: hit - 0.03, d: 0.06, peak: 0.07, type: 'sine' });
        const lfo = k.ctx.createOscillator();
        lfo.frequency.value = 9 + i * 1.7;
        const lg = k.ctx.createGain();
        lg.gain.value = f * 0.012;
        lfo.connect(lg);
        lg.connect(osc.frequency);
        lfo.start(t);
        lfo.stop(t + hit + 0.1);
      });
      // 2. accelerating arpeggio into the hit
      const penta = [0, 2, 4, 7, 9];
      const steps = 11;
      for (let i = 0; i < steps; i++) {
        const x = i / steps;
        const at = t + hit * (1 - Math.pow(1 - x, 1.7)) * 0.96;
        const midi = 72 + penta[i % 5] + 12 * Math.floor(i / 5);
        bell(k, at, midiToFreq(midi), { peak: 0.09 + 0.1 * x, decay: 0.55, parts: CHIME });
      }
      // 3. the reveal: a maj9 bell chord, warm pad underneath
      [60, 72, 76, 79, 83, 86].forEach((midi, i) => {
        bell(k, t + hit + i * 0.026, midiToFreq(midi), { peak: i === 0 ? 0.2 : 0.17, decay: 1.3 - i * 0.06, parts: GLOCK });
      });
      tone(k, t + hit, { f: 130.8, a: 0.25, d: 1.1, peak: 0.12 });
      tone(k, t + hit, { f: 196, a: 0.3, d: 1.0, peak: 0.07 });
      // 4. sleigh bells, twice, then glitter
      jingleShake(k, t + hit + 0.02, { strikes: 16, span: 0.45, level: 1 });
      jingleShake(k, t + hit + 0.5, { strikes: 12, span: 0.35, level: 0.6 });
      for (let i = 0; i < 14; i++) twinkle(k, t + hit + 0.1 + rnd(0, 1.2), 1 - i * 0.05);
    },
  },

  click: {
    send: 0.05,
    gain: 4.5,
    play(k, t) {
      tone(k, t, { type: 'triangle', f: jit(1500, 0.06), f2: 900, glide: 0.012, d: 0.03, peak: 0.2, a: 0.0008 });
      noise(k, t, { a: 0.0005, d: 0.012, peak: 0.08, filters: [{ type: 'bandpass', f: 2800, q: 1.2 }] });
    },
  },

  close: {
    send: 0.15,
    gain: 3,
    play(k, t) {
      woodKnock(k, t, { level: 0.85, f: jit(175, 0.07), decay: 0.1 });
      tone(k, t, { f: 95, f2: 60, glide: 0.1, d: 0.16, peak: 0.3, a: 0.002 });
      noise(k, t, { kind: 'brown', a: 0.001, d: 0.1, peak: 0.25, filters: [{ type: 'lowpass', f: 380, q: 0.7 }] });
      clink(k, t + 0.045, 0.5);
    },
  },

  snap: {
    send: 0.15,
    gain: 4,
    play(k, t) {
      noise(k, t, { a: 0.0004, d: 0.014, peak: 0.3, filters: [{ type: 'highpass', f: 1800, q: 0.7 }] });
      noise(k, t, { a: 0.001, d: 0.05, peak: 0.18, filters: [{ type: 'bandpass', f: 2600, f2: 500, q: 2.5 }] });
      tone(k, t, { f: jit(2650, 0.04), d: 0.18, peak: 0.1, a: 0.0006 });
      tone(k, t, { f: jit(4020, 0.04), d: 0.1, peak: 0.06, a: 0.0006 });
      tone(k, t, { f: jit(1890, 0.04), d: 0.24, peak: 0.07, a: 0.0006 });
      woodKnock(k, t + 0.035, { level: 0.4, f: jit(140, 0.08), decay: 0.09 });
    },
  },
};

export const SFX_VOICES = VOICES;
export const SFX_NAMES = Object.freeze(Object.keys(VOICES));

// ---------------------------------------------------------------------------
// Engine: the audio graph + sfx player + music player on any BaseAudioContext
// ---------------------------------------------------------------------------

const LOOKAHEAD = 1.0; // seconds scheduled ahead of currentTime (generous: phones stall while loading 3D)
const TICK_MS = 120;

export function createEngine(ctx, { destination, autoTick = true } = {}) {
  const dest = destination || ctx.destination;
  const bufs = makeNoiseBuffers(ctx);

  const master = ctx.createGain();
  master.gain.value = MASTER_LEVEL;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 20;
  comp.ratio.value = 2.5;
  comp.attack.value = 0.006;
  comp.release.value = 0.25;

  const limiter = ctx.createWaveShaper();
  limiter.curve = makeLimiterCurve();
  try { limiter.oversample = '2x'; } catch { /* older engines */ }

  master.connect(comp);
  comp.connect(limiter);
  limiter.connect(dest);

  const sfxBus = ctx.createGain();
  sfxBus.gain.value = SFX_LEVEL;
  sfxBus.connect(master);
  const musicBus = ctx.createGain();
  musicBus.gain.value = MUSIC_LEVEL;
  musicBus.connect(master);

  // shared reverb: two send inputs (scaled like their buses) -> convolver -> highpass -> master
  const convolver = ctx.createConvolver();
  convolver.buffer = makeImpulse(ctx);
  const verbHP = ctx.createBiquadFilter();
  verbHP.type = 'highpass';
  verbHP.frequency.value = 200;
  const verbReturn = ctx.createGain();
  verbReturn.gain.value = REVERB_RETURN;
  const sfxVerbIn = ctx.createGain();
  sfxVerbIn.gain.value = SFX_LEVEL;
  const musicVerbIn = ctx.createGain();
  musicVerbIn.gain.value = MUSIC_LEVEL;
  sfxVerbIn.connect(convolver);
  musicVerbIn.connect(convolver);
  convolver.connect(verbHP);
  verbHP.connect(verbReturn);
  verbReturn.connect(master);

  function sfx(name, { volume = 1, pan = 0, pitch = 1, delay = 0 } = {}, startAt) {
    const def = VOICES[name];
    if (!def) return false;
    const vol = Number.isFinite(+volume) ? clamp(+volume, 0, 2) : 1;
    const pn = Number.isFinite(+pan) ? clamp(+pan, -1, 1) : 0;
    const pt = Number.isFinite(+pitch) && +pitch > 0 ? clamp(+pitch, 0.25, 4) : 1;
    const dl = Number.isFinite(+delay) ? Math.max(0, +delay) : 0;
    const t = (startAt ?? ctx.currentTime) + 0.012 + dl;

    const input = ctx.createGain();
    input.gain.value = vol * def.gain;
    let tail = input;
    let panner = null;
    if (typeof ctx.createStereoPanner === 'function') {
      panner = ctx.createStereoPanner();
      panner.pan.value = pn;
      input.connect(panner);
      tail = panner;
    }
    tail.connect(sfxBus);
    if (def.send > 0) {
      const send = ctx.createGain();
      send.gain.value = def.send;
      tail.connect(send);
      send.connect(sfxVerbIn);
    }
    def.play({ ctx, out: input, pitch: pt, bufs, panner }, t);
    return true;
  }

  function setMuted(muted, immediate = false) {
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    const target = muted ? 0 : MASTER_LEVEL;
    if (immediate) master.gain.setValueAtTime(target, now);
    else master.gain.setTargetAtTime(target, now, 0.07);
  }

  const music = createMusic(ctx, { bufs, musicBus, musicVerbIn, autoTick });

  function dispose() {
    music.dispose();
    try { master.disconnect(); } catch { /* ignore */ }
  }

  return { ctx, master, sfxBus, musicBus, sfx, setMuted, music, dispose };
}

// ---------------------------------------------------------------------------
// Music: music-box carols on a lookahead scheduler
// ---------------------------------------------------------------------------

function createMusic(ctx, { bufs, musicBus, musicVerbIn, autoTick }) {
  const eventCache = new Map();
  const eventsFor = (song) => {
    if (!eventCache.has(song.id)) eventCache.set(song.id, { events: songEvents(song), beats: songBeats(song) });
    return eventCache.get(song.id);
  };

  let session = null; // { input, send }
  let timer = null;
  let playing = false;
  let cur = null; // song currently being scheduled
  let nextStart = 0;
  let order = [];
  let lastId = null;
  let forcedId = null;

  function nextSongId() {
    if (forcedId) {
      const id = forcedId;
      forcedId = null;
      lastId = id;
      return id;
    }
    if (order.length === 0) {
      order = SONGS.map((s) => s.id);
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      if (order.length > 1 && order[0] === lastId) order.push(order.shift());
    }
    lastId = order.shift();
    return lastId;
  }

  function makeSession() {
    const input = ctx.createGain();
    input.gain.value = 1;
    input.connect(musicBus);
    const send = ctx.createGain();
    send.gain.value = MUSIC_REVERB_SEND;
    input.connect(send);
    send.connect(musicVerbIn);
    return { input, send };
  }

  function playNote(k, t, ev) {
    const f = midiToFreq(ev.midi);
    const decay = clamp(2.5 * Math.sqrt(440 / f), 0.7, 2.6) * (ev.track === 'bass' ? 0.8 : 1) * (0.85 + Math.min(ev.dur, 4) * 0.06);
    bell(k, t, f, { peak: 0.42 * ev.vel, decay, parts: MUSIC_BOX });
  }

  const kit = (s = session) => ({ ctx, out: s.input, pitch: 1, bufs, panner: null });

  /**
   * Schedule a whole song at once starting at t0 on its own session. Returns the end time.
   * `id` is an id from SONGS or a song object; `part` = { from, to } in beats plays only that stretch.
   */
  function scheduleSong(id, t0, part = null) {
    const song = id && typeof id === 'object' ? id : SONGS.find((s) => s.id === id);
    if (!song) return 0;
    let { events, beats } = song === id ? { events: songEvents(song), beats: songBeats(song) } : eventsFor(song);
    if (part) {
      events = songPart(events, part.from, part.to);
      beats = part.to - part.from;
    }
    const k = kit(makeSession());
    for (const ev of events) playNote(k, t0 + ev.beat * (60 / song.bpm) + rnd(0, 0.006), ev);
    return t0 + beats * (60 / song.bpm);
  }

  function tick() {
    if (!playing || !session || ctx.state === 'closed') return;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const horizon = now + LOOKAHEAD;
    if (!cur && nextStart <= horizon) {
      const id = nextSongId();
      const song = SONGS.find((s) => s.id === id);
      const { events, beats } = eventsFor(song);
      cur = { song, events, beats, i: 0, t0: Math.max(nextStart, now + 0.05), spb: 60 / song.bpm };
    }
    if (cur) {
      const k = kit();
      while (cur.i < cur.events.length) {
        const ev = cur.events[cur.i];
        const t = cur.t0 + ev.beat * cur.spb;
        if (t > horizon) break;
        playNote(k, Math.max(t + rnd(0, 0.006), now), ev);
        cur.i++;
      }
      if (cur.i >= cur.events.length) {
        nextStart = cur.t0 + cur.beats * cur.spb + rnd(3.5, 5.5);
        cur = null;
      }
    }
  }

  function start() {
    if (playing) return;
    playing = true;
    session = makeSession();
    cur = null;
    nextStart = ctx.currentTime + 0.4;
    if (autoTick) {
      tick();
      timer = setInterval(tick, TICK_MS);
    }
  }

  function stop() {
    if (!playing) return;
    playing = false;
    cur = null;
    if (timer) clearInterval(timer);
    timer = null;
    const old = session;
    session = null;
    if (old) {
      const now = ctx.currentTime;
      old.input.gain.cancelScheduledValues(now);
      old.input.gain.setTargetAtTime(0, now, 0.08);
      setTimeout(() => {
        try { old.input.disconnect(); old.send.disconnect(); } catch { /* ignore */ }
      }, 900);
    }
  }

  function playSong(id) {
    if (!SONGS.some((s) => s.id === id)) return false;
    stop();
    forcedId = id;
    start();
    return true;
  }

  return {
    start,
    stop,
    tick,
    playSong,
    scheduleSong,
    get playing() { return playing; },
    dispose: stop,
  };
}

// ---------------------------------------------------------------------------
// createAudio: the object the page uses
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'dlphn-advent-audio';

function safeStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

function loadPrefs(storage) {
  const prefs = { muted: false, musicOn: true };
  try {
    const raw = storage && storage.getItem(STORAGE_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      if (typeof o.muted === 'boolean') prefs.muted = o.muted;
      if (typeof o.musicOn === 'boolean') prefs.musicOn = o.musicOn;
    }
  } catch { /* corrupt or blocked storage: defaults */ }
  return prefs;
}

const pageHidden = () => typeof document !== 'undefined' && document.hidden === true;

export function createAudio(options = {}) {
  const storage = options.storage !== undefined ? options.storage : safeStorage();
  const prefs = loadPrefs(storage);
  let muted = prefs.muted;
  let musicOn = prefs.musicOn;
  let ctx = null;
  let engine = null;
  let disposed = false;
  let wired = false;
  let retryArmed = false;

  const save = () => {
    try { storage && storage.setItem(STORAGE_KEY, JSON.stringify({ muted, musicOn })); } catch { /* ignore */ }
  };

  const ctor = () => options.AudioContextClass || globalThis.AudioContext || globalThis.webkitAudioContext;

  function resumeCtx() {
    if (!ctx || disposed || pageHidden() || ctx.state === 'closed' || ctx.state === 'running') return;
    try {
      const p = ctx.resume();
      if (p && typeof p.then === 'function') {
        p.then(() => { if (ctx && ctx.state !== 'running') armRetry(); }, armRetry);
      }
    } catch { armRetry(); }
  }

  // iOS can leave the context suspended/interrupted (calls, silent switch); retry on the next gesture.
  function armRetry() {
    if (retryArmed || disposed || typeof window === 'undefined' || !window.addEventListener) return;
    retryArmed = true;
    const events = ['pointerdown', 'touchend', 'keydown'];
    const fire = () => {
      events.forEach((e) => window.removeEventListener(e, fire, true));
      retryArmed = false;
      resumeCtx();
    };
    events.forEach((e) => window.addEventListener(e, fire, true));
  }

  function onVisibility() {
    if (!ctx || disposed) return;
    try {
      if (pageHidden()) {
        const p = ctx.suspend();
        if (p && p.catch) p.catch(() => {});
      } else {
        resumeCtx();
      }
    } catch { /* ignore */ }
  }

  function wire() {
    if (wired) return;
    wired = true;
    if (typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', onVisibility);
    }
    if (ctx.addEventListener) {
      ctx.addEventListener('statechange', () => {
        if (!disposed && ctx && ctx.state !== 'running' && ctx.state !== 'closed' && !pageHidden()) armRetry();
      });
    }
  }

  function unlock() {
    if (disposed) return;
    try {
      if (!ctx) {
        const AC = ctor();
        if (!AC) return;
        try { ctx = new AC({ latencyHint: 'interactive' }); } catch { ctx = new AC(); }
        engine = createEngine(ctx);
        engine.setMuted(muted, true);
        wire();
        try { // iOS unlock kick: play one silent sample inside the gesture
          const b = ctx.createBuffer(1, 1, 22050);
          const s = ctx.createBufferSource();
          s.buffer = b;
          s.connect(ctx.destination);
          s.start(0);
        } catch { /* ignore */ }
      }
      resumeCtx();
      if (musicOn && !pageHidden()) engine.music.start();
    } catch {
      /* audio must never break the page */
    }
  }

  function sfx(name, opts) {
    try {
      if (!engine || !ctx || muted || disposed || ctx.state === 'closed' || pageHidden()) return;
      engine.sfx(name, opts || {});
    } catch { /* fire and forget */ }
  }

  function setMuted(v) {
    muted = !!v;
    save();
    try { engine && engine.setMuted(muted); } catch { /* ignore */ }
  }

  function setMusicOn(v) {
    musicOn = !!v;
    save();
    try {
      if (!engine) return;
      if (musicOn) { if (!pageHidden()) engine.music.start(); } else engine.music.stop();
    } catch { /* ignore */ }
  }

  function playSong(id) {
    try { return !!engine && engine.music.playSong(id); } catch { return false; }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    try { engine && engine.dispose(); } catch { /* ignore */ }
    try {
      if (typeof document !== 'undefined' && document.removeEventListener) {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    } catch { /* ignore */ }
    try { const p = ctx && ctx.close(); if (p && p.catch) p.catch(() => {}); } catch { /* ignore */ }
    engine = null;
    ctx = null;
  }

  return {
    unlock,
    sfx,
    setMuted,
    setMusicOn,
    playSong,
    dispose,
    get muted() { return muted; },
    get musicOn() { return musicOn; },
    get unlocked() { return !!ctx; },
    get state() { return ctx ? ctx.state : 'locked'; },
  };
}

// ---------------------------------------------------------------------------
// Rendering a song on its own (the carol quiz behind a door)
// ---------------------------------------------------------------------------

/**
 * The notes of [from, to) beats, moved to start at beat 0 (pure). A note that runs past `to` is
 * shortened to end there; accompaniment that started before `from` is left out.
 */
export function songPart(events, from, to) {
  const e = 1e-9;
  return events
    .filter((ev) => ev.beat >= from - e && ev.beat < to - e)
    .map((ev) => ({ ...ev, beat: ev.beat - from, dur: Math.min(ev.dur, to - ev.beat) }));
}

const SOLO_MUSIC_LEVEL = 0.5; // a song played on its own, not under the page; peak-normalised afterwards

/**
 * Render a song (or the part from..to, in beats) to a mono AudioBuffer with the music-box voice,
 * faster than real time. Needs OfflineAudioContext (any browser that runs the calendar).
 */
export async function renderSong(song, { from = 0, to = null, sampleRate = 44100, tail = 2.6 } = {}) {
  const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!OAC) throw new Error('no OfflineAudioContext');
  const end = to ?? songBeats(song);
  const lead = 0.08;
  const seconds = lead + ((end - from) * 60) / song.bpm + tail;
  const ctx = new OAC(1, Math.ceil(seconds * sampleRate), sampleRate);
  const engine = createEngine(ctx, { autoTick: false });
  engine.musicBus.gain.value = SOLO_MUSIC_LEVEL;
  engine.music.scheduleSong(song, lead, { from, to: end });
  return ctx.startRendering();
}
