import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import {
  CHORDS,
  PATTERNS,
  SFX_NAMES,
  SFX_VOICES,
  SONGS,
  barBeats,
  createAudio,
  createEngine,
  midiToFreq,
  noteToFreq,
  noteToMidi,
  parseTrack,
  songBars,
  songBeats,
  songEvents,
} from '../../advent/src/audio.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const audioSource = path.resolve(here, '../../advent/src/audio.js');

const EXPECTED_SFX = [
  'creak', 'creakSlow', 'rattle', 'thud', 'crash', 'boing', 'pop',
  'whoosh', 'sparkle', 'jingle', 'magic', 'click', 'close', 'snap',
];

// ---------------------------------------------------------------------------
// Pure note data
// ---------------------------------------------------------------------------

test('note helpers', () => {
  assert.equal(noteToMidi('C4'), 60);
  assert.equal(noteToMidi('A4'), 69);
  assert.equal(noteToMidi('F#4'), 66);
  assert.equal(noteToMidi('Bb3'), 58);
  assert.equal(noteToMidi('B3'), 59);
  assert.equal(noteToFreq('A4'), 440);
  assert.ok(Math.abs(noteToFreq('C4') - 261.6256) < 0.001);
  assert.ok(Math.abs(midiToFreq(81) - 880) < 1e-9);
  assert.throws(() => noteToMidi('H4'));
  assert.throws(() => parseTrack('C4:0'));
  assert.deepEqual(parseTrack('E4:1 r:.5 | C4:2'), [
    [{ midi: 64, dur: 1 }, { midi: null, dur: 0.5 }],
    [{ midi: 60, dur: 2 }],
  ]);
  assert.equal(barBeats([4, 4]), 4);
  assert.equal(barBeats([3, 4]), 3);
  assert.equal(barBeats([6, 8]), 3);
});

test('there are the four expected carols', () => {
  assert.deepEqual(SONGS.map((s) => s.id).sort(), ['deck-the-halls', 'jingle-bells', 'silent-night', 'we-wish-you']);
});

for (const song of SONGS) {
  test(`song "${song.id}": notes parse to finite frequencies and positive durations`, () => {
    const { melody } = songBars(song);
    assert.ok(melody.length >= 8, 'a real tune, not a fragment');
    for (const bar of melody) {
      for (const n of bar) {
        assert.ok(Number.isFinite(n.dur) && n.dur > 0, `duration ${n.dur}`);
        if (n.midi !== null) {
          const f = midiToFreq(n.midi);
          assert.ok(Number.isFinite(f) && f > 100 && f < 2000, `freq ${f}`);
        }
      }
    }
    const events = songEvents(song);
    assert.ok(events.length > 40);
    let prev = -1;
    for (const ev of events) {
      assert.ok(Number.isFinite(ev.beat) && ev.beat >= prev, 'sorted, finite beats');
      prev = ev.beat;
      assert.ok(ev.dur > 0 && Number.isFinite(midiToFreq(ev.midi)));
      assert.ok(ev.vel > 0 && ev.vel <= 1);
      assert.ok(ev.track === 'melody' || ev.track === 'bass');
    }
    assert.ok(events.some((e) => e.track === 'melody') && events.some((e) => e.track === 'bass'));
  });

  test(`song "${song.id}": bars add up to the time signature`, () => {
    const len = barBeats(song.meter);
    const { melody, chords } = songBars(song);
    const sum = (bar) => bar.reduce((s, n) => s + n.dur, 0);
    melody.forEach((bar, i) => {
      const expected = i === 0 && song.pickup > 0 ? song.pickup : len;
      assert.ok(Math.abs(sum(bar) - expected) < 1e-9, `bar ${i + 1} is ${sum(bar)} beats, expected ${expected}`);
    });
    const fullBars = melody.length - (song.pickup > 0 ? 1 : 0);
    assert.equal(chords.length, fullBars, 'one chord entry per full melody bar');
    for (const barChords of chords) {
      for (const c of barChords) assert.ok(CHORDS[c], `unknown chord ${c}`);
    }
    assert.ok(PATTERNS[song.pattern], 'pattern exists');
    assert.ok(Math.abs(songBeats(song) - (song.pickup + fullBars * len)) < 1e-9);
    // 3/4 and 6/8 are three-beat bars, 4/4 four
    assert.equal(len, song.meter[0] === 4 ? 4 : 3);
  });
}

// Pin the opening of every tune (note names, in order) so a stray edit is noticed, and check it ends home.
const OPENINGS = {
  'jingle-bells': 'E4 E4 E4 E4 E4 E4 E4 G4 C4 D4 E4',
  'deck-the-halls': 'G4 F4 E4 D4 C4 D4 E4 C4 D4 E4 F4 D4 E4 D4 C4 B3 C4',
  'we-wish-you': 'D4 G4 G4 A4 G4 F#4 E4 E4 E4 A4 A4 B4 A4 G4 F#4 D4 F#4 B4 B4 C5 B4 A4 G4 E4 D4 D4 E4 A4 F#4 G4',
  'silent-night': 'G4 A4 G4 E4 G4 A4 G4 E4 D5 D5 B4 C5 C5 G4',
};
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const nameOf = (m) => `${NAMES[m % 12]}${Math.floor(m / 12) - 1}`;
for (const song of SONGS) {
  test(`song "${song.id}": recognisable opening and tonic ending`, () => {
    const notes = songBars(song).melody.flat().filter((n) => n.midi !== null).map((n) => nameOf(n.midi));
    const expected = OPENINGS[song.id].split(' ');
    assert.deepEqual(notes.slice(0, expected.length), expected);
    const tonic = song.id === 'we-wish-you' ? 'G4' : 'C4';
    assert.equal(notes[notes.length - 1], tonic);
  });
}

test('Jingle Bells chorus has the famous second ending (G G F D C) and half-cadence (D G)', () => {
  const song = SONGS.find((s) => s.id === 'jingle-bells');
  const notes = songBars(song).melody.flat().filter((n) => n.midi !== null).map((n) => nameOf(n.midi));
  assert.deepEqual(notes.slice(-5), ['G4', 'G4', 'F4', 'D4', 'C4']);
  const firstHalf = songBars(song).melody.slice(0, 8).flat().map((n) => nameOf(n.midi));
  assert.deepEqual(firstHalf.slice(-2), ['D4', 'G4']);
});

// ---------------------------------------------------------------------------
// SFX table
// ---------------------------------------------------------------------------

test('SFX_NAMES matches the implemented voice table and the spec', () => {
  assert.deepEqual([...SFX_NAMES], EXPECTED_SFX);
  assert.deepEqual(Object.keys(SFX_VOICES), [...SFX_NAMES]);
  for (const name of SFX_NAMES) {
    assert.equal(typeof SFX_VOICES[name].play, 'function', name);
    assert.ok(SFX_VOICES[name].gain > 0 && SFX_VOICES[name].send >= 0, name);
  }
  assert.ok(Object.isFrozen(SFX_NAMES));
});

// ---------------------------------------------------------------------------
// createAudio without any audio support (node: no AudioContext, no document)
// ---------------------------------------------------------------------------

test('createAudio works with no AudioContext present and never throws', () => {
  const audio = createAudio({ storage: null });
  assert.equal(audio.unlocked, false);
  assert.equal(audio.state, 'locked');
  assert.doesNotThrow(() => audio.sfx('creak'));
  assert.doesNotThrow(() => audio.sfx('nope', { volume: 'x' }));
  assert.doesNotThrow(() => audio.unlock());
  assert.doesNotThrow(() => audio.unlock());
  assert.doesNotThrow(() => audio.setMuted(true));
  assert.doesNotThrow(() => audio.setMusicOn(false));
  assert.equal(audio.muted, true);
  assert.equal(audio.musicOn, false);
  assert.equal(audio.unlocked, false);
  assert.doesNotThrow(() => audio.dispose());
  assert.doesNotThrow(() => audio.dispose());
  assert.doesNotThrow(() => audio.unlock());
});

test('preferences persist to storage and survive blocked or corrupt storage', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const a = createAudio({ storage });
  assert.equal(a.muted, false);
  assert.equal(a.musicOn, true);
  a.setMuted(true);
  a.setMusicOn(false);
  assert.deepEqual(JSON.parse(store.get('dlphn-advent-audio')), { muted: true, musicOn: false });
  const b = createAudio({ storage });
  assert.equal(b.muted, true);
  assert.equal(b.musicOn, false);

  const throwing = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const c = createAudio({ storage: throwing });
  assert.doesNotThrow(() => { c.setMuted(true); c.setMusicOn(false); });
  assert.equal(c.muted, true);

  store.set('dlphn-advent-audio', '{not json');
  const d = createAudio({ storage });
  assert.equal(d.muted, false);
  assert.equal(d.musicOn, true);
});

// ---------------------------------------------------------------------------
// A minimal hand-written fake AudioContext (counts what the code builds)
// ---------------------------------------------------------------------------

function makeFakeContextClass() {
  const registry = { constructed: 0, created: {}, instances: [], gains: [] };

  function param(v = 0) {
    const p = {
      value: v,
      calls: [],
    };
    for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime', 'setValueCurveAtTime', 'cancelScheduledValues']) {
      p[m] = (...args) => {
        p.calls.push([m, ...args]);
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`non-finite arg to ${m}`);
        return p;
      };
    }
    return p;
  }

  function node(kind, params = []) {
    registry.created[kind] = (registry.created[kind] || 0) + 1;
    const n = {
      kind,
      connect: (to) => to,
      disconnect() {},
      start() {},
      stop() {},
    };
    for (const p of params) n[p] = param();
    if (kind === 'gain') registry.gains.push(n);
    return n;
  }

  class FakeAudioContext {
    constructor() {
      registry.constructed++;
      registry.instances.push(this);
      this.sampleRate = 44100;
      this.currentTime = 0;
      this.state = 'suspended';
      this.destination = node('destination');
      this.closed = false;
    }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    close() { this.state = 'closed'; this.closed = true; return Promise.resolve(); }
    addEventListener() {}
    createGain() { return node('gain', ['gain']); }
    createOscillator() { return node('oscillator', ['frequency', 'detune']); }
    createBufferSource() { return node('bufferSource', ['playbackRate']); }
    createBiquadFilter() { return node('biquad', ['frequency', 'Q', 'gain']); }
    createConvolver() { return node('convolver'); }
    createDynamicsCompressor() { return node('compressor', ['threshold', 'knee', 'ratio', 'attack', 'release']); }
    createWaveShaper() { return node('waveshaper'); }
    createStereoPanner() { return node('panner', ['pan']); }
    createBuffer(ch, len, sr) {
      return { numberOfChannels: ch, length: len, sampleRate: sr, getChannelData: () => new Float32Array(len) };
    }
  }
  return { FakeAudioContext, registry };
}

test('nothing is created before unlock(); unlock is idempotent', async () => {
  const { FakeAudioContext, registry } = makeFakeContextClass();
  const audio = createAudio({ AudioContextClass: FakeAudioContext, storage: null });
  audio.sfx('creak');
  audio.setMuted(false);
  audio.setMusicOn(true);
  assert.equal(registry.constructed, 0, 'no context before unlock');
  assert.equal(audio.state, 'locked');

  audio.unlock();
  audio.unlock();
  audio.unlock();
  assert.equal(registry.constructed, 1, 'exactly one context');
  assert.equal(audio.unlocked, true);
  await Promise.resolve();
  assert.equal(audio.state, 'running');
  audio.dispose();
  assert.equal(registry.instances[0].closed, true);
});

test('sfx: every name builds nodes; unknown name, muted and locked are silent no-ops', () => {
  const { FakeAudioContext, registry } = makeFakeContextClass();
  const audio = createAudio({ AudioContextClass: FakeAudioContext, storage: null });
  audio.setMusicOn(false);
  audio.unlock();
  const count = () => (registry.created.oscillator || 0) + (registry.created.bufferSource || 0);

  for (const name of SFX_NAMES) {
    const before = count();
    audio.sfx(name, { volume: 0.7, pan: -0.4, pitch: 1.2, delay: 0.1 });
    assert.ok(count() > before, `${name} created sources`);
  }
  const before = count();
  audio.sfx('definitelyNotASound');
  audio.sfx(undefined);
  assert.equal(count(), before, 'unknown names do nothing');

  audio.setMuted(true);
  audio.sfx('creak');
  assert.equal(count(), before, 'muted does nothing');
  audio.setMuted(false);
  audio.sfx('creak');
  assert.ok(count() > before);

  // hostile option values must not throw or schedule NaN
  assert.doesNotThrow(() => audio.sfx('boing', { volume: NaN, pan: Infinity, pitch: -3, delay: 'soon' }));
  audio.dispose();
});

test('mute is a smooth ramp on the master gain, not a hard cut', () => {
  const { FakeAudioContext, registry } = makeFakeContextClass();
  const audio = createAudio({ AudioContextClass: FakeAudioContext, storage: { getItem: () => null, setItem() {} } });
  audio.setMusicOn(false);
  audio.unlock();
  const master = registry.gains[0].gain; // first gain the engine builds is the master
  master.calls.length = 0;
  audio.setMuted(true);
  const down = master.calls.find((c) => c[0] === 'setTargetAtTime');
  assert.ok(down, 'mute uses setTargetAtTime');
  assert.equal(down[1], 0);
  assert.ok(down[3] > 0.01 && down[3] < 0.3, `time constant ${down[3]}`);
  assert.ok(!master.calls.some((c) => c[0] === 'setValueAtTime' && c[1] === 0), 'no hard cut to 0');
  master.calls.length = 0;
  audio.setMuted(false);
  const up = master.calls.find((c) => c[0] === 'setTargetAtTime');
  assert.ok(up && up[1] > 0.5, 'unmute ramps back up');
  audio.dispose();
});

test('music scheduler: lookahead scheduling off currentTime, all songs get played, gaps between', () => {
  const { FakeAudioContext, registry } = makeFakeContextClass();
  const ctx = new FakeAudioContext();
  ctx.state = 'running';
  const engine = createEngine(ctx, { autoTick: false });
  engine.music.start();
  assert.equal(engine.music.playing, true);
  const oscs = () => registry.created.oscillator || 0;
  const start = oscs();

  engine.music.tick();
  assert.ok(oscs() > start, 'notes scheduled within the lookahead window');
  const afterFirst = oscs();
  engine.music.tick(); // same time: no duplicates
  assert.equal(oscs(), afterFirst);
  ctx.currentTime = 0.5;
  engine.music.tick();
  assert.ok(oscs() > afterFirst, 'window slides with currentTime');

  // run 12 simulated minutes: we should see long stretches of notes and at least 4 silences
  let silent = 0;
  let last = oscs();
  let sawSilence = false;
  for (let t = 0.5; t < 720; t += 0.12) {
    ctx.currentTime = t;
    engine.music.tick();
    const n = oscs();
    if (n === last) silent += 0.12; else { if (silent > 2.5) sawSilence = true; silent = 0; }
    last = n;
  }
  assert.ok(sawSilence, 'a few seconds of silence between songs');
  // 12 minutes of four songs (~3 min per full round) -> thousands of partials
  assert.ok(oscs() > 5000, `scheduled ${oscs()} oscillators`);

  engine.music.stop();
  assert.equal(engine.music.playing, false);
  const stopped = oscs();
  ctx.currentTime = 800;
  engine.music.tick();
  assert.equal(oscs(), stopped, 'stopped music schedules nothing');
  engine.dispose();
});

test('music: playSong forces a specific carol and unknown ids are rejected', () => {
  const { FakeAudioContext } = makeFakeContextClass();
  const ctx = new FakeAudioContext();
  ctx.state = 'running';
  const engine = createEngine(ctx, { autoTick: false });
  assert.equal(engine.music.playSong('nope'), false);
  assert.equal(engine.music.playSong('silent-night'), true);
  assert.equal(engine.music.playing, true);
  engine.dispose();
});

// ---------------------------------------------------------------------------
// Real synthesis, rendered offline in Chromium via Playwright
// ---------------------------------------------------------------------------

let server = null;
let browser = null;
let page = null;
let browserError = null;

async function getPage() {
  if (page || browserError) return page;
  try {
    const { chromium } = await import('playwright');
    const src = fs.readFileSync(audioSource);
    server = http.createServer((req, res) => {
      if (req.url.startsWith('/audio.js')) {
        res.writeHead(200, { 'content-type': 'text/javascript' });
        res.end(src);
      } else {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end('<!doctype html><title>audio</title>');
      }
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
    page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
  } catch (err) {
    browserError = err;
    page = null;
    if (server) server.close();
  }
  return page;
}

after(async () => {
  if (browser) await browser.close();
  if (server) server.close();
});

const EXPECTED_END = {
  creak: [0.5, 1.5],
  creakSlow: [1.6, 2.8],
  rattle: [0.25, 0.9],
  thud: [0.2, 0.8],
  crash: [0.5, 1.4],
  boing: [0.7, 1.5],
  pop: [0.1, 0.8],
  whoosh: [0.45, 1.0],
  sparkle: [0.9, 1.8],
  jingle: [0.5, 1.4],
  magic: [2.0, 3.2],
  click: [0.01, 0.4],
  close: [0.2, 0.8],
  snap: [0.1, 0.8],
};

// Runs inside the browser: render `jobs` offline and return level statistics.
async function renderInPage(p, port, jobs) {
  return p.evaluate(async ({ port, jobs }) => {
    const m = await import(`http://127.0.0.1:${port}/audio.js`);
    const results = [];
    for (const job of jobs) {
      const sr = job.sampleRate || 44100;
      const ctx = new OfflineAudioContext(2, Math.ceil(sr * job.seconds), sr);
      const engine = m.createEngine(ctx, { autoTick: false });
      let musicEnd = 0;
      if (job.sfx) engine.sfx(job.sfx, job.options || {});
      if (job.song) musicEnd = engine.music.scheduleSong(job.song, 0.05);
      const buf = await ctx.startRendering();
      const L = buf.getChannelData(0);
      const R = buf.getChannelData(1);
      let peak = 0, sum = 0, finite = true, lastLoud = 0, firstLoud = -1;
      for (let i = 0; i < L.length; i++) {
        const l = L[i], r = R[i];
        if (!Number.isFinite(l) || !Number.isFinite(r)) { finite = false; continue; }
        const v = Math.max(Math.abs(l), Math.abs(r));
        if (v > peak) peak = v;
        sum += l * l + r * r;
        if (v > 0.003) { lastLoud = i; if (firstLoud < 0) firstLoud = i; }
      }
      results.push({
        job: job.sfx || job.song,
        peak,
        rms: Math.sqrt(sum / (2 * L.length)),
        finite,
        end: lastLoud / sr,
        start: firstLoud < 0 ? -1 : firstLoud / sr,
        musicEnd,
      });
    }
    return results;
  }, { port, jobs });
}

test('every SFX renders non-silent, finite, non-clipping, with sensible length (3 randomised takes each)', async (t) => {
  const p = await getPage();
  if (!p) return t.skip(`chromium unavailable: ${browserError && browserError.message.split('\n')[0]}`);
  const jobs = [];
  for (const name of SFX_NAMES) for (let i = 0; i < 3; i++) jobs.push({ sfx: name, seconds: 4 });
  const results = await renderInPage(p, server.address().port, jobs);
  assert.equal(results.length, jobs.length);
  for (const r of results) {
    assert.ok(r.finite, `${r.job}: finite output`);
    assert.ok(r.peak > 0.05, `${r.job}: audible (peak ${r.peak.toFixed(3)})`);
    assert.ok(r.peak < 0.9, `${r.job}: not clipping (peak ${r.peak.toFixed(3)})`);
    assert.ok(r.rms > 0.0015, `${r.job}: rms ${r.rms.toFixed(4)}`);
    const [lo, hi] = EXPECTED_END[r.job];
    assert.ok(r.end >= lo && r.end <= hi, `${r.job}: audible until ${r.end.toFixed(2)}s, expected ${lo}-${hi}s`);
  }
});

test('sfx options: volume scales, delay postpones, extreme pan/pitch stay safe', async (t) => {
  const p = await getPage();
  if (!p) return t.skip('chromium unavailable');
  const jobs = [
    { sfx: 'thud', seconds: 2, options: { volume: 1 } },
    { sfx: 'thud', seconds: 2, options: { volume: 0.25 } },
    { sfx: 'thud', seconds: 2, options: { volume: 2, pitch: 2, pan: 1 } },
    { sfx: 'sparkle', seconds: 3, options: { delay: 0.5 } },
    { sfx: 'magic', seconds: 4, options: { pitch: 4, pan: -1, volume: 2 } },
    { sfx: 'boing', seconds: 2, options: { pitch: 0.25, pan: 1 } },
    { sfx: 'nonsense', seconds: 1 },
  ];
  const [full, quiet, extreme, delayed, hot, low, unknown] = await renderInPage(p, server.address().port, jobs);
  assert.ok(quiet.rms < full.rms * 0.6, `volume 0.25 is quieter (${quiet.rms} vs ${full.rms})`);
  assert.ok(delayed.start >= 0.5, `delay honoured (first sound at ${delayed.start})`);
  for (const r of [full, quiet, extreme, delayed, hot, low]) {
    assert.ok(r.finite && r.peak < 0.9 && r.peak > 0.02, `${r.job} peak ${r.peak}`);
  }
  assert.equal(unknown.peak, 0, 'unknown name renders silence');
});

test('music: each carol renders non-silent, finite, safely under the sfx level', async (t) => {
  const p = await getPage();
  if (!p) return t.skip('chromium unavailable');
  const port = server.address().port;
  const jobs = SONGS.map((s) => ({ song: s.id, seconds: Math.ceil((songBeats(s) * 60) / s.bpm) + 4, sampleRate: 22050 }));
  const music = await renderInPage(p, port, jobs);
  const sfx = await renderInPage(p, port, ['creak', 'thud', 'sparkle', 'boing', 'jingle', 'magic'].map((sfx) => ({ sfx, seconds: 4 })));
  const sfxRms = sfx.reduce((s, r) => s + r.rms, 0) / sfx.length;
  for (const r of music) {
    const song = SONGS.find((s) => s.id === r.job);
    const seconds = (songBeats(song) * 60) / song.bpm;
    assert.ok(r.finite, `${r.job} finite`);
    assert.ok(r.peak > 0.003 && r.peak < 0.3, `${r.job} peak ${r.peak.toFixed(3)} (quiet bed)`);
    assert.ok(r.end > seconds * 0.9 && r.end < seconds + 5, `${r.job} plays for ${r.end.toFixed(1)}s of ~${seconds.toFixed(1)}s`);
    const dB = 20 * Math.log10(r.rms / sfxRms);
    console.log(`  music ${r.job}: rms ${r.rms.toFixed(4)}, ${dB.toFixed(1)} dB re average sfx rms`);
    assert.ok(dB < -12 && dB > -30, `${r.job} sits ${dB.toFixed(1)} dB under the sfx`);
  }
});
