# Advent vault: operator notes

Door content (photos, slideshows, videos) is AES-256-GCM encrypted at rest. A day can be decrypted only with

1. the **link key** `K`, carried in the calendar link (`https://…/advent#k=<K>`; the `#` part is never sent to the server), and
2. that day's **release token** `R_d`, which only the server hands out, and only once the day has arrived by the **server's** Europe/London date.

Changing the device clock, reading the static files, or having the link does nothing before the day: without `R_d` the index file name cannot even be computed and the day key cannot be derived.

## 1. Generate keys (once)

```sh
node scripts/advent-vault.mjs keygen
```

Prints a link key and a server secret. Nothing is written to disk. Keep both somewhere safe: lose the secret or the key and the vault must be rebuilt (and, for a new key, the link re-shared).

## 2. Server secret

```sh
firebase functions:secrets:set ADVENT_SERVER_SECRET     # paste the secret
```

Missing secret: `/api/advent/state` answers `503` and hands out nothing.
Changing the secret invalidates every built vault: rebuild afterwards.

## 3. Beta -> live

Mode comes from `ADVENT_MODE` in the function's environment. **Only the exact string `beta` means beta; anything else, including unset, is live** (fails closed).

- Beta: all 25 days released. Create `functions/.env` (git-ignored) containing `ADVENT_MODE=beta`, then deploy functions.
- Live: delete that line (or set `ADVENT_MODE=live`) and redeploy functions. Day `d` is released when the London date is on or after `2026-12-d`; after 25 Dec 2026 everything stays released; nothing is released before 1 Dec 2026.

Do not put `ADVENT_SERVER_SECRET` in `.env`; it is a Firebase secret.

## 4. Build the encrypted vault

Content layout (kept out of git, `advent/content/` is git-ignored):

```
advent/content/day-01/ … day-25/
    01.jpg 02.jpg …        jpg/jpeg/png/webp/gif/mp4/webm/mov, sorted by name
    meta.json              optional: { "title": "...", "caption": "...", "captions": { "01.jpg": "..." } }
```

One image = single image, several images = slideshow, a video = video. Missing days are skipped with a warning.

**A game behind a door** (added 3 Dec 2026): a day folder with no media and a `meta.json` naming an app,
e.g. `{ "title": "Guess the carol", "app": "carol-quiz" }`, builds an index with `"app"` and no items.
The calendar loads that game (`advent/src/apps/index.js` lists them) instead of the photo viewer. The
game's code ships in the page bundle; only the fact that the door holds it, and its title, are in the
encrypted index, so the door stays locked until its day like any other.

```sh
export ADVENT_LINK_KEY=<K> ADVENT_SERVER_SECRET=<S>        # or pass --key / --secret
node scripts/advent-vault.mjs build  --content advent/content --out public/advent/vault
node scripts/advent-vault.mjs verify --out public/advent/vault
```

`build` wipes and rewrites the `*.idx` / `*.bin` files in the out dir (other files are left alone). Re-running it produces new random file names, so every build is a full replacement; deploy hosting afterwards.

Placeholders and the dev build (**DEV ONLY**: fixed, public key and secret):

```sh
node scripts/advent-vault.mjs placeholders --out advent/content
node scripts/advent-vault.mjs build --dev --content advent/content --out advent/dev-vault
```

The dev link key is `ERERERERERERERERERERERERERERERERERERERERERE` (32 bytes of `0x11`), e.g. `/advent/#k=ERERERERERERERERERERERERERERERERERERERERERE`. Never ship real content built with `--dev`: anyone can read the dev key from the repo. Before launch, rebuild with real values and make sure no dev-built files remain in `public/advent/vault`.

Tests: `npm run test:advent`.

## 5. Hosting rewrite (describe-only; not yet applied to firebase.json)

Add to `hosting.rewrites` in `firebase.json`, **before** the catch-all `"**"` rule:

```json
{
  "source": "/api/advent/**",
  "function": { "functionId": "adventState", "region": "europe-west2" }
}
```

Without it `/api/advent/state` falls through to the catch-all and returns an HTML page (the client reports that as a network error).
Optional: give `/advent/vault/**` a long `Cache-Control` (the file names are random and the content is immutable per build).

Local dev / `vite preview`: `advent/dev-api.mjs` exports `adventDevApi()`, a Vite plugin serving the same handler with the dev secret and `ADVENT_MODE` defaulting to `beta` (override with env vars when running vite).

## Format reference

| Item | Definition |
| --- | --- |
| Release token | `R_d = base64url(HMAC-SHA256(S, "dlphn-advent-2026/day/" + d))`, d = 1..25 |
| Day key | `DK_d = HKDF-SHA256(ikm = K, salt = R_d (raw bytes), info = "dlphn-advent/day/" + d)`, 32 bytes, AES-256-GCM |
| Index file | `/advent/vault/<id>.idx`, `id = hex(HMAC-SHA256(R_d raw, "index")[0..16])`; bytes = `IV(12) ‖ AES-GCM(DK_d, JSON)`, AAD `"idx/" + d` |
| Index JSON | `{ v:1, day, title, caption?, app?, items:[{ type, file, mime, bytes, width?, height?, caption? }] }`; `app` matches `^[a-z][a-z0-9-]{0,39}$`, and an index needs items or an app |
| Media file | `/advent/vault/<32 hex>.bin`: `"DLA1"` ‖ chunkSize u32 BE (1 MiB) ‖ nonce prefix (8) ‖ chunks; chunk = ciphertext ‖ 16-byte tag, IV = prefix ‖ counter u32 BE, AAD = `"<file>.bin/" + counter + "/" + ("1" if last else "0")` |
| State API | `GET /api/advent/state` -> `{ now, today, mode, days: { "<d>": R_d, … } }` (released days only); `no-store`; 503 if no secret |

The AAD (file name, counter, last flag) makes truncation, reordering and file swapping fail authentication.

## Live since 30 Nov 2026

Steps 1 to 5 of the checklist below were done on 30 Nov 2026, with door 1 only in the vault.

- The live link key and server secret are in `~/.config/dlphn-advent/live-keys.env` (mode 0600) on the
  build machine. **Do not run `keygen` again**: a new key changes the link families already have, and a
  new secret invalidates every built vault.
- Live content is built from `/mnt/store/storage/Development/y4-advent/door-builds/live-content/`
  (consent-checked videos only), not from `advent/content/`, which holds drafts and placeholders.
- To add a door: put its video in `live-content/day-NN/`, `build` and `verify` into
  `public/advent/vault`, copy the new `*.idx` / `*.bin` files into `dist/advent/vault/` (keep the
  previous build's `*.bin` files there for one more deploy: the vault is cached for an hour, and a
  visitor holding an hour-old index would otherwise find their video gone), run
  `node --test tests/site/xmas-invite-route.test.js`, then
  `firebase deploy --only hosting`. `npm run deploy` is not used for this: its `vite build` empties
  `dist/`.

## Go-live checklist for the first door (done 30 Nov 2026, kept for reference)

The page went live on 28 Nov with every door locked: there is no `adventState` function yet, so the
page cannot fetch a release list and treats every door as locked (a knock and "opens on N December").
Before 1 December:

1. `node scripts/advent-vault.mjs keygen` and keep both values somewhere private.
2. `firebase functions:secrets:set ADVENT_SERVER_SECRET`, then `firebase deploy --only functions:adventState`.
3. Add this rewrite to `firebase.json` above the `/paintball` entries (it was left out so the Hosting
   deploy does not depend on the function existing):
   `{ "source": "/api/advent/**", "function": { "functionId": "adventState", "region": "europe-west2" } }`
4. Build the real content into `public/advent/vault` with the real key and secret, `verify` it, then `npm run deploy`.
5. Share the link as `https://dlphn.app/advent#k=<link key>`.

The dev vault (public DEV key) lives in `advent/dev-vault/`, is git-ignored and is only served by the dev server.
