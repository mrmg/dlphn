// Guess the carol: ten traditional carols, drawn from a longer list, played on the calendar's music box. Each question plays a
// short clip of the best-known line and offers four titles; after the answer the whole carol plays
// while the right answer shows. The score stays on the player's own screen. Only numbers (question,
// right or wrong, final score) go to analytics: no names, nothing typed.
//
// Sound: every tune is rendered offline (OfflineAudioContext) to a WAV and played through one
// <audio> element. An <audio> element still plays when an iPhone's silent switch is on, which
// Web Audio does not, and once a tap has started it, later tunes may start without another tap.
import { renderSong } from '../audio.js';
import { track } from '../../../src/analytics.js';
import { APP_ID, ROUND, quizSongs, makeRound, verdict, encodeWav } from './carol-quiz-core.js';
import './carol-quiz.css';

export { APP_ID };

// ---------------------------------------------------------------------------
// Tunes: rendered one at a time, in the order asked for, cached per question
// ---------------------------------------------------------------------------

function createTunes() {
  const cache = new Map(); // `${id}:clip|full` -> Promise<object URL>
  const owned = new Map(); // same key -> URL, to revoke
  let queue = Promise.resolve();
  let dead = false;

  function get(song, kind) {
    const key = `${song.id}:${kind}`;
    if (!cache.has(key)) {
      const job = queue.then(async () => {
        if (dead) throw new Error('closed');
        const buf = await renderSong(song, kind === 'clip' ? { from: song.clip.from, to: song.clip.to, tail: 2.2 } : { tail: 3 });
        if (dead) throw new Error('closed');
        const url = URL.createObjectURL(new Blob([encodeWav(buf.getChannelData(0), buf.sampleRate)], { type: 'audio/wav' }));
        owned.set(key, url);
        return url;
      });
      queue = job.catch(() => {});
      job.catch(() => cache.delete(key));
      cache.set(key, job);
    }
    return cache.get(key);
  }

  /** Let go of a question's tunes once it is behind us (each full carol is a few MB). */
  function release(song) {
    for (const kind of ['clip', 'full']) {
      const key = `${song.id}:${kind}`;
      const url = owned.get(key);
      if (url) URL.revokeObjectURL(url);
      owned.delete(key);
      cache.delete(key);
    }
  }

  function dispose() {
    dead = true;
    for (const url of owned.values()) URL.revokeObjectURL(url);
    owned.clear();
    cache.clear();
  }

  return { get, release, dispose };
}

// ---------------------------------------------------------------------------
// The game
// ---------------------------------------------------------------------------

const h = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const ICON_PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
const ICON_AGAIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a7 7 0 1 1-6.6 4.7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M4 4.5v5.2h5.2z"/></svg>';

export function mount(host, { day = 0 } = {}) {
  const songs = quizSongs();
  const tunes = createTunes();
  const player = new Audio();
  player.preload = 'auto';
  player.setAttribute('playsinline', '');

  let round = [];
  let index = 0;
  let score = 0;
  let answered = false;
  let started = false;
  let finished = false;
  let playToken = 0;
  let playing = null; // 'clip' | 'full' | null
  let unlocked = false;

  // ---- DOM ----
  const root = h('div', 'cq');
  const card = h('div', 'cq-card');
  root.append(card);

  // intro
  const intro = h('section', 'cq-screen cq-intro');
  intro.append(
    h('p', 'cq-kicker', day ? `Door ${day}` : 'Advent game'),
    h('h2', 'cq-title', 'Guess the carol'),
    h('p', 'cq-lede', `${ROUND} Christmas carols on the music box, a different mix every time. Listen to the tune, then pick its name.`),
  );
  const startBtn = h('button', 'cq-primary', 'Start');
  startBtn.type = 'button';
  intro.append(startBtn, h('p', 'cq-small', 'Turn your sound up first.'));

  // question
  const quiz = h('section', 'cq-screen cq-quiz');
  const top = h('div', 'cq-top');
  const count = h('span', 'cq-count');
  const scoreEl = h('span', 'cq-score');
  top.append(count, scoreEl);
  const pips = h('ol', 'cq-pips');
  pips.setAttribute('aria-hidden', 'true');
  const playBtn = h('button', 'cq-play');
  playBtn.type = 'button';
  const playIcon = h('span', 'cq-play-icon');
  const playLabel = h('span', 'cq-play-label');
  const eq = h('span', 'cq-eq');
  eq.append(h('i'), h('i'), h('i'), h('i'));
  playBtn.append(playIcon, eq, playLabel);
  const bar = h('div', 'cq-bar');
  const barFill = h('i');
  bar.append(barFill);
  const ask = h('h3', 'cq-ask', 'Which carol is this?');
  const choices = h('div', 'cq-choices');
  const reveal = h('div', 'cq-reveal');
  reveal.setAttribute('aria-live', 'polite');
  const resultLine = h('p', 'cq-result');
  const nowLine = h('p', 'cq-now');
  const nextBtn = h('button', 'cq-primary cq-next');
  nextBtn.type = 'button';
  reveal.append(resultLine, nowLine, nextBtn);
  quiz.append(top, pips, playBtn, bar, ask, choices, reveal);

  // results
  const end = h('section', 'cq-screen cq-end');
  const endTitle = h('h2', 'cq-title');
  const endLine = h('p', 'cq-lede');
  const list = h('ol', 'cq-list');
  const againBtn = h('button', 'cq-primary', 'Play again');
  againBtn.type = 'button';
  end.append(h('p', 'cq-kicker', 'Your score'), endTitle, endLine, list, againBtn);

  // problem (no Web Audio rendering on this device)
  const oops = h('section', 'cq-screen cq-oops');
  oops.append(h('h2', 'cq-title', 'The music box is stuck'), h('p', 'cq-lede', 'Sorry, the tunes would not play on this device. Please try again on another phone or computer.'));

  card.append(intro, quiz, end, oops);
  host.append(root);

  function screen(which) {
    for (const s of [intro, quiz, end, oops]) s.hidden = s !== which;
    root.scrollTop = 0;
    host.scrollTop = 0;
  }

  // ---- sound ----
  function setPlayState(state) {
    // state: 'loading' | 'playing' | 'idle'
    playBtn.dataset.state = state;
    const kind = answered ? 'full' : 'clip';
    if (state === 'loading') playLabel.textContent = 'Tuning the music box';
    else if (state === 'playing') playLabel.textContent = kind === 'full' ? 'Playing the whole carol' : 'Listen';
    else playLabel.textContent = kind === 'full' ? 'Play the whole carol again' : 'Play the tune again';
    playIcon.innerHTML = state === 'idle' && player.currentTime > 0 ? ICON_AGAIN : ICON_PLAY;
    playBtn.setAttribute('aria-label', playLabel.textContent);
  }

  async function play(kind) {
    const q = round[index];
    if (!q) return;
    const token = ++playToken;
    player.pause();
    playing = null;
    barFill.style.width = '0%';
    setPlayState('loading');
    let url;
    try {
      url = await tunes.get(q.song, kind);
    } catch (err) {
      if (token !== playToken) return;
      failed(err);
      return;
    }
    if (token !== playToken) return;
    player.src = url;
    playing = kind;
    try {
      await player.play();
      if (token === playToken) setPlayState('playing');
    } catch {
      // Autoplay refused (no tap yet on this element): the button plays it.
      if (token === playToken) { playing = null; setPlayState('idle'); }
    }
    if (kind === 'clip') {
      // While they think: get the whole carol and the next clip ready.
      tunes.get(q.song, 'full').catch(() => {});
      const next = round[index + 1];
      if (next) tunes.get(next.song, 'clip').catch(() => {});
    }
  }

  function stop() {
    playToken++;
    player.pause();
    playing = null;
  }

  player.addEventListener('timeupdate', () => {
    if (player.duration > 0) barFill.style.width = `${Math.min(100, (player.currentTime / player.duration) * 100)}%`;
  });
  player.addEventListener('ended', () => {
    barFill.style.width = '100%';
    playing = null;
    setPlayState('idle');
    if (answered) nextBtn.classList.add('is-ready');
  });

  function unlock() {
    // Start the <audio> element inside the tap, so later tunes may start on their own (iOS).
    if (unlocked) return;
    unlocked = true;
    try {
      player.src = URL.createObjectURL(new Blob([encodeWav(new Float32Array(2205), 44100)], { type: 'audio/wav' }));
      const p = player.play();
      if (p && p.catch) p.catch(() => {});
    } catch { /* the play button still works */ }
  }

  function failed(err) {
    if (finished) return;
    stop();
    screen(oops);
    track('quiz_error', { app: APP_ID, day, question: index + 1, reason: String(err?.message || 'render').slice(0, 40) });
  }

  // ---- flow ----
  function prepare() {
    // A fresh set of carols (none from the last round, while there are enough others). Render the
    // first question's tunes while the intro is on screen.
    round = makeRound(songs, Math.random, ROUND, { avoid: new Set(round.map((q) => q.song.id)) });
    tunes.get(round[0].song, 'clip').catch(() => {});
    tunes.get(round[0].song, 'full').catch(() => {});
  }

  function begin(replay) {
    if (replay) {
      for (const q of round) tunes.release(q.song);
      prepare();
    }
    index = 0;
    score = 0;
    started = true;
    finished = false;
    pips.replaceChildren(...round.map(() => h('li')));
    track('quiz_start', { app: APP_ID, day, replay });
    showQuestion();
  }

  function showQuestion() {
    const q = round[index];
    answered = false;
    screen(quiz);
    count.textContent = `Carol ${index + 1} of ${round.length}`;
    scoreEl.textContent = `Score ${score}`;
    [...pips.children].forEach((p, i) => p.classList.toggle('is-now', i === index));
    reveal.hidden = true;
    nextBtn.classList.remove('is-ready');
    ask.hidden = false;
    choices.replaceChildren(...q.choices.map((c) => {
      const b = h('button', 'cq-choice', c.title);
      b.type = 'button';
      b.dataset.id = c.id;
      b.addEventListener('click', () => answer(c.id));
      return b;
    }));
    play('clip');
  }

  function answer(id) {
    if (answered) return;
    answered = true;
    const q = round[index];
    const right = id === q.song.id;
    if (right) score++;
    q.right = right;
    scoreEl.textContent = `Score ${score}`;
    pips.children[index]?.classList.add(right ? 'is-right' : 'is-wrong');
    for (const b of choices.children) {
      b.disabled = true;
      if (b.dataset.id === q.song.id) b.classList.add('is-right');
      else if (b.dataset.id === id) b.classList.add('is-wrong');
    }
    resultLine.textContent = right ? `Yes! That's ${q.song.title}.` : `Not quite. It's ${q.song.title}.`;
    resultLine.className = `cq-result ${right ? 'is-right' : 'is-wrong'}`;
    nowLine.textContent = 'Here is the whole carol. Sing along!';
    nextBtn.textContent = index + 1 < round.length ? 'Next carol' : 'See my score';
    reveal.hidden = false;
    ask.hidden = true; // keeps Next on screen on small phones
    requestAnimationFrame(() => {
      const r = nextBtn.getBoundingClientRect();
      if (r.bottom > innerHeight - 8) nextBtn.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    track('quiz_answer', { app: APP_ID, day, question: index + 1, correct: right });
    play('full');
    // While this carol plays, get the next question's clip and whole carol ready.
    const upcoming = round[index + 1];
    if (upcoming) { tunes.get(upcoming.song, 'clip').catch(() => {}); tunes.get(upcoming.song, 'full').catch(() => {}); }
  }

  function next() {
    stop();
    tunes.release(round[index].song);
    index++;
    if (index < round.length) showQuestion();
    else finish();
  }

  function finish() {
    finished = true;
    screen(end);
    endTitle.textContent = `You got ${score} out of ${round.length}`;
    endLine.textContent = verdict(score, round.length);
    list.replaceChildren(...round.map((q) => {
      const li = h('li', q.right ? 'is-right' : 'is-wrong');
      li.append(h('span', 'cq-mark', q.right ? '✓' : '✗'), h('span', null, q.song.title));
      li.setAttribute('aria-label', `${q.song.title}: ${q.right ? 'right' : 'wrong'}`);
      return li;
    }));
    track('quiz_complete', { app: APP_ID, day, score, total: round.length });
  }

  startBtn.addEventListener('click', () => { unlock(); begin(false); });
  againBtn.addEventListener('click', () => { unlock(); begin(true); });
  playBtn.addEventListener('click', () => {
    unlock();
    if (playing) { player.currentTime = 0; player.play().catch(() => {}); return; }
    play(answered ? 'full' : 'clip');
  });
  nextBtn.addEventListener('click', next);

  const onHidden = () => { if (document.hidden) { player.pause(); playing = null; setPlayState('idle'); } };
  document.addEventListener('visibilitychange', onHidden);

  if (typeof (globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext) !== 'function') screen(oops);
  else { prepare(); screen(intro); }
  startBtn.focus({ preventScroll: true });

  return {
    destroy() {
      if (started && !finished) track('quiz_exit', { app: APP_ID, day, question: index + 1, score });
      stop();
      player.removeAttribute('src');
      try { player.load(); } catch { /* ignore */ }
      document.removeEventListener('visibilitychange', onHidden);
      tunes.dispose();
      root.remove();
    },
  };
}
