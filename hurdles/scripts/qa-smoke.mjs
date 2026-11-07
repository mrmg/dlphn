// Playwright smoke for the Hurdles game. Serves nothing itself —
// start `npx vite preview --port 3458` first, then: node hurdles/scripts/qa-smoke.mjs
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3458';
const results = [];
let failures = 0;

function check(name, ok, extra = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ` — ${extra}` : ''}`);
  if (!ok) failures++;
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));

// ── Hub page ─────────────────────────────────────────────────────────
await page.goto(`${BASE}/games`, { waitUntil: 'networkidle' });
const hubPlayHref = await page.getAttribute('a.hub-play', 'href');
check('hub PLAY button links to /hurdles', hubPlayHref === '/hurdles', `href=${hubPlayHref}`);

// ── Game boots to title ──────────────────────────────────────────────
await page.goto(`${BASE}/hurdles`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__HURDLES_GAME__ && window.__HURDLES_GAME__.canvas, { timeout: 15000 });
check('Phaser game boots with canvas', true);
await page.waitForFunction(() => {
  const s = window.__HURDLES_GAME__.scene.getScene('Title');
  return s && s.scene.isActive() && s.children.list.some((c) => c.text && c.text.includes('Olympian'));
}, { timeout: 15000 });
check('title screen shows Olympian/Paralympian message', true);

const bestBefore = await page.evaluate(() => localStorage.getItem('dlphn.hurdles.best.v2'));
check('best starts empty', bestBefore == null, `best=${bestBefore}`);

// ── Real input path: Z starts the race ───────────────────────────────
await page.keyboard.press('z');
await page.waitForFunction(() => {
  const s = window.__HURDLES_GAME__.scene.getScene('Race');
  return s && s.scene.isActive();
}, { timeout: 5000 });
check('Z key starts the race from title', true);
await page.waitForFunction(() => window.__HURDLES_GAME__.scene.getScene('Race').racing === true, { timeout: 5000 });
check('countdown reaches GO', true);

// ── DOM arcade buttons dispatch presses without errors ───────────────
await page.click('#btnRight');
await page.click('#btnLeft');
check('arcade buttons clickable', pageErrors.length === 0, pageErrors.join(' | '));

// ── Drive a full race: alternate mashing + jump near hurdles ─────────
const finish = await page.evaluate(async () => {
  const game = window.__HURDLES_GAME__;
  const race = game.scene.getScene('Race');
  let side = 'left';
  const iv = setInterval(() => {
    if (!race.scene.isActive()) return;
    race.handlePress(side);
    side = side === 'left' ? 'right' : 'left';
    const r = race.player;
    for (const h of race.hurdles) {
      if (h.lane !== 'player' || h.knocked) continue;
      const dist = h.x - r.x;
      if (dist > 0 && dist < Math.max(150, r.v * 0.4) && r.y === 0 && r.stumbleT <= 0) {
        race.handlePress('jump');
      }
    }
  }, 55);
  const t0 = Date.now();
  while (Date.now() - t0 < 45000) {
    if (!race.scene.isActive() || race.ended) break;
    await new Promise((r2) => setTimeout(r2, 100));
  }
  clearInterval(iv);
  return {
    finishTime: race.player.finishTime,
    rivalTime: race.rival.finishTime,
    playerX: race.player.x,
    ended: race.ended
  };
});
check('player finishes the race', finish.finishTime != null && finish.finishTime > 3, `time=${finish.finishTime?.toFixed(2)} x=${finish.playerX?.toFixed(0)}`);

// ── Result screen + personal best ────────────────────────────────────
await page.waitForFunction(() => window.__HURDLES_GAME__.scene.isActive('Result'), { timeout: 8000 });
const resultText = await page.evaluate(() => {
  const s = window.__HURDLES_GAME__.scene.getScene('Result');
  return s.children.list.filter((c) => c.text).map((c) => c.text).join(' | ');
});
check('result shows times', /YOU/.test(resultText) && /DASH/.test(resultText), resultText);
check('DASH row shows a real time or DNF, never a placeholder',
  /DASH\s+(\d{2}\.\d{2}|DNF)/.test(resultText) && !resultText.includes('--.--'), resultText);
const bestAfter = await page.evaluate(() => localStorage.getItem('dlphn.hurdles.best.v2'));
check('personal best saved', bestAfter != null && parseFloat(bestAfter) > 3, `best=${bestAfter}`);

// ── Rematch via keyboard ─────────────────────────────────────────────
await page.keyboard.press('Enter');
await page.waitForFunction(() => window.__HURDLES_GAME__.scene.isActive('Race'), { timeout: 5000 });
check('Enter rematches', true);

// ── Rival cut off mid-race (grace timer): result must read DNF ──────
const finish2 = await page.evaluate(async () => {
  const game = window.__HURDLES_GAME__;
  const race = game.scene.getScene('Race');
  let side = 'left';
  const iv = setInterval(() => {
    if (!race.scene.isActive()) return;
    race.handlePress(side);
    side = side === 'left' ? 'right' : 'left';
    const r = race.player;
    for (const h of race.hurdles) {
      if (h.lane !== 'player' || h.knocked) continue;
      const dist = h.x - r.x;
      if (dist > 0 && dist < Math.max(150, r.v * 0.4) && r.y === 0 && r.stumbleT <= 0) {
        race.handlePress('jump');
      }
    }
    // Hold Dash back so the race must end on the grace timer without him finishing.
    race.rival.x = Math.min(race.rival.x, 2500);
    race.rival.v = 0;
  }, 55);
  const t0 = Date.now();
  while (Date.now() - t0 < 45000) {
    if (!race.scene.isActive() || race.ended) break;
    await new Promise((r2) => setTimeout(r2, 100));
  }
  clearInterval(iv);
  return {
    finishTime: race.player.finishTime,
    rivalTime: race.rival.finishTime,
    ended: race.ended
  };
});
check('player still finishes with rival pinned', finish2.finishTime != null && finish2.ended,
  `time=${finish2.finishTime?.toFixed(2)}`);
check('pinned rival never finished', finish2.rivalTime == null, `rival=${finish2.rivalTime}`);
await page.waitForFunction(() => window.__HURDLES_GAME__.scene.isActive('Result'), { timeout: 8000 });
const resultText2 = await page.evaluate(() => {
  const s = window.__HURDLES_GAME__.scene.getScene('Result');
  return s.children.list.filter((c) => c.text).map((c) => c.text).join(' | ');
});
check('winning screen declared', /YOU WIN!/.test(resultText2), resultText2);
check('DASH row shows DNF when the rival had not finished', /DASH\s+DNF/.test(resultText2), resultText2);
check('no --.-- placeholder on result screen', !resultText2.includes('--.--'), resultText2);

// ── App: centered Play button starts Hurdles in situ (no route change) ──
await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
const playBtn = page.locator('#playBtn');
await playBtn.waitFor({ state: 'visible' });
const pbox = await playBtn.boundingBox();
const vp = page.viewportSize();
check('center Play button is centered in the app',
  pbox && Math.abs(pbox.x + pbox.width / 2 - vp.width / 2) < 24 &&
  Math.abs(pbox.y + pbox.height / 2 - vp.height / 2) < 24,
  pbox ? `center=${(pbox.x + pbox.width / 2).toFixed(0)},${(pbox.y + pbox.height / 2).toFixed(0)}` : 'no box');
if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/app-play-button.png` });
await playBtn.click();
await page.waitForSelector('#playOverlay:not([hidden])');
const gameFrame = page.frames().find((f) => f.url().includes('/hurdles'));
check('Play button starts Hurdles in place (no route change)',
  !!gameFrame && new URL(page.url()).pathname === '/', `url=${page.url()} frame=${gameFrame ? gameFrame.url() : 'none'}`);
await gameFrame.waitForSelector('canvas', { timeout: 15000 });
check('embedded game renders a canvas', true);
await gameFrame.evaluate(() => window.focus());
await gameFrame.waitForFunction(() => window.__HURDLES_GAME__ && window.__HURDLES_GAME__.canvas, { timeout: 15000 });
await page.keyboard.press('z');
await gameFrame.waitForFunction(() => {
  const s = window.__HURDLES_GAME__.scene.getScene('Race');
  return s && s.scene.isActive();
}, { timeout: 5000 });
check('Z key starts the race inside the embed', true);
await gameFrame.waitForFunction(() => window.__HURDLES_GAME__.scene.getScene('Race').racing === true, { timeout: 5000 });
await page.keyboard.press('x');
const embedJump = await gameFrame.evaluate(() => {
  const p = window.__HURDLES_GAME__.scene.getScene('Race').player;
  return { state: p.state, y: p.y };
});
check('X key jumps inside the embed', embedJump.state === 'jump' || embedJump.y > 0, JSON.stringify(embedJump));
await page.click('#playClose');
await page.waitForSelector('#playOverlay', { state: 'hidden' });
check('close button returns to the app', true);

// ── Desktop Z/X/C mapping + jump recovery after a stumble ─────────────
await page.goto(`${BASE}/hurdles`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => window.__HURDLES_GAME__ && window.__HURDLES_GAME__.canvas, { timeout: 15000 });
await page.keyboard.press('z');
await page.waitForFunction(() => {
  const s = window.__HURDLES_GAME__.scene.getScene('Race');
  return s && s.racing === true;
}, { timeout: 7000 });
const readRacer = () => page.evaluate(() => {
  const p = window.__HURDLES_GAME__.scene.getScene('Race').player;
  return { state: p.state, y: p.y, v: p.v, stumbleT: p.stumbleT };
});
await page.keyboard.press('x');
let sr = await readRacer();
check('X key jumps from a clean state', sr.state === 'jump' || sr.y > 0, JSON.stringify(sr));
await page.waitForFunction(() => window.__HURDLES_GAME__.scene.getScene('Race').player.y === 0, { timeout: 5000 });
// Simulate hitting a hurdle: the jump key must come back once the stumble ends.
await page.evaluate(() => {
  const p = window.__HURDLES_GAME__.scene.getScene('Race').player;
  p.stumbleT = 0.5; p.state = 'stumble'; p.v = 0;
});
await page.waitForFunction(() => {
  const p = window.__HURDLES_GAME__.scene.getScene('Race').player;
  return p.stumbleT <= 0 && p.state === 'run';
}, { timeout: 5000 });
check('stumble recovers back to running', true, 'state=run');
await page.keyboard.press('x');
sr = await readRacer();
check('X key jumps again after a stumble', sr.state === 'jump' || sr.y > 0, JSON.stringify(sr));
await page.waitForFunction(() => window.__HURDLES_GAME__.scene.getScene('Race').player.y === 0, { timeout: 5000 });
sr = await readRacer();
const vBefore = sr.v;
await page.keyboard.press('z');
sr = await readRacer();
check('Z key drives the runner forward', sr.v > vBefore, `v ${vBefore.toFixed(0)} -> ${sr.v.toFixed(0)}`);
const vAfterZ = sr.v;
await page.keyboard.press('c');
sr = await readRacer();
check('C key drives the runner forward', sr.v > vAfterZ, `v ${vAfterZ.toFixed(0)} -> ${sr.v.toFixed(0)}`);

// ── Runners face the same direction (kid art right, Dash art flipped) ─
const facing = await page.evaluate(() => {
  const r = window.__HURDLES_GAME__.scene.getScene('Race');
  return {
    player: { flipX: r.player.sprite.flipX, tex: r.player.sprite.texture.key },
    rival: { flipX: r.rival.sprite.flipX, tex: r.rival.sprite.texture.key }
  };
});
check('runners face the same direction',
  facing.player.flipX === false && facing.rival.flipX === true, JSON.stringify(facing));
if (process.env.QA_SHOTS) {
  await page.evaluate(() => {
    const r = window.__HURDLES_GAME__.scene.getScene('Race');
    r.player.x = 3300; r.player.v = 260;
    r.rival.x = 3520; r.rival.v = 260;
  });
  await new Promise((r2) => setTimeout(r2, 400));
  await page.screenshot({ path: `${process.env.QA_SHOTS}/race-facing.png` });
}

// ── Title sprites face the same direction ─────────────────────────────
await page.goto(`${BASE}/hurdles`, { waitUntil: 'networkidle' });
await page.waitForFunction(() => {
  const t = window.__HURDLES_GAME__ && window.__HURDLES_GAME__.scene.getScene('Title');
  return t && t.scene.isActive();
}, { timeout: 15000 });
const titleFacing = await page.evaluate(() => {
  const t = window.__HURDLES_GAME__.scene.getScene('Title');
  return t.children.list
    .filter((c) => c.texture && (c.texture.key === 'kid-win' || c.texture.key === 'dolphin-run-a'))
    .map((c) => ({ tex: c.texture.key, flipX: c.flipX }));
});
check('title sprites face the same direction',
  titleFacing.length === 2 &&
  titleFacing.some((i) => i.tex === 'kid-win' && i.flipX === false) &&
  titleFacing.some((i) => i.tex === 'dolphin-run-a' && i.flipX === true), JSON.stringify(titleFacing));
if (process.env.QA_SHOTS) await page.screenshot({ path: `${process.env.QA_SHOTS}/title-facing.png` });

check('no page errors during run', pageErrors.length === 0, pageErrors.join(' | '));

console.log(`\n${results.join('\n')}`);
console.log(`\n${failures === 0 ? 'SMOKE PASSED' : `SMOKE FAILED (${failures} failing)`}`);
await browser.close();
process.exit(failures === 0 ? 0 : 1);
