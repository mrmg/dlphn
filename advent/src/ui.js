// The page furniture around the 3D scene: start curtain, corner controls, toasts, and an
// accessible list of door buttons for keyboard and screen-reader users.

const ICON = {
  sound: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path class="on" d="M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/><path class="off" d="M17 9.5l5 5M22 9.5l-5 5"/>',
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/><path class="off" d="M3 3l18 18"/>',
  home: '<path d="M4 11l8-7 8 7"/><path d="M6 10v9h12v-9"/>',
  reset: '<path d="M4 12a8 8 0 108-8H7"/><path d="M10 1L7 4l3 3"/>'
};

function el(tag, cls, html) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
}

function iconButton(name, label) {
  const b = el('button', 'hud-btn', `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[name]}</svg>`);
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.title = label;
  return b;
}

export function createUI() {
  const curtain = el('div', 'curtain', `
    <div class="curtain-card">
      <p class="curtain-kicker">Dolphin School</p>
      <h1 class="curtain-title">Advent Calendar</h1>
      <div class="curtain-bar" role="progressbar" aria-label="Loading"><span></span></div>
      <button type="button" class="curtain-start" disabled>Getting ready…</button>
      <p class="curtain-note">Best with sound on</p>
      <p class="curtain-credit"></p>
    </div>`);
  const startBtn = curtain.querySelector('.curtain-start');
  const note = curtain.querySelector('.curtain-note');

  const hud = el('div', 'hud');
  const badge = el('span', 'hud-badge', 'Beta: all doors open');
  badge.hidden = true;
  const reset = iconButton('reset', 'Close all the doors again');
  const home = iconButton('home', 'Show the whole calendar');
  const music = iconButton('music', 'Music');
  const sound = iconButton('sound', 'Sound');
  hud.append(badge, reset, home, music, sound);

  const toastEl = el('div', 'toast');
  toastEl.setAttribute('role', 'status');
  toastEl.setAttribute('aria-live', 'polite');
  const hintEl = el('div', 'hint', 'Tap a door to open it');
  const list = el('nav', 'door-list');
  list.setAttribute('aria-label', 'Doors');

  document.body.append(curtain, hud, toastEl, hintEl, list);

  const api = {
    onReset: null, onHome: null, onSound: null, onMusic: null,
    progress(p) { document.documentElement.style.setProperty('--load', p.toFixed(3)); },
    waitForStart() {
      startBtn.disabled = false;
      startBtn.textContent = 'Open the calendar';
      curtain.classList.add('is-ready');
      return new Promise((resolve) => {
        startBtn.addEventListener('click', () => {
          curtain.classList.add('is-gone');
          document.body.classList.add('started');
          setTimeout(() => curtain.remove(), 1300);
          resolve();
        }, { once: true });
      });
    },
    fail() {
      startBtn.textContent = 'Something went wrong';
      note.textContent = 'Please reload the page to try again.';
    },
    setState(state, hasKey) {
      const beta = state.mode === 'beta';
      badge.hidden = !beta;
      for (const b of list.children) {
        const day = Number(b.dataset.day);
        const openNow = state.released.includes(day);
        b.setAttribute('aria-label', openNow ? `Door ${day}` : `Door ${day}, opens on ${day} December`);
      }
      if (!hasKey) note.textContent = 'Open this from the link in the Year 4 group to see inside the doors.';
    },
    setAudio({ sound: s, music: m }) {
      sound.classList.toggle('is-off', !s);
      sound.setAttribute('aria-pressed', String(s));
      music.classList.toggle('is-off', !m);
      music.setAttribute('aria-pressed', String(m));
    },
    setDoors(days, onPick) {
      list.replaceChildren(...days.map((day) => {
        const b = el('button', '', String(day));
        b.type = 'button';
        b.dataset.day = day;
        b.setAttribute('aria-label', `Door ${day}`);
        b.addEventListener('click', () => onPick(day));
        return b;
      }));
    },
    markOpened(day) {
      list.querySelector(`[data-day="${day}"]`)?.setAttribute('data-opened', '');
    },
    setCredits(tracks) {
      if (!tracks.length) return;
      const artists = [...new Set(tracks.map((t) => t.artist))].join(', ');
      const lic = tracks[0];
      const c = curtain.querySelector('.curtain-credit');
      if (c) c.innerHTML = `Music: ${tracks.map((t) => `\u201c${t.title}\u201d`).join(', ')} by ${artists} (incompetech.com), licensed under <a href="${lic.licenceUrl}" target="_blank" rel="noopener">${lic.licence}</a>`;
      music.title = `Music by ${artists} (incompetech.com), ${lic.licence}`;
    },
    clearOpened() { for (const b of list.children) b.removeAttribute('data-opened'); },
    hud(show) { hud.classList.toggle('is-hidden', !show); },
    toast(text, ms = 3200) {
      toastEl.textContent = text;
      toastEl.classList.add('is-on');
      clearTimeout(api._t);
      api._t = setTimeout(() => toastEl.classList.remove('is-on'), ms);
    },
    hint() {
      hintEl.classList.add('is-on');
      clearTimeout(api._h);
      api._h = setTimeout(() => hintEl.classList.remove('is-on'), 6000);
    },
    clearHint() { hintEl.classList.remove('is-on'); }
  };

  let soundOn = true, musicOn = true;
  const origSet = api.setAudio;
  api.setAudio = (s) => { soundOn = s.sound; musicOn = s.music; origSet(s); };
  sound.addEventListener('click', () => { soundOn = !soundOn; origSet({ sound: soundOn, music: musicOn }); api.onSound?.(soundOn); });
  music.addEventListener('click', () => { musicOn = !musicOn; origSet({ sound: soundOn, music: musicOn }); api.onMusic?.(musicOn); });
  home.addEventListener('click', () => api.onHome?.());
  reset.addEventListener('click', () => api.onReset?.());
  return api;
}
