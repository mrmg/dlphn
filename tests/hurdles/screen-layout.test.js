import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { visibleCanvasRect } from '../../hurdles/src/frame.js';
import { titleLayout, resultLayout } from '../../hurdles/src/screen-layout.js';

const MESSAGE =
  'Last week an Olympian and a Paralympian visited Dolphin School. ' +
  'Now it’s your turn! Test your own Olympic dreams by mashing the ' +
  'buttons as fast as you can in our hurdles race. Ready... set... GO!';

function box(item) {
  const ox = item.originX ?? 0.5;
  const oy = item.originY ?? 0.5;
  const w = item.w ?? 0;
  const h = item.h ?? 0;
  return {
    left: item.x - w * ox,
    right: item.x + w * (1 - ox),
    top: item.y - h * oy,
    bottom: item.y + h * (1 - oy)
  };
}

function assertInside(view, item, name) {
  if (item.visible === false) return;
  const b = box(item);
  assert.ok(b.left >= view.x - 1, `${name} left ${b.left} is outside ${view.x}`);
  assert.ok(b.right <= view.x + view.w + 1, `${name} right ${b.right} is outside ${view.x + view.w}`);
  assert.ok(b.top >= view.y - 1, `${name} top ${b.top} is outside`);
  assert.ok(b.bottom <= view.y + view.h + 1, `${name} bottom ${b.bottom} is outside`);
}

describe('title screen layout', () => {
  it('keeps the desktop composition', () => {
    const view = visibleCanvasRect(1440, 900);
    const layout = titleLayout(view, 900, MESSAGE);
    assert.equal(layout.compact, false);
    assert.equal(layout.title.fontSize, 72);
    assert.equal(layout.kid.x, 280);
    assert.equal(layout.dolphin.x, 1000);
    assert.equal(layout.panel.w, 880);
    assert.equal(layout.play.y, 520);
    assert.equal(layout.hint.visible, true);
  });

  it('stacks a portrait phone inside the tall crop, above the buttons', () => {
    const view = visibleCanvasRect(390, 844);
    const layout = titleLayout(view, 844, MESSAGE);
    assert.equal(layout.compact, true);
    assert.equal(layout.hint.visible, false);
    for (const key of ['title', 'subtitle', 'kid', 'dolphin', 'panel', 'message', 'best', 'play']) {
      assertInside(view, layout[key], key);
      assert.ok(box(layout[key]).bottom <= layout.limit + 1, `${key} sits under the arcade buttons`);
    }
    assert.ok(layout.title.y < layout.kid.y);
    assert.ok(layout.kid.y < layout.panel.y);
    assert.ok(layout.panel.y < layout.play.y);
    const kid = box(layout.kid);
    const dolphin = box(layout.dolphin);
    assert.ok(kid.right < dolphin.left, 'the athletes do not overlap');
    assert.ok(layout.message.h <= layout.panel.h, 'the visit note fits in its panel');
  });
});

describe('result screen layout', () => {
  it('keeps the desktop composition', () => {
    const view = visibleCanvasRect(1440, 900);
    const layout = resultLayout(view, 900);
    assert.equal(layout.compact, false);
    assert.equal(layout.headline.fontSize, 56);
    assert.equal(layout.again.x, 430);
    assert.equal(layout.title.x, 850);
    assert.equal(layout.kid.x, 300);
    assert.equal(layout.dolphin.x, 980);
  });

  it('stacks a portrait phone inside the tall crop, above the buttons', () => {
    const view = visibleCanvasRect(390, 844);
    const layout = resultLayout(view, 844);
    assert.equal(layout.compact, true);
    assert.equal(layout.again.x, layout.title.x, 'the buttons share a column');
    assert.ok(layout.again.y < layout.title.y);
    for (const key of ['headline', 'panel', 'you', 'dash', 'best', 'newBest', 'kid', 'dolphin', 'again', 'title']) {
      assertInside(view, layout[key], key);
      assert.ok(box(layout[key]).bottom <= layout.limit + 1, `${key} sits under the arcade buttons`);
    }
    const kid = box(layout.kid);
    const dolphin = box(layout.dolphin);
    assert.ok(kid.right < dolphin.left, 'the athletes do not overlap');
    assert.ok(box(layout.newBest).bottom <= kid.top + 1, 'the athletes sit below the times');
  });
});
