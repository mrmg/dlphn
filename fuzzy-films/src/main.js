// Fuzzy Films on its own page, for everyone (Mark, 19 Dec 2026: "like last time ... for Reception
// directly on their Dashboard"), linked from the Reception menu and board, and the Games page. The game
// is door 20 of the advent calendar, so the page opens with that door at midnight on Sunday 20 December.
// The dev server skips the wait.
//
// The posters are not in this repository (it is public): they sit in public/fuzzy-films/p/ on the
// machine that builds the site, under names that say nothing about the film, with posters.json
// listing [{ "f": file name, "id": film id }]. Without them the game says its pictures are missing.
import { mount } from '../../advent/src/apps/fuzzy-quiz.js';

export const OPENS = Date.UTC(2026, 11, 20, 0, 0);
const POSTERS = '/fuzzy-films/p/';

const host = document.getElementById('quiz');
const back = document.getElementById('back');

// From the Reception menu or board (?reception), the way back is Reception's week, not the Games page.
if (new URLSearchParams(location.search).has('reception')) {
  back.href = '/?reception';
  back.textContent = '◀ This week';
}

async function posters() {
  try {
    const res = await fetch(`${POSTERS}posters.json`, { cache: 'no-cache' });
    if (!res.ok) return [];
    const list = await res.json();
    return Array.isArray(list)
      ? list.filter((p) => p && /^[a-z0-9]+\.(jpg|webp)$/.test(p.f) && typeof p.id === 'string')
        .map((p) => ({ type: 'image', caption: p.id, url: `${POSTERS}${p.f}` }))
      : [];
  } catch {
    return []; // a missing list comes back as the page itself, which is not JSON
  }
}

if (import.meta.env.DEV || Date.now() >= OPENS) {
  posters().then((items) => mount(host, { day: 0, items }));
} else {
  const card = document.createElement('div');
  card.className = 'cq';
  card.innerHTML = `<div class="cq-card eq-soon">
    <p class="cq-kicker">Christmas game</p>
    <h1 class="cq-title">Fuzzy Films</h1>
    <div class="fz-demo" aria-hidden="true">${'<i></i>'.repeat(20)}</div>
    <p class="cq-lede">Film posters that start as big fuzzy blocks and get sharper. The game opens on Sunday 20 December.</p>
  </div>`;
  host.append(card);
}
