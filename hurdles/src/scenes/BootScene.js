import Phaser from 'phaser';
import { syncFrame } from '../frame.js';

export const ASSET_VER = 1;
const SPRITE_PATH = '/hurdles/assets/sprites';

const POSES = ['run-a', 'run-b', 'run-c', 'jump', 'stumble', 'win'];

export function loadPoses(load, name) {
  for (const pose of POSES) {
    load.image(`${name}-${pose}`, `${SPRITE_PATH}/${name}-${pose}.png?v=${ASSET_VER}`);
  }
}

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    this.load.setPath(SPRITE_PATH);
    const q = `?v=${ASSET_VER}`;
    for (const pose of POSES) {
      this.load.image(`kid-${pose}`, `kid-${pose}.png${q}`);
      this.load.image(`dolphin-${pose}`, `dolphin-${pose}.png${q}`);
    }
    this.load.image('hurdle', `hurdle.png${q}`);
    this.load.image('stadium', `stadium.png${q}`);
  }

  create() {
    syncFrame(this.scale, { fit: Phaser.Scale.FIT, envelop: Phaser.Scale.ENVELOP });
    this.scene.start('Title');
  }
}
