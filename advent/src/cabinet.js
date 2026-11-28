import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BODY, DEPTH, PEDIMENT } from './config.js';
import { reliefPlane } from './assets.js';

// The carcass: one extruded slab with a hole per door, so every cubby has real walls.
function carcassGeometry(layout) {
  const { halfW, halfH } = BODY;
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, -halfH);
  shape.lineTo(halfW, -halfH);
  shape.lineTo(halfW, halfH);
  shape.lineTo(-halfW, halfH);
  shape.closePath();
  const clear = 0.012;
  for (const d of layout) {
    const x0 = d.cx - d.w / 2 - clear, x1 = d.cx + d.w / 2 + clear;
    const y0 = d.cy - d.h / 2 - clear, y1 = d.cy + d.h / 2 + clear;
    const hole = new THREE.Path();
    hole.moveTo(x0, y0);
    hole.lineTo(x0, y1);
    hole.lineTo(x1, y1);
    hole.lineTo(x1, y0);
    hole.closePath();
    shape.holes.push(hole);
  }
  const bevel = 0.022;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: DEPTH - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 1
  });
  // Extrusion spans z = -bevel .. depth + bevel; move it so the front face sits at z = 0.
  geo.translate(0, 0, -(DEPTH - bevel * 2) - bevel);
  return geo;
}

// World-space wood UVs so the grain is continuous and the same scale everywhere.
function woodUV(geo, scale = 0.28) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    let u, v;
    if (az >= ax && az >= ay) { u = x; v = y; }
    else if (ax >= ay) { u = z; v = y; }
    else { u = x; v = z; }
    uv[i * 2] = u * scale;
    uv[i * 2 + 1] = v * scale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function box(w, h, d, r = 0.035) {
  return woodUV(new RoundedBoxGeometry(w, h, d, 3, r));
}

export async function buildCabinet({ assets, tier, layout }) {
  const group = new THREE.Group();
  const s = tier.texSuffix;
  const [woodMap, woodN, pedMap, pedN, pedH] = await Promise.all([
    assets.texture(`wood${s}.webp`, { repeat: true }),
    assets.texture('wood-n.webp', { srgb: false, repeat: true }),
    assets.texture(`pediment${s}.webp`),
    assets.texture('pediment-n.webp', { srgb: false }),
    assets.height('pediment-h.png')
  ]);

  const wood = new THREE.MeshStandardMaterial({
    map: woodMap, normalMap: woodN, normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.66, metalness: 0
  });
  const woodDark = wood.clone();
  woodDark.color.set(0x8a6a50);
  const redPaint = wood.clone();
  redPaint.color.set(0xb5382e);
  redPaint.roughness = 0.58;

  // Carcass
  const carcass = new THREE.Mesh(woodUV(carcassGeometry(layout)), wood);
  carcass.castShadow = carcass.receiveShadow = true;
  group.add(carcass);

  // Back panel behind every cubby
  const back = new THREE.Mesh(box(BODY.halfW * 2, BODY.halfH * 2, 0.12, 0.02), woodDark);
  back.position.z = -DEPTH - 0.06;
  back.receiveShadow = true;
  group.add(back);

  // Plinth: a moulding and a wider shelf below it
  const plinthA = new THREE.Mesh(box(BODY.halfW * 2 + 0.34, 0.3, DEPTH + 0.36), wood);
  plinthA.position.set(0, -BODY.halfH - 0.15, -DEPTH / 2 + 0.06);
  const plinthB = new THREE.Mesh(box(BODY.halfW * 2 + 2.3, 0.2, DEPTH + 1.0, 0.05), wood);
  plinthB.position.set(0, -BODY.halfH - 0.4, -DEPTH / 2 + 0.26);
  for (const m of [plinthA, plinthB]) { m.castShadow = m.receiveShadow = true; group.add(m); }

  // Pediment: relief artwork on the front, solid gable and roof slabs behind it for volume
  const pedW = PEDIMENT.w, pedHgt = pedW / PEDIMENT.aspect;
  const pedY0 = BODY.halfH - 0.02;
  const pedGeo = reliefPlane(pedW, pedHgt, tier.mobile ? 200 : 320, tier.mobile ? 56 : 90, pedH, PEDIMENT.relief, { sealEdge: false });
  const pedMat = new THREE.MeshStandardMaterial({
    map: pedMap, normalMap: pedN, alphaTest: 0.5, roughness: 0.62, metalness: 0
  });
  const ped = new THREE.Mesh(pedGeo, pedMat);
  ped.position.set(0, pedY0 + pedHgt / 2, 0.13);
  ped.castShadow = true;
  ped.receiveShadow = true;
  ped.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking, map: pedMap, alphaTest: 0.5
  });
  group.add(ped);

  // Roof line taken from the artwork: apex at the top centre, eaves about 58% of the way down.
  const apexY = pedY0 + pedHgt * 0.985;
  const eaveY = pedY0 + pedHgt * 0.36;
  const halfRun = pedW / 2 - 0.05;
  const slope = Math.atan2(apexY - eaveY, halfRun);
  const slabLen = Math.hypot(halfRun, apexY - eaveY) + 0.1;
  const roofDepth = DEPTH + 0.5;
  const slabT = 0.24;
  for (const sgn of [-1, 1]) {
    const slab = new THREE.Mesh(box(slabLen, slabT, roofDepth, 0.04), redPaint);
    slab.rotation.z = -sgn * slope;
    const mx = sgn * halfRun / 2, my = (apexY + eaveY) / 2;
    // Sit the slab so its top surface follows the painted roof edge.
    slab.position.set(mx + sgn * Math.sin(slope) * slabT * 0.5 * 0, my - Math.cos(slope) * slabT * 0.5, -roofDepth / 2 + 0.1);
    slab.castShadow = slab.receiveShadow = true;
    group.add(slab);
  }
  const gable = new THREE.Shape();
  gable.moveTo(-halfRun + 0.5, pedY0);
  gable.lineTo(halfRun - 0.5, pedY0);
  gable.lineTo(halfRun - 0.5, eaveY - 0.25);
  gable.lineTo(0, apexY - 0.3);
  gable.lineTo(-halfRun + 0.5, eaveY - 0.25);
  gable.closePath();
  const gableMesh = new THREE.Mesh(
    woodUV(new THREE.ExtrudeGeometry(gable, { depth: DEPTH + 0.1, bevelEnabled: false }).translate(0, 0, -DEPTH - 0.05)),
    wood
  );
  gableMesh.castShadow = true;
  group.add(gableMesh);

  return {
    group, wood, woodDark, pediment: ped,
    roof: { apexY, eaveY, halfRun, slope, frontZ: 0.13 },
    top: pedY0 + pedHgt
  };
}

// The wall the cabinet hangs on: a deep evergreen with a warm pool of light behind the cabinet.
export function buildWall() {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#0d2233';
  g.fillRect(0, 0, 1024, 1024);
  const pool = g.createRadialGradient(512, 470, 40, 512, 512, 620);
  pool.addColorStop(0, '#3f7a70');
  pool.addColorStop(0.3, '#255a5a');
  pool.addColorStop(0.62, '#153a48');
  pool.addColorStop(1, '#0a1c2c');
  g.fillStyle = pool;
  g.fillRect(0, 0, 1024, 1024);
  // Fine plaster grain so the wall is not a flat gradient.
  const img = g.getImageData(0, 0, 1024, 1024);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 9;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, metalness: 0 });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mat);
  wall.position.set(0, 1.4, -DEPTH - 0.13);
  wall.receiveShadow = true;
  return wall;
}
