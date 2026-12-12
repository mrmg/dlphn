import Phaser from 'phaser';
import { sfx } from '../sfx.js';
import { onPress } from '../input.js';
import { getBest } from '../records.js';
import { applyFacing } from '../facing.js';
import { needsTightFrame, followScreenX, GAME_W, syncFrame } from '../frame.js';
import { track } from '../../../src/analytics.js';

const FONT = '"Press Start 2P", monospace';

export const CFG = {
  START_X: 400,
  FINISH_X: 10250,
  // 6th hurdle keeps the same 1450px gap — the course gets longer, not tighter.
  HURDLE_XS: [1900, 3350, 4800, 6250, 7700, 9150],
  WORLD_W: 11000,
  PLAYER_FEET_Y: 560,
  RIVAL_FEET_Y: 392,
  // Mash physics: v_eq = I_ALT * presses_per_second / DRAG
  I_ALT: 120,
  I_SAME: 55,
  DRAG: 1.35,
  V_MAX: 980,
  // Shallow hop: peak ≈ 75px, just over CLEAR_Y. The old arc peaked near 200px.
  JUMP_V: 780,
  GRAVITY: 3800,
  CLEAR_Y: 55,        // feet must be above this to clear a hurdle
  HIT_RANGE: 36,      // half-width of hurdle collision
  STUMBLE_TIME: 0.85,
  STUMBLE_V: 60,
  AI_SPEED: 780,      // beatable: needs ~9 alternating presses/sec
  AI_ACCEL: 600,
  AI_JUMP_OK: 0.85,
  RACE_GRACE: 5,      // seconds to wait for the rival after player finishes
  // Match the result-screen athletes (ResultScene uses 1.8).
  RACER_SCALE: 1.8
};

function makeRacer(scene, prefix, feetY) {
  const sprite = scene.add.image(CFG.START_X, feetY, `${prefix}-run-a`)
    .setOrigin(0.5, 1)
    .setScale(CFG.RACER_SCALE);
  applyFacing(sprite, `${prefix}-run-a`);
  return {
    prefix,
    sprite,
    feetY,
    x: CFG.START_X,
    v: 0,
    y: 0,
    vy: 0,
    state: 'run', // run | jump | stumble | done
    animT: 0,
    lastPress: null,
    stumbleT: 0,
    finishTime: null,
    handled: new Set()
  };
}

export class RaceScene extends Phaser.Scene {
  constructor() {
    super('Race');
  }

  create() {
    this.racing = false;
    this.raceTime = 0;
    this.ended = false;
    track('game_start', { game: 'hurdles' });
    const frame = syncFrame(this.scale, { fit: Phaser.Scale.FIT, envelop: Phaser.Scale.ENVELOP });
    this.tight = frame.tight;
    this.view = frame.view;

    // ── Backdrop (parallax) ────────────────────────────────────────
    this.bg = this.add.tileSprite(0, 0, 1280, 720, 'stadium')
      .setOrigin(0)
      .setScrollFactor(0)
      .setTileScale(2);

    // ── Track ──────────────────────────────────────────────────────
    const g = this.add.graphics();
    g.fillStyle(0xb71c1c, 1);
    g.fillRect(0, 336, CFG.WORLD_W, 122); // rival lane
    g.fillRect(0, 500, CFG.WORLD_W, 168); // player lane
    g.fillStyle(0xffffff, 1);
    g.fillRect(0, 336, CFG.WORLD_W, 4);
    g.fillRect(0, 500, CFG.WORLD_W, 4);
    for (let mx = CFG.START_X; mx < CFG.FINISH_X; mx += 400) {
      g.fillRect(mx, 582, 26, 4); // lane dashes
    }

    // Start and finish
    g.fillStyle(0xffffff, 1);
    g.fillRect(CFG.START_X - 3, 336, 6, 332);
    g.fillRect(CFG.FINISH_X - 5, 336, 10, 332);
    for (let cx = 0; cx < 4; cx++) {
      for (let cy = 0; cy < 2; cy++) {
        g.fillStyle((cx + cy) % 2 ? 0xffffff : 0x11132a, 1);
        g.fillRect(CFG.FINISH_X - 24 + cx * 12, 300 + cy * 12, 12, 12);
      }
    }
    this.add.text(CFG.FINISH_X, 286, 'FINISH', {
      fontFamily: FONT,
      fontSize: '12px',
      color: '#ffffff',
      stroke: '#11132a',
      strokeThickness: 5
    }).setOrigin(0.5, 1);

    // ── Hurdles (one per lane) ─────────────────────────────────────
    this.hurdles = [];
    for (const lane of ['rival', 'player']) {
      const feetY = lane === 'player' ? CFG.PLAYER_FEET_Y : CFG.RIVAL_FEET_Y;
      for (const hx of CFG.HURDLE_XS) {
        const spr = this.add.image(hx, feetY, 'hurdle').setOrigin(0.5, 1);
        this.hurdles.push({ lane, x: hx, sprite: spr, knocked: false });
      }
    }

    // ── Racers ─────────────────────────────────────────────────────
    this.player = makeRacer(this, 'kid', CFG.PLAYER_FEET_Y);
    this.rival = makeRacer(this, 'dolphin', CFG.RIVAL_FEET_Y);
    this.player.label = this.add.text(CFG.START_X, CFG.PLAYER_FEET_Y - 156, 'YOU', {
      fontFamily: FONT, fontSize: '11px', color: '#8ef58e', stroke: '#11132a', strokeThickness: 5
    }).setOrigin(0.5, 1);
    this.rival.label = this.add.text(CFG.START_X, CFG.RIVAL_FEET_Y - 156, 'DASH', {
      fontFamily: FONT, fontSize: '11px', color: '#ff8a80', stroke: '#11132a', strokeThickness: 5
    }).setOrigin(0.5, 1);

    // Rival's jump plan per hurdle: occasionally misses (that's your opening).
    this.aiPlan = new Map(CFG.HURDLE_XS.map((hx) => [hx, Math.random() < CFG.AI_JUMP_OK]));

    // ── HUD ────────────────────────────────────────────────────────
    this.hudTime = this.add.text(20, 18, 'TIME  00.00', {
      fontFamily: FONT, fontSize: '18px', color: '#ffffff', stroke: '#11132a', strokeThickness: 6
    }).setScrollFactor(0);
    const best = getBest();
    this.hudBest = this.add.text(1260, 18, best != null ? `BEST  ${fmt(best)}` : 'BEST  --.--', {
      fontFamily: FONT, fontSize: '18px', color: '#8ef58e', stroke: '#11132a', strokeThickness: 6
    }).setScrollFactor(0).setOrigin(1, 0);
    this.hudBars = this.add.graphics().setScrollFactor(0);

    // ── Countdown ──────────────────────────────────────────────────
    this.banner = this.add.text(640, 300, 'READY?', {
      fontFamily: FONT, fontSize: '56px', color: '#ffd83d', stroke: '#11132a', strokeThickness: 10
    }).setOrigin(0.5).setScrollFactor(0);
    const banner = this.banner;
    this.layoutHud();
    sfx.countBeep();
    this.time.delayedCall(700, () => {
      banner.setText('SET?');
      sfx.countBeep();
    });
    this.time.delayedCall(1400, () => {
      banner.setText('GO!');
      sfx.goBeep();
      this.racing = true;
      this.tweens.add({ targets: banner, alpha: 0, delay: 350, duration: 250 });
    });

    this.unsub = onPress((kind) => this.handlePress(kind));
    this.onResize = () => this.layoutHud();
    this.scale.on('resize', this.onResize);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize);
      this.unsub && this.unsub();
    });
  }

  layoutHud() {
    const frame = syncFrame(this.scale, { fit: Phaser.Scale.FIT, envelop: Phaser.Scale.ENVELOP });
    this.tight = frame.tight;
    this.view = frame.view;
    const r = this.view;
    const hud = this.tight ? 12 : 18;
    // The GAMES link covers the top-left of a tight frame, so the timer
    // sits on the next row. Extra inset keeps the stroke inside the crop.
    const top = this.tight ? 54 : 12;
    const inset = this.tight ? 16 : 12;
    this.hudTime.setFontSize(hud).setStroke('#11132a', this.tight ? 4 : 6).setPosition(r.x + inset, r.y + top);
    this.hudBest.setFontSize(hud).setStroke('#11132a', this.tight ? 4 : 6).setPosition(r.x + r.w - inset, r.y + top);
    const bannerSize = r.w < 520 ? 22 : 56;
    const bannerY = this.tight ? r.y + 120 : r.y + r.h * 0.42;
    this.banner.setFontSize(bannerSize).setPosition(r.x + r.w / 2, bannerY);
    const barW = Math.min(400, r.w - 16);
    const barY = this.tight ? top + 32 : 18;
    this.bar = { x: r.x + (r.w - barW) / 2, y: r.y + barY, w: barW };
  }

  handlePress(kind) {
    const r = this.player;
    if (!this.racing || r.state === 'done') return;
    if (kind === 'jump') {
      if (r.y === 0 && r.stumbleT <= 0) {
        r.vy = CFG.JUMP_V;
        r.y = 1;
        r.state = 'jump';
        sfx.jump();
      }
      return;
    }
    if (r.stumbleT > 0) return;
    const impulse = r.lastPress === kind ? CFG.I_SAME : CFG.I_ALT;
    r.lastPress = kind;
    r.v = Math.min(CFG.V_MAX, r.v + impulse);
    sfx.mashTick();
  }

  update(_t, deltaMs) {
    const dt = Math.min(deltaMs, 50) / 1000;
    if (this.racing && !this.ended) {
      this.raceTime += dt;
      this.stepRacer(this.player, dt, false);
      this.stepRacer(this.rival, dt, true);
      this.checkFinish();
    }
    this.paintRacer(this.player);
    this.paintRacer(this.rival);
    this.hudTime.setText(`TIME  ${fmt(this.raceTime)}`);

    // Progress bars
    const g = this.hudBars;
    g.clear();
    const px = Phaser.Math.Clamp((this.player.x - CFG.START_X) / (CFG.FINISH_X - CFG.START_X), 0, 1);
    const rx = Phaser.Math.Clamp((this.rival.x - CFG.START_X) / (CFG.FINISH_X - CFG.START_X), 0, 1);
    const bar = this.bar;
    g.fillStyle(0x11132a, 0.8).fillRect(bar.x, bar.y, bar.w, 26);
    g.fillStyle(0x8ef58e, 1).fillRect(bar.x + 4, bar.y + 4, (bar.w - 8) * px, 8);
    g.fillStyle(0xff8a80, 1).fillRect(bar.x + 4, bar.y + 16, (bar.w - 8) * rx, 8);

    // Camera follow. On a phone the canvas is cropped to the centre, so the
    // runner sits inside that window with most of the remaining width ahead.
    const followX = this.tight ? followScreenX(this.view) : 380;
    const minScroll = this.tight ? CFG.START_X - followX : 0;
    const maxScroll = this.tight
      ? Math.max(minScroll, CFG.FINISH_X - followX + 40)
      : Math.max(0, CFG.FINISH_X + 500 - GAME_W);
    this.cameras.main.scrollX = Phaser.Math.Clamp(this.player.x - followX, minScroll, maxScroll);
    this.bg.tilePositionX = this.cameras.main.scrollX * 0.35;
  }

  stepRacer(r, dt, isAI) {
    // Speed & stumbling
    if (r.stumbleT > 0) {
      r.stumbleT -= dt;
      // Recover to running once the stumble timer ends. Without this the racer
      // stayed in state 'stumble' forever and the X/jump key never worked again.
      if (r.stumbleT <= 0 && r.state === 'stumble') r.state = 'run';
    } else if (r.state !== 'done') {
      r.v -= r.v * CFG.DRAG * dt;
      if (isAI && r.stumbleT <= 0) {
        r.v = Math.min(CFG.AI_SPEED, r.v + CFG.AI_ACCEL * dt);
      }
    }
    r.v = Math.max(0, r.v);
    r.x += r.v * dt;
    r.animT += (r.v * dt) / 55;

    // Jump physics (y = height above ground, vy positive upwards)
    if (r.y > 0 || r.vy > 0) {
      r.vy -= CFG.GRAVITY * dt;
      r.y += r.vy * dt;
      if (r.y <= 0) {
        r.y = 0;
        r.vy = 0;
        if (r.state === 'jump') r.state = 'run';
      }
    }

    // Rival jump decisions
    if (isAI && r.y === 0 && r.stumbleT <= 0 && r.state !== 'done') {
      for (const hx of CFG.HURDLE_XS) {
        const dist = hx - r.x;
        if (r.handled.has(hx)) continue;
        if (dist < 0) {
          r.handled.add(hx);
          continue;
        }
        // Lead matches the new hop so Dash crests on the hurdle, not after it.
        const triggerAt = Math.max(100, r.v * 0.19);
        if (dist <= triggerAt) {
          r.handled.add(hx);
          if (this.aiPlan.get(hx)) {
            r.vy = CFG.JUMP_V;
            r.y = 1;
            r.state = 'jump';
          }
        }
        break;
      }
    }

    // Hurdle collisions
    for (const h of this.hurdles) {
      if (h.lane !== (isAI ? 'rival' : 'player') || h.knocked) continue;
      if (Math.abs(r.x - h.x) < CFG.HIT_RANGE && r.y < CFG.CLEAR_Y && r.state !== 'done') {
        h.knocked = true;
        this.tweens.add({ targets: h.sprite, angle: -70, y: h.sprite.y + 8, duration: 180 });
        r.stumbleT = CFG.STUMBLE_TIME;
        r.state = 'stumble';
        r.v = Math.min(r.v, CFG.STUMBLE_V);
        r.handled.add(h.x);
        if (!isAI) sfx.hurdleHit();
      }
    }
  }

  paintRacer(r) {
    let key;
    if (r.state === 'done') key = `${r.prefix}-win`;
    else if (r.stumbleT > 0) key = `${r.prefix}-stumble`;
    else if (r.y > 0) key = `${r.prefix}-jump`;
    else key = `${r.prefix}-${['run-a', 'run-b', 'run-c'][Math.floor(r.animT) % 3]}`;
    r.sprite.setTexture(key);
    applyFacing(r.sprite, key);
    r.sprite.setPosition(r.x, r.feetY - r.y);
    if (r.label) r.label.setPosition(r.x, r.feetY - r.y - 156);
  }

  checkFinish() {
    const p = this.player;
    const riv = this.rival;
    if (p.finishTime == null && p.x >= CFG.FINISH_X) {
      p.finishTime = this.raceTime;
      p.state = 'done';
      p.v = 0;
      sfx.finish();
      // Rival keeps running; give it a grace window, then end anyway.
      this.time.delayedCall(CFG.RACE_GRACE * 1000, () => this.endRace());
    }
    if (riv.finishTime == null && riv.x >= CFG.FINISH_X) {
      riv.finishTime = this.raceTime;
      riv.state = 'done';
      riv.v = 0;
    }
    if (p.finishTime != null && riv.finishTime != null && !this.ended) {
      this.time.delayedCall(600, () => this.endRace());
    }
  }

  endRace() {
    if (this.ended) return;
    this.ended = true;
    this.racing = false;
    // Score is the race time in seconds (lower is better), as on the result screen.
    const time = this.player.finishTime ?? this.raceTime;
    const rival = this.rival.finishTime;
    track('game_end', {
      game: 'hurdles',
      score: Math.round(time * 100) / 100,
      finished: this.player.finishTime != null,
      won: rival == null || time < rival
    });
    this.scene.start('Result', {
      playerTime: this.player.finishTime ?? this.raceTime,
      rivalTime: this.rival.finishTime
    });
  }
}

function fmt(seconds) {
  return seconds.toFixed(2).padStart(5, '0');
}
