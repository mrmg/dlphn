// Progress screenshots of the advent page.
//   node advent/tools/shot.mjs <out.png> [--mobile] [--eval "js run in page before the shot"] [--wait ms] [--url path]
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const out = args[0];
const opt = (name, def) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : def;
};
const mobile = args.includes('--mobile');
const url = 'https://100.64.0.2:3055' + opt('url', '/advent?k=ERERERERERERERERERERERERERERERERERERERERERE');
const browser = await chromium.launch({
  args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist']
});
const ctx = await browser.newContext(mobile
  ? { ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
  : { ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForFunction(() => document.body.classList.contains('ready') || document.body.classList.contains('failed'), null, { timeout: 60000 }).catch(() => errors.push('never became ready'));
await page.waitForTimeout(600);
const js = opt('eval', null);
if (js) {
  const r = await page.evaluate(`(async () => { ${js} })()`).catch((e) => errors.push('eval: ' + e.message));
  if (r !== undefined) console.log('eval ->', JSON.stringify(r));
}
await page.waitForTimeout(Number(opt('wait', 900)));
await page.screenshot({ path: out });
if (errors.length) console.log(errors.slice(0, 12).join('\n'));
await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 4000))]);
process.exit(0);
