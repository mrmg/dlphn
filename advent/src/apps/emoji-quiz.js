// Guess the film: ten Christmas films told in emoji, drawn from a longer list (emoji-films.js). The
// player types the film's name, picks it from the suggestions and presses Guess: one go per film,
// 2 points if right, 1 if they asked for the hint first (the first letter of each word). The
// suggestions also offer films that are never answers, so the list gives nothing away. It looks like
// the carol quiz (door 6) and borrows its styles. The score stays on the player's own screen. Only
// numbers and yes/no (question, right, hint, pass, points) go to analytics: never what was typed.
import { track } from '../../../src/analytics.js';
import {
  APP_ID, ROUND, quizFilms, makeRound, maxScore, pointsFor, verdict,
  searchIndex, suggest, exactMatch, hintWords,
} from './emoji-quiz-core.js';
import './carol-quiz.css';
import './emoji-quiz.css';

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

/** A clue split into its emoji (whole ZWJ and keycap sequences), or left whole without Intl.Segmenter. */
function emojiOf(text) {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map((s) => s.segment);
  }
  return [text];
}

const plural = (n) => `${n} point${n === 1 ? '' : 's'}`;

// Motion (emoji-quiz.css): screens and the answer panel fade in by themselves; the clue's emoji drop
// in one by one; a right answer makes them hop and throws a few sparkles; a wrong one shakes the
// box. Nothing the player taps moves: the box, list and buttons only fade. All of it is off for
// anyone who asks their device for less motion.
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Plays a CSS animation class from the start again, even if the element has it already. */
function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

let mounts = 0;

export function mount(host, { day = 0 } = {}) {
  const films = quizFilms();
  const index = searchIndex();
  const uid = `ef${++mounts}`;
  const finePointer = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;

  let round = [];
  let at = 0;
  let score = 0;
  let answered = false;
  let hinted = false;
  let started = false;
  let finished = false;
  let picked = null; // the film in the box: chosen from the list, or typed in full
  let options = []; // suggestions on show
  let active = -1; // the suggestion moved to with the arrow keys
  let leaving = 0; // the timer while one film fades out before the next

  // ---- DOM ----
  const root = h('div', 'cq ef');
  const card = h('div', 'cq-card');
  root.append(card);

  // intro
  const intro = h('section', 'cq-screen cq-intro');
  const sample = h('p', 'ef-sample');
  sample.append(h('span', 'ef-sample-emoji', '🦁👑'), h('span', 'ef-sample-say', 'would be The Lion King'));
  const rules = h('ul', 'ef-rules');
  for (const line of [
    'Type the film’s name, then pick it from the list. One go at each film.',
    '2 points for each film you get, or 1 point if you use a hint.',
    'Some are puns, so try saying them out loud.',
  ]) rules.append(h('li', null, line));
  const startBtn = button('cq-primary', 'Start');
  intro.append(
    h('p', 'cq-kicker', day ? `Door ${day}` : 'Christmas game'),
    h('h2', 'cq-title', 'Guess the film'),
    h('p', 'cq-lede', `${ROUND} Christmas films hidden in emoji, a different mix every time.`),
    sample, rules, startBtn,
  );

  // question
  const quiz = h('section', 'cq-screen cq-quiz');
  const top = h('div', 'cq-top');
  const count = h('span', 'cq-count');
  const scoreEl = h('span', 'cq-score');
  top.append(count, scoreEl);
  const pips = h('ol', 'cq-pips');
  pips.setAttribute('aria-hidden', 'true');
  const clue = h('p', 'ef-clue');
  clue.setAttribute('role', 'img');
  const hint = h('p', 'ef-hint');
  hint.setAttribute('role', 'img');
  hint.hidden = true;
  const ask = h('h3', 'cq-ask', 'Which Christmas film is this?');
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
  const hintBtn = button('ef-tool', 'Hint');
  const passBtn = button('ef-tool', 'Pass');
  const worth = h('span', 'ef-worth');
  tools.append(hintBtn, passBtn, worth);

  const reveal = h('div', 'cq-reveal');
  reveal.setAttribute('aria-live', 'polite');
  const resultLine = h('p', 'cq-result');
  const whyLine = h('p', 'cq-now');
  const nextBtn = button('cq-primary cq-next');
  reveal.append(resultLine, whyLine, nextBtn);
  quiz.append(top, pips, clue, hint, ask, form, tools, reveal);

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

  // ---- the answer box ----
  function setPicked(film) {
    picked = film;
    // Stays pressable (so Enter works in the box), but looks asleep until there is a film to guess.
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
    // Round the list and back to the box: positions -1 (the box) to options.length - 1.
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
    // Keys typed here are for the box, not the calendar behind (which moves on arrows, + and -).
    if (e.key === 'Escape' && list.hidden) return; // closes the game, as elsewhere
    e.stopPropagation();
    if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); }
    else if (e.key === 'Escape') { e.preventDefault(); showOptions([]); }
  });
  // The clue shrinks while typing (on phones, see the CSS). It grows back only after a tap elsewhere
  // has landed: growing at once would move the buttons and list under the finger mid-tap.
  let grow = 0;
  input.addEventListener('focus', () => { clearTimeout(grow); root.classList.add('is-typing'); });
  input.addEventListener('blur', () => {
    clearTimeout(grow);
    grow = setTimeout(() => root.classList.remove('is-typing'), 400);
  });
  // Tapping a suggestion, Guess, Hint or Pass leaves the box focused (and a phone's keyboard up), so
  // nothing on the card moves until the answer shows: Guess sits beside the box, above the keyboard.
  for (const el of [list, guessBtn, hintBtn, passBtn]) {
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
    // A fresh set of films (none from the last round, while there are enough others).
    round = makeRound(films, Math.random, ROUND, { avoid: new Set(round.map((q) => q.film.id)) });
  }

  function begin(replay) {
    if (replay) prepare();
    at = 0;
    score = 0;
    started = true;
    finished = false;
    pips.replaceChildren(...round.map(() => h('li')));
    track('quiz_start', { app: APP_ID, day, replay });
    showQuestion();
  }

  function showHint(full) {
    const film = round[at].film;
    const words = hintWords(film.title);
    const real = film.title.split(/\s+/).filter(Boolean);
    let n = 0;
    const tile = (cls, text) => {
      const el = h('span', cls, text);
      el.style.setProperty('--i', n++);
      return el;
    };
    hint.replaceChildren(...words.map((w, wi) => {
      const word = h('span', 'ef-word');
      [...w].forEach((ch, ci) => {
        const letter = [...real[wi]][ci];
        if (!/[\p{L}\p{N}_]/u.test(ch)) word.append(h('span', 'ef-punct', ch));
        else if (ch === '_') word.append(tile(`ef-tile${full ? ' is-filled' : ''}`, full ? letter : ''));
        else word.append(tile('ef-tile is-shown', ch));
      });
      return word;
    }));
    hint.setAttribute('aria-label', full ? film.title : `Hint: ${words.length} word${words.length === 1 ? '' : 's'}, starting ${words.map((w) => w[0]).join(', ')}`);
    hint.hidden = false;
  }

  function showQuestion() {
    const film = round[at].film;
    answered = false;
    hinted = false;
    screen(quiz);
    count.textContent = `Film ${at + 1} of ${round.length}`;
    scoreEl.textContent = `Score ${score}`;
    [...pips.children].forEach((p, i) => p.classList.toggle('is-now', i === at));
    // One span per emoji, so a long clue wraps between emoji and never inside one.
    clue.classList.remove('is-cheer');
    clue.replaceChildren(...emojiOf(film.emoji).map((e, i) => {
      const s = h('span', 'ef-e', e);
      s.style.setProperty('--i', i);
      return s;
    }));
    clue.setAttribute('aria-label', `Emoji clue: ${film.emoji}`);
    hint.hidden = true;
    hint.replaceChildren();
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
    hintBtn.disabled = false;
    hintBtn.textContent = 'Hint';
    worth.textContent = `Worth ${plural(2)}`;
    reveal.hidden = true;
    if (finePointer) input.focus({ preventScroll: true });
  }

  hintBtn.addEventListener('click', () => {
    if (answered || hinted) return;
    hinted = true;
    showHint(false);
    hintBtn.disabled = true;
    hintBtn.textContent = 'Hint used';
    worth.textContent = `Now worth ${plural(1)}`;
    track('quiz_hint', { app: APP_ID, day, question: at + 1 });
  });

  passBtn.addEventListener('click', () => answer(null));

  function answer(film) {
    if (answered) return;
    answered = true;
    const q = round[at];
    const right = !!film && film.id === q.film.id;
    const points = pointsFor({ right, hint: hinted });
    score += points;
    Object.assign(q, { right, hint: hinted, pass: !film, points, guess: film?.title || '' });
    scoreEl.textContent = `Score ${score}`;
    if (points) replay(scoreEl, 'is-pop');
    if (right) {
      clue.classList.add('is-cheer');
      if (!calm()) sparkle();
    }
    pips.children[at]?.classList.add(right ? (hinted ? 'is-hint' : 'is-right') : 'is-wrong');

    showOptions([]);
    msg.textContent = '';
    clearTimeout(grow);
    root.classList.remove('is-typing'); // the card changes now anyway, for the answer
    input.disabled = true;
    if (film) input.classList.add(right ? 'is-right' : 'is-wrong');
    else form.hidden = true;
    guessBtn.hidden = true;
    tools.hidden = true;
    if (hinted) showHint(true);

    if (right) resultLine.textContent = `Yes! That's ${q.film.title}. ${hinted ? '1 point, with the hint.' : '2 points!'}`;
    else if (film) resultLine.textContent = `Not quite. It's ${q.film.title}.`;
    else resultLine.textContent = `It's ${q.film.title}.`;
    resultLine.className = `cq-result ${right ? 'is-right' : film ? 'is-wrong' : 'is-pass'}`;
    whyLine.textContent = q.film.why || '';
    whyLine.hidden = !q.film.why;
    nextBtn.textContent = at + 1 < round.length ? 'Next film' : 'See my score';
    reveal.hidden = false;
    ask.hidden = true; // keeps Next on screen on small phones
    nextBtn.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      const r = nextBtn.getBoundingClientRect();
      if (r.bottom > innerHeight - 8) nextBtn.scrollIntoView({ block: 'end', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    track('quiz_answer', { app: APP_ID, day, question: at + 1, correct: right, hint: hinted, pass: !film, points });
  }

  function sparkle() {
    const bits = ['✨', '⭐', '🎉', '✨', '⭐', '🎄', '✨', '⭐'];
    bits.forEach((b, i) => {
      const s = h('i', 'ef-spark', b);
      s.setAttribute('aria-hidden', 'true');
      const angle = (i / bits.length) * Math.PI * 2 + Math.random() * 0.5;
      const reach = 70 + Math.random() * 45;
      s.style.setProperty('--dx', `${Math.round(Math.cos(angle) * reach)}px`);
      s.style.setProperty('--dy', `${Math.round(Math.sin(angle) * reach * 0.65)}px`);
      s.style.setProperty('--r', `${Math.round(Math.random() * 90 - 45)}deg`);
      s.addEventListener('animationend', () => s.remove());
      clue.append(s);
    });
  }

  function next() {
    if (leaving) return; // a second tap on Next while the film fades out
    const go = () => {
      leaving = 0;
      quiz.classList.remove('is-leaving');
      at++;
      if (at < round.length) showQuestion();
      else finish();
    };
    if (calm()) { go(); return; }
    // The film fades out, then the next fades in (CSS restarts the quiz's fade-in).
    quiz.classList.add('is-leaving');
    leaving = setTimeout(go, 180);
  }

  function finish() {
    finished = true;
    screen(end);
    const max = maxScore(round.length);
    endTitle.textContent = `You scored ${score} out of ${max}`;
    endLine.textContent = verdict(score, max);
    results.replaceChildren(...round.map((q, i) => {
      const state = q.right ? (q.hint ? 'is-hint' : 'is-right') : 'is-wrong';
      const li = h('li', state);
      li.style.setProperty('--i', i);
      const row = h('span', 'ef-row');
      const note = q.right ? (q.hint ? '1 point, with the hint' : '2 points') : q.pass ? 'Passed' : `You said ${q.guess}`;
      row.append(h('span', 'ef-row-emoji', q.film.emoji), h('span', 'ef-row-title', q.film.title), h('span', 'ef-row-note', note));
      li.append(h('span', 'cq-mark', q.right ? '✓' : '✗'), row);
      li.setAttribute('aria-label', `${q.film.title}: ${note}`);
      return li;
    }));
    againBtn.focus({ preventScroll: true });
    track('quiz_complete', { app: APP_ID, day, score, total: max, films: round.length });
  }

  startBtn.addEventListener('click', () => begin(false));
  againBtn.addEventListener('click', () => begin(true));
  nextBtn.addEventListener('click', next);

  prepare();
  screen(intro);
  startBtn.focus({ preventScroll: true });

  return {
    destroy() {
      clearTimeout(leaving);
      if (started && !finished) track('quiz_exit', { app: APP_ID, day, question: at + 1, score });
      root.remove();
    },
  };
}
