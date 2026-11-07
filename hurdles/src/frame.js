// Every hurdles screen is drawn in a 1280×720 world. On a tall phone, fitting
// that whole frame into the width leaves a short strip. A tight frame instead
// fills the screen height and crops the left and right.
export const GAME_W = 1280;
export const GAME_H = 720;

// Share of the visible width kept in front of the runner. Less lookahead is
// harder, which is the accepted cost of seeing the sprites up close.
export const LOOKAHEAD = 0.62;

export function letterboxHeight(screenW, screenH) {
  return Math.min(screenH, screenW * GAME_H / GAME_W);
}

// True when fitting the 16:9 frame would leave a large empty band above and
// below the race (portrait phones, and tall tablets).
export function needsTightFrame(screenW, screenH) {
  if (screenW <= 0 || screenH <= 0) return false;
  return letterboxHeight(screenW, screenH) < screenH * 0.72;
}

// The rectangle of the 1280×720 canvas that stays on screen once the tall
// frame is cropped. Desktop keeps the full canvas.
export function visibleCanvasRect(screenW, screenH) {
  if (!needsTightFrame(screenW, screenH)) {
    return { x: 0, y: 0, w: GAME_W, h: GAME_H };
  }
  const scale = Math.max(screenW / GAME_W, screenH / GAME_H);
  const w = screenW / scale;
  const h = screenH / scale;
  return {
    x: (GAME_W - w) / 2,
    y: (GAME_H - h) / 2,
    w,
    h
  };
}

// Canvas x where the runner should sit: toward the left of the visible
// window, so most of what remains is track ahead.
export function followScreenX(view) {
  return view.x + view.w * (1 - LOOKAHEAD);
}

// Keep the scale mode matched to the window. Pass Phaser's FIT and ENVELOP
// constants so this module does not import Phaser (the tests don't either).
// Changing mode after boot only takes effect if the display size's aspect
// mode is updated too; refresh() alone leaves the old letterbox.
export function syncFrame(scale, modes) {
  const tight = needsTightFrame(window.innerWidth, window.innerHeight);
  const mode = tight ? modes.envelop : modes.fit;
  if (scale.scaleMode !== mode || scale.displaySize.aspectMode !== mode) {
    scale.scaleMode = mode;
    scale.displaySize.setAspectMode(mode);
    scale.refresh();
  }
  return { tight, view: visibleCanvasRect(window.innerWidth, window.innerHeight) };
}
