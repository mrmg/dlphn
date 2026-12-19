// Reception's game strip on the home page (index.html #quizPromo) holds one link per game, newest
// first. The newest whose day has come (data-from, midnight UK time, which is UTC in winter) shows;
// with none due, the last (oldest) one does.
export function pickQuizPromo(links, now = Date.now()) {
  const due = links.filter((a) => !a.dataset.from || Date.parse(`${a.dataset.from}T00:00:00Z`) <= now);
  return due[0] || links[links.length - 1] || null;
}

/** The localStorage key that remembers a family closed this game's strip. */
export function quizPromoKey(game) {
  // The Movie Quiz keeps the key it had, so a strip already closed stays closed.
  return !game || game === 'emoji-quiz' ? 'dlphn:quiz-promo-dismissed-2026' : `dlphn:quiz-promo-dismissed-${game}`;
}
