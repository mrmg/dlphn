import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_W,
  needsTightFrame,
  visibleCanvasRect,
  followScreenX,
  letterboxHeight
} from '../../hurdles/src/frame.js';

describe('mobile race frame', () => {
  it('keeps a desktop window on the full 16:9 frame', () => {
    assert.equal(needsTightFrame(1440, 900), false);
    assert.deepEqual(visibleCanvasRect(1440, 900), { x: 0, y: 0, w: 1280, h: 720 });
  });

  it('crops a portrait phone to the screen height and a narrow width', () => {
    assert.equal(needsTightFrame(390, 844), true);
    const fitted = letterboxHeight(390, 844);
    assert.ok(fitted < 250, 'the old fit is a short strip');
    const view = visibleCanvasRect(390, 844);
    assert.ok(Math.abs(view.h - 720) < 1, 'the full game height stays on screen');
    assert.ok(view.w < 400, 'width is cropped');
    assert.ok(view.x > 400, 'the crop is the centre of the canvas');
    const ahead = view.x + view.w - followScreenX(view);
    assert.ok(ahead > view.w * 0.5, 'most of the remaining width is track ahead');
  });

  it('does not tighten a landscape phone that already fills its height', () => {
    assert.equal(needsTightFrame(844, 390), false);
    assert.equal(visibleCanvasRect(844, 390).w, GAME_W);
  });
});
