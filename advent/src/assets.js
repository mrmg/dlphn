import * as THREE from 'three';
import { ART_BASE } from './config.js';

const loader = new THREE.TextureLoader();

export function createAssets(renderer, tier, onProgress) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  let total = 0, done = 0;
  const bump = () => { done++; onProgress?.(done / Math.max(1, total)); };

  function texture(file, { srgb = true, repeat = false, optional = false } = {}) {
    total++;
    return new Promise((resolve, reject) => {
      loader.load(ART_BASE + file, (t) => {
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = maxAniso;
        if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
        bump();
        resolve(t);
      }, undefined, () => {
        bump();
        if (optional) resolve(null);
        else reject(new Error('Could not load ' + file));
      });
    });
  }

  // Height maps are read on the CPU and baked into the mesh, so they never reach the GPU.
  function height(file) {
    total++;
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const px = ctx.getImageData(0, 0, c.width, c.height).data;
        const data = new Float32Array(c.width * c.height);
        // Stored as (h + 0.25) / 1.25, see tools/build-art.py.
        for (let i = 0; i < data.length; i++) data[i] = (px[i * 4] / 255) * 1.25 - 0.25;
        bump();
        resolve({ w: c.width, h: c.height, data });
      };
      img.onerror = () => { bump(); reject(new Error('Could not load ' + file)); };
      img.src = ART_BASE + file;
    });
  }

  const pad = (n) => String(n).padStart(2, '0');

  return {
    texture,
    height,
    door(day) {
      const n = pad(day);
      return Promise.all([
        texture(`door-${n}${tier.texSuffix}.webp`),
        texture(`door-${n}-n.webp`, { srgb: false }),
        height(`door-${n}-h.png`)
      ]).then(([map, normalMap, hmap]) => ({ map, normalMap, hmap }));
    },
    // Swap in the full-size colour texture for one door (used when zoomed in on phones).
    doorFull(day) {
      return texture(`door-${pad(day)}.webp`);
    }
  };
}

// Bilinear sample of a height map at uv (v = 0 at the bottom, like texture coordinates).
export function sampleHeight(hmap, u, v) {
  const x = Math.min(hmap.w - 1, Math.max(0, u * (hmap.w - 1)));
  const y = Math.min(hmap.h - 1, Math.max(0, (1 - v) * (hmap.h - 1)));
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(hmap.w - 1, x0 + 1), y1 = Math.min(hmap.h - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const d = hmap.data;
  const a = d[y0 * hmap.w + x0], b = d[y0 * hmap.w + x1];
  const c = d[y1 * hmap.w + x0], e = d[y1 * hmap.w + x1];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + e * fx) * fy;
}

// A plane whose vertices are pushed out by the height map. Normals stay flat on purpose:
// the normal map carries the shading, the geometry carries silhouette and parallax.
export function reliefPlane(w, h, segX, segY, hmap, depth, { v0 = 0, v1 = 1, sealEdge = true } = {}) {
  const geo = new THREE.PlaneGeometry(w, h, segX, segY);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i);
    const v = v0 + uv.getY(i) * (v1 - v0);
    uv.setY(i, v);
    const ix = i % (segX + 1), iy = Math.floor(i / (segX + 1));
    const edge = sealEdge && (ix === 0 || iy === 0 || ix === segX || iy === segY);
    pos.setZ(i, edge ? 0 : Math.max(0, sampleHeight(hmap, u, v)) * depth);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}
