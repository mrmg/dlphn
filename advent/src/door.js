import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { DOOR_T, DEPTH, RELIEF } from './config.js';
import { reliefPlane } from './assets.js';

let brassMat = null;
function brass() {
  if (!brassMat) {
    brassMat = new THREE.MeshStandardMaterial({ color: 0xf0c060, metalness: 1, roughness: 0.3, envMapIntensity: 2.6, emissive: 0x4a3208, emissiveIntensity: 0.55 });
  }
  return brassMat;
}

// Knob and two hinges as one mesh. Built for a left hinge, then turned to suit.
function hardwareGeometry(w, h, hinge) {
  const parts = [];
  const vertical = hinge === 'left' || hinge === 'right';
  const along = vertical ? h : w;      // length of the hinged edge
  const across = vertical ? w : h;     // hinge edge to free edge

  // Hinges on the hinged edge: barrel, two knuckle rings and a leaf plate
  for (const sgn of [-1, 1]) {
    const y = sgn * along * 0.3;
    const hx = -across / 2 + 0.004;
    parts.push(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 14).translate(hx, y, 0.03));
    parts.push(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 14).translate(hx, y + 0.07, 0.03));
    parts.push(new THREE.CylinderGeometry(0.036, 0.036, 0.05, 14).translate(hx, y - 0.07, 0.03));
    parts.push(new THREE.SphereGeometry(0.03, 10, 8).translate(hx, y + 0.125, 0.03));
    parts.push(new THREE.SphereGeometry(0.03, 10, 8).translate(hx, y - 0.125, 0.03));
    parts.push(new RoundedBoxGeometry(0.15, 0.2, 0.016, 2, 0.006).translate(hx + 0.085, y, 0.008));
  }
  // Turn the left-hinge layout into the requested side.
  const turn = { left: 0, right: Math.PI, bottom: Math.PI / 2, top: -Math.PI / 2 }[hinge];
  for (const g of parts) g.rotateZ(turn);
  // Knob: always at mid-height on a side edge, clear of the number plaque. Stem, collar and ball.
  const kx = (hinge === 'right' ? -1 : 1) * (w / 2 - 0.135);
  parts.push(new THREE.CylinderGeometry(0.03, 0.036, 0.09, 14).rotateX(Math.PI / 2).translate(kx, 0, 0.055));
  parts.push(new THREE.CylinderGeometry(0.058, 0.064, 0.022, 20).rotateX(Math.PI / 2).translate(kx, 0, 0.018));
  parts.push(new THREE.SphereGeometry(0.078, 22, 16).scale(1, 1, 0.86).translate(kx, 0, 0.128));
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

export class Door {
  constructor(spec, art, materials, tier) {
    Object.assign(this, spec);              // day, cx, cy, w, h, variant, hinge, hero, v0, v1
    this.isOpen = false;
    this.gone = false;                      // fell or flew off
    this.busy = false;
    this.angle = 0;

    // pivot (at the hinged edge) > swing (hinge rotation) > sag (broken-hinge droop) > body (centred door)
    this.pivot = new THREE.Group();
    this.swing = new THREE.Group();
    this.sag = new THREE.Group();
    this.body = new THREE.Group();
    this.pivot.add(this.swing);
    this.swing.add(this.sag);
    this.sag.add(this.body);

    const hw = this.w / 2, hh = this.h / 2;
    const off = { left: [-hw, 0], right: [hw, 0], bottom: [0, -hh], top: [0, hh] }[this.hinge];
    this.pivot.position.set(this.cx + off[0], this.cy + off[1], 0);
    // The sag pivot sits at the lower hinge, so a door hanging off one hinge droops about it.
    const sagAt = this.hinge === 'left' ? [0, -this.h * 0.3] : this.hinge === 'right' ? [0, -this.h * 0.3] : [0, 0];
    this.sag.position.set(sagAt[0], sagAt[1], 0);
    this.body.position.set(-off[0] - sagAt[0], -off[1] - sagAt[1], 0);
    this.homeBody = this.body.position.clone();

    const slab = new THREE.Mesh(new RoundedBoxGeometry(this.w, this.h, DOOR_T, 2, 0.02), materials.wood);
    slab.position.z = -DOOR_T / 2 - 0.002;
    slab.castShadow = slab.receiveShadow = true;

    const segX = tier.doorSegs;
    const segY = Math.round(segX * (this.h / this.w));
    this.faceMat = new THREE.MeshStandardMaterial({
      map: art.map, normalMap: art.normalMap, normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.6, metalness: 0
    });
    const face = new THREE.Mesh(
      reliefPlane(this.w, this.h, segX, segY, art.hmap, this.hero ? RELIEF * 1.25 : RELIEF, { v0: this.v0, v1: this.v1 }),
      this.faceMat
    );
    face.castShadow = face.receiveShadow = true;

    const hardware = new THREE.Mesh(hardwareGeometry(this.w, this.h, this.hinge), brass());
    hardware.castShadow = true;

    this.body.add(slab, face, hardware);
    for (const m of [slab, face, hardware]) m.userData.door = this;
    this.hitTargets = [slab, face];

    // Inside the cubby: the back wall that carries the picture, and a glow that spills out on opening.
    this.cubby = new THREE.Group();
    this.cubby.position.set(this.cx, this.cy, 0);
    this.backMat = new THREE.MeshBasicMaterial({ map: materials.teaser, color: 0x9a9a9a });
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(this.w - 0.02, this.h - 0.02), this.backMat);
    this.back.position.z = -DEPTH + 0.02;
    this.back.userData.door = this;
    this.picMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, toneMapped: false });
    this.pic = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.picMat);
    this.pic.position.z = -DEPTH + 0.035;
    this.pic.visible = false;
    this.pic.userData.door = this;
    this.glowMat = new THREE.MeshBasicMaterial({
      map: materials.glow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false, color: 0xffd9a0
    });
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(this.w * 1.9, this.h * 1.9), this.glowMat);
    this.glow.position.z = 0.02;
    this.glow.renderOrder = 5;
    this.cubby.add(this.back, this.pic, this.glow);
    this.hitTargets.push(this.back, this.pic);
    this.picSize = { w: this.w - 0.16, h: this.h - 0.16 };
  }

  addTo(parent) {
    this.parent = parent;
    parent.add(this.pivot, this.cubby);
  }

  // Hinge angle in radians, 0 = shut, positive = opening outwards whatever the hinge side.
  setAngle(a) {
    this.angle = a;
    if (this.hinge === 'left') this.swing.rotation.y = -a;
    else if (this.hinge === 'right') this.swing.rotation.y = a;
    else if (this.hinge === 'bottom') this.swing.rotation.x = a;
    else this.swing.rotation.x = -a;
  }

  setGlow(k) {
    this.glowMat.opacity = k;
    this.glow.visible = k > 0.003;
  }

  // Put a picture on the cubby's back wall, fitted inside it. Returns the fitted size.
  setPicture(texture, aspect) {
    const maxW = this.w - 0.16, maxH = this.h - 0.16;
    let pw = maxW, ph = pw / aspect;
    if (ph > maxH) { ph = maxH; pw = ph * aspect; }
    this.pic.scale.set(pw, ph, 1);
    this.picMat.map = texture;
    this.picMat.needsUpdate = true;
    this.pic.visible = true;
    this.picSize = { w: pw, h: ph };
    return this.picSize;
  }

  // World-space centre of the picture, for the camera.
  get picCentre() {
    return new THREE.Vector3(this.cx, this.cy, -DEPTH + 0.035);
  }

  get knobWorld() {
    return new THREE.Vector3(this.cx + (this.hinge === 'right' ? -1 : 1) * (this.w / 2 - 0.135), this.cy, 0.15);
  }

  // Final resting pose without animation (used for doors opened on an earlier visit).
  setOpenInstant(rest) {
    this.isOpen = true;
    if (rest.gone) {
      this.gone = true;
      this.pivot.visible = false;
    } else {
      this.setAngle(rest.angle);
      this.sag.rotation.z = rest.sag || 0;
    }
  }

  reset() {
    this.isOpen = false;
    this.gone = false;
    this.busy = false;
    if (this.body.parent !== this.sag) this.sag.add(this.body);
    this.body.position.copy(this.homeBody);
    this.body.rotation.set(0, 0, 0);
    this.body.scale.set(1, 1, 1);
    this.body.visible = true;
    this.sag.rotation.set(0, 0, 0);
    this.pivot.visible = true;
    this.setAngle(0);
    this.setGlow(0);
  }
}

// Shared textures for cubby interiors.
export function cubbyTextures() {
  // Teaser: deep red velvet with a gold star, shown until the picture arrives.
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const bg = g.createRadialGradient(128, 128, 10, 128, 128, 180);
  bg.addColorStop(0, '#8d2320');
  bg.addColorStop(1, '#3d0c10');
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 256);
  g.translate(128, 132);
  g.fillStyle = '#e9bd5b';
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 22 : 52, a = -Math.PI / 2 + (i * Math.PI) / 5;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
  g.fill();
  const teaser = new THREE.CanvasTexture(c);
  teaser.colorSpace = THREE.SRGBColorSpace;

  const c2 = document.createElement('canvas');
  c2.width = c2.height = 128;
  const g2 = c2.getContext('2d');
  const gl = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  gl.addColorStop(0, 'rgba(255,255,255,1)');
  gl.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  gl.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = gl;
  g2.fillRect(0, 0, 128, 128);
  const glow = new THREE.CanvasTexture(c2);
  return { teaser, glow };
}
