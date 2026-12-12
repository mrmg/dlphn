import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright';

const base = process.env.QA_BASE || 'http://127.0.0.1:3029';
const output = process.env.QA_OUTPUT;
const engine = { firefox, webkit }[process.argv[2]] || chromium;
const sizes = engine === chromium
  ? [[280, 320], [320, 568], [390, 844], [600, 800], [844, 390], [1080, 590], [1280, 720], [1440, 900], [1920, 1080], [2560, 1440]]
  : [[390, 844], [844, 390], [1080, 590], [1920, 1080]];
if (output) await mkdir(output, { recursive: true });

async function checkGeometry(page, label) {
  const geometry = await page.evaluate(() => {
    const poster = document.getElementById('poster').getBoundingClientRect();
    const image = document.getElementById('zoomImg').getBoundingClientRect();
    const cards = [...document.querySelectorAll('.day')];
    return {
      pageFits: document.documentElement.scrollWidth <= innerWidth,
      wholeImage: image.left >= poster.left - 1 && image.right <= poster.right + 1
        && image.top >= poster.top - 1 && image.bottom <= poster.bottom + 1,
      imageHeight: image.height,
      cardWidths: cards.map(card => card.clientWidth),
      cardContentFits: cards.every(card => card.scrollWidth <= card.clientWidth + 1)
    };
  });
  assert.ok(geometry.pageFits && geometry.wholeImage && geometry.cardContentFits, `${label} ${JSON.stringify(geometry)}`);
  assert.ok(geometry.imageHeight >= 150, `${label} poster is visible at a useful height`);
  assert.ok(geometry.cardWidths.every(width => width >= 145), `${label} day cards have space for labels`);
  return geometry.imageHeight;
}

const browser = await engine.launch();
try {
  for (const [width, height] of sizes) {
    const label = `${engine.name()} ${width}×${height}`;
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce', hasTouch: width < 900 });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    if (base.startsWith('https:')) {
      const origin = new URL(base).origin;
      await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    }
    await page.addInitScript(() => localStorage.setItem('dlphn-analytics-notice', '1'));
    await page.clock.setFixedTime(new Date('2026-12-08T12:00:00Z'));
    await page.goto(`${base}/?week=2026-12-07`, { waitUntil: 'commit' });
    await page.locator('#zoomImg.is-loaded').waitFor();
    const imgHeight = await checkGeometry(page, label);
    if (output && width === 1080) await page.screenshot({ path: `${output}/${engine.name()}-desktop.png` });
    if (output && width === 390) await page.screenshot({ path: `${output}/${engine.name()}-phone.png` });

    const ahead = page.locator('#lookingAhead details');
    const aheadSummary = ahead.locator('summary');
    await aheadSummary.focus();
    await page.keyboard.press('Enter');
    assert.ok(await ahead.evaluate(panel => panel.open), label);
    assert.equal(await checkGeometry(page, label), imgHeight, `${label} Looking ahead leaves the poster alone`);
    await ahead.locator('.ahead-body').focus();
    await page.keyboard.press('Escape');
    assert.equal(await ahead.evaluate(panel => panel.open), false, label);
    assert.ok(await aheadSummary.evaluate(node => node === document.activeElement), label);

    const timetable = page.locator('.week-schedule');
    const scheduleSummary = timetable.locator('summary');
    await scheduleSummary.click();
    assert.equal(await page.locator('.day').first().isVisible(), false, label);
    await scheduleSummary.click();
    assert.equal(await page.locator('.day:visible').count(), 7, label);
    await page.locator('.day').last().scrollIntoViewIfNeeded();
    const fair = page.getByRole('button', { name: 'Christmas Fair, more information', exact: true });
    await fair.click();
    const closeDetails = page.getByRole('button', { name: 'Close activity details' });
    assert.ok(await closeDetails.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth;
    }), `${label} activity close button fits`);
    await closeDetails.click();
    assert.equal(await fair.getAttribute('aria-expanded'), 'false', label);
    assert.ok(await fair.evaluate(node => node === document.activeElement), label);

    const banner = page.locator('#adventPromo');
    assert.ok(await banner.isVisible(), label);
    await page.getByRole('button', { name: 'Dismiss Advent Calendar banner' }).click();
    assert.equal(await banner.isVisible(), false, label);
    await page.reload({ waitUntil: 'commit' });
    await page.locator('#zoomImg.is-loaded').waitFor();
    assert.equal(await banner.isVisible(), false, `${label} dismissal survives reload`);
    await page.getByRole('button', { name: 'Open menu' }).click();
    const menu = page.locator('#siteMenu');
    assert.equal(await menu.getByRole('link', { name: 'Advent Calendar' }).getAttribute('href'), '/advent/');
    const closeMenu = menu.getByRole('button', { name: 'Close menu' });
    assert.ok(await closeMenu.isVisible(), label);
    await closeMenu.click();
    await page.getByRole('button', { name: 'Open menu' }).click();
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('button', { name: 'Open menu' }).getAttribute('aria-expanded'), 'false', label);

    await page.locator('#yearSeg a[data-view="reception"]').click();
    assert.equal(await banner.isVisible(), false, label);
    assert.equal(await page.locator('body').getAttribute('data-year'), 'reception', label);
    assert.equal(await page.locator('#zoomImg').getAttribute('src'), '/thisweek/image_2026-12-07.webp', label);
    await page.locator('#zoomImg.is-loaded').waitFor();
    await checkGeometry(page, `${label} Reception`);
    assert.deepEqual(errors, [], label);
    console.log(`PASS ${label} · poster, both timetables, disclosures, activity details, menu and Advent dismissal`);
    await page.close();
  }
} finally {
  await browser.close();
}
