import * as THREE from 'three';
import './styles.css';
import { buildLayout, detectTier, DEPTH } from './config.js';
import { createStage } from './stage.js';
import { createAssets } from './assets.js';
import { buildCabinet, buildWall } from './cabinet.js';
import { Door, cubbyTextures } from './door.js';
import { openDoor, rattleDoor, restoreDoor } from './door-anims.js';
import { createControls } from './controls.js';
import { buildAmbient } from './ambient.js';
import { buildBackdrop, buildExtras } from './extras.js';
import { createViewer } from './viewer.js';
import { createAudio } from './audio.js';
import { createMusic } from './music.js';
import { createVault, readLinkKey, VaultError } from './vault.js';
import { createUI } from './ui.js';
import { tick, tween, wait, ease, setTimeScale } from './anim.js';
import { track, isOptedOut, setOptOut } from '../../src/analytics.js'; // also counts the page view (never sends the #k= key)

const OPENED_KEY = 'dlphn-advent-opened-2026';

const canvas = document.getElementById('scene');
const tier = detectTier();
const stage = createStage(canvas, tier);
const { renderer, scene, camera } = stage;
const ui = createUI();
const audio = createAudio();
const music = createMusic({ synth: audio });
const viewer = createViewer({ audio, music });
const vault = createVault({ key: readLinkKey() });
const assets = createAssets(renderer, tier, (p) => ui.progress(p));
const layout = buildLayout();
const controls = createControls(camera, canvas, { reduced: tier.reduced });
const raycaster = new THREE.Raycaster();
const doors = new Map();
let ambient = null;
let extras = null;
let backdrop = null;
let vaultState = null;
let busy = false;

// ---- which doors have been opened on this device ----
function loadOpened() {
  try { return JSON.parse(localStorage.getItem(OPENED_KEY)) || {}; } catch { return {}; }
}
function saveOpened(map) {
  try { localStorage.setItem(OPENED_KEY, JSON.stringify(map)); } catch { /* private mode */ }
}
let opened = loadOpened();

const ctx = {
  audio, scene, camera, reduced: tier.reduced,
  sparkle: (at, o) => ambient?.sparkle(at, o)
};

// ---- content ----
function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

// The cubby wall behind a game door: a little card with music notes and the game's name.
function appPoster(title) {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 480;
  const g = c.getContext('2d');
  g.fillStyle = '#f6e7c8';
  g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#14233f';
  g.lineWidth = 14;
  g.strokeRect(22, 22, c.width - 44, c.height - 44);
  g.fillStyle = '#b5382e';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 150px Georgia, serif';
  g.fillText('\u266B', c.width / 2, 190);
  g.fillStyle = '#14233f';
  g.font = '700 52px Georgia, serif';
  g.fillText(title || 'Play', c.width / 2, 350, c.width - 100);
  return c;
}

// First frame of a video, as a still for the cubby wall.
function videoPoster(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    const done = () => {
      const c = document.createElement('canvas');
      c.width = v.videoWidth || 640; c.height = v.videoHeight || 360;
      c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      resolve(c);
    };
    let drawn = false;
    const once = () => { if (!drawn && v.videoWidth) { drawn = true; done(); } };
    v.addEventListener('loadeddata', () => { try { v.currentTime = Math.min(0.1, (v.duration || 1) / 2); } catch { once(); } }, { once: true });
    v.addEventListener('seeked', once, { once: true });
    v.addEventListener('canplay', () => setTimeout(once, 400), { once: true });
    v.addEventListener('error', reject, { once: true });
    v.load();
    setTimeout(() => reject(new Error('video poster timed out')), 20000);
  });
}

async function fetchContent(door) {
  if (door.content) return door.content;
  const content = await vault.openDay(door.day);
  const first = content.items[0];
  try {
    const src = content.app ? appPoster(content.title) : first.type === 'video' ? await videoPoster(first.url) : await loadImage(first.url);
    const tex = new THREE.Texture(src);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height;
    door.setPicture(tex, w / h);
    tween(0.5, (k) => { door.picMat.opacity = k; });
  } catch { /* the viewer can still show it */ }
  door.content = content;
  return content;
}

function explain(err, door) {
  const code = err instanceof VaultError ? err.code : 'network';
  track('door_error', { day: door.day, code });
  if (code === 'no-key') return 'To see inside, open the calendar from the link shared in the Year 4 group.';
  if (code === 'bad-key') return 'That link does not unlock this calendar. Please use the one from the Year 4 group.';
  if (code === 'locked') return `Door ${door.day} opens on ${door.day} December.`;
  if (code === 'corrupt') return 'Sorry, that picture would not open. Please try again later.';
  return 'Could not reach the calendar. Check your connection and try again.';
}

// ---- camera framing ----
function frameDoor(door) {
  return { x: door.cx, y: door.cy, dist: controls.distanceToFrame(door.w * 1.9, door.h * 1.9, 0.9, 0.9), az: 0, pol: 0 };
}
function framePicture(door) {
  // The viewer shows media inside 94vw x 80vh, centred; frame the picture to match.
  const { w, h } = door.picSize;
  const d = controls.distanceToFrame(w, h, 0.94, 0.8) - DEPTH;
  return { x: door.cx, y: door.cy, dist: Math.max(0.6, d), az: 0, pol: 0 };
}

async function showContent(door, back) {
  let content;
  try {
    content = await fetchContent(door);
  } catch (err) {
    ui.toast(explain(err, door));
    await controls.flyTo(back, 0.9);
    return;
  }
  audio.sfx('whoosh', { volume: 0.7 });
  const glow0 = door.glowMat.opacity;
  tween(0.6, (k) => door.setGlow(glow0 * (1 - k)));
  await controls.flyTo(framePicture(door), tier.reduced ? 0.3 : 0.95, ease.inOutCubic);
  ui.hud(false);
  await viewer.open({ ...content, day: door.day });
  ui.hud(true);
  door.setGlow(0.12);
  await controls.flyTo(back, tier.reduced ? 0.3 : 1.0);
}

async function onDoor(door) {
  if (busy || door.busy) return;
  if (!vaultState) refreshState();
  if (!vaultState || !vault.isReleased(door.day)) {
    // Locked (or we cannot tell yet): the door only knocks against its latch.
    track('door_tap', { day: door.day, state: 'locked' });
    ui.toast(`Door ${door.day} opens on ${door.day} December`);
    rattleDoor(door, ctx);
    return;
  }
  busy = true;
  ui.clearHint();
  track('door_tap', { day: door.day, state: door.isOpen ? 'reopen' : 'open', has_key: vault.hasKey });
  const back = controls.zoomLevel > 1.25 ? controls.state : controls.homeState;
  back.az = 0; back.pol = 0;
  try {
    if (!door.isOpen) {
      const preload = fetchContent(door).catch(() => null);
      const fly = controls.flyTo(frameDoor(door), tier.reduced ? 0.3 : 0.9);
      await wait(tier.reduced ? 0 : 0.35);
      const rest = await openDoor(door, ctx);
      opened[door.day] = rest;
      saveOpened(opened);
      ui.markOpened(door.day);
      await Promise.all([fly, preload]);
      await wait(0.25);
    } else {
      await controls.flyTo(frameDoor(door), tier.reduced ? 0.3 : 0.7);
    }
    await showContent(door, back);
  } finally {
    busy = false;
  }
}

function pick(ndc) {
  raycaster.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera);
  const targets = [];
  for (const d of doors.values()) for (const m of d.hitTargets) if (m.visible) targets.push(m);
  const hit = raycaster.intersectObjects(targets, false)[0];
  return hit ? hit.object.userData.door : null;
}

controls.onTap = (ndc) => {
  audio.unlock();
  if (!busy && extras?.poke(ndc, camera)) return;
  const door = pick(ndc);
  if (door) onDoor(door);
};

async function refreshState() {
  try {
    vaultState = await vault.refresh();
    ui.setState(vaultState, vault.hasKey);
  } catch {
    vaultState = null;
  }
  return vaultState;
}

async function resetDoors() {
  if (busy) return;
  const was = [...doors.values()].filter((d) => d.isOpen && !d.busy);
  if (!was.length) { ui.toast('All the doors are already closed'); return; }
  opened = {};
  saveOpened(opened);
  ui.clearOpened();
  controls.home();
  // Pop them back on in number order, like a little drum roll.
  was.sort((a, b) => a.day - b.day).forEach((d, i) => {
    d.picMat.opacity = 0;
    d.pic.visible = false;
    d.content = null;
    restoreDoor(d, ctx, 0.15 + i * 0.07);
  });
  ui.toast('All doors closed. Open them again whenever you like!');
}

async function boot() {
  stage.resize();
  controls.resize();
  controls.home(true);
  const wall = buildWall();
  scene.add(wall);

  const statePromise = refreshState();
  const [cabinet, arts] = await Promise.all([
    buildCabinet({ assets, tier, layout }),
    Promise.all(layout.map((d) => assets.door(d.day)))
  ]);
  scene.add(cabinet.group);
  const shared = { wood: cabinet.wood, ...cubbyTextures() };
  layout.forEach((spec, i) => {
    const door = new Door(spec, arts[i], shared, tier);
    door.addTo(cabinet.group);
    doors.set(spec.day, door);
  });
  ambient = await buildAmbient({ scene, assets, cabinet, tier, renderer });
  [backdrop, extras] = await Promise.all([
    buildBackdrop({ scene, assets, camera }),
    buildExtras({ scene, assets, cabinet, tier, sparkle: ambient.sparkle, audio, doors })
  ]);
  if (backdrop.ok) { wall.visible = false; backdrop.resize(controls.fitDist); }
  const reactions = { robin: 'sparkle', snowman: 'boing', gift: 'pop', star: 'sparkle' };
  for (const [name, mesh] of Object.entries(ambient.cast)) {
    if (mesh) extras.addPokeable(mesh, () => { mesh.userData.poked = ambient.time; audio.sfx(reactions[name], { volume: 0.6 }); });
  }
  await statePromise;

  // Doors opened on an earlier visit are already open (if they are still released).
  for (const [day, rest] of Object.entries(opened)) {
    const door = doors.get(Number(day));
    if (door && vault.isReleased(day)) door.setOpenInstant(rest);
  }

  ui.onReset = () => { track('doors_reset'); resetDoors(); };
  ui.onHome = () => controls.home();
  ui.onSound = (on) => { audio.unlock(); audio.setMuted(!on); };
  ui.onMusic = (on) => { audio.unlock(); music.start(); music.setOn(on); };
  ui.setAudio({ sound: !audio.muted, music: music.on });
  music.ready.then(() => ui.setCredits(music.tracks));
  ui.setDoors(layout.map((d) => d.day).sort((a, b) => a - b), (day) => { audio.unlock(); onDoor(doors.get(day)); });
  for (const day of Object.keys(opened)) ui.markOpened(Number(day));

  window.__advent = { stage, controls, doors, cabinet, ambient, vault, onDoor, setTimeScale, THREE };

  document.body.classList.add('ready');

  privacyLine();
  track('calendar_ready', { calendar: 'advent', has_key: vault.hasKey, doors_opened_before: Object.keys(opened).length });
  await ui.waitForStart();
  track('calendar_start', { calendar: 'advent', has_key: vault.hasKey });
  audio.unlock();
  music.start();
  intro();

  // Quietly fetch pictures for doors that are already open, so their cubbies are not empty.
  for (const door of doors.values()) {
    if (door.isOpen && vault.hasKey) await fetchContent(door).catch(() => null);
  }
}

// The start screen says that visits are counted, with a one-tap way to turn it off (UK PECR).
function privacyLine() {
  const credit = document.querySelector('.curtain-credit');
  if (!credit) return;
  const p = document.createElement('p');
  p.className = 'curtain-credit curtain-privacy';
  const render = () => {
    const off = isOptedOut();
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'curtain-link';
    b.textContent = off ? 'Turn it back on' : 'Turn it off';
    b.addEventListener('click', () => { if (!off) track('analytics_off'); setOptOut(!off); render(); });
    p.replaceChildren(off ? 'Visit counting is off on this device. ' : 'We count visits with Google Analytics to see which doors get opened. No names. ', b);
  };
  render();
  credit.after(p);
}

async function intro() {
  if (tier.reduced) { controls.home(true); return; }
  const home = controls.homeState;
  // Start close on the sign, then draw back to take in the whole cabinet.
  controls.set({ x: 0, y: 6.3, dist: Math.min(home.dist * 0.42, 14), az: -0.28, pol: 0.06 });
  audio.sfx('sparkle', { delay: 0.3, volume: 0.6 });
  await controls.flyTo(home, 2.8, ease.inOutCubic);
  ui.hint();
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  tick(dt);
  controls.update(dt);
  ambient?.update(dt, camera);
  if (ambient) extras?.update(dt, ambient.time);
  // A lost GL context (backgrounded phone tab, driver hiccup) must not stop the loop.
  if (!renderer.getContext().isContextLost()) renderer.render(scene, camera);
}

window.addEventListener('resize', () => { stage.resize(); controls.resize(); if (backdrop?.ok) backdrop.resize(controls.fitDist); });
// Re-check what is unlocked when the tab comes back (a new day may have begun).
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshState(); });

requestAnimationFrame(frame);
boot().catch((e) => {
  console.error(e);
  document.body.classList.add('failed');
  ui.fail();
});
