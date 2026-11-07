import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.QA_BASE || 'http://127.0.0.1:3027';
const out = process.env.QA_OUTPUT;
assert.ok(out, 'Set QA_OUTPUT to a scratch directory');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const failures = [];
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 }, hasTouch: true });
  page.on('pageerror', e => errors.push(e.message));
  page.on('requestfailed', r => failures.push(r.url()));
  await page.goto(`${base}/paintball`);
  await page.waitForFunction(() => window.__splatGame?.scene.getScene('RangeScene')?.targets?.length === 6);
  await page.evaluate(() => { window.qaGame = window.__splatGame; });
  await page.evaluate(() => {
    const s = window.qaGame.scene.getScene('RangeScene');
    s.time.removeAllEvents(); s.tweens.killAll();
    for (const t of s.targets) {
      t.up = false; t.phase = 'hidden'; t.container.setY(580).setVisible(false).disableInteractive();
    }
  });
  const loaded = await page.evaluate(() => {
    const s = window.qaGame.scene.getScene('RangeScene');
    return ['arena', 'bunker', 'player-blue', 'player-orange', 'player-purple'].every(k => s.textures.exists(k))
      && s.targets.every(t => !t.container.visible && !t.container.input.enabled);
  });
  assert.ok(loaded, 'all generated textures loaded, hidden targets invisible and noninteractive');
  console.log('PASS textures + initial hidden state');
  await page.waitForTimeout(100);
  await page.locator('canvas').screenshot({ path: `${out}/hidden.png` });
  await page.evaluate(() => {
    const s = window.qaGame.scene.getScene('RangeScene');
    s.targets.forEach(t => t.container.setVisible(true));
  });
  await page.waitForTimeout(100);
  await page.locator('canvas').screenshot({ path: `${out}/forced-hidden.png` });
  // Force every sprite through the cover during its transition: pixels below
  // the cover line must still exactly match the hidden baseline.
  await page.evaluate(() => {
    window.qaGame.scene.getScene('RangeScene').targets.forEach(t => t.container.setY(450));
  });
  await page.waitForTimeout(100);
  await page.locator('canvas').screenshot({ path: `${out}/transition.png` });
  const pixelCheck = await page.evaluate(async (urls) => {
    const images = await Promise.all(urls.map(url => new Promise(resolve => {
      const image = new Image(); image.onload = () => resolve(image); image.src = url;
    })));
    const buffers = images.map(image => {
      const c = document.createElement('canvas'); c.width = image.width; c.height = image.height;
      const ctx = c.getContext('2d'); ctx.drawImage(image, 0, 0);
      return ctx.getImageData(0, 0, c.width, c.height).data;
    });
    const cutoff = (Math.round(images[0].height * 420 / 640) + 2) * images[0].width * 4;
    let hiddenDiff = 0; let belowDiff = 0; let aboveDiff = 0;
    for (let i = 0; i < buffers[0].length; i++) {
      if (buffers[0][i] !== buffers[1][i]) hiddenDiff++;
      if (buffers[0][i] !== buffers[2][i]) {
        if (i >= cutoff) belowDiff++; else aboveDiff++;
      }
    }
    return { hiddenDiff, belowDiff, aboveDiff };
  }, await Promise.all(['hidden', 'forced-hidden', 'transition'].map(async name =>
    `data:image/png;base64,${(await readFile(`${out}/${name}.png`)).toString('base64')}`)));
  assert.equal(pixelCheck.hiddenDiff, 0, 'lowered sprites leak zero pixels');
  assert.equal(pixelCheck.belowDiff, 0, 'moving sprites leak zero pixels below cover');
  assert.ok(pixelCheck.aboveDiff > 0, 'transition check contains a visible sprite above cover');
  console.log('PASS pixel regression: zero hidden/below-cover leakage');
  await page.evaluate(() => {
    const s = window.qaGame.scene.getScene('RangeScene');
    s.targets.forEach(t => t.container.setY(580).setVisible(false));
    s.pop(s.targets[0]);
  });
  await page.waitForTimeout(350);
  const before = await page.evaluate(() => {
    const s = window.qaGame.scene.getScene('RangeScene'); const t = s.targets[0];
    return { up: t.up, enabled: t.container.input.enabled, x: t.container.x, y: t.container.y - 35 };
  });
  assert.ok(before.up && before.enabled, 'raised target is shootable');
  const rect = await page.locator('canvas').boundingBox();
  await page.mouse.click(rect.x + before.x * rect.width / 960, rect.y + before.y * rect.height / 640);
  const hit = await page.evaluate(() => {
    const s = window.qaGame.scene.getScene('RangeScene');
    s.hit(s.targets[0]); // rapid duplicate must not score again
    return { hits: s.hits, score: s.score, enabled: s.targets[0].container.input.enabled };
  });
  assert.equal(hit.hits, 1); assert.equal(hit.score, 10); assert.equal(hit.enabled, false);
  console.log('PASS real pointer hit + duplicate-hit prevention');
  await page.waitForTimeout(450);
  assert.ok(await page.evaluate(() => {
    const t = window.qaGame.scene.getScene('RangeScene').targets[0];
    return !t.up && t.phase === 'hidden' && !t.container.visible && !t.container.input.enabled;
  }), 'ducked target completely invisible and noninteractive');
  console.log('PASS pop/hit/duck lifecycle');
  await page.evaluate(() => {
    const s = window.qaGame.scene.getScene('RangeScene');
    s.time.removeAllEvents();
    window.fadePaint = s.splat(125, 370, 0.9);
    window.keepPaint = s.splat(480, 560, 0.9);
  });
  await page.waitForTimeout(2400);
  const halfway = await page.evaluate(() => ({ fade: window.fadePaint.alpha, keep: window.keepPaint.alpha }));
  assert.ok(halfway.fade > 0.1 && halfway.fade < 0.85, 'head-area splat fades gradually');
  assert.equal(halfway.keep, 0.9, 'ground splat remains');
  await page.waitForTimeout(3100);
  assert.ok(await page.evaluate(() => !window.fadePaint.scene && window.keepPaint.scene && window.keepPaint.alpha === 0.9));
  console.log('PASS selective slow paint fade + persistent ground paint');
  await page.evaluate(() => {
    const s = window.qaGame.scene.getScene('RangeScene');
    s.time.removeAllEvents();
    [0, 2, 4].forEach(i => s.pop(s.targets[i]));
  });
  await page.waitForTimeout(350);
  await page.locator('canvas').screenshot({ path: `${out}/gameplay.png` });
  await page.evaluate(() => {
    const s = window.qaGame.scene.getScene('RangeScene');
    for (let i = 0; i < 60; i++) s.tick();
  });
  await page.waitForFunction(() => window.qaGame.scene.isActive('ResultScene'));
  await page.locator('canvas').screenshot({ path: `${out}/results.png` });
  const resultRect = await page.locator('canvas').boundingBox();
  await page.mouse.click(resultRect.x + 330 * resultRect.width / 960, resultRect.y + 520 * resultRect.height / 640);
  await page.waitForFunction(() => window.qaGame.scene.isActive('RangeScene') && window.qaGame.scene.getScene('RangeScene').score === 0);
  console.log('PASS round end + replay');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(400);
  const mobile = await page.locator('canvas').boundingBox();
  assert.ok(mobile.width <= 390 && mobile.height <= 844, 'mobile canvas fits viewport');
  await page.waitForFunction(() => window.qaGame.scene.getScene('RangeScene').targets.some(t => t.up));
  const touch = await page.evaluate(() => {
    const s = window.qaGame.scene.getScene('RangeScene');
    const t = s.targets.find(t => t.up);
    return { x: t.container.x, y: t.container.y - 35, hits: s.hits };
  });
  await page.touchscreen.tap(mobile.x + touch.x * mobile.width / 960, mobile.y + touch.y * mobile.height / 640);
  assert.equal(await page.evaluate(() => window.qaGame.scene.getScene('RangeScene').hits), touch.hits + 1);
  await page.screenshot({ path: `${out}/mobile.png` });
  console.log('PASS mobile fit + real touch hit');
  assert.deepEqual(errors, [], 'no JavaScript errors');
  assert.deepEqual(failures, [], 'no failed asset requests');
  console.log('PASS no runtime errors or failed assets');
} finally { await browser.close(); }
