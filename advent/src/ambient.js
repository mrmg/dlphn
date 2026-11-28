import * as THREE from 'three';
import { BODY, DEPTH } from './config.js';

function softDot() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.18)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// ---------- Snow: one draw call, animated entirely in the vertex shader ----------
function buildSnow(count, dot) {
  const box = { x: 34, y: 26, z: 13 };
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * box.x;
    pos[i * 3 + 1] = Math.random() * box.y;
    pos[i * 3 + 2] = Math.random() * box.z;
    seed[i * 4] = Math.random();
    seed[i * 4 + 1] = Math.random();
    seed[i * 4 + 2] = Math.random();
    seed[i * 4 + 3] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 2, 6), 60);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: dot },
      uScale: { value: 1 },
      uBox: { value: new THREE.Vector3(box.x, box.y, box.z) },
      uGust: { value: 0 }
    },
    vertexShader: /* glsl */`
      attribute vec4 seed;
      uniform float uTime, uScale, uGust;
      uniform vec3 uBox;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        float fall = 0.55 + seed.x * 0.9;
        p.y = mod(p.y - uTime * fall, uBox.y) - 9.0;
        float sway = sin(uTime * (0.5 + seed.y) + seed.z * 6.283) * (0.25 + seed.w * 0.55);
        p.x += sway + uGust * (0.4 + seed.y) * (p.y + 9.0) * 0.06;
        p.z += 0.45 + cos(uTime * 0.4 + seed.x * 6.283) * 0.3;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float size = (0.05 + seed.w * 0.09);
        gl_PointSize = size * uScale / -mv.z;
        // Fade at the top and bottom of the loop so flakes never pop.
        float y01 = (p.y + 9.0) / uBox.y;
        vAlpha = smoothstep(0.0, 0.08, y01) * smoothstep(1.0, 0.9, y01) * (0.55 + seed.z * 0.45);
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap;
      varying float vAlpha;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vec3(0.96, 0.98, 1.0), a);
      }`
  });
  const points = new THREE.Points(geo, mat);
  points.renderOrder = 20;
  return points;
}

// ---------- Fairy lights: bulbs strung in swags along the eaves and down the posts ----------
const BULB_COLOURS = [0xffd27a, 0xff5a4a, 0x57d68d, 0x6bb6ff, 0xffe9b8];

function swag(a, b, droop, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= Math.sin(t * Math.PI) * droop;
    p.z += Math.sin(t * Math.PI) * 0.05;
    pts.push(p);
  }
  return pts;
}

function buildLights(roof, dot, mobile) {
  const group = new THREE.Group();
  const anchors = [];
  const z = roof.frontZ + 0.3;
  // Under the roof edge, apex to each eave, in four swags a side.
  for (const sgn of [-1, 1]) {
    const n = 4;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const p = (t) => new THREE.Vector3(sgn * (0.25 + t * (roof.halfRun - 0.3)), roof.apexY - 0.42 - t * (roof.apexY - roof.eaveY), z);
      anchors.push([p(t0), p(t1), 0.2]);
    }
    // Down each side post.
    const x = sgn * (BODY.halfW + 0.07);
    const segs = 5;
    for (let i = 0; i < segs; i++) {
      const y0 = BODY.halfH - 0.15 - (i / segs) * (BODY.halfH * 2 - 0.3);
      const y1 = BODY.halfH - 0.15 - ((i + 1) / segs) * (BODY.halfH * 2 - 0.3);
      anchors.push([new THREE.Vector3(x, y0, 0.14), new THREE.Vector3(x, y1, 0.14), 0, sgn * 0.16]);
    }
  }
  const wirePts = [];
  const bulbs = [];
  for (const [a, b, droop, bow] of anchors) {
    const n = 5;
    const pts = swag(a, b, droop, n * 2);
    if (bow) pts.forEach((p, i) => { p.x += Math.sin((i / (n * 2)) * Math.PI) * bow; });
    for (let i = 0; i < pts.length - 1; i++) wirePts.push(pts[i], pts[i + 1]);
    for (let i = 1; i < pts.length; i += 2) bulbs.push(pts[i]);
  }
  const wire = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(wirePts),
    new THREE.LineBasicMaterial({ color: 0x12301f })
  );
  group.add(wire);

  const count = bulbs.length;
  const bulbGeo = new THREE.SphereGeometry(0.052, 10, 8).scale(1, 1.3, 1);
  const bulbMesh = new THREE.InstancedMesh(bulbGeo, new THREE.MeshBasicMaterial({ toneMapped: false }), count);
  const m = new THREE.Matrix4();
  const colours = [];
  const halo = new Float32Array(count * 3);
  const haloCol = new Float32Array(count * 3);
  const phase = new Float32Array(count);
  bulbs.forEach((p, i) => {
    m.makeTranslation(p.x, p.y - 0.05, p.z);
    bulbMesh.setMatrixAt(i, m);
    const c = new THREE.Color(BULB_COLOURS[i % BULB_COLOURS.length]);
    colours.push(c);
    bulbMesh.setColorAt(i, c);
    halo.set([p.x, p.y - 0.05, p.z + 0.03], i * 3);
    haloCol.set([c.r, c.g, c.b], i * 3);
    phase[i] = Math.random() * 6.283;
  });
  group.add(bulbMesh);

  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute('position', new THREE.BufferAttribute(halo, 3));
  haloGeo.setAttribute('color', new THREE.BufferAttribute(haloCol, 3));
  haloGeo.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
  const haloMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uMap: { value: dot }, uScale: { value: 1 }, uMode: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec3 color; attribute float phase;
      uniform float uTime, uScale, uMode;
      varying vec3 vCol; varying float vA;
      void main() {
        float tw = 0.62 + 0.38 * sin(uTime * (1.3 + fract(phase) * 1.7) + phase);
        // Now and then a wave chases along the string.
        float chase = pow(max(0.0, sin(uTime * 2.2 - phase * 3.0)), 6.0);
        float glitter = step(0.985, fract(sin(floor(uTime * 9.0) * 12.9898 + phase * 78.233) * 43758.5453));
        vA = tw + uMode * chase * 0.8 + glitter * 0.7;
        vCol = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (0.62 + 0.25 * vA) * uScale / -mv.z;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; varying vec3 vCol; varying float vA;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a;
        gl_FragColor = vec4(vCol * a * vA * 0.9 + vec3(1.0) * pow(a, 6.0) * 0.5 * vA, 1.0);
      }`
  });
  const halos = new THREE.Points(haloGeo, haloMat);
  halos.renderOrder = 10;
  halos.frustumCulled = false;
  group.add(halos);

  // A little real light from the string so the wood picks up a warm wash.
  const lamps = [];
  if (!mobile) {
    for (const sgn of [-1, 1]) {
      const l = new THREE.PointLight(0xffc27a, 5, 9, 1.8);
      l.position.set(sgn * roof.halfRun * 0.5, (roof.apexY + roof.eaveY) / 2 - 0.6, 1.6);
      group.add(l);
      lamps.push(l);
    }
  }
  return { group, haloMat, lamps };
}

// ---------- Sparkles: a pooled burst system for door openings ----------
function buildSparkles(dot, max = 900) {
  const pos = new Float32Array(max * 3);
  const col = new Float32Array(max * 3);
  const size = new Float32Array(max);
  const vel = new Float32Array(max * 3);
  const life = new Float32Array(max);
  const span = new Float32Array(max);
  const grav = new Float32Array(max);
  const base = new Float32Array(max);
  let head = 0;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uMap: { value: dot }, uScale: { value: 1 } },
    vertexShader: /* glsl */`
      attribute vec3 color; attribute float size; uniform float uScale; varying vec3 vCol;
      void main() {
        vCol = color;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = size * uScale / -mv.z;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D uMap; varying vec3 vCol;
      void main() {
        float a = texture2D(uMap, gl_PointCoord).a;
        gl_FragColor = vec4(vCol * (a + pow(a, 5.0)), 1.0);
      }`
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 30;
  const palette = [new THREE.Color(0xffd77a), new THREE.Color(0xfff3c4), new THREE.Color(0xffb347), new THREE.Color(0xffffff)];

  function emit(at, { count = 20, speed = 2, spread = 1, life: l = 1, gravity = 3.2, size: s = 1 } = {}) {
    for (let n = 0; n < count; n++) {
      const i = head;
      head = (head + 1) % max;
      // Mostly outward towards the viewer.
      const th = Math.random() * 6.283, ph = Math.acos(1 - Math.random() * spread);
      const sp = speed * (0.35 + Math.random() * 0.65);
      vel[i * 3] = Math.sin(ph) * Math.cos(th) * sp;
      vel[i * 3 + 1] = Math.sin(ph) * Math.sin(th) * sp + 0.8;
      vel[i * 3 + 2] = Math.cos(ph) * sp * 0.8;
      pos[i * 3] = at.x; pos[i * 3 + 1] = at.y; pos[i * 3 + 2] = at.z;
      life[i] = span[i] = l * (0.6 + Math.random() * 0.6);
      grav[i] = gravity;
      base[i] = (0.1 + Math.random() * 0.14) * s;
      const c = palette[(Math.random() * palette.length) | 0];
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
  }

  function update(dt, time) {
    for (let i = 0; i < max; i++) {
      if (life[i] <= 0) { if (size[i] !== 0) size[i] = 0; continue; }
      life[i] -= dt;
      const k = Math.max(0, life[i] / span[i]);
      vel[i * 3 + 1] -= grav[i] * dt;
      const drag = Math.exp(-1.4 * dt);
      vel[i * 3] *= drag; vel[i * 3 + 2] *= drag;
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      pos[i * 3 + 2] += vel[i * 3 + 2] * dt;
      // Twinkle as they fade.
      size[i] = base[i] * k * (0.65 + 0.35 * Math.sin(time * 30 + i));
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.size.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  }
  return { points, emit, update, mat };
}

// ---------- Snow resting along the roof edge ----------
function buildRoofSnow(roof) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.92, metalness: 0, emissive: 0x2a3550, emissiveIntensity: 0.25 });
  for (const sgn of [-1, 1]) {
    const pts = [];
    const n = 26;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const lump = 0.05 * Math.sin(t * 23 + sgn) + 0.035 * Math.sin(t * 51 + 2 * sgn);
      pts.push(new THREE.Vector3(
        sgn * (0.05 + t * (roof.halfRun + 0.02)),
        roof.apexY + 0.03 - t * (roof.apexY - roof.eaveY) + lump + 0.04,
        roof.frontZ - 0.2
      ));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.TubeGeometry(curve, 80, 0.16, 10, false);
    // Flatten into a soft drift and thin it towards the eave.
    const p = tube.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i));
      const taper = 1 - 0.45 * (x / roof.halfRun);
      p.setZ(i, roof.frontZ - 0.2 + (p.getZ(i) - (roof.frontZ - 0.2)) * 2.6 * taper);
    }
    tube.computeVertexNormals();
    const mesh = new THREE.Mesh(tube, mat);
    mesh.castShadow = true;
    group.add(mesh);
  }
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12).scale(1.5, 0.7, 1.4), mat);
  cap.position.set(0, roof.apexY + 0.12, roof.frontZ - 0.2);
  group.add(cap);
  return group;
}

// ---------- Characters: carved cut-outs that live on the cabinet ----------
async function buildCharacters(assets, roof, tier) {
  const group = new THREE.Group();
  const names = ['sprite-dolphin-santa', 'sprite-robin', 'sprite-snowman', 'sprite-gift', 'sprite-star', 'sprite-stocking'];
  const tex = {};
  await Promise.all(names.map(async (n) => { tex[n] = await assets.texture(n + '.webp', { optional: true }); }));
  const make = (name, h) => {
    const t = tex[name];
    if (!t) return null;
    const aspect = t.image.width / t.image.height;
    const mat = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.65, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(h * aspect, h), mat);
    mesh.geometry.translate(0, h / 2, 0);            // origin at the feet
    mesh.castShadow = true;
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: 0.5 });
    return mesh;
  };
  const actors = [];
  const shelfY = -BODY.halfH - 0.3;       // top of the lower plinth shelf
  const shelfZ = 0.32;

  const snowman = make('sprite-snowman', 1.6);
  if (snowman) {
    snowman.position.set(-BODY.halfW + 0.1, shelfY, shelfZ);
    group.add(snowman);
    actors.push((t) => { snowman.rotation.z = Math.sin(t * 0.9) * 0.03; });
  }
  const gift = make('sprite-gift', 1.05);
  if (gift) {
    gift.position.set(BODY.halfW - 0.15, shelfY, shelfZ);
    group.add(gift);
    // Every so often the present gives a little hop.
    actors.push((t) => {
      const c = (t + 3) % 9;
      const hop = c < 0.5 ? Math.sin((c / 0.5) * Math.PI) : 0;
      gift.position.y = shelfY + hop * 0.16;
      gift.scale.set(1 + hop * 0.05, 1 - hop * 0.06 + (c < 0.5 ? 0 : 0), 1);
    });
  }
  const star = make('sprite-star', 0.95);
  if (star) {
    star.position.set(0, roof.apexY + 0.05, roof.frontZ + 0.02);
    star.material.emissive = new THREE.Color(0xffc955);
    star.material.emissiveMap = star.material.map;
    star.material.emissiveIntensity = 0.35;
    group.add(star);
    actors.push((t) => {
      star.rotation.z = Math.sin(t * 0.8) * 0.1;
      star.material.emissiveIntensity = 0.3 + 0.25 * (0.5 + 0.5 * Math.sin(t * 2.1));
    });
  }
  const robin = make('sprite-robin', 0.7);
  if (robin) {
    // Hops along the right-hand roof slope, pausing to look about.
    const along = (u) => new THREE.Vector3(
      1.2 + u * (roof.halfRun - 2.2),
      roof.apexY - 0.02 - ((1.2 + u * (roof.halfRun - 2.2)) / roof.halfRun) * (roof.apexY - roof.eaveY) + 0.06,
      roof.frontZ - 0.05
    );
    group.add(robin);
    actors.push((t) => {
      const cycle = 14, c = t % cycle;
      const leg = Math.floor(t / cycle) % 2;       // out, then back
      const hops = 6;
      const prog = Math.min(1, c / 5);             // moving for 5s, resting for 9s
      const u = leg === 0 ? prog : 1 - prog;
      const p = along(0.1 + u * 0.8);
      const hop = prog < 1 ? Math.abs(Math.sin(prog * hops * Math.PI)) : 0;
      robin.position.set(p.x, p.y + hop * 0.14, p.z);
      robin.scale.x = leg === 0 ? 1 : -1;
      robin.rotation.z = -roof.slope * 0.4 + (prog >= 1 ? Math.sin(t * 3) * 0.05 : 0);
    });
  }
  const dolphin = make('sprite-dolphin-santa', 1.5);
  if (dolphin) {
    // Peeks up from behind the left-hand roof slope now and then.
    const bx = -roof.halfRun * 0.55;
    const by = roof.apexY - 0.55 * (roof.apexY - roof.eaveY);
    dolphin.position.set(bx, by - 1.6, -0.5);
    dolphin.rotation.z = 0.2;
    group.add(dolphin);
    actors.push((t) => {
      const c = (t + 4) % 17;
      let k = 0;
      if (c < 1) k = c;
      else if (c < 4.5) k = 1;
      else if (c < 5.3) k = 1 - (c - 4.5) / 0.8;
      const e = k * k * (3 - 2 * k);
      dolphin.position.y = by - 1.6 + e * 1.25;
      dolphin.rotation.z = 0.2 + Math.sin(t * 2.2) * 0.05 * e;
    });
  }
  const cast = { snowman, gift, star, robin };
  return { group, cast, update(t) { for (const a of actors) a(t); } };
}

export async function buildAmbient({ scene, assets, cabinet, tier, renderer }) {
  const dot = softDot();
  const snow = buildSnow(tier.snow, dot);
  const lights = buildLights(cabinet.roof, dot, tier.mobile);
  const sparkles = buildSparkles(dot);
  const roofSnow = buildRoofSnow(cabinet.roof);
  const chars = await buildCharacters(assets, cabinet.roof, tier);
  scene.add(snow, lights.group, sparkles.points, roofSnow, chars.group);

  let time = 0;
  let gust = 0, gustGoal = 0, nextGust = 6;

  function resize() {
    // Point sizes are in world units: scale by the projection so they hold their size at any zoom.
    const h = renderer.domElement.height;
    return h;
  }

  function update(dt, camera) {
    time += dt;
    const scale = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    snow.material.uniforms.uTime.value = time;
    snow.material.uniforms.uScale.value = scale;
    nextGust -= dt;
    if (nextGust < 0) { gustGoal = (Math.random() - 0.5) * 2.4; nextGust = 5 + Math.random() * 9; }
    gust += (gustGoal - gust) * Math.min(1, dt * 0.4);
    snow.material.uniforms.uGust.value = gust;
    lights.haloMat.uniforms.uTime.value = time;
    lights.haloMat.uniforms.uScale.value = scale;
    lights.haloMat.uniforms.uMode.value = Math.sin(time * 0.12) > 0.3 ? 1 : 0;
    lights.lamps.forEach((l, i) => { l.intensity = 4.5 + Math.sin(time * 1.7 + i * 2.1) * 0.9; });
    sparkles.mat.uniforms.uScale.value = scale;
    sparkles.update(dt, time);
    if (!tier.reduced) chars.update(time);
    // A tapped character gives a happy little squash and stretch.
    for (const m of Object.values(chars.cast)) {
      if (!m) continue;
      const k = (time - (m.userData.poked ?? -9)) / 0.7;
      m.scale.y = k >= 0 && k < 1 ? 1 + Math.sin(k * Math.PI * 3) * 0.22 * (1 - k) : 1;
    }
  }

  return { update, resize, sparkle: sparkles.emit, cast: chars.cast, get time() { return time; } };
}
