// Bonfire Night fireworks for the poster area: tap the sky to launch a shell modelled on a real effect.
// Canvas particles with synthesized sound (Web Audio, no audio files). Sound can only start after a tap.

const TAU = Math.PI * 2;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const TRAIL_MAX = 48;
const SOUND_KEY = 'dlphnFireworksSound';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[(Math.random() * list.length) | 0];
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

const PALETTE = {
  red: [255, 62, 62], orange: [255, 138, 48], gold: [255, 196, 92], amber: [255, 150, 54],
  yellow: [255, 230, 90], green: [72, 255, 120], aqua: [72, 238, 255], blue: [92, 134, 255],
  purple: [182, 108, 255], pink: [255, 104, 214], white: [242, 245, 255]
};
const VIVID = ['red', 'orange', 'yellow', 'green', 'aqua', 'blue', 'purple', 'pink', 'white'];
const CSS = {};
for (const [k, [r, g, b]] of Object.entries(PALETTE)) CSS[k] = `rgb(${r},${g},${b})`;

function sprite(size, paint) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d'), size / 2);
  return c;
}
function radial(g, h, stops) {
  const grad = g.createRadialGradient(h, h, 0, h, h, h);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, h * 2, h * 2);
}

// Star heads: white-hot core into the colour. Soft: no core, for sky light and the bonfire. Smoke: colour-tinted grey.
const GLOW = {};
const SOFT = {};
const SMOKE = {};
function buildSprites() {
  if (GLOW.white) return;
  for (const [k, [r, g, b]] of Object.entries(PALETTE)) {
    GLOW[k] = sprite(64, (ctx, h) => radial(ctx, h, [[0, 'rgba(255,255,255,1)'], [0.16, `rgba(${r},${g},${b},1)`], [0.42, `rgba(${r},${g},${b},0.3)`], [1, `rgba(${r},${g},${b},0)`]]));
    SOFT[k] = sprite(64, (ctx, h) => radial(ctx, h, [[0, `rgba(${r},${g},${b},0.9)`], [0.4, `rgba(${r},${g},${b},0.32)`], [1, `rgba(${r},${g},${b},0)`]]));
    const sr = Math.round(r * 0.3 + 118 * 0.7), sg = Math.round(g * 0.3 + 118 * 0.7), sb = Math.round(b * 0.3 + 136 * 0.7);
    SMOKE[k] = sprite(64, (ctx, h) => radial(ctx, h, [[0, `rgba(${sr},${sg},${sb},0.8)`], [0.5, `rgba(${sr},${sg},${sb},0.35)`], [1, `rgba(${sr},${sg},${sb},0)`]]));
  }
}

function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// ── Sound ──
function readSoundPref() {
  try { return localStorage.getItem(SOUND_KEY) !== '0'; } catch { return true; }
}
function writeSoundPref(on) {
  try { localStorage.setItem(SOUND_KEY, on ? '1' : '0'); } catch {}
}

function impulse(ctx, seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const s = i / ctx.sampleRate;
      // Outdoor tail plus one slap-back echo off the buildings.
      const echo = 0.5 * Math.exp(-(((s - 0.34) / 0.035) ** 2));
      d[i] = (Math.random() * 2 - 1) * ((1 - t) ** 3.4 + echo * (1 - t));
    }
  }
  return buf;
}

class FireworkSound {
  constructor() {
    this.on = readSoundPref();
    this.ctx = null;
  }

  unlock() {
    if (!this.on) return;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.build();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setOn(on) {
    this.on = on;
    writeSoundPref(on);
    if (on) this.unlock();
    else if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  pause() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  get live() {
    return this.on && this.ctx !== null && this.ctx.state !== 'closed';
  }

  build() {
    const c = this.ctx;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -16;
    this.comp.knee.value = 12;
    this.comp.ratio.value = 6;
    this.comp.attack.value = 0.002;
    this.comp.release.value = 0.3;
    this.comp.connect(c.destination);
    this.master = c.createGain();
    this.master.gain.value = 0.78;
    this.master.connect(this.comp);
    this.verb = c.createConvolver();
    this.verb.buffer = impulse(c, 2.6);
    const wet = c.createGain();
    wet.gain.value = 0.42;
    this.verb.connect(wet);
    wet.connect(this.master);
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  now() {
    return this.ctx.currentTime;
  }

  // A gain node feeding the panner, dry to the master and a share to the reverb.
  out(pan, wet) {
    const c = this.ctx;
    const g = c.createGain();
    let node = g;
    if (c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1) * 0.8;
      g.connect(p);
      node = p;
    }
    node.connect(this.master);
    const send = c.createGain();
    send.gain.value = wet;
    node.connect(send);
    send.connect(this.verb);
    return g;
  }

  noiseSrc(when, dur, rate = 1) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    s.playbackRate.value = rate;
    s.start(when, Math.random() * 1.8);
    s.stop(when + dur + 0.05);
    return s;
  }

  env(param, when, attack, decay, peak) {
    param.setValueAtTime(0.0001, when);
    param.exponentialRampToValueAtTime(Math.max(0.0002, peak), when + attack);
    param.exponentialRampToValueAtTime(0.0001, when + attack + decay);
  }

  // Mortar lift charge: a low thump.
  thump(pan, vol = 1) {
    if (!this.live) return;
    const c = this.ctx, t = this.now() + 0.01, out = this.out(pan, 0.25);
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.16);
    const og = c.createGain();
    this.env(og.gain, t, 0.004, 0.26, 0.75 * vol);
    o.connect(og); og.connect(out);
    o.start(t); o.stop(t + 0.35);
    const n = this.noiseSrc(t, 0.14);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 800;
    const ng = c.createGain();
    this.env(ng.gain, t, 0.002, 0.12, 0.45 * vol);
    n.connect(lp); lp.connect(ng); ng.connect(out);
  }

  // Rising hiss of a shell or rocket climbing.
  whoosh(dur, pan, vol = 1) {
    if (!this.live) return;
    const c = this.ctx, t = this.now() + 0.02, out = this.out(pan, 0.2);
    const n = this.noiseSrc(t, dur);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(500, t);
    bp.frequency.linearRampToValueAtTime(2400, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16 * vol, t + 0.12);
    g.gain.linearRampToValueAtTime(0.08 * vol, t + dur * 0.85);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(bp); bp.connect(g); g.connect(out);
  }

  // Whistle composition: a rising scream that stops dead at the burst.
  whistle(dur, pan, vol = 1) {
    if (!this.live) return;
    const c = this.ctx, t = this.now() + 0.03, out = this.out(pan, 0.3);
    const end = t + dur;
    const base = rand(950, 1250);
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(base, t);
    o.frequency.exponentialRampToValueAtTime(base * rand(2.1, 2.5), end);
    const lfo = c.createOscillator();
    lfo.frequency.value = rand(24, 32);
    const depth = c.createGain();
    depth.gain.value = base * 0.025;
    lfo.connect(depth); depth.connect(o.frequency);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.075 * vol, t + 0.08);
    g.gain.linearRampToValueAtTime(0.09 * vol, end - 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(g); g.connect(out);
    o.start(t); o.stop(end + 0.02);
    lfo.start(t); lfo.stop(end + 0.02);
    const n = this.noiseSrc(t, dur);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 6;
    bp.frequency.setValueAtTime(base, t);
    bp.frequency.exponentialRampToValueAtTime(base * 2.3, end);
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.0001, t);
    ng.gain.exponentialRampToValueAtTime(0.05 * vol, t + 0.1);
    ng.gain.exponentialRampToValueAtTime(0.0001, end);
    n.connect(bp); bp.connect(ng); ng.connect(out);
  }

  // The burst charge: crack, body and boom, with an outdoor echo.
  bang(delay, pan, size = 1, salute = false) {
    if (!this.live) return;
    const c = this.ctx, t = this.now() + delay, out = this.out(pan, salute ? 0.75 : 0.55);
    const v = clamp(0.5 + 0.35 * size, 0.4, 1.3);
    const body = this.noiseSrc(t, 1.6);
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.7;
    lp.frequency.setValueAtTime(salute ? 9000 : 5500, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + 0.35 + 0.25 * size);
    const bg = c.createGain();
    this.env(bg.gain, t, 0.002, 0.32 + 0.3 * size, v);
    body.connect(lp); lp.connect(bg); bg.connect(out);
    const boom = c.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(salute ? 110 : 92, t);
    boom.frequency.exponentialRampToValueAtTime(34, t + 0.5);
    const og = c.createGain();
    this.env(og.gain, t, 0.003, 0.55 + 0.3 * size, v * (salute ? 1.25 : 0.9));
    boom.connect(og); og.connect(out);
    boom.start(t); boom.stop(t + 1.4);
    const crack = this.noiseSrc(t, 0.06);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 2400;
    const cg = c.createGain();
    this.env(cg.gain, t, 0.001, salute ? 0.06 : 0.035, v * 0.7);
    crack.connect(hp); hp.connect(cg); cg.connect(out);
  }

  // Crossette split: a short sharp pop.
  pop(pan, vol = 1) {
    if (!this.live) return;
    const c = this.ctx, t = this.now() + rand(0.03, 0.08), out = this.out(pan, 0.45);
    const n = this.noiseSrc(t, 0.1, rand(0.8, 1.2));
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 1.3; bp.frequency.value = rand(1300, 2600);
    const g = c.createGain();
    this.env(g.gain, t, 0.001, 0.07, 0.5 * vol);
    n.connect(bp); bp.connect(g); g.connect(out);
    const o = c.createOscillator();
    o.frequency.setValueAtTime(rand(420, 620), t);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.07);
    const og = c.createGain();
    this.env(og.gain, t, 0.001, 0.08, 0.28 * vol);
    o.connect(og); og.connect(out);
    o.start(t); o.stop(t + 0.12);
  }

  // Dragon's eggs and glitter: many tiny random clicks.
  crackle(delay, dur, count, pan, vol = 1) {
    if (!this.live) return;
    const c = this.ctx, t0 = this.now() + delay, out = this.out(pan, 0.35);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 1700;
    hp.connect(out);
    for (let i = 0; i < count; i++) {
      const t = t0 + Math.pow(Math.random(), 0.85) * dur;
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.playbackRate.value = rand(0.7, 1.5);
      const g = c.createGain();
      this.env(g.gain, t, 0.0008, rand(0.004, 0.014), rand(0.12, 0.5) * vol);
      s.connect(g); g.connect(hp);
      s.start(t, Math.random() * 1.9);
      s.stop(t + 0.03);
    }
  }

  // Burning tails of willow and kamuro stars: a long soft sizzle.
  fizz(delay, dur, pan, vol = 1) {
    if (!this.live) return;
    const c = this.ctx, t = this.now() + delay, out = this.out(pan, 0.3);
    const n = this.noiseSrc(t, dur);
    const hp = c.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 3200;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.045 * vol, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(hp); hp.connect(g); g.connect(out);
  }

  // Fish: a fluttering buzz as the stars wriggle away.
  buzz(delay, dur, pan, vol = 1) {
    if (!this.live) return;
    const c = this.ctx, t = this.now() + delay, out = this.out(pan, 0.3);
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(rand(150, 210), t);
    o.frequency.linearRampToValueAtTime(rand(90, 130), t + dur);
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.Q.value = 2; bp.frequency.value = 900;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05 * vol, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lfo = c.createOscillator();
    lfo.frequency.value = rand(14, 22);
    const depth = c.createGain();
    depth.gain.value = 0.03 * vol;
    lfo.connect(depth); depth.connect(g.gain);
    o.connect(bp); bp.connect(g); g.connect(out);
    o.start(t); o.stop(t + dur + 0.05);
    lfo.start(t); lfo.stop(t + dur + 0.05);
  }
}

// ── Burst shapes ──
// Even points on a sphere (Fibonacci), tilted at random and flattened onto the screen like a real shell.
function sphere(e, x, y, n, speed, o, colorAt) {
  const rot = Math.random() * TAU;
  const tilt = Math.random() * Math.PI;
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  for (let i = 0; i < n; i++) {
    const yy = 1 - ((i + 0.5) / n) * 2;
    const r = Math.sqrt(1 - yy * yy);
    const th = i * GOLDEN + rot;
    const xx = r * Math.cos(th), zz = r * Math.sin(th);
    const py = yy * ct - zz * st;
    const sp = speed * rand(0.93, 1.04);
    e.star(x, y, xx * sp, py * sp, o, colorAt ? colorAt(xx, py) : null);
  }
}

function ring(e, x, y, n, speed, o) {
  const tilt = rand(0.2, 1.3), rot = Math.random() * TAU;
  const ct = Math.cos(tilt), cr = Math.cos(rot), sr = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const px = Math.cos(a), py = Math.sin(a) * ct;
    const sp = speed * rand(0.97, 1.02);
    e.star(x, y, (px * cr - py * sr) * sp, (px * sr + py * cr) * sp, o);
  }
}

// Pattern shells: velocities follow the outline, so the shape grows without losing form.
function pattern(e, x, y, points, speed, o) {
  const rot = rand(-0.25, 0.25), c = Math.cos(rot), s = Math.sin(rot);
  for (const [px, py] of points) {
    const sp = speed * rand(0.98, 1.02);
    e.star(x, y, (px * c - py * s) * sp, (px * s + py * c) * sp, o);
  }
}

function heartPoints(n) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU;
    pts.push([(16 * Math.sin(t) ** 3) / 17, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17]);
  }
  return pts;
}

function smileyPoints(n) {
  const pts = [];
  const face = Math.max(24, Math.round(n * 0.6));
  for (let i = 0; i < face; i++) {
    const a = (i / face) * TAU;
    pts.push([Math.cos(a), Math.sin(a)]);
  }
  for (const ex of [-0.36, 0.36]) {
    for (let i = 0; i < 4; i++) pts.push([ex + rand(-0.05, 0.05), -0.3 + rand(-0.05, 0.05)]);
  }
  const mouth = Math.max(10, Math.round(n * 0.25));
  for (let i = 0; i <= mouth; i++) {
    const a = Math.PI * (0.18 + (0.64 * i) / mouth);
    pts.push([Math.cos(a) * 0.58, Math.sin(a) * 0.58 + 0.02]);
  }
  return pts;
}

function starPoints(n) {
  const corners = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU;
    const r = i % 2 ? 0.45 : 1;
    corners.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const pts = [];
  const per = Math.max(3, Math.round(n / 10));
  for (let i = 0; i < 10; i++) {
    const [ax, ay] = corners[i], [bx, by] = corners[(i + 1) % 10];
    for (let j = 0; j < per; j++) pts.push([ax + ((bx - ax) * j) / per, ay + ((by - ay) * j) / per]);
  }
  return pts;
}

function otherColor(c) {
  let next = pick(VIVID);
  while (next === c) next = pick(VIVID);
  return next;
}

// Shell catalogue: names and effects of real fireworks. weight sets how often each comes up.
const SHELLS = [
  {
    id: 'peony', name: 'Peony', about: 'A round ball of coloured stars.', weight: 14,
    burst(e, x, y, S, c1, c2) {
      const k = 1.7, sp = S * 0.3 * k;
      const split = Math.random() < 0.3;
      sphere(e, x, y, e.n(95), sp, { c: c1, life: 1.75, drag: k, grav: S * 0.12, size: 2, trail: 7, ta: 0.45 }, split ? (xx) => (xx < 0 ? c1 : c2) : null);
      if (!split && Math.random() < 0.45) sphere(e, x, y, e.n(34), sp * 0.42, { c: c2, life: 1.5, drag: k, grav: S * 0.1, size: 1.8, trail: 4, ta: 0.4 });
    },
    sound(a, pan, S) { a.bang(0.06, pan, S); }
  },
  {
    id: 'chrysanthemum', name: 'Chrysanthemum', about: 'Stars that leave sparkling trails.', weight: 12,
    burst(e, x, y, S, c1) {
      const k = 1.5;
      sphere(e, x, y, e.n(85), S * 0.3 * k, { c: c1, life: 1.95, drag: k, grav: S * 0.12, size: 1.8, trail: 12, ta: 0.38, sparkRate: 14, sparkC: Math.random() < 0.5 ? 'gold' : 'white' });
    },
    sound(a, pan, S) { a.bang(0.06, pan, S); a.fizz(0.3, 1.7, pan, 0.6); }
  },
  {
    id: 'willow', name: 'Golden willow', about: 'Long golden trails that droop like branches.', weight: 10, glow: 'amber',
    burst(e, x, y, S) {
      const k = 2.5;
      sphere(e, x, y, e.n(75), S * 0.34 * k, { c: 'amber', life: 3.7, drag: k, grav: S * 0.2, size: 1.6, trail: 44, ta: 0.55, ha: 0.55, tc: 'amber', sparkRate: 5, sparkC: 'amber' });
    },
    sound(a, pan, S) { a.bang(0.06, pan, S * 0.8); a.fizz(0.2, 3.4, pan, 0.9); }
  },
  {
    id: 'palm', name: 'Palm tree', about: 'A thick glittering trunk and big drooping fronds.', weight: 8, tail: 'comet', glow: 'gold',
    burst(e, x, y, S) {
      const n = Math.round(rand(8, 11));
      const k = 1.15, base = Math.random() * TAU;
      for (let i = 0; i < n; i++) {
        const a = base + (i / n) * TAU + rand(-0.12, 0.12);
        const sp = S * 0.36 * k * rand(0.9, 1.05);
        e.star(x, y, Math.cos(a) * sp, Math.sin(a) * sp - S * 0.12, { c: 'gold', life: 2.4, drag: k, grav: S * 0.22, size: 3, trail: 30, ta: 0.6, tc: 'gold', sparkRate: 45, sparkC: 'gold' });
      }
    },
    sound(a, pan, S) { a.bang(0.06, pan, S * 1.15); a.fizz(0.2, 2.2, pan, 0.8); }
  },
  {
    id: 'ring', name: 'Ring', about: 'Stars packed into a perfect circle.', weight: 7,
    burst(e, x, y, S, c1, c2) {
      const k = 1.8;
      ring(e, x, y, e.n(64, 36), S * 0.3 * k, { c: c1, life: 1.7, drag: k, grav: S * 0.09, size: 2, trail: 6, ta: 0.45 });
      sphere(e, x, y, e.n(24), S * 0.09 * k, { c: c2, life: 1.3, drag: k, grav: S * 0.08, size: 1.8, trail: 3, ta: 0.4 });
    },
    sound(a, pan, S) { a.bang(0.06, pan, S); }
  },
  {
    id: 'crossette', name: 'Crossette', about: 'Each star splits into a cross. Pop pop pop!', weight: 9,
    burst(e, x, y, S, c1) {
      const n = e.n(16, 10), k = 1.1, base = Math.random() * TAU;
      const splitC = Math.random() < 0.5 ? c1 : 'white';
      for (let i = 0; i < n; i++) {
        const a = base + (i / n) * TAU + rand(-0.08, 0.08);
        const sp = S * 0.19 * k * rand(0.9, 1.08);
        e.star(x, y, Math.cos(a) * sp, Math.sin(a) * sp, { c: c1, life: 2, drag: k, grav: S * 0.1, size: 2.3, trail: 9, ta: 0.5, split: 0.62, splitC, splitSpeed: S * 0.22 });
      }
    },
    sound(a, pan, S) { a.bang(0.06, pan, S * 0.75); }
  },
  {
    id: 'crackle', name: "Dragon's eggs", about: 'Gold stars that crackle as they burn out.', weight: 9, glow: 'gold',
    burst(e, x, y, S) {
      const k = 1.9;
      sphere(e, x, y, e.n(70), S * 0.27 * k, { c: 'gold', life: 1.15, drag: k, grav: S * 0.1, size: 1.6, trail: 5, ta: 0.4, crackle: true, sparkRate: 4, sparkC: 'gold' });
    },
    sound(a, pan, S) { a.bang(0.06, pan, S * 0.8); a.crackle(0.95, 0.6, 90, pan, 1); }
  },
  {
    id: 'strobe', name: 'Strobe', about: 'Stars that flash on and off.', weight: 6, glow: 'white',
    burst(e, x, y, S) {
      const k = 1.8, c = Math.random() < 0.7 ? 'white' : 'green';
      sphere(e, x, y, e.n(70), S * 0.29 * k, { c, life: 2.6, drag: k, grav: S * 0.08, size: 2.2, trail: 0, ta: 0, strobe: rand(8, 13) });
    },
    sound(a, pan, S) { a.bang(0.06, pan, S * 0.9); a.crackle(0.5, 1.9, 40, pan, 0.25); }
  },
  {
    id: 'salute', name: 'Salute', about: 'One giant flash and a big BANG.', weight: 5, glow: 'white', glowStrength: 1.1, glowLife: 0.6,
    burst(e, x, y, S) {
      e.flash(x, y, S * 0.75, 'white', 0.32);
      const n = e.n(60);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, sp = S * rand(0.5, 1.2);
        e.spark(x, y, Math.cos(a) * sp, Math.sin(a) * sp, 'white', rand(0.2, 0.4), 2, S * 0.2, 4, false);
      }
      e.shake(9);
    },
    sound(a, pan, S) { a.bang(0.04, pan, S * 2, true); }
  },
  {
    id: 'kamuro', name: 'Kamuro', about: 'A glittering crown that hangs in the sky.', weight: 7, glow: 'gold',
    burst(e, x, y, S) {
      const k = 2.3, c = Math.random() < 0.3 ? 'white' : 'gold';
      sphere(e, x, y, e.n(80), S * 0.32 * k, { c, life: 3.3, drag: k, grav: S * 0.17, size: 1.6, trail: 26, ta: 0.45, ha: 0.7, tc: c, sparkRate: 26, sparkC: 'white', glitter: true });
    },
    sound(a, pan, S) { a.bang(0.06, pan, S); a.crackle(0.6, 2.5, 60, pan, 0.35); a.fizz(0.3, 2.8, pan, 0.6); }
  },
  {
    id: 'fish', name: 'Fish', about: 'Stars that wriggle away like swimming fish.', weight: 5,
    burst(e, x, y, S) {
      const k = 1.0, c = pick(['aqua', 'white', 'green', 'yellow']);
      sphere(e, x, y, e.n(36, 20), S * 0.25 * k, { c, life: 1.7, drag: k, grav: S * 0.06, size: 1.6, trail: 10, ta: 0.5, wiggle: S * 0.55, wf: rand(18, 28) });
    },
    sound(a, pan, S) { a.bang(0.06, pan, S * 0.6); a.buzz(0.15, 1.4, pan, 1); }
  },
  {
    id: 'heart', name: 'Heart', about: 'A pattern shell: stars packed in a heart shape.', weight: 4,
    burst(e, x, y, S) {
      const k = 1.8, c = Math.random() < 0.6 ? 'pink' : 'red';
      pattern(e, x, y, heartPoints(e.n(64, 40)), S * 0.27 * k, { c, life: 1.9, drag: k, grav: S * 0.03, size: 2.1, trail: 4, ta: 0.4 });
    },
    sound(a, pan, S) { a.bang(0.06, pan, S); }
  },
  {
    id: 'smiley', name: 'Smiley', about: 'A pattern shell. Can you see the face?', weight: 3,
    burst(e, x, y, S) {
      const k = 1.8;
      pattern(e, x, y, smileyPoints(e.n(64, 44)), S * 0.25 * k, { c: 'yellow', life: 1.9, drag: k, grav: S * 0.03, size: 2.1, trail: 4, ta: 0.4 });
    },
    sound(a, pan, S) { a.bang(0.06, pan, S); }
  },
  {
    id: 'star', name: 'Star', about: 'A pattern shell shaped like a star.', weight: 3,
    burst(e, x, y, S, c1) {
      const k = 1.8;
      pattern(e, x, y, starPoints(e.n(60, 40)), S * 0.28 * k, { c: c1, life: 1.9, drag: k, grav: S * 0.03, size: 2.1, trail: 4, ta: 0.4 });
    },
    sound(a, pan, S) { a.bang(0.06, pan, S); }
  },
  {
    id: 'change', name: 'Colour change', about: 'Every star changes colour as it burns.', weight: 7,
    burst(e, x, y, S, c1, c2) {
      const k = 1.7;
      sphere(e, x, y, e.n(90), S * 0.3 * k, { c: c1, c2, changeAt: 0.5, life: 2, drag: k, grav: S * 0.11, size: 2, trail: 7, ta: 0.45 });
    },
    sound(a, pan, S) { a.bang(0.06, pan, S); }
  }
];
const SHELL_BY_ID = Object.fromEntries(SHELLS.map((s) => [s.id, s]));
const TOTAL_WEIGHT = SHELLS.reduce((sum, s) => sum + s.weight, 0);

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

const ICON_SOUND_ON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
const ICON_SOUND_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';
const ICON_FINALE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 2l1.8 5.6L19.5 9l-5.7 1.4L12 16l-1.8-5.6L4.5 9l5.7-1.4zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9zM5 15l.7 1.8 1.8.7-1.8.7L5 20l-.7-1.8-1.8-.7 1.8-.7z"/></svg>';

export function initFireworks(stage) {
  buildSprites();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const audio = new FireworkSound();

  const canvas = el('canvas', 'fireworks-canvas');
  canvas.tabIndex = 0;
  canvas.setAttribute('role', 'button');
  canvas.setAttribute('aria-label', 'Fireworks display. Tap anywhere in the sky, or press Enter, to launch a firework.');
  const ctx = canvas.getContext('2d', { alpha: false });

  const hint = el('div', 'fireworks-hint');
  hint.append(el('span', 'tap-dot'), el('span', null, `${coarse ? 'Tap' : 'Click'} the sky to launch a firework`));
  const toast = el('div', 'fireworks-toast');
  const toastName = el('b');
  const toastAbout = el('span');
  toast.append(toastName, toastAbout);
  toast.setAttribute('aria-live', 'polite');
  const controls = el('div', 'fireworks-controls');
  const soundBtn = el('button', 'fireworks-btn');
  soundBtn.type = 'button';
  const finaleBtn = el('button', 'fireworks-btn');
  finaleBtn.type = 'button';
  finaleBtn.innerHTML = ICON_FINALE + '<span>Finale</span>';
  finaleBtn.setAttribute('aria-label', 'Launch a grand finale');
  controls.append(soundBtn, finaleBtn);
  stage.replaceChildren(canvas, hint, toast, controls);

  function syncSoundBtn() {
    soundBtn.innerHTML = audio.on ? ICON_SOUND_ON : ICON_SOUND_OFF;
    soundBtn.setAttribute('aria-label', audio.on ? 'Sound on. Tap to mute.' : 'Sound off. Tap to turn sound on.');
    soundBtn.setAttribute('aria-pressed', String(audio.on));
  }
  syncSoundBtn();

  let W = 0, H = 0, S = 0, dpr = 1, horizonH = 0;
  let quality = coarse ? 0.75 : 1;
  let maxStars = coarse ? 1500 : 2800;
  let maxSparks = coarse ? 2400 : 4500;
  let dprCap = coarse ? 2 : 2;
  const sky = document.createElement('canvas');
  const skyline = document.createElement('canvas');
  let twinkles = [];
  let bonfireX = 0;

  const stars = [], sparks = [], flashes = [], glows = [], smoke = [], shells = [];
  const starPool = [], sparkPool = [];
  let shakeAmt = 0;
  let wind = rand(-6, 6);
  let clock = 0;
  let lastUser = -Infinity;
  let userTapped = false;
  let nextAuto = 0.7;
  let lastShellId = null;
  let running = false, shown = false, raf = 0, lastFrame = 0;
  let slowTime = 0;
  let toastTimer = 0;
  let finaleTimers = [];
  let emberAcc = 0;

  // ── Scene: sky gradient, stars, and a skyline of houses, trees and the school with its bell tower ──
  function paintScene() {
    sky.width = skyline.width = Math.round(W * dpr);
    sky.height = skyline.height = Math.round(H * dpr);
    const g = sky.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#020309');
    grad.addColorStop(0.5, '#070b22');
    grad.addColorStop(0.82, '#151239');
    grad.addColorStop(1, '#2b1733');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    const rnd = seeded(20261105);
    twinkles = [];
    const count = Math.round(clamp((W * H) / 2600, 60, 220));
    for (let i = 0; i < count; i++) {
      twinkles.push({ x: rnd() * W, y: rnd() * (H - horizonH) * 0.92, r: 0.5 + rnd() * 1.1, a: 0.25 + rnd() * 0.6, sp: 0.6 + rnd() * 2.4, ph: rnd() * TAU });
    }

    const s = skyline.getContext('2d');
    s.setTransform(dpr, 0, 0, dpr, 0, 0);
    s.clearRect(0, 0, W, H);
    const top = H - horizonH;
    s.fillStyle = '#04050c';
    s.beginPath();
    s.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) s.lineTo(x, top + horizonH * (0.55 + 0.08 * Math.sin(x * 0.006) + 0.05 * Math.sin(x * 0.017 + 1)));
    s.lineTo(W, H);
    s.closePath();
    s.fill();

    const windows = [];
    const school = W * 0.62;
    let x = -10;
    while (x < W + 10) {
      const isSchool = x < school && x + 70 > school;
      if (isSchool) {
        const w = clamp(W * 0.16, 90, 180), h = horizonH * 0.72;
        s.fillRect(x, H - h, w, h);
        const tw = w * 0.16, tx = x + w * 0.42, th = horizonH * 0.5;
        s.fillRect(tx, H - h - th, tw, th + 1);
        s.beginPath();
        s.moveTo(tx - 3, H - h - th);
        s.lineTo(tx + tw / 2, H - h - th - tw * 1.3);
        s.lineTo(tx + tw + 3, H - h - th);
        s.fill();
        for (let wx = x + 8; wx < x + w - 10; wx += 14) {
          for (let wy = H - h + 9; wy < H - 10; wy += 13) if (rnd() < 0.3) windows.push([wx, wy, 5, 6]);
        }
        x += w + 4;
        continue;
      }
      if (rnd() < 0.3) {
        const r = horizonH * (0.16 + rnd() * 0.14);
        const cx = x + r, base = H - horizonH * 0.38;
        s.beginPath();
        s.arc(cx, base - r * 0.6, r, 0, TAU);
        s.arc(cx - r * 0.6, base - r * 0.1, r * 0.75, 0, TAU);
        s.arc(cx + r * 0.6, base - r * 0.1, r * 0.75, 0, TAU);
        s.fill();
        s.fillRect(cx - 2, base - r * 0.2, 4, H - base + r);
        x += r * 2 + 2;
        continue;
      }
      const w = 26 + rnd() * 40, h = horizonH * (0.32 + rnd() * 0.36), roof = w * (0.28 + rnd() * 0.2);
      s.fillRect(x, H - h, w, h);
      s.beginPath();
      s.moveTo(x - 2, H - h);
      s.lineTo(x + w / 2, H - h - roof);
      s.lineTo(x + w + 2, H - h);
      s.fill();
      if (rnd() < 0.6) s.fillRect(x + w * 0.68, H - h - roof * 0.9, 5, roof * 0.7);
      for (let wx = x + 5; wx < x + w - 8; wx += 11) {
        for (let wy = H - h + 6; wy < H - 8; wy += 11) if (rnd() < 0.22) windows.push([wx, wy, 4, 5]);
      }
      x += w + 1 + rnd() * 6;
    }
    s.fillStyle = 'rgba(255,196,110,0.8)';
    for (const [wx, wy, ww, wh] of windows) s.fillRect(wx, wy, ww, wh);
    bonfireX = W * 0.2;
  }

  function resize() {
    const r = stage.getBoundingClientRect();
    if (!r.width || !r.height) return;
    W = r.width;
    H = r.height;
    S = Math.min(W, H * 1.15);
    dpr = Math.min(window.devicePixelRatio || 1, dprCap);
    horizonH = clamp(H * 0.15, 36, 110);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    paintScene();
  }

  // ── Particles ──
  function n(base, min = 12) {
    const load = 1 - Math.min(0.65, stars.length / maxStars);
    return Math.max(min, Math.round(base * quality * load));
  }

  function star(x, y, vx, vy, o, c) {
    if (stars.length >= maxStars) return;
    const s = starPool.pop() || { hist: new Float32Array(TRAIL_MAX * 2) };
    s.x = x; s.y = y; s.vx = vx; s.vy = vy;
    s.age = 0;
    s.life = o.life * rand(0.86, 1.1);
    s.size = o.size || 2;
    s.c = c || o.c;
    s.c2 = o.c2 || null;
    s.changeAt = (o.changeAt || 0) * s.life;
    s.drag = o.drag;
    s.grav = o.grav;
    s.hl = Math.min(TRAIL_MAX, Math.round((o.trail || 0) * (0.6 + 0.4 * quality)));
    s.hn = 0; s.hi = 0; s.ht = 0;
    s.ta = o.ta || 0;
    s.ha = o.ha === undefined ? 1 : o.ha;
    s.tc = o.tc || null;
    s.strobe = o.strobe || 0;
    s.phase = Math.random() * 2;
    s.crackle = !!o.crackle;
    s.split = o.split ? o.split * rand(0.9, 1.1) : 0;
    s.splitC = o.splitC || s.c;
    s.splitSpeed = o.splitSpeed || 0;
    s.sparkRate = (o.sparkRate || 0) * quality;
    s.sparkC = o.sparkC || 'gold';
    s.glitter = !!o.glitter;
    s.acc = Math.random();
    s.wiggle = o.wiggle || 0;
    s.wf = o.wf || 20;
    s.loud = emitter.loud;
    s.pan = emitter.pan;
    stars.push(s);
  }

  function spark(x, y, vx, vy, c, life, size, grav, drag, twinkle) {
    if (sparks.length >= maxSparks) return;
    const p = sparkPool.pop() || {};
    p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.c = c;
    p.age = 0; p.life = life; p.size = size; p.grav = grav; p.drag = drag; p.twinkle = twinkle;
    sparks.push(p);
  }

  function flash(x, y, r, c, life) {
    flashes.push({ x, y, r, c, life, age: 0 });
  }

  // Context for burst functions; loud/pan let crossette pops follow the shell that made them.
  const emitter = { n, star, spark, flash, shake: (amt) => { if (!reduceMotion) shakeAmt = Math.max(shakeAmt, amt); }, loud: false, pan: 0 };

  function pickShell() {
    for (;;) {
      let r = Math.random() * TOTAL_WEIGHT;
      for (const s of SHELLS) {
        r -= s.weight;
        if (r <= 0) {
          if (s.id !== lastShellId) return s;
          break;
        }
      }
    }
  }

  const G = () => H * 0.75;

  function launch(x, y, opts = {}) {
    if (!W || shells.length >= 18) return;
    const def = opts.type ? SHELL_BY_ID[opts.type] : pickShell();
    lastShellId = def.id;
    const low = H - horizonH - H * 0.12;
    const top = Math.min(low, Math.max(H * 0.1, S * 0.2));
    let ty = clamp(y, top, low);
    if (y > low) ty = rand(top + (low - top) * 0.1, low);
    // Pattern shells only read when the whole shape is on screen; other shells may spill off the edge.
    const margin = Math.min(W / 2, ['heart', 'smiley', 'star'].includes(def.id) ? S * 0.32 : Math.max(W * 0.06, S * 0.12));
    const tx = clamp(x, margin, W - margin);
    const x0 = clamp(tx + rand(-0.06, 0.06) * W, 4, W - 4);
    const y0 = H - horizonH * 0.35;
    const h = y0 - ty;
    const flight = Math.sqrt((2 * h) / G());
    const tail = def.tail || (Math.random() < 0.35 ? 'whistle' : 'glitter');
    const c1 = pick(VIVID);
    shells.push({
      def, x: x0, y: y0, vx: (tx - x0) / flight, vy: -Math.sqrt(2 * G() * h),
      age: 0, flight, tail, c1, c2: otherColor(c1), size: rand(0.88, 1.12), loud: !opts.quiet, acc: 0
    });
    if (!opts.quiet) {
      const pan = (x0 / W) * 2 - 1;
      audio.thump(pan, 0.9);
      if (tail === 'whistle') audio.whistle(flight, pan, 1);
      else audio.whoosh(flight, pan, tail === 'comet' ? 1.2 : 0.9);
    }
  }

  function explode(sh) {
    const def = sh.def;
    const Sx = S * sh.size;
    const pan = (sh.x / W) * 2 - 1;
    emitter.loud = sh.loud;
    emitter.pan = pan;
    def.burst(emitter, sh.x, sh.y, Sx, sh.c1, sh.c2);
    flash(sh.x, sh.y, Sx * 0.16, 'white', 0.14);
    glows.push({ x: sh.x, y: sh.y, c: def.glow || sh.c1, r: Sx * 1.5, life: def.glowLife || 1, age: 0, str: def.glowStrength || 0.6 });
    const puffs = def.id === 'salute' ? 10 : 6;
    for (let i = 0; i < puffs; i++) {
      if (smoke.length > 140) smoke.shift();
      const a = Math.random() * TAU, d = Math.random() * Sx * 0.22;
      smoke.push({ x: sh.x + Math.cos(a) * d, y: sh.y + Math.sin(a) * d, vx: Math.cos(a) * 6, vy: Math.sin(a) * 6 - 2, r: Sx * rand(0.1, 0.16), grow: Sx * rand(0.05, 0.09), c: def.glow || sh.c1, a: rand(0.07, 0.12), life: rand(5, 8), age: 0 });
    }
    if (sh.loud) {
      def.sound(audio, pan, sh.size);
      showToast(def);
    }
  }

  function showToast(def) {
    toastName.textContent = def.name;
    toastAbout.textContent = def.about;
    toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-on'), 2800);
  }

  function update(dt) {
    clock += dt;
    wind += (Math.random() - 0.5) * dt * 4;
    wind = clamp(wind, -12, 12);
    const autoGap = userTapped ? 14 : 0;
    if (!reduceMotion && !finaleTimers.length && clock - lastUser > autoGap && clock > nextAuto) {
      if (shells.length < 2) launch(rand(0.15, 0.85) * W, rand(0.15, 0.45) * H, { quiet: true });
      nextAuto = clock + rand(1.8, 3.2);
    }

    // Embers from the bonfire behind the houses.
    emberAcc += dt * 7;
    while (emberAcc >= 1) {
      emberAcc -= 1;
      spark(bonfireX + rand(-14, 14), H - horizonH * 0.5, rand(-6, 6) + wind, rand(-48, -24), Math.random() < 0.7 ? 'orange' : 'gold', rand(2.2, 3.8), rand(1.2, 2), -S * 0.004, 0.25, true);
    }

    for (let i = shells.length - 1; i >= 0; i--) {
      const sh = shells[i];
      sh.age += dt;
      sh.vy += G() * dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      const rate = sh.tail === 'comet' ? 120 : sh.tail === 'glitter' ? 70 : 12;
      sh.acc += rate * dt * quality;
      while (sh.acc >= 1) {
        sh.acc -= 1;
        const c = sh.tail === 'whistle' ? 'orange' : 'gold';
        spark(sh.x + rand(-1.5, 1.5), sh.y, rand(-14, 14), sh.vy * 0.08 + rand(-10, 18), c, rand(0.3, sh.tail === 'comet' ? 0.8 : 0.55), sh.tail === 'comet' ? 2 : 1.5, S * 0.35, 1.2, true);
      }
      if (sh.vy >= -G() * 0.05 || sh.age >= sh.flight) {
        explode(sh);
        shells[i] = shells[shells.length - 1];
        shells.pop();
      }
    }

    for (let i = stars.length - 1; i >= 0; i--) {
      const s = stars[i];
      s.age += dt;
      let dead = s.age >= s.life;
      if (!dead && s.split && s.age >= s.split) {
        const base = Math.random() * TAU;
        emitter.loud = s.loud;
        emitter.pan = s.pan;
        for (let j = 0; j < 4; j++) {
          const a = base + (j * TAU) / 4;
          star(s.x, s.y, Math.cos(a) * s.splitSpeed + s.vx * 0.3, Math.sin(a) * s.splitSpeed + s.vy * 0.3, { c: s.splitC, life: 0.9, drag: 1.6, grav: S * 0.12, size: 1.7, trail: 6, ta: 0.45 });
        }
        flash(s.x, s.y, 10, s.splitC, 0.08);
        if (s.loud) audio.pop(s.pan, 0.8);
        dead = true;
      }
      if (dead) {
        if (s.crackle) {
          for (let j = 0; j < 4; j++) {
            const a = Math.random() * TAU, sp = S * rand(0.12, 0.3);
            spark(s.x, s.y, Math.cos(a) * sp, Math.sin(a) * sp, 'white', rand(0.08, 0.2), 1.6, 0, 3, false);
          }
          flash(s.x, s.y, rand(5, 9), 'white', 0.07);
        }
        stars[i] = stars[stars.length - 1];
        stars.pop();
        starPool.push(s);
        continue;
      }
      const k = Math.exp(-s.drag * dt);
      s.vx = s.vx * k + wind * dt * 0.3;
      s.vy = s.vy * k + s.grav * dt;
      if (s.wiggle) {
        const sp = Math.hypot(s.vx, s.vy) || 1;
        const w = Math.sin(s.age * s.wf + s.phase * 3) * s.wiggle * dt;
        s.x += (-s.vy / sp) * w;
        s.y += (s.vx / sp) * w;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.hl) {
        s.ht += dt;
        if (s.ht >= 0.016) {
          s.ht = 0;
          s.hist[s.hi * 2] = s.x;
          s.hist[s.hi * 2 + 1] = s.y;
          s.hi = (s.hi + 1) % s.hl;
          if (s.hn < s.hl) s.hn++;
        }
      }
      if (s.sparkRate) {
        s.acc += s.sparkRate * dt;
        while (s.acc >= 1) {
          s.acc -= 1;
          spark(s.x, s.y, s.vx * 0.15 + rand(-8, 8), s.vy * 0.15 + rand(-4, 10), s.sparkC, rand(0.25, s.glitter ? 0.9 : 0.6), s.glitter ? 1.6 : 1.3, S * 0.3, 1.5, s.glitter || Math.random() < 0.5);
        }
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.age += dt;
      if (p.age >= p.life) {
        sparks[i] = sparks[sparks.length - 1];
        sparks.pop();
        sparkPool.push(p);
        continue;
      }
      const k = Math.exp(-p.drag * dt);
      p.vx = p.vx * k + wind * dt * 0.4;
      p.vy = p.vy * k + p.grav * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = flashes.length - 1; i >= 0; i--) {
      flashes[i].age += dt;
      if (flashes[i].age >= flashes[i].life) flashes.splice(i, 1);
    }
    for (let i = glows.length - 1; i >= 0; i--) {
      glows[i].age += dt;
      if (glows[i].age >= glows[i].life) glows.splice(i, 1);
    }
    for (let i = smoke.length - 1; i >= 0; i--) {
      const m = smoke[i];
      m.age += dt;
      if (m.age >= m.life) { smoke.splice(i, 1); continue; }
      m.vx += (wind - m.vx) * dt * 0.3;
      m.vy -= dt * 1.5;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.r += m.grow * dt;
    }
    shakeAmt = Math.max(0, shakeAmt - dt * 40);
  }

  function starAlpha(s) {
    const t = s.age / s.life;
    let a = t < 0.04 ? t / 0.04 : t > 0.62 ? 1 - (t - 0.62) / 0.38 : 1;
    if (t > 0.7) a *= 0.55 + Math.random() * 0.45;
    if (s.strobe && ((s.age * s.strobe + s.phase) | 0) & 1) a *= 0.04;
    return a;
  }

  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(sky, 0, 0, W, H);

    ctx.fillStyle = '#fff';
    for (const t of twinkles) {
      ctx.globalAlpha = t.a * (0.65 + 0.35 * Math.sin(clock * t.sp + t.ph));
      ctx.fillRect(t.x, t.y, t.r, t.r);
    }

    if (shakeAmt > 0) ctx.translate(rand(-shakeAmt, shakeAmt), rand(-shakeAmt, shakeAmt));

    ctx.globalCompositeOperation = 'lighter';
    const fire = 0.22 + 0.06 * Math.sin(clock * 7.3) + 0.04 * Math.sin(clock * 13.1);
    ctx.globalAlpha = fire;
    const br = horizonH * 2.4;
    ctx.drawImage(SOFT.orange, bonfireX - br, H - horizonH * 0.4 - br, br * 2, br * 2);
    for (const g of glows) {
      const f = 1 - g.age / g.life;
      ctx.globalAlpha = Math.min(1, g.str * 0.3 * f * f * (reduceMotion ? 0.4 : 1));
      ctx.drawImage(SOFT[g.c], g.x - g.r, g.y - g.r, g.r * 2, g.r * 2);
    }

    ctx.globalCompositeOperation = 'source-over';
    for (const m of smoke) {
      const f = m.age / m.life;
      ctx.globalAlpha = m.a * (f < 0.1 ? f / 0.1 : 1 - (f - 0.1) / 0.9);
      ctx.drawImage(SMOKE[m.c], m.x - m.r, m.y - m.r, m.r * 2, m.r * 2);
    }

    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of stars) {
      const a = starAlpha(s);
      if (a <= 0.01) continue;
      const col = s.c2 && s.age > s.changeAt ? s.c2 : s.c;
      if (s.hn > 1 && s.ta > 0) {
        const oldest = s.hn < s.hl ? 0 : s.hi;
        ctx.globalAlpha = a * s.ta;
        ctx.strokeStyle = CSS[s.tc || col];
        ctx.lineWidth = s.size * 0.85;
        ctx.beginPath();
        ctx.moveTo(s.hist[oldest * 2], s.hist[oldest * 2 + 1]);
        for (let k = 1; k < s.hn; k++) {
          const idx = (oldest + k) % s.hl;
          ctx.lineTo(s.hist[idx * 2], s.hist[idx * 2 + 1]);
        }
        ctx.lineTo(s.x, s.y);
        ctx.stroke();
        if (s.hn > 12) {
          const from = s.hn - Math.floor(s.hn / 3);
          const idx0 = (oldest + from) % s.hl;
          ctx.globalAlpha = a * Math.min(1, s.ta * 1.4);
          ctx.lineWidth = s.size * 1.3;
          ctx.beginPath();
          ctx.moveTo(s.hist[idx0 * 2], s.hist[idx0 * 2 + 1]);
          for (let k = from + 1; k < s.hn; k++) {
            const idx = (oldest + k) % s.hl;
            ctx.lineTo(s.hist[idx * 2], s.hist[idx * 2 + 1]);
          }
          ctx.lineTo(s.x, s.y);
          ctx.stroke();
        }
      }
      if (s.ha > 0) {
        const blip = s.c2 && Math.abs(s.age - s.changeAt) < 0.07 ? 1.7 : 1;
        const r = s.size * 3.4 * (0.65 + 0.35 * a) * blip;
        ctx.globalAlpha = Math.min(1, a * s.ha * blip);
        ctx.drawImage(GLOW[col], s.x - r, s.y - r, r * 2, r * 2);
      }
    }

    let fill = '';
    for (const p of sparks) {
      const f = p.age / p.life;
      let a = 1 - f * f;
      if (p.twinkle && Math.random() < 0.45) a *= 0.15;
      ctx.globalAlpha = a;
      const col = CSS[p.c];
      if (col !== fill) { ctx.fillStyle = col; fill = col; }
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }

    for (const sh of shells) {
      const r = sh.tail === 'whistle' ? 3.5 : sh.tail === 'comet' ? 9 : 6;
      ctx.globalAlpha = sh.tail === 'whistle' ? 0.55 : 0.95;
      ctx.drawImage(GLOW[sh.tail === 'whistle' ? 'orange' : 'gold'], sh.x - r, sh.y - r, r * 2, r * 2);
    }

    for (const f of flashes) {
      const t = 1 - f.age / f.life;
      ctx.globalAlpha = t * t;
      const r = f.r * (0.6 + 0.4 * t);
      ctx.drawImage(GLOW[f.c], f.x - r, f.y - r, r * 2, r * 2);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(skyline, 0, 0, W, H);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
    lastFrame = now;
    // Drop resolution, then particle counts, if the device cannot keep up.
    if (dt > 0.026) slowTime += dt;
    else slowTime = Math.max(0, slowTime - dt * 0.5);
    if (slowTime > 1.5) {
      slowTime = 0;
      if (dprCap > 1) { dprCap = 1; resize(); }
      else if (quality > 0.45) { quality *= 0.8; maxStars *= 0.8; maxSparks *= 0.8; }
    }
    update(dt);
    draw();
  }

  function start() {
    if (running || !shown || document.hidden) return;
    running = true;
    lastFrame = performance.now();
    raf = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(raf);
  }

  function userLaunch(x, y) {
    audio.unlock();
    lastUser = clock;
    if (!userTapped) {
      userTapped = true;
      hint.classList.add('is-gone');
    }
    launch(x, y);
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    const r = canvas.getBoundingClientRect();
    userLaunch(e.clientX - r.left, e.clientY - r.top);
  });
  // Older iOS only lets audio start on touchend, so unlock again when the finger lifts.
  canvas.addEventListener('pointerup', () => audio.unlock());
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    userLaunch(rand(0.15, 0.85) * W, rand(0.12, 0.5) * H);
  });

  soundBtn.addEventListener('click', () => {
    audio.setOn(!audio.on);
    syncSoundBtn();
  });

  finaleBtn.addEventListener('click', () => {
    if (finaleTimers.length) return;
    audio.unlock();
    lastUser = clock;
    userTapped = true;
    hint.classList.add('is-gone');
    finaleBtn.disabled = true;
    const later = (ms, fn) => finaleTimers.push(setTimeout(fn, ms));
    for (let i = 0; i < 14; i++) {
      later(i * 290 + rand(0, 140), () => {
        let type;
        do type = pickShell().id; while (type === 'salute');
        launch(rand(0.1, 0.9) * W, rand(0.12, 0.45) * H, { type });
      });
    }
    later(4300, () => {
      for (let i = 0; i < 4; i++) launch(((i + 0.5) / 4) * W, rand(0.12, 0.25) * H, { type: i % 2 ? 'kamuro' : 'willow' });
    });
    later(4900, () => {
      for (let i = 0; i < 3; i++) launch(((i + 1) / 4) * W + rand(-20, 20), rand(0.18, 0.35) * H, { type: 'salute' });
    });
    later(7600, () => {
      finaleTimers = [];
      finaleBtn.disabled = false;
      lastUser = clock;
    });
  });

  new ResizeObserver(() => resize()).observe(stage);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stop(); audio.pause(); }
    else start();
  });

  return {
    show() {
      if (shown) return;
      shown = true;
      stage.hidden = false;
      resize();
      nextAuto = clock + 0.6;
      start();
    },
    hide() {
      if (!shown) return;
      shown = false;
      stage.hidden = true;
      stop();
      audio.pause();
      finaleTimers.forEach(clearTimeout);
      finaleTimers = [];
      finaleBtn.disabled = false;
      shells.length = stars.length = sparks.length = flashes.length = glows.length = smoke.length = 0;
    },
    launch: (x, y, type) => launch(x, y, { type }),
    stats: () => ({ stars: stars.length, sparks: sparks.length, shells: shells.length, quality, dpr })
  };
}

export const FIREWORK_TYPES = SHELLS.map(({ id, name, about }) => ({ id, name, about }));
