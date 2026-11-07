import Phaser from 'phaser';
import { sfx, unlockAudio } from '../sfx.js';
import { onPress } from '../input.js';
import { getBest } from '../records.js';
import { applyFacing } from '../facing.js';
import { syncFrame } from '../frame.js';
import { titleLayout } from '../screen-layout.js';

const MESSAGE =
  'Last week an Olympian and a Paralympian visited Dolphin School. ' +
  'Now it’s your turn! Test your own Olympic dreams by mashing the ' +
  'buttons as fast as you can in our hurdles race. Ready... set... GO!';

const FONT = '"Press Start 2P", monospace';
const MODES = { fit: Phaser.Scale.FIT, envelop: Phaser.Scale.ENVELOP };

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    this._started = false;
    this.add.image(640, 360, 'stadium').setScale(2);
    this.dim = this.add.rectangle(640, 360, 1280, 720, 0x0b0e1a, 0.55);

    this.title = this.add.text(640, 118, 'HURDLES', {
      fontFamily: FONT,
      color: '#ffd83d',
      stroke: '#1a1a2e',
      strokeThickness: 12
    }).setOrigin(0.5);
    this.subtitle = this.add.text(640, 178, 'DOLPHIN SCHOOL GAMES', {
      fontFamily: FONT,
      color: '#e8ecff'
    }).setOrigin(0.5);

    this.kid = this.add.image(280, 210, 'kid-win').setOrigin(0.5, 1);
    this.dolphin = this.add.image(1000, 210, 'dolphin-run-a').setOrigin(0.5, 1);
    applyFacing(this.kid, 'kid-win');
    applyFacing(this.dolphin, 'dolphin-run-a');

    this.panel = this.add.rectangle(640, 322, 880, 150, 0x11132a, 0.92)
      .setStrokeStyle(4, 0xe8ecff);
    this.message = this.add.text(640, 322, MESSAGE, {
      fontFamily: FONT,
      color: '#e8ecff',
      align: 'center',
      lineSpacing: 6
    }).setOrigin(0.5);

    this.best = this.add.text(640, 428, '', {
      fontFamily: FONT,
      color: '#8ef58e'
    }).setOrigin(0.5);

    this.play = this.add.rectangle(640, 520, 300, 84, 0xd32f2f).setStrokeStyle(6, 0xffffff);
    this.playText = this.add.text(640, 520, 'PLAY', {
      fontFamily: FONT,
      color: '#ffffff'
    }).setOrigin(0.5);
    this.play.setInteractive({ useHandCursor: true });
    this.play.on('pointerover', () => this.play.setFillStyle(0xef5350));
    this.play.on('pointerout', () => this.play.setFillStyle(0xd32f2f));
    this.play.on('pointerdown', () => this.startRace());
    this.tweens.add({
      targets: [this.play, this.playText],
      alpha: 0.55,
      duration: 520,
      yoyo: true,
      repeat: -1
    });

    this.hint = this.add.text(640, 640, 'DESKTOP: Z X C     PHONE: MASH THE BUTTONS', {
      fontFamily: FONT,
      color: '#9aa3c7'
    }).setOrigin(0.5);

    this.applyLayout();
    this.onResize = () => this.applyLayout();
    this.scale.on('resize', this.onResize);

    this.unsub = onPress(() => this.startRace());
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize);
      this.unsub && this.unsub();
    });
  }

  applyLayout() {
    const { view } = syncFrame(this.scale, MODES);
    const L = titleLayout(view, window.innerHeight, MESSAGE);
    const best = getBest();
    this.best.setText(best != null ? `BEST TIME  ${fmt(best)}` : 'BEST TIME  --.--');

    this.title.setPosition(L.title.x, L.title.y).setFontSize(L.title.fontSize).setStroke('#1a1a2e', L.title.stroke);
    this.subtitle.setPosition(L.subtitle.x, L.subtitle.y).setFontSize(L.subtitle.fontSize);
    this.kid.setPosition(L.kid.x, L.kid.y).setScale(L.kid.scale);
    this.dolphin.setPosition(L.dolphin.x, L.dolphin.y).setScale(L.dolphin.scale);
    this.panel.setPosition(L.panel.x, L.panel.y).setSize(L.panel.w, L.panel.h);
    this.message
      .setPosition(L.message.x, L.message.y)
      .setFontSize(L.message.fontSize)
      .setWordWrapWidth(L.message.wrap);
    this.best.setPosition(L.best.x, L.best.y).setFontSize(L.best.fontSize);
    this.play.setPosition(L.play.x, L.play.y).setSize(L.play.w, L.play.h);
    this.playText.setPosition(L.play.x, L.play.y).setFontSize(L.play.fontSize);
    this.hint.setPosition(L.hint.x, L.hint.y).setFontSize(L.hint.fontSize).setVisible(L.hint.visible);
  }

  startRace() {
    if (this._started) return;
    this._started = true;
    unlockAudio();
    sfx.goBeep();
    this.scene.start('Race');
  }
}

function fmt(seconds) {
  return seconds.toFixed(2).padStart(5, '0');
}
