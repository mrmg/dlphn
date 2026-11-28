// Layout and per-door settings. Units: 1 = roughly 100px of the original artwork.

export const PITCH_X = 2.03;
export const PITCH_Y = 2.12;
export const DOOR_W = 1.95;
export const DOOR_H = 2.04;
export const DOOR_T = 0.11;        // door slab thickness
export const DEPTH = 1.45;         // cabinet depth
export const SIDE = 0.34;          // side post width beyond the outer doors
export const RAIL = 0.13;          // top/bottom rail beyond the outer doors
export const RELIEF = 0.085;       // how far the carving stands out of a door
export const ART_BASE = '/advent/art/';

// Rows top to bottom, as on the original artwork.
const GRID = [
  [17, 4, 22, 9, 13],
  [6, 20, 23, 15, 24],
  [11, 8, 25, 3, 18],
  [1, 14, 7, 21, 5],
  [2, 19, 12, 16, 10]
];

// How each door opens. See door-anims.js.
const VARIANT = {
  1: 'swing', 2: 'spring', 3: 'creak', 4: 'fall', 5: 'swingRight',
  6: 'creak', 7: 'flyoff', 8: 'flap', 9: 'knock', 10: 'drawbridge',
  11: 'swing', 12: 'flap', 13: 'spring', 14: 'dangle', 15: 'swingRight',
  16: 'spring', 17: 'dangle', 18: 'rocket', 19: 'swing', 20: 'knock',
  21: 'fall', 22: 'swingRight', 23: 'drawbridge', 24: 'jingle', 25: 'grand'
};

const HINGE = {
  swingRight: 'right', jingle: 'right', drawbridge: 'bottom', flap: 'top'
};

export const HERO_W = 1.76;
export const HERO_H = 2.64;

export function buildLayout() {
  const doors = [];
  const midTop = PITCH_Y + DOOR_H / 2;                 // top edge of the row above the hero door
  const squeezed = midTop - (HERO_H / 2 + 0.08);       // height left for doors 23 and 7
  GRID.forEach((row, r) => {
    row.forEach((day, c) => {
      const d = {
        day,
        cx: (c - 2) * PITCH_X,
        cy: (2 - r) * PITCH_Y,
        w: DOOR_W,
        h: DOOR_H,
        v0: 0, v1: 1,                                   // vertical slice of the artwork used
        variant: VARIANT[day],
        hinge: HINGE[VARIANT[day]] || 'left'
      };
      if (day === 25) { d.w = HERO_W; d.h = HERO_H; d.hero = true; }
      if (c === 2 && (r === 1 || r === 3)) {
        d.h = squeezed;
        d.cy = (r === 1 ? 1 : -1) * (midTop - squeezed / 2);
        d.v0 = 0.035; d.v1 = 0.965;                    // trim the plain outer margin, so the art is barely squashed
      }
      doors.push(d);
    });
  });
  return doors;
}

export const BODY = {
  halfW: 2 * PITCH_X + DOOR_W / 2 + SIDE,
  halfH: 2 * PITCH_Y + DOOR_H / 2 + RAIL
};

// Pediment art is 2048x571.
export const PEDIMENT = { w: 11.75, aspect: 2048 / 571, relief: 0.2 };

// What the camera frames at rest.
export const VIEW_BOUNDS = { minX: -6.3, maxX: 6.3, minY: -7.5, maxY: 9.0 };

export function detectTier() {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 900;
  const lowMem = navigator.deviceMemory && navigator.deviceMemory <= 4;
  const mobile = (coarse && small) || lowMem;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    mobile,
    reduced,
    texSuffix: mobile ? '@512' : '',
    doorSegs: mobile ? 56 : 96,
    dpr: Math.min(window.devicePixelRatio || 1, mobile ? 2 : 2),
    shadowSize: mobile ? 1024 : 2048,
    snow: reduced ? 150 : mobile ? 450 : 1000
  };
}
