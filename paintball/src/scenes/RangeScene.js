import Phaser from 'phaser';
import { addScore, multiplier, accuracy } from '../scoring.js';
import { track } from '../../../src/analytics.js';
import { TARGET_X, overlapsHeadArea, PAINT_FADE_DELAY, PAINT_FADE_DURATION } from '../paint-policy.js';

const W = 960;
const H = 640;
const HIDDEN_Y = 580;
const UP_Y = 408;
const ROUND_SECONDS = 60;
const PAINT = [0xff548d, 0xffdb42, 0x32cbea, 0x78e457, 0xff9b36, 0xaa6cff];

// Paintball target range: players pop up behind hay bales, tap them before they duck.
export class RangeScene extends Phaser.Scene {
  constructor() { super('RangeScene'); }

  init(data) {
    this.returnStats = data && data.stats ? data.stats : null;
  }

  preload() {
    this.load.image('arena', '/paintball/art/arena-v3.webp');
    this.load.image('bunker', '/paintball/art/bunker-v3.png');
    for (const color of ['blue', 'orange', 'purple']) {
      this.load.image(`player-${color}`, `/paintball/art/player-${color}-v3.png`);
    }
  }

  create() {
    this.score = 0;
    this.combo = 0;
    this.hits = 0;
    this.shots = 0;
    this.elapsed = 0;
    this.maxUp = 1;
    this.fastMode = false;
    this.ended = false;
    this.audioCtx = null;
    this.splats = [];

    this.makeSplatTextures();
    this.drawField();
    this.makeTargets();
    this.makeHud();
    track('game_start', { game: 'paintball' });

    this.schedulePop(700);
    this.time.addEvent({ delay: 20000, callback: () => { this.maxUp = 2; } });
    this.time.addEvent({ delay: 40000, callback: () => { this.fastMode = true; } });
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.tick() });

    this.input.on('pointerdown', (pointer, objects) => {
      if (this.ended) return;
      this.ensureAudio();
      const obj = objects && objects[0];
      const target = obj && obj.getData ? obj.getData('target') : null;
      if (target) this.hit(target);
      else this.miss(pointer);
    });
  }

  // ── Audio: tiny WebAudio blips, no asset files ──
  ensureAudio() {
    if (!this.audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.audioCtx = new AC();
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') this.audioCtx.resume();
  }

  blip(freq, dur, type = 'square', vol = 0.05) {
    const ctx = this.audioCtx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + dur);
  }

  // ── Art ──
  makeSplatTextures() {
    if (this.textures.exists('splat0')) return; // textures persist across scene restarts
    for (let i = 0; i < 5; i++) {
      const g = this.add.graphics();
      g.fillStyle(0xffffff, 1);
      g.fillCircle(36, 36, 19);
      // Rounded liquid lobes instead of a sharp starburst.
      for (let b = 0; b < 9; b++) {
        const a = b / 9 * Math.PI * 2 + i * 0.37;
        const r = 18 + Math.random() * 6;
        g.fillCircle(36 + Math.cos(a) * r, 36 + Math.sin(a) * r, 5 + Math.random() * 5);
      }
      for (let b = 0; b < 5; b++) {
        const a = b / 5 * Math.PI * 2 + i;
        g.fillCircle(36 + Math.cos(a) * 32, 36 + Math.sin(a) * 32, 2.5);
      }
      g.fillStyle(0xb0b0b0, 0.65);
      g.fillEllipse(38, 43, 27, 12);
      g.fillStyle(0xffffff, 1);
      g.fillEllipse(33, 31, 26, 16);
      g.generateTexture(`splat${i}`, 72, 72);
      g.destroy();
    }
  }

  drawField() {
    this.add.image(W / 2, H / 2, 'arena').setDisplaySize(W, H).setDepth(0);
    for (const cx of [170, 480, 790]) {
      this.add.ellipse(cx, 545, 250, 38, 0x163a2a, 0.3).setDepth(1);
      this.add.image(cx, 420, 'bunker').setOrigin(0.5, 0)
        .setDisplaySize(260, 170).setDepth(10);
    }
    // Fixed world-space clipping: nothing can leak below or beside cover,
    // including during rising/retreating tweens and rounded bunker edges.
    const clip = this.make.graphics({ x: 0, y: 0 }, false);
    clip.fillStyle(0xffffff).fillRect(0, 80, W, 340);
    this.targetMask = clip.createGeometryMask();
    this.events.once('shutdown', () => {
      this.targetMask.destroy();
      clip.destroy();
      if (this.audioCtx) this.audioCtx.close();
    });
  }

  makeTargets() {
    const colors = ['blue', 'orange', 'purple'];
    this.targets = TARGET_X.map((x, i) => {
      const c = this.add.container(x, HIDDEN_Y);
      c.setDepth(5).setMask(this.targetMask).setVisible(false);
      const sprite = this.add.image(0, 0, `player-${colors[i % colors.length]}`)
        .setOrigin(0.5, 0.85).setDisplaySize(100, 115);
      c.add(sprite);
      c.setInteractive(new Phaser.Geom.Circle(0, -35, 44), Phaser.Geom.Circle.Contains);
      c.disableInteractive();
      const t = { container: c, up: false, phase: 'hidden', popId: 0 };
      c.setData('target', t);
      return t;
    });
  }

  makeHud() {
    // A soft inner frame ties the arena to the enamel-and-brass HUD.
    const frame = this.add.graphics().setDepth(18);
    frame.lineStyle(6, 0x183e35, 0.7).strokeRoundedRect(3, 3, W - 6, H - 6, 20);
    frame.lineStyle(1, 0xf5dea1, 0.55).strokeRoundedRect(8, 8, W - 16, H - 16, 16);
    const panel = this.add.graphics().setDepth(19);
    panel.fillStyle(0x0b271f, 0.35).fillRoundedRect(20, 19, W - 40, 64, 20);
    panel.fillStyle(0x174739, 0.97).fillRoundedRect(16, 12, W - 32, 62, 18);
    panel.fillStyle(0xffffff, 0.07).fillRoundedRect(20, 16, W - 40, 24, 12);
    panel.lineStyle(2, 0xe7c778, 0.9).strokeRoundedRect(16, 12, W - 32, 62, 18);
    for (const x of [28, W - 28]) {
      panel.fillStyle(0xf5dea1).fillCircle(x, 43, 3);
    }
    const style = { fontFamily: 'Trebuchet MS, sans-serif', fontStyle: 'bold', fontSize: '28px', color: '#ffffff', stroke: '#16233c', strokeThickness: 3 };
    this.scoreText = this.add.text(32, 25, 'SCORE 0', style).setDepth(20);
    this.timerText = this.add.text(W - 32, 25, '1:00', style).setOrigin(1, 0).setDepth(20);
    this.comboText = this.add.text(W / 2, 28, 'TAP THE HELMETS!', { ...style, fontSize: '22px', color: '#f0d25f' }).setOrigin(0.5, 0).setDepth(20);
    const tip = this.add.text(W / 2, 608, 'POP • SPLAT • COMBO', { ...style, fontSize: '18px' }).setOrigin(0.5).setDepth(20);
    this.time.delayedCall(4000, () => { tip.destroy(); if (!this.combo) this.comboText.setText(''); });
  }

  // ── Targets ──
  popDelay() {
    return Math.max(380, 680 - this.elapsed * 4) + Math.random() * 320;
  }

  schedulePop(delay) {
    if (this.ended) return;
    this.time.delayedCall(delay, () => {
      if (this.ended) return;
      const upCount = this.targets.filter(t => t.phase !== 'hidden').length;
      if (upCount < this.maxUp) {
        const hidden = this.targets.filter(t => t.phase === 'hidden');
        if (hidden.length) this.pop(hidden[Math.floor(Math.random() * hidden.length)]);
      }
      this.schedulePop(this.popDelay());
    });
  }

  pop(t) {
    if (this.ended || t.phase !== 'hidden') return;
    t.phase = 'rising';
    const popId = ++t.popId;
    t.container.setVisible(true);
    this.blip(300 + Math.random() * 80, 0.06, 'triangle', 0.03);
    this.tweens.killTweensOf(t.container);
    this.tweens.add({
      targets: t.container, y: UP_Y, duration: 260, ease: 'Back.easeOut',
      onComplete: () => {
        if (t.phase !== 'rising' || this.ended) return;
        t.phase = 'up';
        t.up = true;
        t.container.setInteractive();
      }
    });
    const duckAfter = this.fastMode ? 650 + Math.random() * 550 : 950 + Math.random() * 800;
    this.time.delayedCall(duckAfter, () => {
      if (t.popId === popId && t.up && !this.ended) this.duck(t);
    });
  }

  duck(t, fast = false) {
    t.up = false;
    t.phase = 'ducking';
    t.container.disableInteractive();
    this.tweens.killTweensOf(t.container);
    this.tweens.add({
      targets: t.container,
      y: HIDDEN_Y,
      duration: fast ? 180 : 300,
      ease: 'Quad.easeIn',
      onComplete: () => {
        t.phase = 'hidden';
        t.container.setVisible(false);
      }
    });
  }

  // ── Shooting ──
  hit(t) {
    if (this.ended || !t.up) return;
    t.up = false;
    t.phase = 'hit';
    t.container.disableInteractive();
    this.shots += 1;
    this.hits += 1;
    this.combo += 1;
    this.score = addScore(this.score, this.combo);
    const pts = 10 * multiplier(this.combo);
    const tx = t.container.x;
    const ty = t.container.y + 4;

    const ball = this.add.circle(W / 2, H - 40, 10, PAINT[Math.floor(Math.random() * PAINT.length)]).setDepth(16);
    this.blip(520 + Math.min(this.combo, 8) * 40, 0.07, 'square', 0.04);
    this.tweens.add({
      targets: ball,
      x: tx,
      y: ty,
      duration: 140,
      ease: 'Quad.easeIn',
      onComplete: () => {
        ball.destroy();
        this.splat(tx + (Math.random() * 16 - 8), ty + (Math.random() * 12 - 6), 0.95);
        this.floatText(tx, ty - 44, `+${pts}`, '#ffffff');
        this.blip(180, 0.09, 'sawtooth', 0.05);
        this.duck(t, true);
      }
    });

    this.scoreText.setText(`SCORE ${this.score}`);
    this.comboText.setText(this.combo >= 3 ? `COMBO x${multiplier(this.combo)}` : '');
  }

  miss(pointer) {
    this.shots += 1;
    this.combo = 0;
    this.comboText.setText('');
    this.splat(pointer.x, pointer.y, 0.85);
    this.blip(120, 0.1, 'sine', 0.04);
  }

  splat(x, y, alpha) {
    const img = this.add.image(x, y, `splat${Math.floor(Math.random() * 5)}`)
      .setTint(PAINT[Math.floor(Math.random() * PAINT.length)])
      .setAlpha(alpha)
      .setAngle(Math.random() * 360)
      .setScale(0.7 + Math.random() * 0.6)
      .setDepth(15);
    // Maximum rotated footprint, not just the impact centre: edge splats must
    // clear too when any part of their paint could obscure a popping head.
    const fades = overlapsHeadArea(x, y, 36 * img.scaleX * Math.SQRT2);
    img.setData('clearsHeadArea', fades);
    this.splats.push(img);
    const shine = this.add.ellipse(x - 6, y - 7, 13 * img.scaleX, 6 * img.scaleX, 0xffffff, 0.65)
      .setAngle(-25).setDepth(15);
    this.tweens.add({ targets: shine, alpha: 0, duration: 350, onComplete: () => shine.destroy() });
    if (fades) {
      this.tweens.add({
        targets: img, alpha: 0, delay: PAINT_FADE_DELAY, duration: PAINT_FADE_DURATION,
        ease: 'Sine.easeInOut',
        onComplete: () => {
          this.splats = this.splats.filter(s => s !== img);
          img.destroy();
        }
      });
    }
    // Non-obstructing paint stays for the round; bound memory under rapid taps.
    if (this.splats.length > 90) {
      const old = this.splats.shift();
      this.tweens.killTweensOf(old);
      old.destroy();
    }
    return img;
  }

  floatText(x, y, text, color) {
    const t = this.add.text(x, y, text, {
      fontFamily: 'monospace', fontSize: '26px', color, stroke: '#16233c', strokeThickness: 5
    }).setOrigin(0.5).setDepth(20);
    this.tweens.add({ targets: t, y: y - 40, alpha: 0, duration: 700, onComplete: () => t.destroy() });
  }

  tick() {
    if (this.ended) return;
    this.elapsed += 1;
    const remaining = Math.max(0, ROUND_SECONDS - this.elapsed);
    this.timerText.setText(`${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`);
    if (remaining <= 0) this.end();
  }

  end() {
    this.ended = true;
    track('game_end', { game: 'paintball', score: this.score, hits: this.hits, shots: this.shots, accuracy: accuracy(this.hits, this.shots) });
    this.comboText.setText('');
    this.time.delayedCall(700, () => {
      this.scene.start('ResultScene', { stats: { score: this.score, hits: this.hits, shots: this.shots } });
    });
  }
}
