import Phaser from 'phaser';
import { RangeScene } from './scenes/RangeScene.js';
import { ResultScene } from './scenes/ResultScene.js';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game-container',
  width: 960,
  height: 640,
  backgroundColor: '#8ec9f0',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  scene: [RangeScene, ResultScene]
});

// Development-only inspection seam for browser regression tests.
if (import.meta.env.DEV) window.__splatGame = game;
