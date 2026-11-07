// Regenerates src/theme-quiz/theme-titles.js from the televisiontunes.co.uk A-Z index.
// Run manually when the catalogue needs refreshing: node scripts/build-theme-titles.mjs
// The site build consumes only the committed snapshot; this script never runs at build time.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const letters = ['0-9', ...'abcdefghijklmnopqrstuvwxyz'];
const titles = new Set();

for (const letter of letters) {
  const url = `https://www.televisiontunes.co.uk/tv-theme-tunes-${letter}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed ${url}: ${res.status}`);
  const html = await res.text();
  const re = /<a href="https:\/\/www\.televisiontunes\.co\.uk\/([a-z0-9-]+)"[^>]*>([^<]+)/gi;
  let m;
  while ((m = re.exec(html))) {
    if (m[1].startsWith('tv-theme-tunes')) continue;
    const title = m[2].trim();
    if (title && title.length > 1) titles.add(title);
  }
  console.log(`${letter}: ${titles.size} cumulative`);
}

const out = [...titles].sort((a, b) => a.localeCompare(b, 'en'));
writeFileSync(join(root, 'src/theme-quiz/theme-titles.js'), 'export const THEME_TITLES = ' + JSON.stringify(out) + ';\n');
console.log(`Wrote ${out.length} titles`);
