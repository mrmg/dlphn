// Fuzzy Films (door 20): a film poster, with no writing on it, starts as a few big blocks and gets
// sharper every few seconds. The player types the film's name, picks it from the suggestions and
// presses Guess: one go per film, worth 5 points at the fuzziest down to 1 once the picture is clear.
// The picture stops while they type, so slow typing costs nothing. The posters come from the door
// itself (the vault), each labelled with its film's id; the rules are in fuzzy-quiz-core.js. It looks
// like the emoji quiz (door 13) and borrows its styles. The score stays on the player's own screen.
// Only numbers and yes/no go to analytics: never what was typed.
import { track } from '../../../src/analytics.js';
import {
  APP_ID, ROUND, STEP_MS, LAST_STEP, maxScore, pointsAt, stepAt, grid, filmsWithPictures, makeRound,
  searchIndex, suggest, exactMatch, verdict,
} from './fuzzy-quiz-core.js';
import './carol-quiz.css';
import './emoji-quiz.css';
import './fuzzy-quiz.css';

export { APP_ID };

const h = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

const button = (cls, text) => {
  const b = h('button', cls, text);
  b.type = 'button';
  return b;
};

const plural = (n) => `${n} point${n === 1 ? '' : 's'}`;
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

let mounts = 0;

export function mount(host, { day = 0, items = [] } = {}) {
  const films = filmsWithPictures(items);
  const index = searchIndex();
  const uid = `fz${++mounts}`;
  const images = new Map(); // film id -> a promise of its loaded <img>
  const imageOf = (film) => {
    if (!images.has(film.id)) images.set(film.id, loadImage(film.url).catch(() => null));
    return images.get(film.id);
  };

  let round = [];
  let at = 0;
  let score = 0;
  let answered = false;
  let started = false;
  let finished = false;
  let picked = null;
  let options = [];
  let active = -1;
  let leaving = 0;
  let img = null; // the poster on show
  let shown = -1; // the step drawn
  let clock = 0; // picture time used on this film, in ms
  let runningSince = null; // when the clock last started, or null while it is stopped
  let frame = 0;
  let typing = false;

  // ---- DOM ----
  const root = h('div', 'cq ef fz');
  const card = h('div', 'cq-card');
  root.append(card);

  // intro
  const intro = h('section', 'cq-screen cq-intro');
  const demo = h('div', 'fz-demo');
  demo.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 20; i++) demo.append(h('i'));
  const rules = h('ul', 'ef-rules');
  for (const line of [
    'A film poster starts as big fuzzy blocks and gets sharper every few seconds.',
    'Guess early for more points: 5 at the fuzziest, down to 1 once it is clear.',
    'The picture stops while you type, so take your time with the spelling.',
    'Type the film’s name, then pick it from the list. One go at each film.',
  ]) rules.append(h('li', null, line));
  const startBtn = button('cq-primary', 'Start');
  const introNote = h('p', 'cq-small');
  intro.append(
    h('p', 'cq-kicker', day ? `Door ${day}` : 'Christmas game'),
    h('h2', 'cq-title', 'Fuzzy Films'),
    h('p', 'cq-lede', `${Math.min(ROUND, films.length) || ROUND} films, some Christmassy, some not. How quickly can you spot them?`),
    demo, rules, startBtn, introNote,
  );

  // question
  const quiz = h('section', 'cq-screen cq-quiz');
  const top = h('div', 'cq-top');
  const count = h('span', 'cq-count');
  const scoreEl = h('span', 'cq-score');
  top.append(count, scoreEl);
  const pips = h('ol', 'cq-pips');
  pips.setAttribute('aria-hidden', 'true');
  const frameEl = h('div', 'fz-frame');
  const canvas = h('canvas', 'fz-pic');
  canvas.setAttribute('role', 'img');
  const paused = h('span', 'fz-paused', 'Paused while you type');
  frameEl.append(canvas, paused);
  const bar = h('div', 'cq-bar fz-bar');
  const barFill = h('i');
  bar.append(barFill);
  bar.setAttribute('aria-hidden', 'true');
  const ask = h('h3', 'cq-ask', 'Which film is this?');
  ask.id = `${uid}-ask`;

  const form = h('form', 'ef-form');
  form.setAttribute('autocomplete', 'off');
  form.noValidate = true;
  const field = h('div', 'ef-field');
  const input = h('input', 'ef-input');
  Object.assign(input, {
    type: 'text', name: `film-${uid}`, placeholder: 'Start typing the film’s name',
    autocomplete: 'off', spellcheck: false, enterKeyHint: 'go',
  });
  input.setAttribute('autocorrect', 'off');
  input.setAttribute('autocapitalize', 'off');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-controls', `${uid}-list`);
  input.setAttribute('aria-labelledby', ask.id);
  const guessBtn = h('button', 'cq-primary ef-guess', 'Guess');
  guessBtn.type = 'submit';
  field.append(input, guessBtn);
  const list = h('ul', 'ef-suggest');
  list.id = `${uid}-list`;
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Films');
  list.hidden = true;
  const msg = h('p', 'ef-msg');
  msg.setAttribute('aria-live', 'polite');
  form.append(field, list, msg);

  const tools = h('div', 'ef-tools');
  const passBtn = button('ef-tool', 'Pass');
  const worth = h('span', 'ef-worth');
  tools.append(passBtn, worth);

  const reveal = h('div', 'cq-reveal');
  reveal.setAttribute('aria-live', 'polite');
  const resultLine = h('p', 'cq-result');
  const nextBtn = button('cq-primary cq-next');
  reveal.append(resultLine, nextBtn);
  quiz.append(top, pips, frameEl, bar, ask, form, tools, reveal);

  // results
  const end = h('section', 'cq-screen cq-end');
  const endTitle = h('h2', 'cq-title');
  const endLine = h('p', 'cq-lede');
  const results = h('ol', 'cq-list');
  const againBtn = button('cq-primary', 'Play again');
  end.append(h('p', 'cq-kicker', 'Your score'), endTitle, endLine, results, againBtn);

  card.append(intro, quiz, end);
  host.append(root);

  function screen(which) {
    for (const s of [intro, quiz, end]) s.hidden = s !== which;
    root.scrollTop = 0;
    host.scrollTop = 0;
  }

  // ---- the picture ----
  // Drawn small (one canvas pixel per block) and then stretched with no smoothing, so each block
  // is a crisp square of the colours under it. The last step draws the poster itself.
  const small = document.createElement('canvas');

  function draw(step) {
    if (!img) return;
    const box = canvas.getBoundingClientRect();
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
    const w = Math.max(1, Math.round((box.width || 320) * ratio));
    const hgt = Math.max(1, Math.round((box.height || 400) * ratio));
    if (canvas.width !== w || canvas.height !== hgt) { canvas.width = w; canvas.height = hgt; }
    const g = canvas.getContext('2d');
    const cells = grid(step, img.naturalWidth, img.naturalHeight);
    g.clearRect(0, 0, w, hgt);
    if (!cells) {
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, w, hgt);
    } else {
      small.width = cells.across;
      small.height = cells.down;
      const s = small.getContext('2d');
      s.imageSmoothingEnabled = true;
      s.imageSmoothingQuality = 'high';
      s.drawImage(img, 0, 0, cells.across, cells.down);
      g.imageSmoothingEnabled = false;
      g.drawImage(small, 0, 0, w, hgt);
    }
    shown = step;
  }

  const elapsed = () => clock + (runningSince == null ? 0 : performance.now() - runningSince);

  function tick() {
    frame = 0;
    if (answered || !img) return;
    const t = elapsed();
    const step = stepAt(t);
    if (step !== shown) {
      draw(step);
      if (step > 0) replay(frameEl, 'is-sharper');
      showWorth();
    }
    barFill.style.width = `${Math.min(100, (t / (STEP_MS * LAST_STEP)) * 100)}%`;
    if (runningSince != null && step < LAST_STEP) frame = requestAnimationFrame(tick);
  }

  // What a right guess would score now, and whether the picture is waiting for the player.
  function showWorth() {
    const step = stepAt(elapsed());
    const points = plural(pointsAt(step));
    worth.textContent = step === LAST_STEP ? `Clear now: worth ${points}`
      : runningSince == null && img ? `Paused: worth ${points}` : `Worth ${points}`;
  }

  function run() {
    if (answered || runningSince != null || typing || document.hidden || !img || quiz.hidden) return;
    runningSince = performance.now();
    root.classList.remove('is-paused');
    showWorth();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }

  function stop() {
    if (runningSince != null) clock += performance.now() - runningSince;
    runningSince = null;
    cancelAnimationFrame(frame);
    frame = 0;
    if (!answered && img && stepAt(clock) < LAST_STEP) {
      root.classList.add('is-paused');
      showWorth();
    }
  }

  const onVisibility = () => (document.hidden ? stop() : run());
  document.addEventListener('visibilitychange', onVisibility);
  const onResize = () => { if (img && shown >= 0) draw(shown); };
  addEventListener('resize', onResize);

  // ---- the answer box (as in the emoji quiz) ----
  function setPicked(film) {
    picked = film;
    guessBtn.classList.toggle('is-waiting', !film);
    guessBtn.setAttribute('aria-disabled', String(!film));
  }

  function showOptions(next) {
    options = next;
    active = -1;
    list.replaceChildren(...options.map((o, i) => {
      const li = h('li', null, o.title);
      li.id = `${uid}-opt-${i}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      li.dataset.i = i;
      return li;
    }));
    list.hidden = !options.length;
    input.setAttribute('aria-expanded', String(!list.hidden));
    input.removeAttribute('aria-activedescendant');
  }

  function moveActive(step) {
    if (!options.length) return;
    const places = options.length + 1;
    active = ((active + 1 + step + places) % places) - 1;
    [...list.children].forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
    if (active >= 0) input.setAttribute('aria-activedescendant', `${uid}-opt-${active}`);
    else input.removeAttribute('aria-activedescendant');
  }

  function choose(film) {
    input.value = film.title;
    setPicked(film);
    showOptions([]);
    msg.textContent = '';
  }

  function onType() {
    const text = input.value;
    setPicked(exactMatch(index, text));
    const found = suggest(index, text);
    showOptions(found);
    msg.textContent = !found.length && text.replace(/\W/g, '').length >= 3
      ? 'No film by that name in the list. Try another spelling, or just part of the name.'
      : '';
  }

  input.addEventListener('input', onType);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && list.hidden) return; // closes the game, as elsewhere
    e.stopPropagation();
    if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); }
    else if (e.key === 'Escape') { e.preventDefault(); showOptions([]); }
  });
  // Typing stops the picture. On phones the picture also shrinks so the box and the suggestions
  // fit above the keyboard; it grows back only after a tap elsewhere has landed.
  let grow = 0;
  input.addEventListener('focus', () => {
    clearTimeout(grow);
    typing = true;
    stop();
    root.classList.add('is-typing');
  });
  input.addEventListener('blur', () => {
    clearTimeout(grow);
    grow = setTimeout(() => {
      typing = false;
      root.classList.remove('is-typing');
      if (img && shown >= 0) draw(shown);
      run();
    }, 400);
  });
  for (const el of [list, guessBtn, passBtn]) {
    el.addEventListener('mousedown', (e) => { if (document.activeElement === input) e.preventDefault(); });
  }
  list.addEventListener('click', (e) => {
    const li = e.target.closest('li[data-i]');
    if (li) choose(options[Number(li.dataset.i)]);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (answered) return;
    if (active >= 0) choose(options[active]);
    else if (picked) answer(picked);
    else if (options.length === 1) choose(options[0]);
    else if (options.length) msg.textContent = 'Pick the film from the list.';
    else if (!input.value.trim()) msg.textContent = 'Type the film\u2019s name, or press Pass.';
    else onType();
  });

  // ---- flow ----
  function prepare() {
    round = makeRound(films, Math.random, ROUND, { avoid: new Set(round.map((q) => q.film.id)) });
    for (const q of round) imageOf(q.film); // start loading them all now
  }

  function begin(again) {
    if (again) prepare();
    if (!round.length) return;
    at = 0;
    score = 0;
    started = true;
    finished = false;
    pips.replaceChildren(...round.map(() => h('li')));
    track('quiz_start', { app: APP_ID, day, replay: again });
    showQuestion();
  }

  async function showQuestion() {
    const q = round[at];
    answered = false;
    img = null;
    shown = -1;
    clock = 0;
    runningSince = null;
    screen(quiz);
    count.textContent = `Film ${at + 1} of ${round.length}`;
    scoreEl.textContent = `Score ${score}`;
    [...pips.children].forEach((p, i) => p.classList.toggle('is-now', i === at));
    canvas.setAttribute('aria-label', 'A film poster made of big blocks, getting sharper');
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    frameEl.classList.remove('is-cheer');
    root.classList.remove('is-paused');
    barFill.style.width = '0%';
    ask.hidden = false;
    input.value = '';
    input.disabled = false;
    input.classList.remove('is-right', 'is-wrong');
    setPicked(null);
    showOptions([]);
    msg.textContent = '';
    form.hidden = false;
    guessBtn.hidden = false;
    tools.hidden = false;
    worth.textContent = `Worth ${plural(pointsAt(0))}`;
    reveal.hidden = true;
    const loaded = await imageOf(q.film);
    if (round[at] !== q || answered) return; // moved on while it loaded
    if (!loaded) { answer(null, { broken: true }); return; }
    img = loaded;
    draw(0);
    run();
  }

  passBtn.addEventListener('click', () => answer(null));

  function answer(film, { broken = false } = {}) {
    if (answered) return;
    const step = stepAt(elapsed());
    answered = true;
    stop();
    root.classList.remove('is-paused');
    const q = round[at];
    const right = !!film && film.id === q.film.id;
    const points = right ? pointsAt(step) : 0;
    score += points;
    Object.assign(q, { right, pass: !film, points, step, guess: film?.title || '' });
    scoreEl.textContent = `Score ${score}`;
    if (points) replay(scoreEl, 'is-pop');
    clearTimeout(grow);
    typing = false;
    root.classList.remove('is-typing'); // full size again before the clear poster is drawn
    if (img) draw(LAST_STEP);
    barFill.style.width = '100%';
    canvas.setAttribute('aria-label', `The poster for ${q.film.title}`);
    if (right) {
      frameEl.classList.add('is-cheer');
      if (!calm()) sparkle();
    }
    pips.children[at]?.classList.add(right ? 'is-right' : 'is-wrong');

    showOptions([]);
    msg.textContent = '';
    input.disabled = true;
    if (film) input.classList.add(right ? 'is-right' : 'is-wrong');
    else form.hidden = true;
    guessBtn.hidden = true;
    tools.hidden = true;
    if (broken) resultLine.textContent = `This picture would not load, sorry. It was ${q.film.title}.`;
    else if (right) resultLine.textContent = `Yes! It's ${q.film.title}. ${plural(points)}!`;
    else if (film) resultLine.textContent = `Not quite. It's ${q.film.title}.`;
    else resultLine.textContent = `It's ${q.film.title}.`;
    resultLine.className = `cq-result ${right ? 'is-right' : film ? 'is-wrong' : 'is-pass'}`;
    nextBtn.textContent = at + 1 < round.length ? 'Next film' : 'See my score';
    reveal.hidden = false;
    ask.hidden = true;
    nextBtn.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      const r = nextBtn.getBoundingClientRect();
      if (r.bottom > innerHeight - 8) nextBtn.scrollIntoView({ block: 'end', behavior: calm() ? 'auto' : 'smooth' });
    });
    track('quiz_answer', { app: APP_ID, day, question: at + 1, correct: right, pass: !film, step, points });
  }

  function sparkle() {
    const bits = ['✨', '⭐', '🎉', '✨', '⭐', '🎄', '✨', '⭐'];
    bits.forEach((b, i) => {
      const s = h('i', 'ef-spark', b);
      s.setAttribute('aria-hidden', 'true');
      const angle = (i / bits.length) * Math.PI * 2 + Math.random() * 0.5;
      const reach = 80 + Math.random() * 50;
      s.style.setProperty('--dx', `${Math.round(Math.cos(angle) * reach)}px`);
      s.style.setProperty('--dy', `${Math.round(Math.sin(angle) * reach)}px`);
      s.style.setProperty('--r', `${Math.round(Math.random() * 90 - 45)}deg`);
      s.addEventListener('animationend', () => s.remove());
      frameEl.append(s);
    });
  }

  function next() {
    if (leaving) return;
    const go = () => {
      leaving = 0;
      quiz.classList.remove('is-leaving');
      at++;
      if (at < round.length) showQuestion();
      else finish();
    };
    if (calm()) { go(); return; }
    quiz.classList.add('is-leaving');
    leaving = setTimeout(go, 180);
  }

  function finish() {
    finished = true;
    img = null;
    screen(end);
    const max = maxScore(round.length);
    const spotted = round.filter((q) => q.right).length;
    endTitle.textContent = `You spotted ${spotted} of ${round.length} films`;
    endLine.textContent = `${plural(score)} for speed. ${verdict(spotted, round.length)}`;
    results.replaceChildren(...round.map((q, i) => {
      const li = h('li', q.right ? 'is-right' : 'is-wrong');
      li.style.setProperty('--i', i);
      const thumb = h('img', 'fz-thumb');
      thumb.alt = '';
      thumb.src = q.film.url;
      const row = h('span', 'ef-row');
      const note = q.right ? plural(q.points) : q.pass ? 'Passed' : `You said ${q.guess}`;
      row.append(h('span', 'ef-row-title', q.film.title), h('span', 'ef-row-note', note));
      li.append(h('span', 'cq-mark', q.right ? '✓' : '✗'), thumb, row);
      li.setAttribute('aria-label', `${q.film.title}: ${note}`);
      return li;
    }));
    againBtn.focus({ preventScroll: true });
    track('quiz_complete', { app: APP_ID, day, score, total: max, films: round.length, right: spotted });
  }

  startBtn.addEventListener('click', () => begin(false));
  againBtn.addEventListener('click', () => begin(true));
  nextBtn.addEventListener('click', next);

  prepare();
  if (!round.length) {
    // The door holds no pictures this game knows: say so rather than start an empty game.
    startBtn.hidden = true;
    introNote.textContent = 'Sorry, the pictures for this game are missing. Please try again later.';
    track('app_load_error', { day, app: APP_ID, reason: 'no-pictures' });
  }
  screen(intro);
  if (round.length) startBtn.focus({ preventScroll: true });

  return {
    destroy() {
      clearTimeout(leaving);
      clearTimeout(grow);
      cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', onVisibility);
      removeEventListener('resize', onResize);
      if (started && !finished) track('quiz_exit', { app: APP_ID, day, question: at + 1, score });
      root.remove();
    },
  };
}
