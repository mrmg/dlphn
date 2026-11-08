// Fireworks hero QA: layout, taps, finale, audio output and frame rate on desktop and phone sizes.
// QA_BASE=http://127.0.0.1:5179 QA_OUTPUT=/tmp/fw node scripts/qa-fireworks.mjs [chromium|firefox|webkit]
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright';

const base = process.env.QA_BASE || 'http://127.0.0.1:5179';
const output = process.env.QA_OUTPUT;
if (!output) throw new Error('Set QA_OUTPUT to a scratch directory.');
await fs.mkdir(output, { recursive: true });
const engine = { webkit, firefox }[process.argv[2]] || chromium;
const browser = await engine.launch({ headless: true, args: engine === chromium ? ['--autoplay-policy=no-user-gesture-required'] : [] });

// Tap the master output so the test can see whether bangs actually produce sound, and how loud.
function audioProbe() {
  const AC = window.AudioContext || window.webkitAudioContext;
  window.__peak = 0;
  window.__loudFrames = 0;
  if (!AC) return;
  class Probe extends AC {
    constructor(...args) {
      super(...args);
      const an = super.createAnalyser();
      an.fftSize = 2048;
      an.connect(super.destination);
      Object.defineProperty(this, 'destination', { get: () => an });
      const buf = new Float32Array(an.fftSize);
      setInterval(() => {
        an.getFloatTimeDomainData(buf);
        let p = 0;
        for (const v of buf) p = Math.max(p, Math.abs(v));
        window.__peak = Math.max(window.__peak, p);
        if (p > 0.02) window.__loudFrames++;
        window.__audioState = this.state;
      }, 20);
    }
  }
  window.AudioContext = Probe;
  if (window.webkitAudioContext) window.webkitAudioContext = Probe;
}

const fps = (page, ms) => page.evaluate((ms) => new Promise((done) => {
  let frames = 0, worst = 0, last = performance.now();
  const end = last + ms;
  const tick = (now) => {
    frames++;
    worst = Math.max(worst, now - last);
    last = now;
    if (now < end) requestAnimationFrame(tick);
    else done({ fps: Math.round((frames * 1000) / ms), worstMs: Math.round(worst) });
  };
  requestAnimationFrame(tick);
}), ms);

const devices = [
  { name: 'desktop', viewport: { width: 1440, height: 900 } },
  { name: 'laptop', viewport: { width: 1280, height: 720 } },
  { name: 'phone', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
  { name: 'phone-landscape', viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }
];
const report = [];
try {
  for (const d of devices) {
    if (engine !== chromium && d.isMobile) delete d.isMobile;
    for (const route of ['/?week=2026-11-09', '/?week=2026-11-09&reception']) {
      const label = `${engine.name()}-${d.name}-${route.includes('reception') ? 'reception' : 'year4'}`;
      const { name, ...options } = d;
      const context = await browser.newContext(options);
      await context.addInitScript(audioProbe);
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
      await page.goto(base + route);
      await page.waitForSelector('.day');
      const stage = page.locator('#fireworksStage');
      await stage.waitFor({ state: 'visible' });
      assert.equal(await page.locator('#poster').getAttribute('data-hero'), 'fireworks');
      assert.equal(await page.locator('#weeklyVideo').isVisible(), false, 'video hidden on the fireworks week');
      assert.equal(await page.locator('#weeklyVideoPlay').isVisible(), false, 'play button hidden on the fireworks week');
      const geo = await page.evaluate(() => {
        const posterEl = document.getElementById('poster');
        const p = { width: posterEl.clientWidth, height: posterEl.clientHeight };
        const c = document.querySelector('.fireworks-canvas').getBoundingClientRect();
        const g = document.querySelector('.poster-action').getBoundingClientRect();
        const ctl = document.querySelector('.fireworks-controls').getBoundingClientRect();
        return {
          poster: [Math.round(p.width), Math.round(p.height)], canvas: [Math.round(c.width), Math.round(c.height)],
          overlap: !(g.right < ctl.left || g.left > ctl.right || g.bottom < ctl.top || g.top > ctl.bottom),
          noOverflow: document.documentElement.scrollWidth <= innerWidth,
          backing: [document.querySelector('.fireworks-canvas').width, document.querySelector('.fireworks-canvas').height]
        };
      });
      assert.deepEqual(geo.canvas, geo.poster, 'canvas fills the poster');
      assert.ok(geo.noOverflow, 'no sideways scroll');
      assert.ok(!geo.overlap, 'controls clear of the gallery button');
      assert.ok(await page.locator('.fireworks-hint').isVisible());

      // Ambient shells start on their own, silently.
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${output}/${label}-idle.png` });
      const box = await stage.boundingBox();
      const taps = [[0.25, 0.3], [0.7, 0.25], [0.5, 0.4], [0.15, 0.2], [0.85, 0.35], [0.4, 0.15]];
      for (const [fx, fy] of taps) {
        const x = box.x + box.width * fx, y = box.y + box.height * fy;
        if (d.hasTouch) await page.touchscreen.tap(x, y);
        else await page.mouse.click(x, y);
        await page.waitForTimeout(260);
      }
      assert.ok(await page.locator('.fireworks-hint').evaluate((n) => n.classList.contains('is-gone')), 'hint hides after a tap');
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${output}/${label}-taps.png` });
      const toast = await page.locator('.fireworks-toast b').innerText();
      assert.ok(toast.length > 2, 'toast names the firework');
      const tapFps = await fps(page, 2000);
      await page.locator('.fireworks-btn').nth(1).click();
      await page.waitForTimeout(3200);
      await page.screenshot({ path: `${output}/${label}-finale.png` });
      const finaleFps = await fps(page, 2000);
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${output}/${label}-finale-end.png` });
      const audio = await page.evaluate(() => ({ peak: +window.__peak.toFixed(3), loudFrames: window.__loudFrames, state: window.__audioState }));

      // Browse back to the video week and forward again.
      await page.locator('#weekPrev').click();
      await page.waitForFunction(() => document.getElementById('poster').dataset.hero === 'video');
      assert.equal(await stage.isVisible(), false, 'fireworks hidden on the video week');
      assert.equal(await page.locator('#weeklyVideoPlay').isVisible(), true, 'video play button back on its week');
      await page.locator('#weekNext').click();
      await page.waitForFunction(() => document.getElementById('poster').dataset.hero === 'fireworks');
      assert.equal(await stage.isVisible(), true);

      assert.deepEqual(errors, [], 'no page errors');
      report.push({ label, ...geo, toast, tapFps, finaleFps, audio });
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(report, null, 1));
