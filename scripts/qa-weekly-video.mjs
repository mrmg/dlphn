import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { chromium } from 'playwright';

const base = process.env.QA_BASE || 'http://127.0.0.1:3043';
const output = process.env.QA_OUTPUT;
if (!output) throw new Error('Set QA_OUTPUT to a scratch directory.');
await fs.mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const results = [];
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
    for (const route of ['/?week=2026-11-02', '/?week=2026-11-02&reception']) {
      const name = `${route.includes('reception') ? 'reception' : 'year4'}-${viewport.width}x${viewport.height}`;
      const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
      const page = await context.newPage();
      const errors = [], badResponses = [], videoRequests = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('response', r => { if (r.status() >= 400) badResponses.push([r.status(), r.url()]); });
      page.on('request', r => { if (r.url().includes('.mp4')) videoRequests.push(r.url()); });
      await page.goto(base + route);
      await page.waitForSelector('.day');
      assert.equal(await page.locator('#weekBadge').innerText(), 'Week B');
      assert.equal(await page.locator('#dateRange').innerText(), '2-8 November 2026');
      assert.equal(await page.locator('.day').count(), 7);
      assert.equal(await page.locator('#poster img:visible').count(), 0);
      const button = page.locator('#weeklyVideoPlay');
      await button.waitFor({ state: 'visible' });
      const initial = await page.locator('#weeklyVideo').evaluate(v => ({ paused: v.paused, loop: v.loop, autoplay: v.autoplay, preload: v.preload, time: v.currentTime }));
      assert.deepEqual(initial, { paused: true, loop: false, autoplay: false, preload: 'none', time: 0 });
      assert.equal(videoRequests.length, 0, 'No video download before intentional play');
      const geometry = await page.evaluate(() => {
        const p = document.getElementById('poster').getBoundingClientRect();
        const b = document.getElementById('weeklyVideoPlay').getBoundingClientRect();
        const s = document.getElementById('dayStrip').getBoundingClientRect();
        return { poster: { width: p.width, height: p.height }, fits: b.left >= p.left && b.right <= p.right && b.top >= p.top && b.bottom <= p.bottom, stripFits: s.bottom <= innerHeight + 1, noOverflow: document.body.scrollWidth <= innerWidth };
      });
      assert.ok(geometry.fits, JSON.stringify(geometry));
      assert.ok(geometry.stripFits && geometry.noOverflow, JSON.stringify(geometry));
      if (viewport.height < 500) {
        await page.locator('.ahead-summary').click();
        const expandedFits = await page.evaluate(() => {
          const p = document.getElementById('poster').getBoundingClientRect();
          const b = document.getElementById('weeklyVideoPlay').getBoundingClientRect();
          const s = document.getElementById('dayStrip').getBoundingClientRect();
          return b.top >= p.top && b.bottom <= p.bottom && s.bottom <= innerHeight + 1;
        });
        assert.ok(expandedFits, 'Video and day strip still fit with Looking Ahead expanded');
        await page.locator('.ahead-summary').click();
      }
      const dayText = await page.locator('#dayStrip').innerText();
      assert.ok(dayText.includes('STEM Week - Space'));
      assert.ok(dayText.includes('STEM Showcase 2pm'));
      assert.ok(dayText.includes('BBQ ordered or packed lunch'));
      assert.ok(dayText.includes('Quiz & Curry 7pm'));
      if (route.includes('reception')) {
        assert.ok(!dayText.includes('Hockey'));
        assert.ok(dayText.includes('Forest School'));
        assert.ok(dayText.includes('Homework due') && !dayText.includes('Science fair project'));
        // The strip runs Sat, Sun, Mon-Fri: Monday is the third card and Thursday the sixth.
        assert.equal(await page.locator('.day').nth(2).getByRole('button', { name: 'PE, more information', exact: true }).count(), 1);
        assert.equal(await page.locator('.day').nth(5).getByRole('button', { name: 'PE, more information', exact: true }).count(), 1);
        await page.waitForFunction(() => [...document.querySelectorAll('.day')].every(d => /\d+°/.test(d.textContent)));
      } else {
        assert.ok(dayText.includes('Science fair project by 9am') && !dayText.includes('Homework due'));
        assert.doesNotMatch(dayText, /swim/i);
        assert.doesNotMatch(await page.locator('meta[name="description"]').getAttribute('content'), /swim/i);
        assert.equal(await page.getByRole('button', { name: 'Hockey - PE Kit, more information', exact: true }).count(), 1);
        assert.equal(await page.getByRole('button', { name: 'Football - PE Kit, more information', exact: true }).count(), 1);
        await page.getByRole('button', { name: 'Hockey - PE Kit, more information', exact: true }).click();
        assert.match(await page.locator('.chip-pop-body').innerText(), /PE kit, gum shield, hockey stick, shin pads and boots/);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Football - PE Kit, more information', exact: true }).click();
        assert.match(await page.locator('.chip-pop-body').innerText(), /full PE kit, boots and shin pads/);
        await page.keyboard.press('Escape');
      }
      await page.screenshot({ path: `${output}/${name}-ready.png` });
      // Exercise both keyboard and real pointer user gestures without autoplay flags.
      if (viewport.width === 1440) { await button.focus(); await page.keyboard.press('Enter'); }
      else await button.click();
      await page.waitForFunction(() => {
        const v = document.getElementById('weeklyVideo');
        return !v.paused && v.currentTime > 0.3;
      }, null, { timeout: 30000 });
      const playing = await page.locator('#weeklyVideo').evaluate(v => ({ time: v.currentTime, muted: v.muted, volume: v.volume, controls: v.controls, width: v.videoWidth, height: v.videoHeight, audioDecoded: v.webkitAudioDecodedByteCount }));
      assert.ok(!playing.muted && playing.volume === 1 && playing.controls);
      assert.equal(playing.width, 1280);
      assert.equal(playing.height, 720);
      assert.ok(playing.audioDecoded > 0, JSON.stringify(playing));
      assert.ok(await button.isHidden());
      await page.locator('#weeklyVideo').evaluate(v => v.pause());
      await button.waitFor({ state: 'visible' });
      await button.click();
      await page.waitForFunction(() => !document.getElementById('weeklyVideo').paused);
      // Let the real browser generate the ended event, not a synthetic dispatch.
      await page.locator('#weeklyVideo').evaluate(v => { v.currentTime = v.duration - 0.25; });
      await page.waitForFunction(() => document.getElementById('weeklyVideo').ended, null, { timeout: 15000 });
      await button.waitFor({ state: 'visible' });
      assert.equal(await button.innerText(), 'Play again with sound');
      assert.ok(await page.locator('#weeklyVideo').evaluate(v => v.paused && !v.loop));
      await page.screenshot({ path: `${output}/${name}-ended.png` });
      await button.click();
      await page.waitForFunction(() => { const v = document.getElementById('weeklyVideo'); return !v.paused && v.currentTime > 0 && v.currentTime < 5; });
      assert.deepEqual(errors, []);
      assert.deepEqual(badResponses, []);
      results.push({ name, initial, playing, geometry, realEndedAndReplay: true, errors, badResponses });
      await context.close();
    }
  }
  // A failed media request must leave a usable retry button and explanatory status.
  const page = await browser.newPage();
  await page.route('**/*.mp4', r => r.abort());
  await page.goto(base + '/?week=2026-11-02');
  await page.locator('#weeklyVideoPlay').click();
  await page.waitForFunction(() => document.getElementById('weeklyVideoStatus').textContent.length > 0);
  assert.ok(await page.locator('#weeklyVideoPlay').isVisible());
  await page.unroute('**/*.mp4');
  await page.locator('#weeklyVideoPlay').click();
  await page.waitForFunction(() => {
    const v = document.getElementById('weeklyVideo');
    return !v.paused && v.currentTime > 0.3;
  }, null, { timeout: 30000 });
  assert.equal(await page.locator('#weeklyVideoStatus').innerText(), '');
  results.push({ failedMediaRetryAndRecovery: true });
  await fs.writeFile(`${output}/results.json`, JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} finally {
  await browser.close();
}
