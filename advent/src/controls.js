import * as THREE from 'three';
import { VIEW_BOUNDS } from './config.js';
import { clamp, damp, lerp, tween, ease } from './anim.js';

// Camera rig for a mostly-frontal object: drag pans, wheel/pinch zooms toward the pointer,
// pushing past the edge (or right-drag) tilts the view, and everything eases.
export function createControls(camera, dom, { reduced = false } = {}) {
  const fovRad = () => THREE.MathUtils.degToRad(camera.fov);
  const cur = { x: 0, y: 1.4, dist: 30, az: 0, pol: 0 };
  const goal = { ...cur };
  const tilt = { az: 0, pol: 0 };         // user tilt, eases back to zero when released
  const hover = { x: 0, y: 0 };
  let enabled = true;
  let cinematic = false;
  let fitDist = 30;
  let onTap = null;
  let time = 0;
  const MIN_DIST = 2.4;

  const centre = {
    x: (VIEW_BOUNDS.minX + VIEW_BOUNDS.maxX) / 2,
    y: (VIEW_BOUNDS.minY + VIEW_BOUNDS.maxY) / 2
  };
  const size = { w: VIEW_BOUNDS.maxX - VIEW_BOUNDS.minX, h: VIEW_BOUNDS.maxY - VIEW_BOUNDS.minY };

  function viewHalf(dist) {
    const hh = dist * Math.tan(fovRad() / 2);
    return { hw: hh * camera.aspect, hh };
  }

  function computeFit() {
    const t = Math.tan(fovRad() / 2);
    const pad = 1.04;
    fitDist = Math.max((size.h * pad) / 2 / t, (size.w * pad) / 2 / (t * camera.aspect));
    return fitDist;
  }

  function clampGoal() {
    goal.dist = clamp(goal.dist, MIN_DIST, fitDist);
    const { hw, hh } = viewHalf(goal.dist);
    const rx = Math.max(0, size.w / 2 - hw * 0.9), ry = Math.max(0, size.h / 2 - hh * 0.9);
    const ox = goal.x, oy = goal.y;
    goal.x = clamp(goal.x, centre.x - rx, centre.x + rx);
    goal.y = clamp(goal.y, centre.y - ry, centre.y + ry);
    return { overX: ox - goal.x, overY: oy - goal.y };
  }

  function apply() {
    const az = cur.az, pol = cur.pol;
    const cp = Math.cos(pol);
    camera.position.set(
      cur.x + cur.dist * Math.sin(az) * cp,
      cur.y + cur.dist * Math.sin(pol),
      cur.dist * Math.cos(az) * cp
    );
    camera.lookAt(cur.x, cur.y, 0);
  }

  // --- pointer input ---
  const pointers = new Map();
  let downInfo = null;
  let pinch = null;
  let orbiting = false;

  const worldPerPixel = () => (2 * cur.dist * Math.tan(fovRad() / 2)) / dom.clientHeight;

  // Where a screen point lands on the z = 0 plane for a given camera state (front-on approximation).
  function planePoint(px, py, state) {
    const { hw, hh } = viewHalf(state.dist);
    const nx = (px / dom.clientWidth) * 2 - 1, ny = 1 - (py / dom.clientHeight) * 2;
    return { x: state.x + nx * hw, y: state.y + ny * hh };
  }

  function zoomAt(px, py, factor) {
    const before = planePoint(px, py, goal);
    goal.dist = clamp(goal.dist * factor, MIN_DIST, fitDist);
    const after = planePoint(px, py, goal);
    goal.x += before.x - after.x;
    goal.y += before.y - after.y;
    clampGoal();
  }

  function onDown(e) {
    if (!enabled || cinematic) return;
    dom.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      downInfo = { x: e.clientX, y: e.clientY, t: performance.now(), moved: 0 };
      orbiting = e.button === 2 || e.ctrlKey || e.shiftKey;
    } else if (pointers.size === 2) {
      downInfo = null;
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
    }
  }

  function onMove(e) {
    const rect = dom.getBoundingClientRect();
    hover.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    hover.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    const p = pointers.get(e.pointerId);
    if (!p || !enabled || cinematic) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 1) {
      if (downInfo) downInfo.moved += Math.abs(dx) + Math.abs(dy);
      if (orbiting) {
        tilt.az = clamp(tilt.az - dx * 0.005, -0.75, 0.75);
        tilt.pol = clamp(tilt.pol + dy * 0.004, -0.4, 0.45);
        return;
      }
      const k = worldPerPixel();
      goal.x -= dx * k;
      goal.y += dy * k;
      const over = clampGoal();
      // Dragging past the edge leans the view instead, like peering round the side.
      tilt.az = clamp(tilt.az + over.overX * 0.09, -0.6, 0.6);
      tilt.pol = clamp(tilt.pol + over.overY * 0.07, -0.32, 0.38);
    } else if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const k = worldPerPixel();
      goal.x -= (mx - pinch.mx) * k;
      goal.y += (my - pinch.my) * k;
      if (d > 0 && pinch.d > 0) zoomAt(mx - rect.left, my - rect.top, pinch.d / d);
      pinch = { d, mx, my };
    }
  }

  function onUp(e) {
    const had = pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 1) downInfo = null;      // a pinch never ends in a tap
    if (!had || !enabled || cinematic) { downInfo = null; return; }
    if (pointers.size === 0 && downInfo && e.type === 'pointerup') {
      const quick = performance.now() - downInfo.t < 450;
      if (downInfo.moved < 10 && quick && !orbiting) {
        const rect = dom.getBoundingClientRect();
        onTap?.({
          x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
          y: -(((e.clientY - rect.top) / rect.height) * 2 - 1)
        });
      }
      downInfo = null;
    }
    orbiting = false;
  }

  function onWheel(e) {
    if (!enabled || cinematic) return;
    e.preventDefault();
    const rect = dom.getBoundingClientRect();
    const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(clamp(dy, -240, 240) * 0.0016));
  }

  function onKey(e) {
    if (!enabled || cinematic) return;
    const step = cur.dist * 0.12;
    if (e.key === 'ArrowLeft') goal.x -= step;
    else if (e.key === 'ArrowRight') goal.x += step;
    else if (e.key === 'ArrowUp') goal.y += step;
    else if (e.key === 'ArrowDown') goal.y -= step;
    else if (e.key === '+' || e.key === '=') goal.dist *= 0.8;
    else if (e.key === '-' || e.key === '_') goal.dist *= 1.25;
    else if (e.key === '0') { home(); return; }
    else return;
    clampGoal();
  }

  dom.addEventListener('pointerdown', onDown);
  dom.addEventListener('pointermove', onMove);
  dom.addEventListener('pointerup', onUp);
  dom.addEventListener('pointercancel', onUp);
  dom.addEventListener('wheel', onWheel, { passive: false });
  dom.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('keydown', onKey);

  function home(instant = false) {
    goal.x = centre.x; goal.y = centre.y; goal.dist = fitDist;
    tilt.az = tilt.pol = 0;
    if (instant) Object.assign(cur, goal, { az: 0, pol: 0 });
  }

  function update(dt) {
    time += dt;
    if (!cinematic) {
      const held = pointers.size > 0;
      if (!held) {
        tilt.az = damp(tilt.az, 0, 1.6, dt);
        tilt.pol = damp(tilt.pol, 0, 1.6, dt);
      }
      // A little life: pointer parallax on desktop and a slow idle sway.
      const sway = reduced ? 0 : 1;
      const zoomK = clamp(cur.dist / fitDist, 0.25, 1);
      goal.az = tilt.az + (-hover.x * 0.07 + Math.sin(time * 0.23) * 0.035 * sway) * zoomK;
      goal.pol = tilt.pol + (hover.y * 0.035 + Math.sin(time * 0.17 + 1.3) * 0.012 * sway) * zoomK;
      const l = 9;
      cur.x = damp(cur.x, goal.x, l, dt);
      cur.y = damp(cur.y, goal.y, l, dt);
      cur.dist = damp(cur.dist, goal.dist, l, dt);
      cur.az = damp(cur.az, goal.az, 5, dt);
      cur.pol = damp(cur.pol, goal.pol, 5, dt);
    }
    apply();
  }

  // Scripted move to an exact state; input is ignored until it finishes.
  async function flyTo(to, dur = 1, easing = ease.inOutCubic) {
    cinematic = true;
    pointers.clear();
    const from = { ...cur };
    const target = { ...from, az: 0, pol: 0, ...to };
    await tween(dur, (k) => {
      cur.x = lerp(from.x, target.x, k);
      cur.y = lerp(from.y, target.y, k);
      // Zoom in log space so the move feels even from far to near.
      cur.dist = Math.exp(lerp(Math.log(from.dist), Math.log(target.dist), k));
      cur.az = lerp(from.az, target.az, k);
      cur.pol = lerp(from.pol, target.pol, k);
    }, easing);
    Object.assign(goal, cur);
    tilt.az = cur.az; tilt.pol = cur.pol;
    cinematic = false;
  }

  // Distance at which a w x h rectangle fills the given fraction of the viewport.
  function distanceToFrame(w, h, fracW = 0.94, fracH = 0.8) {
    const t = Math.tan(fovRad() / 2);
    return Math.max(h / 2 / (t * fracH), w / 2 / (t * camera.aspect * fracW));
  }

  return {
    update,
    flyTo,
    home,
    distanceToFrame,
    resize() { computeFit(); clampGoal(); },
    get state() { return { ...cur }; },
    get fitDist() { return fitDist; },
    get homeState() { return { x: centre.x, y: centre.y, dist: fitDist, az: 0, pol: 0 }; },
    set(state) { Object.assign(cur, state); Object.assign(goal, state); apply(); },
    setGoal(state) { Object.assign(goal, state); clampGoal(); },
    set enabled(v) { enabled = v; if (!v) pointers.clear(); },
    get enabled() { return enabled; },
    set onTap(fn) { onTap = fn; },
    get zoomLevel() { return fitDist / cur.dist; }
  };
}
