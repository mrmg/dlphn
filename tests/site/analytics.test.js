import test from 'node:test';
import assert from 'node:assert/strict';

// The module counts a page view on import in a browser; under Node there is no window, so nothing runs.
const { cleanUrl, cleanReferrer, cleanParams } = await import('../../src/analytics.js');

const KEY = 'ERERERERERERERERERERERERERERERERERERERERERE';

test('cleanUrl never reports the fragment (the advent link key lives there)', () => {
  assert.equal(cleanUrl(`https://dlphn.app/advent#k=${KEY}`), 'https://dlphn.app/advent');
  assert.equal(cleanUrl(`https://dlphn.app/advent/?x=1#k=${KEY}`), 'https://dlphn.app/advent/?x=1');
});

test('cleanUrl drops query keys that could carry a key, token or name, and keeps harmless ones', () => {
  assert.equal(cleanUrl(`https://dlphn.app/advent?k=${KEY}`), 'https://dlphn.app/advent');
  assert.equal(cleanUrl('https://dlphn.app/?token=abc&name=Sam&reception'), 'https://dlphn.app/?reception=');
  assert.equal(cleanUrl('https://dlphn.app/?week=2026-11-30'), 'https://dlphn.app/?week=2026-11-30');
});

test('cleanUrl hides id-like path segments and query values, not slugs', () => {
  assert.equal(
    cleanUrl('https://dlphn.app/kids-vs-parents/result/christmas-quiz/Ab3dEf5hIj7lMn9pQr1t'),
    'https://dlphn.app/kids-vs-parents/result/christmas-quiz/:id'
  );
  assert.equal(cleanUrl('https://dlphn.app/horrid/gallery?view=k2J8sLmQ0pXv9RtY3wZa'), 'https://dlphn.app/horrid/gallery?view=%3Aid');
  assert.equal(cleanUrl('https://dlphn.app/half-term-fighter/'), 'https://dlphn.app/half-term-fighter/');
});

test('cleanUrl returns empty for nonsense', () => {
  assert.equal(cleanUrl('::nope'), '');
});

test('cleanReferrer: other sites become their origin, this site is cleaned like a page', () => {
  assert.equal(cleanReferrer('https://web.whatsapp.com/some/chat?id=1', 'https://dlphn.app/advent'), 'https://web.whatsapp.com/');
  assert.equal(cleanReferrer(`https://dlphn.app/advent#k=${KEY}`, 'https://dlphn.app/'), 'https://dlphn.app/advent');
  assert.equal(cleanReferrer('', 'https://dlphn.app/'), '');
});

test('cleanParams keeps numbers, booleans and short plain strings only', () => {
  assert.deepEqual(
    cleanParams({ day: 6, correct: true, app: 'carol-quiz', BadKey: 1, note: 'x'.repeat(61), url: '/advent#k=1', key: `k=${KEY}`, nan: NaN, obj: {} }),
    { day: 6, correct: true, app: 'carol-quiz' }
  );
  assert.deepEqual(cleanParams(null), {});
});
