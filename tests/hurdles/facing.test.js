import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SOURCE_FACING, RENDER_FACING, needsFlip } from '../../hurdles/src/facing.js';

const RUNNER_TEXTURES = [
  'kid-run-a', 'kid-run-b', 'kid-run-c', 'kid-jump', 'kid-stumble', 'kid-win',
  'dolphin-run-a', 'dolphin-run-b', 'dolphin-run-c', 'dolphin-jump', 'dolphin-stumble', 'dolphin-win'
];

function flip(side) {
  return side === 'left' ? 'right' : 'left';
}

describe('sprite facing manifest', () => {
  it('covers exactly the twelve runner sprites', () => {
    assert.deepEqual(Object.keys(SOURCE_FACING).sort(), [...RUNNER_TEXTURES].sort());
  });

  it('does not mirror frames that were already drawn facing right', () => {
    const flipped = RUNNER_TEXTURES.filter((key) => needsFlip(key));
    assert.deepEqual(flipped, []);
  });

  it('renders every side-on runner facing the same direction as the race', () => {
    assert.equal(RENDER_FACING, 'right');
    for (const key of RUNNER_TEXTURES) {
      const source = SOURCE_FACING[key];
      if (source === 'front') {
        assert.equal(needsFlip(key), false, key);
        continue;
      }
      const rendered = needsFlip(key) ? flip(source) : source;
      assert.equal(rendered, RENDER_FACING, key);
    }
  });

  it('leaves non-runner textures (hurdles, stadium) unflipped', () => {
    assert.equal(needsFlip('hurdle'), false);
    assert.equal(needsFlip('stadium'), false);
    assert.equal(needsFlip('unknown'), false);
  });
});
