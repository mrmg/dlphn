import Phaser from 'phaser';
import confetti from 'canvas-confetti';
import { sfx } from '../sfx.js';
import { getBest, saveBest } from '../records.js';
import { fmtTime, rivalTimeText } from '../result-format.js';
import { applyFacing } from '../facing.js';
import { syncFrame } from '../frame.js';
import { resultLayout } from '../screen-layout.js';

const FONT = '"Press Start 2P", monospace';
const MODES = { fit: Phaser.Scale.FIT, envelop: Phaser.Scale.ENVELOP };

export class ResultScene extends Phaser.Scene {
  constructor() {
    super('Result');
  }

  create(data) {
    const playerTime = data?.playerTime ?? 0;
    const rivalTime = data?.rivalTime; // null when Dash did not finish
    const won = rivalTime == null || playerTime < rivalTime;
    const isBest = saveBest(playerTime);

    this.add.image(640, 360, 'stadium').setScale(2);
    this.add.rectangle(640, 360, 1280, 720, 0x0b0e1a, 0.6);

    const kidSprite = won ? 'kid-win' : 'kid-stumble';
    const dolphinSprite = won ? 'dolphin-stumble' : 'dolphin-win';
    this.kid = this.add.image(300, 560, kidSprite).setOrigin(0.5, 1);
    this.dolphin = this.add.image(980, 560, dolphinSprite).setOrigin(0.5, 1);
    applyFacing(this.kid, kidSprite);
    applyFacing(this.dolphin, dolphinSprite);

    this.headline = this.add.text(640, 120, won ? 'YOU WIN!' : 'DASH WINS!', {
      fontFamily: FONT,
      color: won ? '#ffd83d' : '#ff8a80',
      stroke: '#11132a',
      strokeThickness: 12
    }).setOrigin(0.5);

    this.panel = this.add.rectangle(640, 268, 560, 150, 0x11132a, 0.92).setStrokeStyle(4, 0xe8ecff);
    this.youText = this.add.text(420, 224, `YOU   ${fmtTime(playerTime)}`, {
      fontFamily: FONT, color: '#8ef58e'
    }).setOrigin(0, 0.5);
    this.dashText = this.add.text(420, 278, `DASH  ${rivalTimeText(rivalTime)}`, {
      fontFamily: FONT, color: '#ff8a80'
    }).setOrigin(0, 0.5);
    this.bestText = this.add.text(420, 332, `BEST  ${fmtTime(getBest())}`, {
      fontFamily: FONT, color: '#e8ecff'
    }).setOrigin(0, 0.5);

    this.newBest = null;
    if (isBest) {
      this.newBest = this.add.text(640, 388, 'NEW BEST TIME!', {
        fontFamily: FONT,
        color: '#ffd83d',
        stroke: '#11132a',
        strokeThickness: 8
      }).setOrigin(0.5);
      this.tweens.add({ targets: this.newBest, alpha: 0.3, duration: 420, yoyo: true, repeat: -1 });
    }

    if (won) {
      confetti({
        particleCount: 120,
        spread: 80,
        origin: { y: 0.35 },
        colors: ['#ffd83d', '#8ef58e', '#64b5f6', '#ef5350', '#ffffff']
      });
    }

    this.again = this.makeButton(430, 520, 320, 76, 'RACE AGAIN', 0xd32f2f, () => this.scene.start('Race'));
    this.titleBtn = this.makeButton(850, 520, 320, 76, 'TITLE', 0x11132a, () => this.scene.start('Title'));

    this.applyLayout();
    this.onResize = () => this.applyLayout();
    this.scale.on('resize', this.onResize);
    this.events.once('shutdown', () => this.scale.off('resize', this.onResize));

    this.input.keyboard.on('keydown-ENTER', () => this.scene.start('Race'));
    this.input.keyboard.on('keydown-R', () => this.scene.start('Race'));
    this.input.keyboard.on('keydown-ESC', () => this.scene.start('Title'));
    sfx.finish();
  }

  applyLayout() {
    const { view } = syncFrame(this.scale, MODES);
    const L = resultLayout(view, window.innerHeight);
    this.headline.setPosition(L.headline.x, L.headline.y).setFontSize(L.headline.fontSize).setStroke('#11132a', L.headline.stroke);
    this.panel.setPosition(L.panel.x, L.panel.y).setSize(L.panel.w, L.panel.h);
    this.youText.setPosition(L.you.x, L.you.y).setFontSize(L.you.fontSize);
    this.dashText.setPosition(L.dash.x, L.dash.y).setFontSize(L.dash.fontSize);
    this.bestText.setPosition(L.best.x, L.best.y).setFontSize(L.best.fontSize);
    if (this.newBest) {
      this.newBest.setPosition(L.newBest.x, L.newBest.y).setFontSize(L.newBest.fontSize).setStroke('#11132a', L.newBest.stroke);
    }
    this.kid.setPosition(L.kid.x, L.kid.y).setScale(L.kid.scale);
    this.dolphin.setPosition(L.dolphin.x, L.dolphin.y).setScale(L.dolphin.scale);
    this.placeButton(this.again, L.again);
    this.placeButton(this.titleBtn, L.title);
  }

  makeButton(x, y, w, h, label, color, onClick) {
    const rect = this.add.rectangle(x, y, w, h, color).setStrokeStyle(5, 0xffffff);
    const text = this.add.text(x, y, label, {
      fontFamily: FONT, fontSize: '20px', color: '#ffffff'
    }).setOrigin(0.5);
    rect.setInteractive({ useHandCursor: true });
    rect.on('pointerover', () => text.setScale(1.06));
    rect.on('pointerout', () => text.setScale(1));
    rect.on('pointerdown', onClick);
    return { rect, text };
  }

  placeButton(button, layout) {
    button.rect.setPosition(layout.x, layout.y).setSize(layout.w, layout.h);
    button.text.setPosition(layout.x, layout.y).setFontSize(layout.fontSize);
  }
}
