# Birthday band and theme-tune quiz: implementation handoff

Prepared 6 September 2026. This is a repository-specific implementation specification, not an implemented feature. The accompanying artwork is a first pass for owner review. No application source or deployment has been changed by this planning task.

## 1. Outcome and boundaries

Turn the weekly poster into the entrance to a short, satisfying 80s/90s TV-and-film theme-tune quiz. A central play button on the birthday-band photograph opens the quiz within the weekly homepage. Eight short clips is the provisional round size (target roughly ten). Players type their guess, assisted by an autocomplete built from the real TV/film theme-title catalogue, and earn more points the faster they lock in after the clip starts. Clips are short excerpts prepared offline — trimmed from an approved source recording, or rendered from a MIDI rendition where no clean recording exists, chosen per tune by the editor. After every locked or skipped answer the quiz reveals a YouTube link to the real theme so players can compare. Aim for most intended players to finish in the 50-65%-of-maximum-points band; verify that with people rather than promising a difficulty level from titles alone.

Build with the app's existing vanilla JavaScript, Vite and CSS. Use a native modal dialog and one HTML audio element. No framework migration, Phaser scene, audio library, login, Firestore writes, leaderboard, MP3 upload service or new public route. Clip preparation is offline either way: approved recordings are trimmed, or MIDIs sourced from archives/sequenced by hand are rendered, into the same versioned MP3 excerpts. No in-browser synthesiser (no Tone.js, no spessasynth) ships in v1; section 7 covers the pipeline and the deferred live-playback option with its costs. Keep the existing Kids vs Parents quiz separate: its parent/kids submissions and Firebase dependency are unnecessary here. Answers in this client-side family game are inspectable; no claim of cheat prevention.

The owner requested a plan and artwork first. A future implementation agent should implement this specification through a locally reviewable, tested feature. Do not deploy or change school dates/events as part of that implementation unless subsequently instructed. Finish the functioning shell and tests even when the final MIDI-rendered clips and YouTube links are still pending; clearly report asset readiness separately.

### Working defaults, deliberately editable

- Four musicians: birthday boy with guitar on the left; lead singer front centre; drummer on the right; double keyboard player at the back. This interprets the user's correction from guitar to drums on the right.
- Title: **Name That Theme**. Subtitle: **The birthday edition**. Do not invent the birthday boy's name or exact age.
- Eight candidate questions are provisionally listed in section 7; target roughly ten and tune the count to session length. Free-text answers via a title autocomplete built from the televisiontunes.co.uk index, scraped once at build time into a bundled snapshot — never fetched live at runtime. No hard time limit per question; unlimited replay of the same excerpt, but the question timer keeps running while you listen so replays cost points. Explicit "lock in" confirmation and immediate answer reveal. Expected session: about 3-4 minutes, subject to playtesting.
- Each locked or skipped answer reveals a link to the original theme on YouTube. Final video choices are editorial and pass through the same manifest validation as clip URLs.
- Initial homepage availability: Year 4 only. Reception and its artwork stay as configured; `views` makes sharing this quiz with Reception a one-line choice later. Combined view uses the existing primary view.
- Week/date association must be chosen by the weekly editor. The current source has 31 Aug-6 Sep 2026; the request could mean that week or the next update. Do not assume the document date is the publication week.
- Final tune selection and excerpt timing remain editorial decisions. The candidate round below is ready for discussion, not a verified audio pack.

## 2. Read these files before coding

Paths are relative to the repository root. Search function names rather than trusting line numbers after edits.

| File / anchor | Verified current behaviour | Implementation implication |
| --- | --- | --- |
| `index.html`: `#poster`, `#zoomWrap`, `#zoomImg`, inline data, module bootstrap | Weekly poster, timetable, year-group configuration | Preserve these IDs and all existing weekly data shapes. Add an optional feature config to the editable classic script. |
| `src/site.js`: `initWeekPage()` | Builds per-view posters, chooses `models[0]`, handles segmented/menu switches, popstate and hashchange | Integrate quiz eligibility here, using the already selected primary view. |
| `src/site.js`: `initZoom()` | Image transforms, pinch/pan, double tap/click; landscape containers contain and portrait containers cover | Add an optional fit policy, defaulting to current behaviour. Birthday artwork requires contain even on portrait screens. |
| `src/site.js`: `initMenu()`, `initChrome()`, `readViews()` | Shared menu and URL handling; menu object has `shut()` internally | Do not add an independent year parser or route manager. Avoid competing Escape/focus behaviour. |
| `src/site.css`: tokens, `.week-page`, `.poster`, `.zoom-wrap` | Outfit font, navy/gold/mint palette; viewport-height layout with hidden body overflow | New dialog needs its own scrolling; quiz controls must be siblings of `.zoom-wrap`. |
| `src/gallery.js`, `gallery.html` | Gallery uses a native dialog; separate `posters` / `receptionPosters` arrays | Follow established dialog styling conventions; gallery images alone do not acquire quiz controls. |
| `kids-vs-parents/src/services/quizService.js` | Multi-question flow, scoring plus Firebase imports | Timing/scoring ideas are reference only; do not import the service, its submission flow or Firebase. |
| `vite.config.js`, `firebase.json` | Vite multi-page build, Firebase catch-all to Games; `public/` copied into `dist/` | Inline homepage feature needs no rewrites or new build entry. A missing MP3 may return HTML under hosting rewrites. |
| `firebase.json`: headers | Images and MP3s cached for one year | Use new versioned filenames whenever an image or clip changes. |
| `package.json` | `dev`, `build`, `deploy`, `preview`; Playwright already installed, no general test script | Use Node's test runner and a focused Playwright script; avoid an unnecessary test framework. |
| `docs/superpowers/specs/2026-09-02-weekly-pages-redesign-design.md` | History and preserved weekly-editor contracts | Current source wins where the earlier design differs. |

At planning time `git status --short` showed a pre-existing modification to `dist/index.html`. Preserve it. Before running a build, capture a byte-for-byte backup and compare its weekly data with source so a later deployment cannot overwrite an update. A worktree alone does not include uncommitted changes: inspect that difference first. For validation without replacing the working `dist/`, use `npm run build -- --outDir /tmp/dlphn-theme-quiz-build` and preview that output. Never run the `deploy` script as a test.

## 3. Artwork handoff

Preview: `docs/plans/assets/birthday-band-v1.png`. Exact generation prompt: `docs/plans/assets/birthday-band-prompt.txt`. Generated with the built-in image tool. The original remains under the generator's storage; the repository copy is self-contained.

The first pass shows four middle-aged men with matching red T-shirts/shorts, white piping/trainers, a smiling rotund birthday guitarist, birthday hat, singer's rock wig, Ghostbusters cap, Grange Hill cap, two keyboards and neon barn decorations. It is a fictional group, not a likeness of supplied friends. The far-right background portrait reads as a different 80s TV star rather than specifically Hannibal, so refine it if that detail matters. Do not treat this first pass as approved or silently replace the live poster.

For the approved version, export a web-size image to `public/thisweek/birthday-band-v1.webp`, keeping the original preview in docs. Target roughly 1600-1920 pixels wide and <=500 KB, with visibly clean faces and white piping; use a version suffix for revisions. Do not stretch it. Use alt text: “Four men in matching red outfits playing a birthday gig in a neon-lit barn.”

The generated image has no baked-in play button. The app supplies the real control. The entire group must remain visible at the default zoom, including the left guitarist and right drummer. Use contain plus the existing blurred backdrop. Pinch and double-tap zoom still work on the picture outside the quiz control. The play control remains fixed to the poster, not transformed with the image.

## 4. Exact interface behaviour

### Homepage entrance

When eligible, show one `.theme-quiz-launcher` overlay, a sibling of `.zoom-wrap` inside `#poster`. Centre it at 50% / 50%; a roughly 72px circular play button, white icon on a dark translucent surface, clear border and a restrained pink/cyan halo. Under it place “Name That Theme” and “10 TV & film themes. How many do you know?” on a small dark backing that stays legible over red clothing. Avoid covering a face; if inspection of the approved artwork requires it, allow a single poster-specific vertical position token.

Keep the existing bottom-right gallery button. Overlay container uses `pointer-events:none`; the actual button uses `pointer-events:auto` and `touch-action:manipulation`. Minimum touch target 48px; launch button `type=button`, `aria-haspopup=dialog`, `aria-controls=themeQuizDialog`, accessible name “Play Name That Theme”. Do not turn the whole poster into a button. Use `hidden` while ineligible and explicitly support `[hidden]{display:none}` within the scoped styles.

First tap opens the dialog at question one and attempts that clip directly within the same click handler. There is no redundant welcome screen. The launcher later reads “Continue quiz” for an incomplete attempt and “View your score” for a completed one. Reopening does not automatically resume sound.

If optional quiz code/config is absent or invalid, the school page still works. The launcher must not advertise a round that cannot run. In production leave the current poster in place when the feature is disabled.

### Dialog layout and visual treatment

Append a single `<dialog id="themeQuizDialog" class="theme-quiz">` to `body`; use `showModal()` so the school interface becomes inert. Do not place the dialog inside the zoom wrapper. Label it with its visible heading. Style only `.theme-quiz` and `.theme-quiz-*` selectors; no broad button/dialog rules.

Desktop: centred panel max-width 640px, width `calc(100% - 32px)`, max-height `calc(100dvh - 32px)`, 20px radius, 24px interior padding, dark navy background, subtle cyan/pink border details. At <=720px: width `calc(100% - 16px)`, max-height accounting for top/bottom safe areas, 16px radius and padding. Body content scrolls vertically; header and action footer remain reachable. In very short landscape viewports the whole panel may scroll instead of trapping content behind a fixed footer. No horizontal overflow at 320px or 200% zoom.

Use the existing Outfit font and navy surfaces. Keep the school header's gold/mint logic untouched. Quiz-only accent tokens: cyan `#67e8f9`, pink `#f472b6`, success `#86efac`; dark ink on bright buttons. Verify text/focus contrast over actual surfaces. Progress is a simple line or ten markers; do not add a fake audio waveform. At most a gentle control transition using existing duration/easing; no flashing neon. Honour reduced motion.

Question content, in order:

1. Header: “Name That Theme”, small “The birthday edition”, visible close button named “Close quiz”.
2. “Question 1 of 8” (round-size driven) and “Score: 0 points”. Compact progress indicator with accessible value text.
3. Heading “Which TV show or film is this from?”
4. Clip controls: large play/pause button, “Replay from start”, elapsed and total clip time, visual progress. No track title, cover art, filename, artist or answer hint.
5. A running elapsed time for this question with the live points value decaying from 100 (display-only, calm styling; no alarm flash or countdown rhetoric). The timer starts on the clip's first successful playback event, not at question render, so slow network never burns points.
6. A free-text answer field with autocomplete over the bundled theme-title snapshot: a native text input driving a keyboard-navigable suggestion list (up to about 12 matches after 2-3 characters, full titles never truncated, combobox semantics with proper ARIA). Matching normalises case, punctuation and “&amp;”/“and”. “Lock in answer” stays disabled until the field resolves to exactly one dataset entry — either picked from a suggestion or typed to a normalised exact match — so a half-typed guess can never be wasted.
7. Footer: “Lock in answer” (disabled until the field resolves), and a secondary “Skip question”.

Typing or picking a suggestion only fills the field; it never scores. Locking records it once, stops audio and timer, disables edits and reveals “Correct!” or “The answer was [title]”, with one brief recognition note and a “Hear the original theme” link to that question's YouTube video (new tab, `rel="noopener noreferrer"`). The video link must not exist in the DOM or assistive text before lock or skip. A wrong guess displays the player's entered title beside the correct one with text/icon labels, not colour alone. Skip immediately records a skipped answer worth zero points, stops playback and timer and reveals the same answer and link. Replace the primary action with “Next question”, or “See my score” on the final question. No automatic advance.

Next question resets clip time and selection and presents “Play clip”; it does not start sound automatically. Unlimited replay always replays exactly the same excerpt, without score penalties. No back navigation to change locked answers. Player may close whenever needed; closing pauses audio and preserves progress.

### Results and sharing

Show the round total as points and percentage of maximum, e.g. “742 / 800” and “93%”, with one of these percentage bands: 0-34% “A few deep cuts in there.”; 35-59% “A very respectable trip down memory lane.”; 60-79% “You know your theme tunes.”; 80-100% “Theme-tune royalty.” These are presentation bands, not changes to scoring. Maximum = 100 x question count.

Show correct, incorrect and skipped counts, and expandable answer review with question number, the player's entered title / “Skipped”, points earned, lock-in time, correct answer, recognition note and its YouTube link. Review stays link-plus-text in v1: no embedded video player, and no second audio controller. Buttons: “Share score”, “Play again”, “Back to this week”. Replay creates a new attempt with the same question order; reset only on explicit “Play again”.

Share only on the player's click. Text: `I scored 742 points on Name That Theme! Can you beat me?` plus the current week's homepage URL with its year selection preserved and preview/QA parameters removed. No answers in shared text. Feature-detect native Web Share; treat user cancellation silently. Otherwise copy text if clipboard is available, or show selectable text and a copy instruction. Use the browser sharing/clipboard APIs only from the user action; see [MDN share()](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share).

### Accessibility and focus

On opening, focus the question heading with `tabindex=-1`; use native modal focus containment. On next/reveal/results, move focus to the new heading or feedback element once; never steal focus for audio progress. Use a small polite live region for loading/playback error and answer result, not per-second announcements. The answer combobox supports arrow-key navigation, Enter to pick a suggestion, and Escape to dismiss the list without dialog side-effects. All controls work by Tab and Enter/Space. Close button and Escape use one cleanup path and return focus to the launcher; if it has become hidden after a view change, focus the active year link instead. Keep overlay clicks inside the panel from dismissing it; v1 closes only via the visible close action or Escape. No special browser-back history entry for the dialog.

A native modal dialog provides top-layer display and makes the rest of the document inert; implement its label and focus deliberately. Reference: [MDN dialog](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog). Explanatory text such as “This round uses audio. Play with someone who can listen if that helps.” may sit beneath the controls; do not expose a transcript that gives away the answer before submission. Remove `maximum-scale=1.0` and `user-scalable=no` from this homepage viewport meta so browser zoom is allowed; preserve `viewport-fit=cover`. Retest poster gestures.

## 5. Data and module contracts

Create these narrowly scoped files:

| Path | Responsibility |
| --- | --- |
| `src/theme-quiz/index.js` | One controller: launcher, dialog rendering, interaction and lifecycle. |
| `src/theme-quiz/state.js` | Pure manifest validation, attempt validation, answer normalisation/matching, timing-based scoring, transitions and derived totals. No DOM/Firebase. |
| `src/theme-quiz/audio.js` | Owns one HTML audio element, playback state and cleanup. |
| `src/theme-quiz/storage.js` | Guarded localStorage read/write with a memory fallback. |
| `src/theme-quiz/rounds/birthday-tv-film-v1.js` | Bundled static manifest; clip URLs use `/theme-quiz/...`; answers reference the title dataset. |
| `src/theme-quiz/theme-titles.json` | Generated snapshot of theme titles (title + normalised slug), committed to the repo; loaded lazily on first dialog open, never on homepage load. |
| `scripts/build-theme-titles.mjs` | One-off build-time scraper: fetches the televisiontunes.co.uk A-Z/0-9 index pages, extracts titles, dedupes and writes the snapshot. Run manually to refresh; the build itself consumes only the committed snapshot, so builds stay deterministic and offline. |
| `src/theme-quiz/styles.css` | Scoped launcher/dialog styles; imported once by the feature. |
| `public/theme-quiz/birthday-tv-film-v1/` | Only prepared final excerpts, named `q01-v1.mp3` ... one per question. |
| `scripts/qa-theme-quiz.mjs` | Playwright regression checks and screenshots; real audio fixture for engine validation. |
| `tests/theme-quiz/*.test.js` | Node tests for state, validation and storage. |
| `docs/theme-quiz-editor.md` | Concise next-week setup and audio replacement instructions. |

Static imports of small quiz code/manifest from `site.js` are acceptable for v1; do not load Firebase/Phaser or fetch all MP3s on homepage load. Keep feature initialization isolated with an error boundary so invalid quiz configuration cannot stop the existing weekly render. Avoid asynchronous imports in the first play handler that lose the browser's user activation.

Add to the classic editable block in `index.html`, expose on `window`, and pass as `weeklyQuiz` into `initWeekPage()`:

```js
const WEEKLY_QUIZ = {
  enabled: false, // change only when final artwork + all clips are ready
  weekId: null, // editor sets the weekly Monday: YYYY-MM-DD
  quizId: 'birthday-tv-film-v1',
  views: ['year4']
};
window.WEEKLY_QUIZ = WEEKLY_QUIZ;
```

Resolve `quizId` from a fixed local registry, not from an arbitrary module path. Production eligibility requires enabled=true, a valid manifest marked ready, a configured weekId matching the displayed primary model's Monday, and the primary view in `views`. Compare local calendar date keys, not UTC-converted ISO dates. Base expiry on the displayed week, not the viewer's clock, so a static published week remains internally consistent. If later configured for Reception, derive its displayed Monday from its generated days (Reception is live-date based). A DEV-only `themeQuizPreview=1` may bypass enabled/readiness/week gates for review but must respect the selected view. It must not enable unreleased content in production builds.

Suggested manifest (one fully shaped question; final file has the whole provisional round):

```js
export const birthdayRound = {
  id: 'birthday-tv-film-v1',
  version: 1,
  status: 'draft', // 'ready' only after editorial/audio validation
  title: 'Name That Theme',
  subtitle: 'The birthday edition',
  poster: {
    src: '/thisweek/birthday-band-v1.webp',
    alt: 'Four men in matching red outfits playing a birthday gig in a neon-lit barn.',
    fit: 'contain'
  },
  questions: [{
    id: 'q01',
    audio: { src: '/theme-quiz/birthday-tv-film-v1/q01-v1.mp3', durationSeconds: 8 },
    answer: { title: 'Knight Rider', aliases: [] },
    explanation: 'That repeating electronic pulse belongs to Knight Rider.',
    video: { url: 'https://www.youtube.com/watch?v=EXAMPLE', note: 'Original 1982 series opening titles.' },
    difficulty: 'easy'
  }]
};
```

The 8-second value is an example, not a verified crop. Validate unique round/question IDs, one answer title per question resolving via normalisation and aliases to exactly one entry in the bundled title dataset, non-empty explanation, same-origin versioned MP3 path, finite positive clip duration (normally 6-12 seconds), and a well-formed https YouTube watch URL per question. The YouTube URL is cross-origin by design and is the only permitted cross-origin reference in a ready manifest; `EXAMPLE` placeholder IDs fail ready-status validation. All entries in the provisional round are required for ready status. Invalid manifest disables production launcher and produces a useful development error. Do not render config text with unsanitized innerHTML.

`initThemeQuiz({posterElement, config, round})` returns `{updateContext({primaryView, weekId, eligible}), close(), destroy()}`. Instantiate once during `initWeekPage`, not inside each `render()`. Each existing render computes eligibility, chooses the round poster only when eligible, calls `chrome.poster.setImage(...)`, and updates the controller context. Context changes that alter the active view/week or eligibility close the dialog and pause sound. Repeated renders with identical context must not reset an attempt. Ensure quiz errors cannot block timetable rendering.

Extend `initZoom().setImage(src, alt, emptyText, options = {})` with `options.fit` of `auto` or `contain`, default `auto`. Apply fit options before fitting even when the image URL is unchanged. In `fit()`, `useContain = fitMode === 'contain' || cw / ch >= 1`; reset to `auto` for normal posters. Do not change gallery zoom behaviour. Keep disabled quiz markup/image defaults working without JS.

## 6. State, persistence and audio edge cases

### Attempt model

Question order fixed. Scoring compares the locked dataset entry against the question's answer title after normalisation, never raw display text.

### Timing and points

The question timer starts on the clip's first successful `playing` event and stops on lock or skip. Elapsed pauses while the tab is hidden or the dialog is closed and resumes on return — the family-game stance favours kindness over anti-cheat, and this feature claims no cheat prevention. Provisional scoring rule: points = `max(20, 100 - 2 x elapsed seconds)`, rounded; a lock within 10 seconds scores 100, nothing scores below 20, skips score 0. The decay constant and floor are calibration knobs set in playtesting (section 7). Per-question running value and round total are derived from stored responses, never recomputed from a live clock on reload.

Store under `dlphn:themeQuiz:<round-id>:v<version>`:

```js
{
  schemaVersion: 1,
  roundId: 'birthday-tv-film-v1', roundVersion: 1,
  questionIndex: 0,
  responses: {}, // q01: { title:'Knight Rider', elapsedMs: 7300, points: 100, skipped:false }
  draftText: null,
  completed: false
}
```

Persist entry, locks, skips, next, completion and replay. Derive totals and reveal state from validated responses; do not persist a separate mutable score. A locked current question remains on its reveal when reopened/reloaded. An unconfirmed typed draft survives. Completed attempts reopen at results. Audio always restores stopped at zero. Validate stored responses against the current manifest and title dataset, index range, elapsed/points ranges, contiguous answered prefix, response shape and completion consistency. Corrupt/stale data starts a clean attempt. Changing audio/questions/answers requires manifest version increment. Explanation-only typo fixes need not reset progress. localStorage exceptions must fall back to working in-memory play with a quiet “Progress will last until you close this page” message.

Use quiz phases `question`, `revealed`, `results`; keep audio phase separate (`idle`, `loading`, `playing`, `paused`, `ended`, `error`). Closing changes dialog visibility, not quiz phase. Lock/skip is idempotent; double tap cannot score twice. Next works only from revealed. Finish works only after the final locked/skipped response. Round total = sum of stored per-question points; maximum = 100 x question count. A clip that fails to load forces nothing, awards nothing and never shuts a question out: the player may skip (0) or return later, and the denominator never changes mid-attempt.

### Audio implementation

One reusable audio element per controller, `preload='none'`, `loop=false`. Do not create one player per question or on every render. Set/load only the current clip when needed. Initial launch may call play synchronously from the click; later playback uses explicit controls. Drive playing UI from the successful play promise/events, not the button click: [MDN HTMLMediaElement.play()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play) documents that play can be rejected by browser policy or unsupported media.

Catch `NotAllowedError` with “Tap Play to hear the clip”; unsupported/network failure with “This clip couldn't load. Try again or skip this question.” Retry resets the current media resource and calls play within that retry click. After 12 seconds without playback progress while loading/stalled, offer the same retry/skip choices; this timeout does not lock an answer or advance the question. Stop pending loading timers when playback progresses or controller closes.

Play/pause resumes from current position; Replay pauses, seeks to zero and plays. At ended, display “Play again”. Clamp progress to valid duration; never show NaN/Infinity. Use elapsed/duration from actual media, with manifest duration as a display hint until metadata loads. A simple visual progress bar updates only while playing and is not a seek control in v1.

On answer lock, skip, next, close, results, view/week change, pagehide and visibilitychange to hidden: pause, invalidate any pending play request, clear progress callbacks/loading timers and reset time to zero where appropriate. Reopening always starts at zero. Switching away and returning must never resume automatically. Use a request/generation counter so a late resolved play promise/event from a previous question cannot play sound or alter the current UI. Intentional AbortError after stop/load is not shown as failure. Clean listeners and remove `src`/load on destroy. Test rapid play/close/replay/next specifically.

Export physically trimmed excerpts. Do not serve full theme tracks and rely on currentTime/timeupdate to stop at a guessed endpoint. This eliminates snippet-boundary leakage and keeps downloads small. Strip track-title/artist/album/artwork metadata so OS media interfaces do not reveal answers. Do not set answer-bearing Media Session metadata. Neutral filenames reduce accidental clues but are not security.

A file returning HTTP 200 can still be the Games HTML fallback. QA must check actual decode/playback and MIME/file bytes, not just HEAD success. No background music, sound effects or automatic results fanfare.

## 7. Proposed round for editorial discussion

Ten tunes selected by the owner from televisiontunes.co.uk, ordered easy to hard. They are not claims that specific recordings have been listened to or calibrated. Clip lengths are starting points; the supplied recording and chosen phrase determine difficulty. Identify the **programme or film**, not composer or song title. Use original-era title music, not a modern remake, cover, trailer score, dialogue montage or incidental scene cue.

| # | Correct programme/film | Source recording | Starting excerpt | Provisional level / selection reason |
| --- | --- | --- | --- | --- |
| 1 | Ground Force | `televisiontunes.co.uk/themes/Groundforce.mp3` | 8 seconds, brass garden-party swing | Easy opener; BBC teatime institution for this crowd. |
| 2 | Sex and the City | `televisiontunes.co.uk/themes/Sex%20and%20the%20City.mp3` | 8 seconds, jazzy melody | Easy-medium; instantly evocative for late-90s viewers. |
| - | Mr Bean | `televisiontunes.co.uk/themes/Mr_Bean.wav` | 8 seconds, choral opening | Easy; choir is unmistakable, distractors are other UK sitcoms. Placed after q02 in delivery order (file `q09-v1.mp3`). |
| 3 | Quantum Leap | `televisiontunes.co.uk/themes/Quantum%20leap.mp3` | 8 seconds, orchestral-adventure phrase | Medium; 90s staple, warmly remembered. |
| 4 | The Krypton Factor | `televisiontunes.co.uk/themes/Krypton_Factor.wav` | 7 seconds, synth fanfare | Medium; era-perfect game show, half the room will gurn trying to name it. |
| 5 | Ready Steady Cook | `televisiontunes.co.uk/themes/Ready_Steady_Cook.wav` | 7 seconds, jaunty brass | Medium; weekday-teatime familiarity. |
| 6 | Jackass | `televisiontunes.co.uk/themes/Jackass.mp3` | 7 seconds, the riff | Medium-hard; everyone knows it, few can name it — reveal note: the theme is "Corona" by Minutemen. |
| 7 | Ski Sunday | `televisiontunes.co.uk/themes/Ski_Sunday.mp3` | 7 seconds, the famous waltz phrase | Hard; the "so familiar, what IS it" exemplar. |
| 8 | Kick Start | `televisiontunes.co.uk/themes/Kick_Start.wav` | 7 seconds, title phrase | Hard; early-80s BBC trials deep cut. |
| 10 | Knightmare | `televisiontunes.co.uk/themes/Knightmare87.mp3` | 7 seconds, heroic gallop | Hard; medieval adventure pomp, placed last. |

Round size is ten (the originally provisioned eight plus owner-added Mr Bean and Knightmare). No distractor design is needed in the autocomplete design: the shared catalogue is the option space, so confusable pairs in the catalogue (Neighbours/Home and Away, EastEnders/Coronation Street) are a feature players must navigate, not an editorial risk. Avoid difficulty coming from obscure remakes, an inaudible mix, microscopic snippets or a phrase with no identifying melody. Avoid added composer/year trivia in reveals unless verified from a reliable source.

### Calibrating points and difficulty

Start with 3 easy, 3 medium, 2 hard questions as provisionally ordered. Typed recall with autocomplete is harder than four-choice recognition early on and easier once a player types a few letters, so do not reuse multiple-choice pass-rate heuristics; measure.

Have 6-10 representative adults play the exact proposed clips with final artwork, the autocomplete and the points decay live. Record per question: correct/incorrect/skipped, lock-in time distribution and points, plus ambiguous or unexpectedly hard autocomplete matches (players failing to find a title they know). Aim for median 50-65% of maximum points and most scores in the middle bands. With this small sample results are provisional.

If too easy, move the clip to a less obvious but still identifiable phrase, or move the question later. If too hard, include the recognisable motif, lengthen to 10-12 seconds, or replace an obscure theme. Adjust the decay constant only after seeing lock-time distributions across several players; never change scoring, clips or catalogue mid-round because of one player's results. Fix ambiguous autocomplete entries (missing alias, odd punctuation) even if success rates look right.

### Clip sourcing and rendering pipeline

The provisional round uses excerpts trimmed from approved source recordings (the televisiontunes.co.uk links above). Where a tune lacks a clean recording — or the MIDI disguise is wanted for a specific tune — a MIDI rendition rendered offline is an equally valid source; the trim/normalise/encode step is identical either way. The client design is unchanged: one HTML audio element playing versioned MP3 excerpts. Ship only the MP3s; never put `.mid` files or full-length sources under `public/` (filenames and embedded metadata routinely name the show).

Source or create each MIDI, in this order of preference:

1. **Community MIDI archives** hold most of the candidate themes as fan-sequenced Standard MIDI Files:
   - [midiworld.com](https://www.midiworld.com) TV Themes and Movie Themes sections (The X-Files, Miami Vice, Twin Peaks, Millennium and a large film collection).
   - The long-running [elite.net gurpal archive](https://users.elite.net/gurpal/tv1.htm) (Airwolf, Knight Rider, Inspector Gadget, DuckTales, Red Dwarf, The X-Files and many more).
   - The [bTd TV/Film archive](https://www.dongrays.com/midi/archive/tv-film/) and midis101.com's TV category for fill-ins.
   - [VGMusic](https://www.vgmusic.com) if any game themes join the round.
   Quality ranges from faithful to rough. Audition every candidate in a player (the free web-based [SpessaSynth](https://spessasus.github.io/SpessaSynth/) needs no install) and prefer arrangements with a clear melody line over dense orchestral conversions.
2. **Hand-sequence the gaps.** Tunes with no good archive result (likely Grange Hill and The Crystal Maze; possibly The Bill) are sequenced by ear. MuseScore Studio (free) is the fastest human workflow: enter the title melody plus a light bass/drum line on two to four staves, then File > Export > MIDI. A programmatic route (mido or pretty_midi in Python) is fine for anyone preferring text. Audio-to-MIDI converters such as Spotify's basic-pitch can draft a melody from a recording but need cleanup; treat them as a starting sketch only.
3. **Prefer melody-first arrangements.** Strip silent intro bars, vocal/choir tracks carrying lyrics, and any channel or track metadata naming the show (rewriting track names closes an information leak).

Licensing, stated plainly: these themes are copyrighted recordings and compositions, and MIDI files of them are derivative works. Archive and theme-tune sites distribute this material informally for personal use. A private family birthday quiz on a low-traffic personal site, playing short excerpts, is a modest-risk personal use — but it is not licensed. Do not present the clips as cleared, do not redistribute full sources, and keep the round off search/index surfaces. If a stricter bar is ever wanted, hand-sequenced public-domain tunes would be the safe alternative; this round does not meet that bar.

Rendering recipe (per clip). From a source recording:

```sh
# Trim the chosen 6-12s phrase, add boundary fades, normalise, strip metadata
ffmpeg -i "source-recording.mp3" -ss 2 -t 8 -af "afade=t=in:st=0:d=0.05,afade=t=out:st=7.4:d=0.6,loudnorm=I=-16:TP=-1.5" \
  -codec:a libmp3lame -b:a 160k -map_metadata -1 public/theme-quiz/birthday-tv-film-v1/q01-v1.mp3
```

From a MIDI source, render first, then trim with the identical ffmpeg step:

```sh
fluidsynth -ni -g 1.2 FluidR3_GM.sf2 q01.mid -F q01.wav -r 44100
```

Trim points are chosen after listening; a recognisable phrase often starts a few seconds in. Keep an editorial table outside `public/` with question ID, source URL or file, chosen start/end, measured duration, listening check and source note.

If the round grows to ten, the earlier MIDI research stands: 15 of 21 shortlisted tunes have direct archive MIDI links (A-Team, EastEnders, Jurassic Park, X-Files, Knight Rider, Doctor Who, Friends, Neighbours, Home and Away, Casualty, Airwolf, Twin Peaks, Red Dwarf, Bullseye, Knightmare), Only Fools and Horses is search-and-grab, and Gladiators, The Crystal Maze, Grange Hill, Art Attack and Countdown would be hand-sequenced in MuseScore.

For every question the editor also picks the YouTube video (official or representative original-era upload), records its URL in the manifest and confirms it plays. A link rather than an embed keeps v1 free of iframe/privacy-mode edge cases and videos with embedding disabled.

Do not build an upload UI just to solve this one-off content handoff.

#### Deferred option: live MIDI playback in the browser

If the retro-synthesiser aesthetic (or per-instrument mute as a hint mechanic) is judged essential after hearing mockups, `audio.js` can be swapped for an in-browser SF2/SF3 player. [spessasynth_lib](https://github.com/spessasus/spessasynth_lib) (npm `spessasynth_lib`, MIT, dependency-free, actively maintained) plays `.mid` through an AudioWorklet with a General MIDI soundfont; an SF3-compressed GeneralUser-GS keeps the download to roughly 1-8 MB. The popular html-midi-player is heavier (~580 KB of Tone.js/Magenta) and will not load `.sf2` soundfonts directly. Choosing this path reopens the audio acceptance matrix (iOS AudioWorklet behaviour, soundfont lazy-loading, autoplay policy), adds a large asset-caching decision, and still ships melody data client-side. Keep v1 on pre-rendered MP3 and revisit only on evidence.

## 8. Implementation sequence with completion criteria

Complete these steps in order. Each produces a reviewable piece without depending on unpublished content.

### Task 1: Baseline and configuration

Read the file map, inspect the working tree and save pre-existing `dist/index.html` changes. Capture baseline `/` and `/?reception` at 1440x900 and 390x844. The planning inspection already confirmed a mobile poster container around 370x612px; portrait-cover cropping is real, not hypothetical. Read any subsequently added AGENTS instructions.

Add the manifest registry, disabled inline config and validation. Use draft candidate answers; no fabricated MP3 paths presented as ready. Write `scripts/build-theme-titles.mjs`, run it once against the televisiontunes.co.uk A-Z index, and commit the generated snapshot; note refresh instructions in the script header. Add Node test command `test:theme-quiz` (`node --test tests/theme-quiz/*.test.js`) and later `qa:theme-quiz` (`node scripts/qa-theme-quiz.mjs`). Don't alter existing commands.

Done when missing/disabled/invalid configuration leaves the homepage and timetable usable, manifest validation tests cover malformed/duplicate IDs and answer-title dataset resolution (including alias matching), and every provisional answer above resolves to exactly one snapshot entry.

### Task 2: Pure attempt engine and storage

Implement answer normalisation/matching, typed-draft persistence, lock, skip, next, finish, replay, timer and points as explicit pure transitions. Storage wraps only validated data with try/catch and memory fallback. Inject a clock in tests so timing and decay are reproducible without changing production behaviour.

Done when a known sequence produces the expected points, double locks cannot add points, skipped answers remain zero, the decay floor and ten-second ceiling behave, revealed and unfinished states survive reload, corrupt storage resets safely, and version changes invalidate attempts.

### Task 3: Audio controller in isolation

Implement the single player and request counter. Create a short synthetic test audio fixture with no copyrighted recording, served only by the QA harness (e.g. a WAV response intercepted at a fixture URL). Tests explicitly label this as a playback test tone; do not map a test tone to a real theme and pretend it is content validation. Browser-level tests must include actual playback/ended events on valid bytes, not exclusively mocked promises.

Done when normal play/pause/replay/end work, failed playback is recoverable, and close/next/hidden state stop audio even with delayed play requests. Clip load failure must not force an answer or change the total score.

### Task 4: Dialog and question/results UI

Build DOM with the answer combobox and stable control elements, scoped CSS and the exact behaviours in section 4. Keep the audio element and listeners alive across renders. Connect to the state engine. Render only the current screen; reveal content does not exist in assistive text before lock/skip. Keep question order stable across rerenders/reopens.

Done when fixture questions can be completed with keyboard and touch, a suggestion pick requires explicit lock confirmation, results/replay/share fallbacks work, and the layout is usable on small/short screens.

### Task 5: Weekly poster integration

Instantiate once in `initWeekPage`, pass the optional config, evaluate eligibility from primary view/week and apply the round image only when eligible. Extend `setImage` fit options, add launcher as a sibling of zoom wrapper, wire close cleanup through native `cancel`/`close` events. Use DEV-only preview with a development-only fixture manifest override for reproducible QA; ensure no fixtures are included in the production bundle/public output.

For DEV review before artwork approval, override the poster URL with `/docs/plans/assets/birthday-band-v1.png` only in the development-preview branch. Vite can serve that repository file during development; it is not a production asset URL. Do not create a production dependency on `docs/`. Generate the final public WebP only after selection. For fixture audio, use a separate clearly labelled QA round with options such as “Test tone A”; never claim those sounds are the real proposed themes.

Done when birthday preview shows all four musicians, play button never triggers zoom, zoom still works elsewhere, gallery/menu/year switches keep working, a changed view closes audio and the disabled state matches baseline. Unknown URL parameters must not alter the existing view parser. Do not add a dialog history entry.

### Task 6: Editorial pack and final media

Use the approved artwork, the televisiontunes source recordings (or sequenced MIDI renditions) and chosen YouTube links, export the versioned web image and the per-question rendered excerpts, replace duration examples with measured values, complete the editorial table and content playtest. Create `docs/theme-quiz-editor.md` with exact config fields, paths, versioning, preparation and disable instructions.

If approval/MP3s are still absent, keep production disabled and deliver a working DEV preview plus a precise missing-assets list. This is a complete shell, not a ready-to-publish round. The agent should not repeatedly ask to continue coding while waiting for those materials.

Done for publication only when all clips are reviewed, artwork is approved, content has no ambiguous answers and every answer matches its expected autocomplete entry, and target displayed week/views are set. Do not guess those editorial decisions or deploy.

### Task 7: Integrated QA and handoff

Run Node tests, Playwright checks and a production build into a separate output directory. Use `npm run preview -- --host 127.0.0.1 --port 3018 --strictPort --outDir /tmp/dlphn-theme-quiz-build` for built-asset smoke checks. Use an available dedicated port for development; 3000 may belong to another application (it did during planning). Do not stop unrelated servers.

For enabled-production smoke tests without releasing content, temporarily configure a local isolated checkout with the final round or QA-only fixture configuration. Test the bundled path there, then verify shipped source remains at the intended readiness/enablement. DEV preview query is intentionally unavailable under production preview, so passing it alone cannot exercise the enabled production path. Missing real media still blocks the final audio/content acceptance.

Deliver changed-file summary, passing/failing checks, screenshots, review URL, current asset/enablement status, and any untested real-device limitation. Do not commit or overwrite unrelated modifications. If the repository workflow later needs generated `dist/` changes, reconcile its saved existing edit with the source before generating that final output.

## 9. Required acceptance matrix

| Area | Required checks |
| --- | --- |
| Eligibility | Disabled/missing config; unknown quiz; draft production manifest; matching/nonmatching displayed week; Year 4/Reception/combined views; hash alias; DEV preview override absent from production. |
| Poster | Full four-person composition at default mobile/desktop fit; correct image reversion on view switch; same-URL fit change applies; gallery button usable; pinch/double tap/drag outside launcher; launcher click causes exactly one open. |
| State | All-correct round; all-wrong round; mixed round; skip zero; lock twice once only; no next before reveal; final question/results; restart resets; typed text or a suggestion pick alone never scores. |
| Autocomplete | Snapshot loads lazily on first dialog open only; suggestions after 2-3 chars across the full catalogue; keyboard navigation and Enter-pick; normalised punctuation/`&`/“and” matching; lock disabled until a resolved entry; dataset failure degrades to exact-title typing without breaking the quiz. |
| Scoring/timer | Decay 100 down to the 20 floor; ten-second ceiling; timer starts only on first successful playback, never on render/load-failure; pauses on tab-hide and dialog close, resumes on return; lock/skip snapshots elapsed and points once; no double-count on rapid close races. |
| Persistence | Mid-typed draft, after reveal, after next and after results reload; corrupt JSON; valid JSON with unknown titles; wrong version; storage blocked/quota error. |
| Audio | Actual valid-byte playback and ended event; play/pause/replay; first-tap blocked then manual retry; 404/HTML fallback; unsupported/corrupt bytes; slow/stalled resource; late promise after close; repeated rapid clicks; no overlap; no auto-resume. |
| Lifecycle | Close button, Escape, view switch, popstate/hash change while active, pagehide and tab hidden all stop audio. Reopen restores quiz state with stopped playback. |
| Focus/accessibility | Visible labels/focus; combobox keyboard operation with ARIA state announcements; lock/skip feedback announced once; dialog focus contained and returned; underlying timetable inert only while modal open; 200% zoom; reduced motion; answer reveal not leaked through alt/ARIA/title text. |
| Layout | 320x568, 390x844, 844x390, 768x1024 and 1440x900; long answer labels; scrolling footer/close reachable; safe areas; no horizontal overflow. |
| Results | Correct points total/percentage/band; review shows entered title/correct title/skipped, points and lock-in time plus YouTube links; Share supported, unsupported and cancelled; clipboard failure selectable text fallback; shared URL contains no QA parameter. |
| Reveal links | YouTube link appears only after lock/skip; URL and note match manifest; opens in a new tab with `noopener`; absent from DOM and accessibility tree before lock/skip; keyboard focusable. |
| Regression | `/`, `/?reception`, `/?year4&reception`, `/#reception`, `/gallery`, `/gallery?reception`, `/games`, `/kids-vs-parents`; menu, year switch, weather/day cards and poster zoom retain behaviour. |
| Build/assets | Build passes; classic editable weekly block survives; correct public paths and decodable audio; no full songs, source `.mid` files or televisiontunes originals under `public/`; title snapshot present but no runtime scraping; test fixtures, Firebase/Phaser quiz imports and secret/source metadata all absent; disabled feature makes zero audio/dataset requests. |

Save screenshots for homepage entrance, first question, selected answer, incorrect reveal, final result and mobile/short-viewport dialog. Playwright Chromium plus WebKit is useful; if WebKit binaries are unavailable, report that and retain Chromium coverage. A real iPhone/Safari listen/play/close/reopen check remains necessary before declaring phone audio verified; automated WebKit is not a substitute for that evidence.

## 10. Ready-to-paste instruction for the implementation agent

> Implement `docs/plans/2026-09-06-theme-tune-birthday-quiz.md` in this repository. Treat it as the acceptance specification, follow its file map and ordered tasks, and preserve the existing weekly-update data contracts. Inspect current instructions and working-tree changes first, especially the pre-existing `dist/index.html` edit. Build the vanilla-JS modal audio quiz — free-text answers with the bundled televisiontunes title autocomplete and speed-decayed points — integrate its launcher and per-poster contain fit into the current weekly homepage, and run the specified state/audio/browser/build checks. Use the saved band image as a review asset, not implicit approval. If final artwork approval, approved recordings or YouTube links are absent, finish and demonstrate the feature with clearly labelled development-only fixtures, keep production disabled, and list the exact missing assets. Do not change timetable events, introduce a backend, deploy, or replace unrelated files. Deliver a working local preview, screenshots, test results and the concise weekly editor guide.
