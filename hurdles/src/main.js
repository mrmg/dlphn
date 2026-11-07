import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene.js';
import { TitleScene } from './scenes/TitleScene.js';
import { RaceScene } from './scenes/RaceScene.js';
import { ResultScene } from './scenes/ResultScene.js';
import { initDomControls } from './input.js';
import { needsTightFrame } from './frame.js';

initDomControls();

function createGame() {
  window.__HURDLES_GAME__ = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game-container',
    width: 1280,
    height: 720,
    backgroundColor: '#7ec8f2',
    pixelArt: true,
    roundPixels: true,
    scale: {
      mode: needsTightFrame(window.innerWidth, window.innerHeight)
        ? Phaser.Scale.ENVELOP
        : Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH
    },
    scene: [BootScene, TitleScene, RaceScene, ResultScene]
  });
}

// Wait for the pixel font so Phaser text renders correctly on first paint.
if (document.fonts && document.fonts.load) {
  document.fonts.load('16px "Press Start 2P"').then(createGame).catch(createGame);
} else {
  createGame();
}
