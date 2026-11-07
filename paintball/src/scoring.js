// Pure game logic for Splat Range — no Phaser, no DOM, unit-testable.

// Combo is the number of consecutive hits; every 3rd chained hit raises the multiplier (max x5).
export function multiplier(combo) {
  return Math.min(5, 1 + Math.floor(Math.max(0, combo) / 3));
}

// Adding a successful hit: base 10 points times the multiplier AFTER the hit joins the combo.
export function addScore(score, combo) {
  return score + 10 * multiplier(combo);
}

export function accuracy(hits, shots) {
  if (!shots) return 0;
  return Math.round((hits / shots) * 100);
}

export function rank(score, acc) {
  if (score >= 400 && acc >= 85) return 'SPLAT MASTER';
  if (score >= 250) return 'PAINT STORM';
  if (score >= 120) return 'SPLAT ARTIST';
  return 'ROOKIE';
}

const BEST_KEY = 'splat-range-best';

// storage-like: anything with getItem/setItem (localStorage in the browser, fakes in tests).
export function readBest(storage) {
  try {
    return Number(storage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0;
  }
}

export function writeBest(storage, score) {
  const best = Math.max(readBest(storage), score);
  try {
    storage.setItem(BEST_KEY, String(best));
  } catch { /* private mode etc. — best simply stays in-memory for this round */ }
  return best;
}
