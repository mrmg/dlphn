// Tiny 8-bit sounds: square-wave blips via WebAudio, no audio assets.
// The context is created lazily on the first user gesture (autoplay policy).

let ctx = null;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function unlockAudio() {
  ac();
}

function blip(freq, dur = 0.07, type = 'square', vol = 0.06, when = 0) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + when;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  countBeep: () => blip(440, 0.12, 'square', 0.07),
  goBeep: () => blip(880, 0.3, 'square', 0.09),
  mashTick: () => blip(180, 0.03, 'square', 0.025),
  jump: () => blip(660, 0.08, 'square', 0.05),
  hurdleHit: () => blip(110, 0.25, 'sawtooth', 0.07),
  finish: () => {
    blip(523, 0.1, 'square', 0.07);
    blip(659, 0.1, 'square', 0.07, 0.1);
    blip(784, 0.1, 'square', 0.07, 0.2);
    blip(1047, 0.25, 'square', 0.08, 0.3);
  },
  lose: () => {
    blip(330, 0.12, 'square', 0.06);
    blip(262, 0.12, 'square', 0.06, 0.13);
    blip(196, 0.3, 'square', 0.06, 0.26);
  }
};
