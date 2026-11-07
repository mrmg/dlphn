// Personal best handling (localStorage; never guess a value on failure).

// v2: course geometry changed (5 → 6 hurdles, longer track) so v1 bests are
// not comparable — start fresh rather than carry over a shorter-course time.
const KEY = 'dlphn.hurdles.best.v2';

export function getBest() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw == null) return null;
    const v = parseFloat(raw);
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

export function saveBest(seconds) {
  const prev = getBest();
  const isBest = prev == null || seconds < prev;
  if (isBest) {
    try {
      localStorage.setItem(KEY, String(seconds));
    } catch {
      /* storage unavailable — play on without persistence */
    }
  }
  return isBest;
}
