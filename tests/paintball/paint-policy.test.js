import test from 'node:test';
import assert from 'node:assert/strict';
import { TARGET_X, overlapsHeadArea, PAINT_FADE_DELAY, PAINT_FADE_DURATION } from '../../paintball/src/paint-policy.js';

test('paint on every popping head lane clears', () => {
  for (const x of TARGET_X) {
    assert.ok(overlapsHeadArea(x, 373, 35));
    assert.ok(overlapsHeadArea(x, 412, 35));
  }
});
test('overlapping paint clears even when centre is outside the head area', () => {
  assert.ok(overlapsHeadArea(125, 445, 35));
  assert.ok(overlapsHeadArea(60, 340, 35));
  assert.ok(overlapsHeadArea(125, 265, 35));
});
test('paint on ground and distant scenery stays', () => {
  assert.equal(overlapsHeadArea(480, 550, 65), false);
  assert.equal(overlapsHeadArea(480, 170, 65), false);
  assert.equal(overlapsHeadArea(330, 350, 35), false);
});
test('paint clears slowly rather than blinking out', () => {
  assert.ok(PAINT_FADE_DELAY >= 500);
  assert.ok(PAINT_FADE_DURATION >= 4000);
});
