// Background music: a shuffled playlist of recorded instrumental tracks (see advent/MUSIC.md
// for sources and licences). Falls back to the synthesized music box if the files cannot load.

const PREF = 'dlphn-advent-music';
const LEVEL = 0.42;

export function createMusic({ synth }) {
  let on = true;
  try { const v = localStorage.getItem(PREF); if (v !== null) on = v === '1'; } catch { /* private mode */ }
  let tracks = [];
  let order = [];
  let el = null;
  let started = false;
  let ducked = false;
  let fade = null;
  let fallback = false;

  const ready = fetch('/advent/audio/tracks.json')
    .then((r) => (r.ok ? r.json() : []))
    .then((list) => { tracks = Array.isArray(list) ? list : []; })
    .catch(() => { tracks = []; });

  function shuffle() {
    order = tracks.map((_, i) => i).sort(() => Math.random() - 0.5);
  }

  function fadeTo(target, ms = 600, then) {
    if (!el) return;
    clearInterval(fade);
    const from = el.volume, t0 = performance.now();
    fade = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      el.volume = Math.max(0, Math.min(1, from + (target - from) * k));
      if (k >= 1) { clearInterval(fade); then?.(); }
    }, 40);
  }

  function playNext() {
    if (!tracks.length) return;
    if (!order.length) shuffle();
    const t = tracks[order.shift()];
    const canOgg = el.canPlayType('audio/ogg; codecs="opus"');
    el.src = canOgg && t.files.ogg ? t.files.ogg : t.files.m4a;
    el.volume = 0;
    el.play().then(() => fadeTo(LEVEL, 1500)).catch(() => {});
  }

  function shouldPlay() {
    return started && on && !ducked && !document.hidden;
  }

  function sync() {
    if (fallback) { synth.setMusicOn(shouldPlay()); return; }
    if (!el) return;
    if (shouldPlay()) {
      if (!el.src) playNext();
      else if (el.paused) el.play().then(() => fadeTo(LEVEL, 800)).catch(() => {});
    } else if (!el.paused) {
      fadeTo(0, 400, () => el.pause());
    }
  }

  // Call from a user gesture.
  async function start() {
    if (started) return;
    started = true;
    synth.setMusicOn(false);
    await ready;
    if (!tracks.length) { fallback = true; sync(); return; }
    el = new Audio();
    el.preload = 'auto';
    el.addEventListener('ended', () => { setTimeout(() => { if (shouldPlay()) playNext(); else el.removeAttribute('src'); }, 2500); });
    el.addEventListener('error', () => { if (shouldPlay() && order.length) playNext(); });
    sync();
  }

  document.addEventListener('visibilitychange', sync);

  return {
    start,
    get on() { return on; },
    get tracks() { return tracks; },
    ready,
    setOn(v) {
      on = !!v;
      try { localStorage.setItem(PREF, on ? '1' : '0'); } catch { /* ignore */ }
      sync();
    },
    // Step aside for a video, then come back.
    duck(v) { ducked = !!v; sync(); }
  };
}
