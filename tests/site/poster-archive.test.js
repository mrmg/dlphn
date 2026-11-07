import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePosterMonday, posterForMonday, YEAR4_POSTERS } from '../../src/poster-archive.js';

test('parsePosterMonday handles same-month and cross-month captions', () => {
  assert.equal(parsePosterMonday('2-8 November 2026'), '2026-11-02');
  assert.equal(parsePosterMonday('26 Oct-1 Nov 2026'), '2026-10-26');
  assert.equal(parsePosterMonday('31 Aug-6 Sep 2026'), '2026-08-31');
});

test('posterForMonday returns the archive row for that teaching week', () => {
  const p = posterForMonday(YEAR4_POSTERS, '2026-10-05');
  assert.ok(p);
  assert.match(p.src, /2026-10-05/);
});
