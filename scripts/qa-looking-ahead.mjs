import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
const out = process.env.QA_OUTPUT;
assert.ok(out, 'QA_OUTPUT must name a scratch directory');
await mkdir(out, { recursive: true });
const base = process.env.QA_BASE || 'http://127.0.0.1:3029';
const browser = await chromium.launch();
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
    const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('dlphn-analytics-notice', '1'));
    // The site is prepared for Monday while the real viewing date is still Sunday.
    await page.clock.install({ time: new Date('2026-11-01T18:00:00Z') });
    for (const view of ['year4', 'reception']) {
      await page.goto(`${base}/?week=2026-11-02${view === 'reception' ? '&reception' : ''}`);
      const panel = page.locator('.ahead-panel');
      await panel.waitFor();
      assert.equal(await panel.evaluate(n => n.open), false);
      assert.match(await page.locator('.ahead-next').textContent(), /Mon 2 Nov.*Back to school/);
      assert.equal(await page.locator('[data-event="half-term"], [data-event="camp"], [data-reminder="stem-project"]').count(), 0);
      await page.locator('.ahead-panel .ahead-summary').focus();
      await page.keyboard.press('Enter');
      assert.equal(await panel.evaluate(n => n.open), true);
      const contents = await page.locator('.ahead-body').textContent();
      assert.ok(contents.includes('STEM showcase and BBQ'));
      assert.ok(contents.includes('Curry and quiz night'));
      assert.ok(contents.includes('School calendar') && contents.includes('Whole-school STEM letter'));
      assert.ok(contents.includes('14:00-15:35') && contents.includes('No alternative hot lunch'));
      assert.equal(contents.includes('Reception home activities due'), view === 'reception');
      assert.equal(contents.includes('Science Fair projects due by 9am'), view === 'year4');
      assert.equal(await page.locator('[data-reminder="showcase-booking"] .ahead-links a, [data-reminder="science-confirmation"] .ahead-links a').count(), view === 'year4' ? 3 : 2);
      assert.equal(await page.getByRole('link', { name: 'BBQ order form', exact: true }).getAttribute('href'), 'https://forms.cloud.microsoft/e/S6cET6i71A');
      assert.equal(await page.getByRole('link', { name: 'Project confirmation form', exact: true }).count(), view === 'year4' ? 1 : 0);
      assert.equal(contents.includes('Norden Farm'), view === 'reception');
      assert.equal(contents.includes('Year 4 football fixtures'), view === 'year4');
      assert.equal(contents.includes('boots and shin pads'), view === 'year4');
      if (view === 'year4') assert.doesNotMatch(await page.locator('[data-event="football-nov-6"]').textContent(), /gum shield|hockey stick/);
      assert.ok(!contents.includes('Homework due'));
      const geometry = await page.evaluate(() => {
        const strip = document.querySelector('#dayStrip').getBoundingClientRect();
        const panel = document.querySelector('.ahead-panel').getBoundingClientRect();
        const body = document.querySelector('.ahead-body');
        body.scrollTop = body.scrollHeight;
        return { top: strip.top, panelBottom: panel.bottom, width: document.documentElement.scrollWidth, viewportWidth: innerWidth, scrolls: body.scrollHeight > body.clientHeight };
      });
      assert.ok(geometry.panelBottom <= geometry.top + 1, 'timetable follows the expanded panel in page flow');
      assert.ok(geometry.width <= geometry.viewportWidth, 'no horizontal page overflow');
      assert.ok(geometry.scrolls, 'expanded content independently scrolls');
      if (viewport.height > 500) {
        await page.locator('.ahead-body').evaluate(n => { n.scrollTop = 0; });
        await page.screenshot({ path: `${out}/${view}-${viewport.width}.png` });
      }
      await page.locator('.ahead-panel .ahead-summary').click();
      assert.equal(await panel.evaluate(n => n.open), false);
      console.log(`PASS ${view} ${viewport.width}x${viewport.height}: disclosure, scope, sources, scroll, week strip`);
    }
    async function switchTo(view) {
      const tab = page.locator(`#yearSeg a[data-view="${view}"]`);
      if (await tab.isVisible()) await tab.click();
      else {
        await page.locator('#menuBtn').click();
        await page.locator('#siteMenu').getByRole('link', { name: view === 'year4' ? 'Year 4' : 'Reception', exact: true }).click();
      }
    }
    await switchTo('year4');
    assert.equal(await page.locator('.ahead-panel').evaluate(n => n.open), false);
    await page.locator('.ahead-panel .ahead-summary').click();
    assert.equal(await page.locator('[data-event="norden"]').count(), 0);
    await switchTo('reception');
    assert.equal(await page.locator('.ahead-panel').evaluate(n => n.open), false);
    assert.equal(await page.locator('[data-event="norden"]').count(), 1);
    await page.goBack();
    assert.equal(await page.locator('[data-event="norden"]').count(), 0);
    console.log('PASS switch + back navigation updates year-group contents');
    await page.goto(`${base}/?week=2026-12-14`);
    await page.clock.setFixedTime(new Date('2026-12-16T12:00:00Z'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    assert.equal(await page.locator('.ahead-event').count(), 0, 'open page expires dates without reloading');
    await page.reload();
    await page.locator('.ahead-panel').waitFor();
    assert.equal(await page.locator('.ahead-event').count(), 0);
    assert.equal(await page.locator('[data-reminder]').count(), 0);
    assert.ok((await page.locator('.ahead-next').textContent()).includes('No upcoming dates'));
    assert.deepEqual(errors, []);
    console.log('PASS automatic expiry + empty state + no JS errors');
    await page.close();
  }
} finally { await browser.close(); }
