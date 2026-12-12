// Guess the film on its own page, for everyone (Mark, 12 Dec 2026: "the quiz on reception's board"),
// linked from the Reception menu and the Games page. The game is door 13 of the advent calendar, so the
// page was to open with that door at midnight on Sunday 13 December; Mark released it at 23:30 on the
// 12th so he could test it ("we're close enough to midnight"). The dev server skips the wait.
import { mount } from '../../advent/src/apps/emoji-quiz.js';

export const OPENS = Date.UTC(2026, 11, 12, 23, 30);

const host = document.getElementById('quiz');
const back = document.getElementById('back');

// From the Reception menu (?reception), the way back is Reception's week, not the Games page.
if (new URLSearchParams(location.search).has('reception')) {
  back.href = '/?reception';
  back.textContent = '◀ This week';
}

if (import.meta.env.DEV || Date.now() >= OPENS) {
  mount(host, { day: 0 });
} else {
  const card = document.createElement('div');
  card.className = 'cq';
  card.innerHTML = `<div class="cq-card eq-soon">
    <p class="cq-kicker">Christmas game</p>
    <h1 class="cq-title">Guess the film</h1>
    <p class="eq-emoji" aria-hidden="true">🎬🎄</p>
    <p class="cq-lede">Christmas films hidden in emoji. The game opens on Sunday 13 December.</p>
  </div>`;
  host.append(card);
}
