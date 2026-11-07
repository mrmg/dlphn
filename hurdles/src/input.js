// Shared input: three arcade buttons (left-run / jump / right-run) + desktop Z X C.
// Emits CustomEvent('hurdles-press', { detail: kind }) where kind is
// 'left' | 'jump' | 'right'. Presses are discrete events — mash friendly.

const bus = new EventTarget();

export function press(kind) {
  bus.dispatchEvent(new CustomEvent('hurdles-press', { detail: kind }));
}

export function onPress(handler) {
  const wrapped = (e) => handler(e.detail);
  bus.addEventListener('hurdles-press', wrapped);
  return () => bus.removeEventListener('hurdles-press', wrapped);
}

const KEY_MAP = {
  KeyZ: 'left',
  KeyX: 'jump',
  KeyC: 'right',
  ArrowLeft: 'left',
  ArrowDown: 'jump',
  ArrowRight: 'right',
  Space: 'jump'
};

export function initDomControls() {
  // Keyboard: count only fresh keydowns (no auto-repeat — holding is not mashing).
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const kind = KEY_MAP[e.code];
    if (!kind) return;
    e.preventDefault();
    press(kind);
  });

  // Arcade buttons: pointerdown fires once per tap (multi-touch friendly).
  const bind = (id, kind) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.classList.add('pressed');
      press(kind);
    });
    const release = () => el.classList.remove('pressed');
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('pointerleave', release);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  bind('btnLeft', 'left');
  bind('btnJump', 'jump');
  bind('btnRight', 'right');
}
