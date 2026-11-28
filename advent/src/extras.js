import * as THREE from 'three';
import { BODY, DEPTH } from './config.js';

// The supporting cast: little carved cut-outs that keep the cabinet busy, plus the scenic backdrop.
// Every sprite is optional, so a missing file just means that character sits this one out.

const SPRITES = [
  'train-engine', 'train-wagon', 'penguin', 'reindeer', 'sleigh', 'bauble-red', 'bauble-gold',
  'bauble-navy', 'bell', 'gingerbread', 'candle', 'elf-dolphin', 'mouse', 'snowflake'
];

export async function buildBackdrop({ scene, assets, camera }) {
  const [land, port] = await Promise.all([
    assets.texture('backdrop.webp', { optional: true }),
    assets.texture('backdrop-portrait.webp', { optional: true })
  ]);
  if (!land && !port) return { resize() {}, ok: false };
  const mat = new THREE.MeshBasicMaterial({ color: 0xb9c2cc, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
  const Z = -7;                       // set back from the cabinet, so it drifts with parallax
  mesh.position.set(0, 1.45, Z);
  mesh.renderOrder = -10;
  scene.add(mesh);

  function resize(fitDist) {
    const tex = camera.aspect < 0.9 ? (port || land) : (land || port);
    mat.map = tex;
    mat.needsUpdate = true;
    // Big enough to fill the view from the furthest, most tilted camera position.
    const d = fitDist - Z;
    const h = 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * 1.12;
    const w = h * camera.aspect * 1.0 + 9;
    const imgAspect = tex.image.width / tex.image.height;
    let pw = w, ph = w / imgAspect;
    if (ph < h) { ph = h; pw = h * imgAspect; }
    mesh.scale.set(pw, ph, 1);
  }
  return { resize, ok: true, mesh };
}

export async function buildExtras({ scene, assets, cabinet, tier, sparkle, audio, doors }) {
  const group = new THREE.Group();
  scene.add(group);
  const tex = {};
  await Promise.all(SPRITES.map(async (n) => { tex[n] = await assets.texture(`sprite-${n}.webp`, { optional: true }); }));

  const make = (name, h, { anchor = 'bottom', unlit = false } = {}) => {
    const t = tex[name];
    if (!t) return null;
    const aspect = t.image.width / t.image.height;
    const mat = unlit
      ? new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.65, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(h * aspect, h);
    if (anchor === 'bottom') geo.translate(0, h / 2, 0);
    if (anchor === 'top') geo.translate(0, -h / 2, 0);
    const mesh = new THREE.Mesh(geo, mat);
    if (!unlit) {
      mesh.castShadow = true;
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: 0.5 });
    }
    mesh.userData.size = { w: h * aspect, h };
    return mesh;
  };

  const actors = [];          // (time, dt) => void
  const pokeable = [];        // { mesh, poke() }
  const roof = cabinet.roof;
  const shelfY = -BODY.halfH - 0.3;
  const shelfZ = 0.3;
  const baseY = -BODY.halfH - 0.5;       // underside of the plinth

  // ---- Toy train: trundles along the plinth shelf every so often ----
  const engine = make('train-engine', 0.9);
  if (engine) {
    const train = new THREE.Group();
    train.add(engine);
    const wagons = [];
    for (let i = 0; i < 2; i++) {
      const w = make('train-wagon', 0.74);
      if (!w) break;
      w.position.x = -(engine.userData.size.w * 0.5 + w.userData.size.w * (0.52 + i * 1.02));
      train.add(w);
      wagons.push(w);
    }
    train.position.set(-99, shelfY, shelfZ + 0.12);
    group.add(train);
    const span = BODY.halfW + 0.75;        // stays on the shelf, popping in and out at each end
    let boost = 0;
    actors.push((t, dt) => {
      const cycle = 26;
      const c = ((t + 8 + boost) % cycle) / 9;          // 9 seconds to cross, then a rest
      if (c > 1) { train.visible = false; return; }
      train.visible = true;
      const x = -span + c * span * 2;
      const pop = Math.min(1, c / 0.05, (1 - c) / 0.05);
      train.scale.setScalar(Math.max(0.001, pop * pop * (3 - 2 * pop)));
      train.position.x = x;
      train.position.y = shelfY + Math.abs(Math.sin(t * 16)) * 0.012;
      engine.rotation.z = Math.sin(t * 16) * 0.012;
      wagons.forEach((w, i) => { w.rotation.z = Math.sin(t * 16 + i + 1) * 0.02; });
      // Puffs of steam from the funnel.
      if (Math.random() < dt * 9 && Math.abs(x) < BODY.halfW + 1) {
        sparkle(new THREE.Vector3(x + engine.userData.size.w * 0.22, shelfY + 0.95, shelfZ + 0.15), { count: 1, speed: 0.35, gravity: -0.9, life: 1.1, size: 1.5, spread: 0.3 });
      }
    });
    pokeable.push({ mesh: engine, poke: () => { boost += 3; audio.sfx('jingle', { volume: 0.5 }); } });
  }

  // ---- Santa-dolphin's sleigh crossing the night sky behind the cabinet ----
  const sleigh = make('sleigh', 1.7, { anchor: 'centre', unlit: true });
  if (sleigh) {
    sleigh.position.z = -DEPTH - 2.5;
    sleigh.visible = false;
    group.add(sleigh);
    actors.push((t, dt) => {
      const cycle = 38;
      const c = ((t + 26) % cycle) / 11;
      if (c > 1) { sleigh.visible = false; return; }
      sleigh.visible = true;
      const x = -17 + c * 34;
      const y = 6.2 + Math.sin(c * Math.PI) * 3.4 + Math.sin(t * 2.4) * 0.12;
      sleigh.position.x = x;
      sleigh.position.y = y;
      sleigh.rotation.z = Math.cos(c * Math.PI) * 0.22;
      if (Math.random() < dt * 22) {
        sparkle(new THREE.Vector3(x - 1.1, y - 0.2, sleigh.position.z + 0.05), { count: 1, speed: 0.5, gravity: 0.6, life: 1.4, size: 1.3, spread: 1 });
      }
    });
  }

  // ---- Baubles and a bell hanging under the plinth, swinging like pendulums ----
  const hangers = [
    ['bauble-red', -4.1, 0.95, 0.3], ['bauble-gold', -2.1, 0.85, 0.5], ['bell', 0, 1.15, 0.32],
    ['bauble-navy', 2.1, 0.85, 0.5], ['bauble-red', 4.1, 0.95, 0.3], ['bauble-gold', -5.6, 0.72, 0.16], ['bauble-navy', 5.6, 0.72, 0.16]
  ];
  hangers.forEach(([name, x, h, len], i) => {
    const m = make(name, h, { anchor: 'top' });
    if (!m) return;
    const arm = new THREE.Group();
    arm.position.set(x, baseY, 0.18);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, len, 5).translate(0, -len / 2, 0), new THREE.MeshBasicMaterial({ color: 0xd9b25a }));
    m.position.y = -len + 0.03;
    arm.add(cord, m);
    group.add(arm);
    const s = { a: 0, v: 0 };
    const f = 2.0 + (i % 3) * 0.35;
    actors.push((t, dt) => {
      // A gentle draught keeps them moving; a poke sets them swinging properly.
      const drive = Math.sin(t * 0.7 + i * 1.9) * 0.05 + Math.sin(t * 1.9 + i) * 0.02;
      const acc = -f * f * (s.a - drive) - 0.9 * s.v;
      s.v += acc * dt;
      s.a += s.v * dt;
      arm.rotation.z = s.a;
    });
    pokeable.push({ mesh: m, poke: () => { s.v += (Math.random() < 0.5 ? -1 : 1) * 3.2; audio.sfx(name === 'bell' ? 'jingle' : 'sparkle', { volume: 0.5, pan: x / 6 }); } });
  });

  // ---- Penguin waddling along the shelf ----
  const penguin = make('penguin', 1.05);
  if (penguin) {
    penguin.position.set(0, shelfY, shelfZ + 0.2);
    group.add(penguin);
    let jump = 0;
    actors.push((t, dt) => {
      const x = Math.sin(t * 0.22) * 3.1;
      const moving = Math.abs(Math.cos(t * 0.22)) > 0.25;
      penguin.position.x = x;
      penguin.scale.x = Math.cos(t * 0.22) >= 0 ? 1 : -1;
      penguin.rotation.z = moving ? Math.sin(t * 9) * 0.12 : Math.sin(t * 2) * 0.03;
      jump = Math.max(0, jump - dt * 1.6);
      penguin.position.y = shelfY + Math.sin((1 - jump) * Math.PI) * (jump > 0 ? 0.35 : 0) + (moving ? Math.abs(Math.sin(t * 9)) * 0.03 : 0);
    });
    pokeable.push({ mesh: penguin, poke: () => { jump = 1; audio.sfx('boing', { volume: 0.6 }); } });
  }

  // ---- Reindeer peeking round the right-hand side ----
  const reindeer = make('reindeer', 1.7, { anchor: 'centre' });
  if (reindeer) {
    const restX = BODY.halfW + 0.2, outX = BODY.halfW + 1.25;
    reindeer.position.set(restX, -1.2, -0.35);
    reindeer.scale.x = -1;                     // art leans in from the left; flip it for the right side
    group.add(reindeer);
    let nudge = 0;
    actors.push((t, dt) => {
      nudge = Math.max(0, nudge - dt);
      const c = (t + 11) % 21;
      let k = 0;
      if (c < 1.2) k = c / 1.2;
      else if (c < 5.5) k = 1;
      else if (c < 6.5) k = 1 - (c - 5.5);
      if (nudge > 0) k = Math.max(k, Math.min(1, nudge * 2));
      const e = k * k * (3 - 2 * k);
      reindeer.position.x = restX + (outX - restX) * e - 1.1 * (1 - e);
      reindeer.rotation.z = -0.12 * e + Math.sin(t * 2.6) * 0.03 * e;
    });
    pokeable.push({ mesh: reindeer, poke: () => { nudge = 3; audio.sfx('jingle', { volume: 0.6, pan: 0.6 }); } });
  }

  // ---- Elf dolphin popping up behind the right-hand roof slope ----
  const elf = make('elf-dolphin', 1.35);
  if (elf) {
    const bx = roof.halfRun * 0.62;
    const by = roof.apexY - 0.62 * (roof.apexY - roof.eaveY);
    elf.position.set(bx, by - 1.5, -0.55);
    elf.rotation.z = -0.18;
    group.add(elf);
    actors.push((t) => {
      const c = (t + 13) % 23;
      let k = 0;
      if (c < 0.8) k = c / 0.8;
      else if (c < 4) k = 1;
      else if (c < 4.7) k = 1 - (c - 4) / 0.7;
      const e = k * k * (3 - 2 * k);
      elf.position.y = by - 1.5 + e * 1.15;
      elf.rotation.z = -0.18 + Math.sin(t * 5) * 0.07 * e;      // a cheery wave
    });
  }

  // ---- Gingerbread person dancing on the left end of the cornice ----
  const ginger = make('gingerbread', 0.95);
  if (ginger) {
    ginger.position.set(-BODY.halfW - 0.95, shelfY, shelfZ + 0.05);
    group.add(ginger);
    let spin = 0;
    actors.push((t, dt) => {
      spin = Math.max(0, spin - dt * 1.4);
      ginger.rotation.z = Math.sin(t * 3.2) * 0.16;
      ginger.position.y = shelfY + Math.abs(Math.sin(t * 3.2)) * 0.07;
      ginger.rotation.y = spin * Math.PI * 2;
    });
    pokeable.push({ mesh: ginger, poke: () => { spin = 1; audio.sfx('pop', { volume: 0.6, pan: -0.6 }); } });
  }

  // ---- Candle with a living flame ----
  const candle = make('candle', 0.85);
  if (candle) {
    candle.position.set(BODY.halfW + 0.95, shelfY, shelfZ + 0.05);
    group.add(candle);
    const c = document.createElement('canvas');
    c.width = 64; c.height = 96;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 64, 2, 32, 56, 40);
    gr.addColorStop(0, 'rgba(255,255,235,1)');
    gr.addColorStop(0.3, 'rgba(255,205,90,0.95)');
    gr.addColorStop(0.7, 'rgba(255,120,30,0.35)');
    gr.addColorStop(1, 'rgba(255,90,0,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.ellipse(32, 56, 17, 38, 0, 0, Math.PI * 2);
    g.fill();
    const flame = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.3).translate(0, 0.15, 0),
      new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    flame.position.set(candle.position.x, shelfY + 0.8, shelfZ + 0.07);
    group.add(flame);
    let lamp = null;
    if (!tier.mobile) {
      lamp = new THREE.PointLight(0xffa64d, 1.6, 3.5, 2);
      lamp.position.set(candle.position.x - 0.1, shelfY + 0.8, shelfZ + 0.5);
      group.add(lamp);
    }
    actors.push((t) => {
      const fl = 0.85 + Math.sin(t * 13) * 0.07 + Math.sin(t * 29.7) * 0.05 + Math.sin(t * 5.3) * 0.06;
      flame.scale.set(0.9 + (fl - 0.85) * 1.2, fl * 1.1, 1);
      flame.rotation.z = Math.sin(t * 7.1) * 0.08;
      if (lamp) lamp.intensity = 1.2 + fl * 0.8;
    });
  }

  // ---- A mouse that turns up in whichever empty cubby takes its fancy ----
  const mouse = make('mouse', 0.62);
  if (mouse) {
    mouse.visible = false;
    group.add(mouse);
    let home = null, since = 0, nextLook = 6;
    actors.push((t, dt) => {
      since += dt;
      if (!home) {
        nextLook -= dt;
        if (nextLook > 0) return;
        nextLook = 9 + Math.random() * 8;
        const empty = [...doors.values()].filter((d) => d.gone && !d.busy);
        if (!empty.length) return;
        home = empty[(Math.random() * empty.length) | 0];
        since = 0;
        mouse.visible = true;
      }
      // Up from the cubby floor, a look about, then back down.
      const life = 5.5;
      let k = 0;
      if (since < 0.5) k = since / 0.5;
      else if (since < life - 0.5) k = 1;
      else if (since < life) k = (life - since) / 0.5;
      else { home = null; mouse.visible = false; return; }
      const e = k * k * (3 - 2 * k);
      const floorY = home.cy - home.h / 2;
      mouse.position.set(home.cx + home.w * 0.24, floorY - 0.62 + e * 0.6, -0.5);
      mouse.rotation.z = Math.sin(t * 4) * 0.06 * e;
      mouse.scale.x = Math.sin(t * 0.9) > 0 ? 1 : -1;
      if (!home.gone) { home = null; mouse.visible = false; }
    });
  }

  // ---- Big carved snowflakes turning slowly in the background ----
  for (let i = 0; i < (tier.mobile ? 4 : 7); i++) {
    const f = make('snowflake', 0.9 + (i % 3) * 0.45, { anchor: 'centre', unlit: true });
    if (!f) break;
    const side = i % 2 ? 1 : -1;
    const x = side * (BODY.halfW + 2.2 + (i * 1.37) % 6.5);
    const y0 = -5 + ((i * 3.7) % 13);
    f.position.set(x, y0, -DEPTH - 1.2 - (i % 3));
    f.material.transparent = true;
    f.material.opacity = 0.5;
    f.material.alphaTest = 0.05;
    f.material.depthWrite = false;
    group.add(f);
    actors.push((t) => {
      f.rotation.z = t * 0.12 * side + i;
      f.position.y = y0 + Math.sin(t * 0.25 + i * 2) * 0.5;
    });
  }

  const ray = new THREE.Raycaster();
  return {
    update(dt, time) { if (!tier.reduced) for (const a of actors) a(time, dt); },
    // Characters respond to a tap. Returns true if one was hit.
    poke(ndc, camera) {
      ray.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), camera);
      const meshes = pokeable.filter((p) => p.mesh.visible).map((p) => p.mesh);
      const hit = ray.intersectObjects(meshes, false)[0];
      if (!hit) return false;
      const p = pokeable.find((q) => q.mesh === hit.object);
      p.poke();
      sparkle(hit.point, { count: 10, speed: 1.6, life: 0.8 });
      return true;
    },
    addPokeable(mesh, poke) { pokeable.push({ mesh, poke }); }
  };
}
