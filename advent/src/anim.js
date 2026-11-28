// Tiny promise-based animation kit driven by one ticker. No dependencies.

const active = new Set();
let timeScale = 1;

export function setTimeScale(s) { timeScale = s; }

export function tick(dt) {
  const step = dt * timeScale;
  for (const a of active) {
    if (a.step(step) === false) {
      active.delete(a);
      a.done();
    }
  }
}

export const ease = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - (1 - t) ** 3,
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  outQuart: (t) => 1 - (1 - t) ** 4,
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: (s = 1.70158) => (t) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2,
  inBack: (s = 1.70158) => (t) => (s + 1) * t * t * t - s * t * t,
  outBounce: (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
  outElastic: (t) => (t === 0 || t === 1 ? t : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1)
};

// tween(seconds, (k, t) => ..., easing): k is the eased 0..1 progress.
export function tween(dur, fn, easing = ease.inOutCubic) {
  return new Promise((resolve) => {
    let t = 0;
    if (dur <= 0) { fn(easing(1), 1); resolve(); return; }
    active.add({
      step(dt) {
        t = Math.min(1, t + dt / dur);
        fn(easing(t), t);
        return t < 1;
      },
      done: resolve
    });
  });
}

export function wait(sec) {
  return tween(sec, () => {}, ease.linear);
}

// Damped spring from `from` to `to`. Resolves once it has settled.
export function spring({ from, to, velocity = 0, stiffness = 120, damping = 10, onUpdate, rest = 0.002, maxTime = 6 }) {
  return new Promise((resolve) => {
    let x = from, v = velocity, t = 0;
    active.add({
      step(dt) {
        // Sub-step for stability at low frame rates.
        const n = Math.max(1, Math.ceil(dt / 0.008));
        const h = dt / n;
        for (let i = 0; i < n; i++) {
          const a = -stiffness * (x - to) - damping * v;
          v += a * h;
          x += v * h;
        }
        t += dt;
        onUpdate(x, v);
        if ((Math.abs(x - to) < rest && Math.abs(v) < rest * 10) || t > maxTime) {
          onUpdate(to, 0);
          return false;
        }
        return true;
      },
      done: resolve
    });
  });
}

// Free-running per-frame callback; return false from fn to stop. Resolves when stopped.
export function run(fn) {
  return new Promise((resolve) => {
    let t = 0;
    active.add({
      step(dt) { t += dt; return fn(dt, t) !== false; },
      done: resolve
    });
  });
}

export const lerp = (a, b, k) => a + (b - a) * k;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
