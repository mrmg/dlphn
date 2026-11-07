import Phaser from 'phaser';
import { accuracy, rank, writeBest } from '../scoring.js';

const W = 960;
const H = 640;

// End-of-round summary: score, accuracy, rank, best — replay or back to the hub.
export class ResultScene extends Phaser.Scene {
  constructor() { super('ResultScene'); }

  init(data) {
    this.stats = (data && data.stats) || { score: 0, hits: 0, shots: 0 };
  }

  create() {
    const { score, hits, shots } = this.stats;
    const acc = accuracy(hits, shots);
    const title = rank(score, acc);
    let best = score;
    try { best = writeBest(window.localStorage, score); } catch { /* no storage — show this round */ }

    this.add.image(W / 2, H / 2, 'arena').setDisplaySize(W, H);
    this.add.rectangle(W / 2, H / 2, W, H, 0x0d2530, 0.8);
    const card = this.add.graphics();
    card.fillStyle(0x071c16, 0.4).fillRoundedRect(156, 60, 660, 550, 30);
    card.fillStyle(0x174739, 0.97).fillRoundedRect(150, 50, 660, 550, 30);
    card.lineStyle(3, 0xe7c778, 0.9).strokeRoundedRect(150, 50, 660, 550, 30);
    card.lineStyle(1, 0xe7c778, 0.3).strokeRoundedRect(158, 58, 644, 534, 24);

    const big = { fontFamily: 'Trebuchet MS, sans-serif', fontStyle: 'bold', color: '#ffffff' };
    this.add.text(W / 2, 90, 'SPLAT RANGE', { ...big, fontSize: '40px', stroke: '#000', strokeThickness: 0 }).setOrigin(0.5);
    this.add.text(W / 2, 170, title, { ...big, fontSize: '52px', color: '#f0d25f' }).setOrigin(0.5);

    const rows = [
      ['SCORE', String(score)],
      ['HITS', `${hits} / ${shots}`],
      ['ACCURACY', `${acc}%`],
      ['BEST', String(best)]
    ];
    rows.forEach(([k, v], i) => {
      const y = 260 + i * 52;
      this.add.text(W / 2 - 200, y, k, { ...big, fontSize: '26px', color: '#9aa3c7' });
      this.add.text(W / 2 + 200, y, v, { ...big, fontSize: '26px' }).setOrigin(1, 0);
    });

    this.button(W / 2 - 150, 520, 'PLAY AGAIN', 0x4ade80, () => this.scene.start('RangeScene'));
    this.button(W / 2 + 150, 520, 'GAMES HUB', 0x3f6fb5, () => { window.location.href = '/games'; });
  }

  button(x, y, label, color, onClick) {
    const w = 240;
    const h = 64;
    const rect = this.add.graphics().setDepth(5);
    const draw = fill => {
      rect.clear();
      rect.fillStyle(0x071c16, 0.45).fillRoundedRect(x - w / 2, y - h / 2 + 5, w, h, 16);
      rect.fillStyle(fill).fillRoundedRect(x - w / 2, y - h / 2, w, h, 16);
      rect.lineStyle(2, 0xf4e5bc, 0.55).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 16);
    };
    draw(color);
    const txt = this.add.text(x, y, label, {
      fontFamily: 'Trebuchet MS, sans-serif', fontSize: '24px', color: '#0b0e1a', fontStyle: 'bold'
    }).setOrigin(0.5).setDepth(6);
    rect.setInteractive(new Phaser.Geom.Rectangle(x - w / 2, y - h / 2, w, h), Phaser.Geom.Rectangle.Contains);
    rect.input.cursor = 'pointer';
    rect.on('pointerover', () => {
      const mix = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.IntegerToColor(color), Phaser.Display.Color.IntegerToColor(0xffffff), 10, 4);
      draw(Phaser.Display.Color.GetColor(mix.r, mix.g, mix.b));
    });
    rect.on('pointerout', () => draw(color));
    rect.on('pointerdown', onClick);
    return txt;
  }
}
