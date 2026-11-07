import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fmtTime, rivalTimeText } from '../../hurdles/src/result-format.js';

describe('fmtTime', () => {
  it('formats seconds to two decimals, padded to 5 chars', () => {
    assert.equal(fmtTime(12.345), '12.35');
    assert.equal(fmtTime(8.5), '08.50');
  });
});

describe('rivalTimeText', () => {
  it('shows the formatted time when Dash finished', () => {
    assert.equal(rivalTimeText(11.034), '11.03');
  });
  it('shows DNF — not a placeholder — when Dash had not finished', () => {
    assert.equal(rivalTimeText(null), 'DNF');
    assert.equal(rivalTimeText(undefined), 'DNF');
  });
  it('never renders a dashed placeholder', () => {
    for (const t of [null, undefined, 0, 3.14, 59.999]) {
      assert.equal(rivalTimeText(t).includes('--'), false);
    }
  });
});
