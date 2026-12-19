// Full-screen viewer for what is behind a door: one image, a slideshow, a video, or a small game.
// The media sits in the same on-screen box the camera has just framed inside the cubby,
// so the hand-over from 3D to the viewer is seamless.

import { loadApp } from './apps/index.js';
import { track } from '../../src/analytics.js';

const el = (tag, cls, attrs = {}) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

export function createViewer({ audio, music }) {
  const root = el('div', 'viewer', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Door contents', hidden: '' });
  const stage = el('div', 'viewer-stage');
  const chip = el('div', 'viewer-chip');
  const caption = el('div', 'viewer-caption');
  const close = el('button', 'viewer-btn viewer-close', { type: 'button', 'aria-label': 'Close' });
  close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const prev = el('button', 'viewer-btn viewer-prev', { type: 'button', 'aria-label': 'Previous' });
  prev.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>';
  const next = el('button', 'viewer-btn viewer-next', { type: 'button', 'aria-label': 'Next' });
  next.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
  const dots = el('div', 'viewer-dots');
  root.append(stage, chip, caption, prev, next, dots, close);
  document.body.append(root);

  let content = null, index = 0, resolveClose = null, slides = [];
  let app = null; // the running game, when the door holds one

  function build(item) {
    const wrap = el('div', 'viewer-slide');
    let media;
    if (item.type === 'video') {
      media = el('video', 'viewer-media', { playsinline: '', controls: '', preload: 'auto', controlslist: 'nodownload noremoteplayback', disablepictureinpicture: '' });
      media.src = item.url;
    } else {
      media = el('img', 'viewer-media', { alt: item.caption || content.title || '', draggable: 'false' });
      media.src = item.url;
    }
    media.addEventListener('contextmenu', (e) => e.preventDefault());
    wrap.append(media);
    return wrap;
  }

  function show(i, instant = false) {
    index = (i + content.items.length) % content.items.length;
    slides.forEach((s, n) => {
      s.classList.toggle('is-active', n === index);
      const v = s.querySelector('video');
      if (v && n !== index) v.pause();
    });
    const item = content.items[index];
    caption.textContent = item.caption || content.caption || '';
    caption.hidden = !caption.textContent;
    [...dots.children].forEach((d, n) => d.classList.toggle('is-active', n === index));
    const v = slides[index].querySelector('video');
    // Music steps aside while a video with sound is on screen, and carries on otherwise.
    music.duck(musicStepsAside(item));
    if (v) {
      v.currentTime = 0;
      v.play().catch(() => {});
    }
    if (!instant) audio.sfx('click', { volume: 0.5 });
  }

  function openApp(c) {
    const host = el('div', 'viewer-app');
    stage.append(host);
    prev.hidden = next.hidden = dots.hidden = true;
    caption.hidden = true;
    music.duck(true);
    track('door_content', { day: c.day, kind: 'app', app: c.app });
    loadApp(c.app)
      .then((mod) => {
        if (content !== c) return;
        // A game may use the door's pictures (Fuzzy Films does); the others ignore them.
        app = mod.mount(host, { day: c.day, items: c.items });
      })
      .catch(() => {
        if (content !== c) return;
        host.append(el('p', 'viewer-app-error'));
        host.lastChild.textContent = 'Sorry, this game would not load. Please check your connection and try again.';
        track('app_load_error', { day: c.day, app: c.app });
      });
  }

  function open(c) {
    content = c;
    stage.replaceChildren();
    dots.replaceChildren();
    if (c.app) {
      chip.textContent = c.title || `${c.day} December`;
      openApp(c);
      root.hidden = false;
      requestAnimationFrame(() => root.classList.add('is-open'));
      close.focus({ preventScroll: true });
      return new Promise((r) => { resolveClose = r; });
    }
    slides = c.items.map(build);
    stage.append(...slides);
    const many = c.items.length > 1;
    prev.hidden = next.hidden = dots.hidden = !many;
    if (many) c.items.forEach(() => dots.append(el('span', 'viewer-dot')));
    chip.textContent = c.title || `${c.day} December`;
    track('door_content', { day: c.day, kind: c.items[0]?.type || 'none', items: c.items.length });
    show(0, true);
    root.hidden = false;
    // Next frame, so the fade actually runs.
    requestAnimationFrame(() => root.classList.add('is-open'));
    close.focus({ preventScroll: true });
    return new Promise((r) => { resolveClose = r; });
  }

  function shut() {
    if (!content) return;
    root.classList.remove('is-open');
    slides.forEach((s) => s.querySelector('video')?.pause());
    if (app) { try { app.destroy(); } catch { /* ignore */ } app = null; }
    music.duck(false);
    const done = resolveClose;
    resolveClose = null;
    content = null;
    setTimeout(() => { root.hidden = true; stage.replaceChildren(); }, 320);
    done?.();
  }

  close.addEventListener('click', shut);
  prev.addEventListener('click', () => show(index - 1));
  next.addEventListener('click', () => show(index + 1));
  // A tap on the dark backdrop closes a picture, but not a game (too easy to lose a half-played round).
  root.addEventListener('click', (e) => { if (content?.app) return; if (e.target === root || e.target === stage || e.target.classList.contains('viewer-slide')) shut(); });
  window.addEventListener('keydown', (e) => {
    if (!content) return;
    if (e.key === 'Escape') shut();
    else if (e.key === 'ArrowRight' && content.items.length > 1) show(index + 1);
    else if (e.key === 'ArrowLeft' && content.items.length > 1) show(index - 1);
  });

  // Swipe between slides, or down to close.
  let touch = null;
  stage.addEventListener('pointerdown', (e) => { touch = content?.app ? null : { x: e.clientX, y: e.clientY }; });
  stage.addEventListener('pointerup', (e) => {
    if (!touch || !content || content.app) return;
    const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
    touch = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) && content.items.length > 1) show(index + (dx < 0 ? 1 : -1));
    else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) shut();
  });

  return { open, close: shut, get isOpen() { return !!content; } };
}

/** The music steps aside for a video, unless the vault found the video has no sound track. */
export function musicStepsAside(item) {
  return item.type === 'video' && !item.silent;
}
