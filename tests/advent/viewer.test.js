import test from 'node:test';
import assert from 'node:assert/strict';

import { musicStepsAside } from '../../advent/src/viewer.js';

test('the music steps aside for a video that has sound, or might have', () => {
  assert.equal(musicStepsAside({ type: 'video', silent: false }), true);
  assert.equal(musicStepsAside({ type: 'video' }), true);
});

test('the music carries on under a video with no sound track', () => {
  assert.equal(musicStepsAside({ type: 'video', silent: true }), false);
});

test('the music carries on for pictures', () => {
  assert.equal(musicStepsAside({ type: 'image' }), false);
});
