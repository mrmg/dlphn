import { GAME_H, GAME_W } from './frame.js';

// The GAMES link and the arcade buttons are HTML, painted over the canvas.
// On a tall phone the canvas fills the screen, so scene content has to sit
// between them. Sizes are CSS pixels; callers convert with the game height.
const GAMES_CSS = 52;
const BUTTONS_CSS = 150;

function chrome(view, screenH) {
  const toCanvas = GAME_H / Math.max(screenH, 1);
  return {
    top: view.y + GAMES_CSS * toCanvas,
    bottom: view.y + view.h - BUTTONS_CSS * toCanvas
  };
}

function wrapLineCount(text, charsPerLine) {
  const words = text.split(' ');
  let lines = 1;
  let col = 0;
  for (const word of words) {
    const need = (col === 0 ? 0 : 1) + word.length;
    if (col > 0 && col + need > charsPerLine) {
      lines += 1;
      col = word.length;
    } else {
      col += need;
    }
  }
  return lines;
}

export function titleLayout(view, screenH, message) {
  if (view.w >= GAME_W - 1) {
    return {
      compact: false,
      title: { x: 640, y: 118, fontSize: 72, stroke: 12 },
      subtitle: { x: 640, y: 178, fontSize: 14 },
      kid: { x: 280, y: 210, scale: 1.6, originY: 1 },
      dolphin: { x: 1000, y: 210, scale: 1.6, originY: 1 },
      panel: { x: 640, y: 322, w: 880, h: 150 },
      message: { x: 640, y: 322, fontSize: 13, wrap: 800 },
      best: { x: 640, y: 428, fontSize: 14 },
      play: { x: 640, y: 520, w: 300, h: 84, fontSize: 32 },
      hint: { x: 640, y: 640, fontSize: 11, visible: true }
    };
  }

  const cx = view.x + view.w / 2;
  const inner = view.w - 32;
  const band = chrome(view, screenH);
  const titleSize = Math.min(34, Math.floor((inner - 12) / 7));
  const subSize = Math.min(11, Math.floor((inner - 8) / 21));
  const msgSize = 11;
  const lineSpacing = 6;
  const wrap = inner - 24;
  const lines = wrapLineCount(message, Math.max(8, Math.floor(wrap / msgSize)));
  const msgH = lines * (msgSize + lineSpacing);
  const panelH = msgH + 36;
  const athleteScale = Math.min(1.45, (inner - 12) / 192);
  const athleteH = 96 * athleteScale;

  let y = band.top + titleSize * 0.5 + 6;
  const title = { x: cx, y, fontSize: titleSize, stroke: 8, w: titleSize * 7 + 8, h: titleSize };
  y += titleSize * 0.5 + 12 + subSize * 0.5;
  const subtitle = { x: cx, y, fontSize: subSize, w: subSize * 21, h: subSize };
  y += subSize * 0.5 + 10 + athleteH;
  const feet = y;
  const offset = athleteH / 2 + 6;
  const kid = { x: cx - offset, y: feet, scale: athleteScale, w: athleteH, h: athleteH, originY: 1 };
  const dolphin = { x: cx + offset, y: feet, scale: athleteScale, w: athleteH, h: athleteH, originY: 1 };
  y = feet + 18 + panelH / 2;
  const panel = { x: cx, y, w: inner, h: panelH };
  const messageBox = { x: cx, y, fontSize: msgSize, wrap, w: wrap, h: msgH };
  y += panelH / 2 + 18;
  const bestSize = 12;
  const best = { x: cx, y, fontSize: bestSize, w: bestSize * 16, h: bestSize };
  const playH = 64;
  y += bestSize * 0.5 + 16 + playH / 2;
  const play = { x: cx, y, w: Math.min(260, inner), h: playH, fontSize: 22 };

  return {
    compact: true,
    limit: band.bottom,
    title,
    subtitle,
    kid,
    dolphin,
    panel,
    message: messageBox,
    best,
    play,
    hint: { x: cx, y: band.bottom, fontSize: 11, visible: false, w: 0, h: 0 }
  };
}

export function resultLayout(view, screenH) {
  if (view.w >= GAME_W - 1) {
    return {
      compact: false,
      headline: { x: 640, y: 120, fontSize: 56, stroke: 12 },
      panel: { x: 640, y: 268, w: 560, h: 150 },
      you: { x: 420, y: 224, fontSize: 22, originX: 0 },
      dash: { x: 420, y: 278, fontSize: 22, originX: 0 },
      best: { x: 420, y: 332, fontSize: 16, originX: 0 },
      newBest: { x: 640, y: 388, fontSize: 24, stroke: 8 },
      kid: { x: 300, y: 560, scale: 1.8, originY: 1 },
      dolphin: { x: 980, y: 560, scale: 1.8, originY: 1 },
      again: { x: 430, y: 520, w: 320, h: 76, fontSize: 20 },
      title: { x: 850, y: 520, w: 320, h: 76, fontSize: 20 }
    };
  }

  const cx = view.x + view.w / 2;
  const inner = view.w - 32;
  const band = chrome(view, screenH);
  const headSize = Math.min(26, Math.floor((inner - 20) / 10));
  let y = band.top + headSize * 0.5 + 4;
  const headline = { x: cx, y, fontSize: headSize, stroke: 6, w: headSize * 10 + 6, h: headSize };

  const row = 30;
  const panelH = row * 3 + 24;
  y += headSize * 0.5 + 14 + panelH / 2;
  const panel = { x: cx, y, w: inner, h: panelH };
  const textX = cx - inner / 2 + 16;
  const textW = inner - 32;
  const you = { x: textX, y: panel.y - row, fontSize: 16, w: textW, h: 18, originX: 0 };
  const dash = { x: textX, y: panel.y, fontSize: 16, w: textW, h: 18, originX: 0 };
  const best = { x: textX, y: panel.y + row, fontSize: 14, w: textW, h: 16, originX: 0 };

  const nbSize = 13;
  y = panel.y + panelH / 2 + 16 + nbSize / 2;
  const newBest = { x: cx, y, fontSize: nbSize, stroke: 4, w: nbSize * 14 + 4, h: nbSize };

  const athleteScale = Math.min(1.55, (inner - 12) / 192);
  const athleteH = 96 * athleteScale;
  const btnH = 58;
  const btnGap = 12;
  let feet = y + nbSize / 2 + 12 + athleteH;
  let againY = feet + 16 + btnH / 2;
  let titleY = againY + btnH / 2 + btnGap + btnH / 2;
  const overflow = titleY + btnH / 2 + 6 - band.bottom;
  if (overflow > 0) {
    feet -= overflow;
    againY -= overflow;
    titleY -= overflow;
  }
  const offset = athleteH / 2 + 6;
  const kid = { x: cx - offset, y: feet, scale: athleteScale, w: athleteH, h: athleteH, originY: 1 };
  const dolphin = { x: cx + offset, y: feet, scale: athleteScale, w: athleteH, h: athleteH, originY: 1 };

  return {
    compact: true,
    limit: band.bottom,
    headline,
    panel,
    you,
    dash,
    best,
    newBest,
    kid,
    dolphin,
    again: { x: cx, y: againY, w: inner, h: btnH, fontSize: 16 },
    title: { x: cx, y: titleY, w: inner, h: btnH, fontSize: 16 }
  };
}
