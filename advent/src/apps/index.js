// Games that can sit behind a door instead of a photo or video. A door's vault index names one
// ("app": "carol-quiz", from meta.json; see scripts/advent-vault-lib.mjs). Each game loads only when
// its door is opened, so the calendar itself stays light.
//
// A game module exports mount(host, { day }) -> { destroy() }.

const APPS = {
  'carol-quiz': () => import('./carol-quiz.js'),
  'emoji-quiz': () => import('./emoji-quiz.js'),
  'fuzzy-films': () => import('./fuzzy-quiz.js'),
};

export function hasApp(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(APPS, id);
}

export async function loadApp(id) {
  if (!hasApp(id)) throw new Error(`unknown app: ${id}`);
  return APPS[id]();
}
