import * as THREE from 'three';
import { tween, wait, spring, run, ease, lerp } from './anim.js';

const DEG = Math.PI / 180;

// Each variant animates one door open and resolves with its resting pose:
//   { angle, sag? } for a door still on its hinges, { gone: true } for one that left the cabinet.
// ctx: { audio, sparkle(pos, opts), camera, scene, reduced }

async function glowIn(door, to = 0.55, dur = 0.5) {
  const from = door.glowMat.opacity;
  await tween(dur, (k) => door.setGlow(lerp(from, to, k)), ease.outQuad);
}
function glowSettle(door) {
  const from = door.glowMat.opacity;
  return tween(1.6, (k) => door.setGlow(lerp(from, 0.12, k)), ease.inOutQuad);
}
const pan = (door) => Math.max(-0.7, Math.min(0.7, door.cx / 6));

async function swing(door, ctx) {
  ctx.audio.sfx('creak', { pan: pan(door) });
  glowIn(door);
  await tween(0.95, (k) => door.setAngle(k * 118 * DEG), ease.outBack(1.25));
  return { angle: 118 * DEG };
}

async function creak(door, ctx) {
  ctx.audio.sfx('click', { pan: pan(door) });
  await tween(0.3, (k) => door.setAngle(k * 9 * DEG), ease.outCubic);
  await wait(0.45);
  ctx.audio.sfx('creakSlow', { pan: pan(door) });
  glowIn(door, 0.5, 1.6);
  // A slow, hesitant open with a tremble in it.
  await tween(1.9, (k, t) => {
    const tremble = Math.sin(t * 46) * 0.5 * DEG * (1 - t);
    door.setAngle(lerp(9, 112, k) * DEG + tremble);
  }, ease.inOutSine);
  ctx.audio.sfx('thud', { volume: 0.35, pan: pan(door) });
  return { angle: 112 * DEG };
}

async function springOpen(door, ctx) {
  ctx.audio.sfx('pop', { pan: pan(door) });
  ctx.audio.sfx('boing', { pan: pan(door), delay: 0.05 });
  glowIn(door, 0.6, 0.25);
  await spring({
    from: 0, to: 112 * DEG, velocity: 14, stiffness: 95, damping: 5.2,
    onUpdate: (a) => door.setAngle(Math.max(0, Math.min(a, 150 * DEG)))
  });
  return { angle: 112 * DEG };
}

async function drawbridge(door, ctx) {
  ctx.audio.sfx('creak', { pan: pan(door), pitch: 0.8 });
  glowIn(door);
  let bounced = 0;
  await tween(1.25, (k, t) => {
    door.setAngle(k * 93 * DEG);
    // outBounce touches down at about 36%, 73% and 91% of the way through.
    const marks = [0.36, 0.73, 0.91];
    if (bounced < marks.length && t >= marks[bounced]) {
      ctx.audio.sfx('thud', { volume: 0.9 - bounced * 0.3, pan: pan(door) });
      bounced++;
    }
  }, ease.outBounce);
  return { angle: 93 * DEG };
}

async function flap(door, ctx) {
  ctx.audio.sfx('whoosh', { volume: 0.6, pan: pan(door) });
  glowIn(door, 0.55, 0.3);
  await spring({
    from: 0, to: 104 * DEG, velocity: 9, stiffness: 60, damping: 5,
    onUpdate: (a) => door.setAngle(Math.max(0, a))
  });
  return { angle: 104 * DEG };
}

// Opens, then the top hinge gives way and the door hangs, swaying, from the bottom one.
async function dangle(door, ctx) {
  ctx.audio.sfx('creak', { pan: pan(door) });
  glowIn(door);
  await tween(0.7, (k) => door.setAngle(k * 104 * DEG), ease.outBack(1.6));
  await wait(0.3);
  ctx.audio.sfx('snap', { pan: pan(door) });
  const dir = door.hinge === 'right' ? 1 : -1;
  const to = dir * 17 * DEG;
  await spring({
    from: 0, to, velocity: dir * 2.2, stiffness: 38, damping: 2.6,
    onUpdate: (a) => { door.sag.rotation.z = a; }
  });
  return { angle: 104 * DEG, sag: to };
}

function detach(door, ctx) {
  // Carry on in world space, free of the hinge.
  ctx.scene.attach(door.body);
}

// The hinges give way and the door drops off the cabinet, from whatever pose it is in.
function dropOff(door, ctx, { kick = 1 } = {}) {
  ctx.audio.sfx('snap', { pan: pan(door) });
  detach(door, ctx);
  const b = door.body;
  const side = door.hinge === 'right' ? -1 : 1;
  const vel = new THREE.Vector3(side * (0.3 + Math.random() * 0.7), 1.4 * kick, 1.4 + Math.random());
  const spin = new THREE.Vector3(1.6 + Math.random() * 1.6, (Math.random() - 0.5) * 2.4, -side * (1.2 + Math.random() * 1.4));
  let crashed = false;
  return run((dt) => {
    vel.y -= 26 * dt;
    b.position.addScaledVector(vel, dt);
    b.rotation.x += spin.x * dt;
    b.rotation.y += spin.y * dt;
    b.rotation.z += spin.z * dt;
    if (!crashed && b.position.y < -8.5) { crashed = true; ctx.audio.sfx('crash', { pan: pan(door) }); }
    return b.position.y > -24;
  }).then(() => {
    door.pivot.visible = false;
    b.visible = false;
  });
}

// Both hinges fail and the door drops off the cabinet.
async function fall(door, ctx) {
  ctx.audio.sfx('snap', { pan: pan(door) });
  await tween(0.22, (k) => door.setAngle(k * 16 * DEG), ease.outCubic);
  await wait(0.18);
  ctx.audio.sfx('snap', { pan: pan(door), pitch: 0.85 });
  await tween(0.3, (k) => { door.sag.rotation.z = -k * 9 * DEG; }, ease.outBounce);
  await wait(0.25);
  glowIn(door);
  await dropOff(door, ctx, { kick: 0.4 });
  return { gone: true };
}

// Wobbles like jelly, pops off and whirls past the camera.
async function flyoff(door, ctx) {
  const b = door.body;
  ctx.audio.sfx('rattle', { pan: pan(door) });
  await tween(0.55, (k, t) => {
    const w = Math.sin(t * 34) * 0.07 * (0.3 + t);
    b.scale.set(1 + w, 1 - w, 1);
  }, ease.linear);
  b.scale.set(1, 1, 1);
  ctx.audio.sfx('pop', { pan: pan(door) });
  ctx.audio.sfx('whoosh', { delay: 0.08 });
  glowIn(door, 0.7, 0.2);
  detach(door, ctx);
  const from = b.position.clone();
  const cam = ctx.camera.position;
  // Aim just past the viewer's shoulder.
  const side = door.cx <= 0 ? -1 : 1;
  const to = new THREE.Vector3(cam.x + side * 2.2, cam.y + 1.2, cam.z + 3);
  const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(-side * 1.5, 2.2, 0));
  const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
  await tween(0.95, (k, t) => {
    curve.getPoint(k, b.position);
    b.rotation.set(t * 5.5, t * 9, t * 3.2);
  }, ease.inQuad);
  door.pivot.visible = false;
  b.visible = false;
  return { gone: true };
}

// Fizzes, then shoots straight up off the cabinet trailing sparks.
async function rocket(door, ctx) {
  const b = door.body;
  ctx.audio.sfx('sparkle', { pan: pan(door), volume: 0.7 });
  await tween(0.7, (k, t) => {
    b.position.x = door.homeBody.x + Math.sin(t * 60) * 0.018 * (0.4 + t);
    if (Math.random() < 0.5) ctx.sparkle(new THREE.Vector3(door.cx + (Math.random() - 0.5) * door.w, door.cy - door.h / 2, 0.15), { count: 2, speed: 0.8, gravity: -3, life: 0.5 });
  }, ease.linear);
  ctx.audio.sfx('whoosh', { pitch: 1.4 });
  glowIn(door, 0.7, 0.2);
  detach(door, ctx);
  const y0 = b.position.y, z0 = b.position.z;
  await tween(1.0, (k, t) => {
    b.position.y = y0 + k * 26;
    b.position.z = z0 + Math.min(1, t * 3) * 0.6;
    b.rotation.z = Math.sin(t * 14) * 0.05;
    ctx.sparkle(new THREE.Vector3(b.position.x + (Math.random() - 0.5) * 0.8, b.position.y - door.h / 2, 0.4), { count: 3, speed: 1.2, gravity: -6, life: 0.7 });
  }, ease.inCubic);
  ctx.audio.sfx('pop', { delay: 0.05, volume: 0.6 });
  ctx.audio.sfx('sparkle', { delay: 0.1 });
  door.pivot.visible = false;
  b.visible = false;
  return { gone: true };
}

// Something knocks from the inside, then the door bursts open.
async function knock(door, ctx) {
  for (let i = 0; i < 3; i++) {
    ctx.audio.sfx('thud', { volume: 0.5, pitch: 1.5, pan: pan(door) });
    await tween(0.07, (k) => door.setAngle(k * 4 * DEG), ease.outQuad);
    await tween(0.12, (k) => door.setAngle((1 - k) * 4 * DEG), ease.inQuad);
    await wait(i === 2 ? 0.45 : 0.14);
  }
  ctx.audio.sfx('pop', { pan: pan(door) });
  glowIn(door, 0.7, 0.2);
  await spring({
    from: 0, to: 120 * DEG, velocity: 20, stiffness: 120, damping: 8,
    onUpdate: (a) => door.setAngle(Math.max(0, Math.min(a, 150 * DEG)))
  });
  return { angle: 120 * DEG };
}

async function jingle(door, ctx) {
  ctx.audio.sfx('jingle', { pan: pan(door) });
  await tween(0.5, (k, t) => door.setAngle(Math.abs(Math.sin(t * 19)) * 3 * DEG), ease.linear);
  ctx.audio.sfx('creak', { pan: pan(door) });
  ctx.audio.sfx('jingle', { pan: pan(door), delay: 0.5 });
  glowIn(door);
  await tween(1.0, (k) => door.setAngle(k * 118 * DEG), ease.outBack(1.4));
  return { angle: 118 * DEG };
}

// Door 25: a rumble, light leaking round the edges, then a slow majestic swing and a shower of gold.
async function grand(door, ctx) {
  ctx.audio.sfx('magic');
  glowIn(door, 0.35, 1.2);
  await tween(1.3, (k, t) => {
    door.setAngle(Math.abs(Math.sin(t * 40)) * 1.6 * DEG * t);
    if (Math.random() < 0.4) {
      const edge = new THREE.Vector3(door.cx + (Math.random() - 0.5) * door.w, door.cy + (Math.random() - 0.5) * door.h, 0.1);
      ctx.sparkle(edge, { count: 1, speed: 0.6, life: 0.8 });
    }
  }, ease.inQuad);
  glowIn(door, 1, 1.4);
  ctx.audio.sfx('creakSlow', { volume: 0.5 });
  const burst = setInterval(() => {
    ctx.sparkle(new THREE.Vector3(door.cx, door.cy, -0.4), { count: 14, speed: 3.4, spread: 1, life: 1.6, size: 1.4 });
  }, 110);
  await tween(2.3, (k) => door.setAngle(k * 122 * DEG), ease.inOutCubic);
  clearInterval(burst);
  ctx.sparkle(new THREE.Vector3(door.cx, door.cy, 0), { count: 160, speed: 5, spread: 1, life: 2.4, size: 1.6 });
  ctx.audio.sfx('jingle', { delay: 0.1 });
  return { angle: 122 * DEG };
}

const VARIANTS = {
  swing, swingRight: swing, creak, spring: springOpen, drawbridge, flap, dangle,
  fall, flyoff, rocket, knock, jingle, grand
};

export async function openDoor(door, ctx) {
  const fn = (ctx.reduced ? swing : VARIANTS[door.variant]) || swing;
  door.busy = true;
  const at = new THREE.Vector3(door.cx, door.cy, 0.1);
  if (door.variant !== 'grand') {
    setTimeout(() => ctx.sparkle(at, { count: 26, speed: 2.4, life: 1.1 }), 260);
    ctx.audio.sfx('sparkle', { delay: 0.35, volume: 0.5, pan: pan(door) });
  }
  const rest = await fn(door, ctx);
  door.isOpen = true;
  door.gone = true;
  glowSettle(door);
  if (!rest.gone) {
    // Every door comes off in the end: a beat to admire it open, then the hinges give way.
    await wait(0.65);
    dropOff(door, ctx).then(() => { door.busy = false; });
    await wait(0.7);
  } else {
    door.busy = false;
  }
  return { gone: true };
}

// Put a door back on its hinges, shut, with a little pop.
export async function restoreDoor(door, ctx, delay = 0) {
  door.reset();
  door.busy = true;
  door.pivot.visible = false;
  await wait(delay);
  door.pivot.visible = true;
  door.body.visible = true;
  ctx.audio.sfx('pop', { pan: pan(door), volume: 0.5, pitch: 0.9 + Math.random() * 0.4 });
  await tween(0.4, (k) => door.pivot.scale.setScalar(Math.max(0.001, k)), ease.outBack(2));
  door.pivot.scale.setScalar(1);
  door.busy = false;
}

// A locked door just jiggles against its latch.
export async function rattleDoor(door, ctx) {
  if (door.busy) return;
  door.busy = true;
  ctx.audio.sfx('rattle', { pan: pan(door) });
  await tween(0.5, (k, t) => {
    door.setAngle(Math.abs(Math.sin(t * Math.PI * 4)) * 2.6 * DEG * (1 - t));
  }, ease.linear);
  door.setAngle(0);
  door.busy = false;
}

export async function closeDoor(door, ctx) {
  if (door.busy || door.gone) return;
  door.busy = true;
  const a0 = door.angle, s0 = door.sag.rotation.z, g0 = door.glowMat.opacity;
  ctx.audio.sfx('creak', { pan: pan(door), volume: 0.6 });
  await tween(0.6, (k) => {
    door.setAngle(a0 * (1 - k));
    door.sag.rotation.z = s0 * (1 - k);
    door.setGlow(g0 * (1 - k));
  }, ease.inCubic);
  ctx.audio.sfx('close', { pan: pan(door) });
  door.isOpen = false;
  door.busy = false;
}
