# Hurdles — 8-bit track & field game (w/c 28 Sep 2026)

Owner: Mark. Built by Scholar. Status: built, smoke-passed (12/12), awaiting Mark's deploy approval.

## Brief (confirmed by Mark, 27 Sep 2026)
- 8-bit **Daley Thompson's Decathlon** feel: mash-to-run hurdles race, retro pixel art.
- Lives in the **hub interface** (`/games` → `games.html`); this week the hub **just features a
  play button which starts the game**. Structured so the side menu can navigate to it later
  (side-menu entry deliberately NOT added yet).
- Desktop + mobile. Desktop keys **Z X C** (left-run, jump, right-run).
  Mobile: three arcade-style buttons — **white / red / white** = left-run / jump / right-run.
- **AI rival**: you must do fairly well to win, but it is definitely beatable.
- **Personal best** kept (Mark confirmed) — localStorage, shown on title + result screens.
- Title screen message: last week an Olympian and a Paralympian visited Dolphin School,
  so now test your own Olympic aspirations by mashing the buttons as fast as you can in
  our hurdles game. Child-facing copy; athletes unnamed (no likeness/endorsement).

## Route + harness integration
- `hurdles/index.html` + `hurdles/src/` + `hurdles/assets/` — same pattern as
  `half-term-fighter/` (Phaser 3.70 already a dependency).
- `vite.config.js`: add `'/hurdles': '/hurdles/index.html'` to CLEAN_URLS and
  `'hurdles': 'hurdles/index.html'` to rollupOptions.input.
- `firebase.json`: rewrites before the catch-all (order matters):
  `/hurdles/assets/**` → passthrough, `/hurdles` + `/hurdles/**` → `/hurdles/index.html`.
- `games.html`: hub card with the play button (the hub currently loads a dead `/src/main.js`;
  body becomes the hub card for this game).

## Game design
- Phaser 3, 1280×720, `pixelArt: true`, `Scale.FIT`, side-scrolling camera.
- Scenes: Boot (assets + font), Title (message + PLAY + PB), Race, Result (times, PB, rematch).
- Race: ~110m visual track, 5 hurdles, countdown, timer HUD. Two lanes: player front,
  rival behind. Hitting a hurdle = stumble, big speed loss.
- Mash model (tunable constants at top of RaceScene): alternating presses earn full impulse,
  same-button repeats earn less; speed decays with drag; hard velocity cap.
  Jump = mid button / X; single short hop with fixed arc.
- AI rival: steady target speed ≈ good-but-not-great mashing, reliable-but-not-perfect hurdle
  jumps. Tuned so a strong run wins, a sloppy one loses.
- PB storage key `dlphn.hurdles.best.v1` (seconds, float).

## Art pipeline (OpenAI gpt-image-2, 8-bit style)
- Single-pose sprites per frame (never AI sprite sheets): kid sprinter + dolphin mascot rival,
  3-frame run cycle, jump, stumble, win. Hurdle sprite + stadium backdrop.
- Prompts: consistent character description verbatim across poses, solid lime-green chroma
  background, no text anywhere in the art.
- Normalize (`hurdles/scripts/normalize-pose.py`, PIL): edge flood-fill background removal
  (protects white kit — colour-keying would delete white shorts), trim, scale by a per-character
  factor taken from the standing pose (consistent silhouette), quantise to 16 colours,
  fixed frame with feet-aligned anchor.
- Font: Press Start 2P (OFL) bundled in `hurdles/assets/`.

## Verification
- `npm run build`; check `dist/hurdles/index.html` + assets.
- Playwright smoke (`hurdles/scripts/qa-smoke.mjs`, modelled on half-term-fighter's):
  loads `/hurdles`, canvas present, buttons present, Z/X/C inputs drive the race to a result.
- No deploy/commit without Mark's approval.

## Later (explicitly out of scope now)
- Side-menu entry on the week page (Mark: "in future").
- 2-player hot-seat, more events (long jump, javelin) if the game lands well.
