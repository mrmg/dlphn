// Days-until-Christmas pill in the header. Counts London calendar days; after 25 Dec it counts to next year.
import { londonDateKey } from './looking-ahead.js';

export function daysUntilChristmas(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const today = Date.UTC(y, m - 1, d);
  let target = Date.UTC(y, 11, 25);
  if (today > target) target = Date.UTC(y + 1, 11, 25);
  return Math.round((target - today) / 86400000);
}

const TREE = '<svg viewBox="0 0 24 24" aria-hidden="true">'
  + '<path fill="#3fbf7f" d="M12 4.2 6.6 11h2.5l-4 5.4h3L4.6 21h14.8l-3.5-4.6h3l-4-5.4h2.5z"/>'
  + '<rect x="10.8" y="21" width="2.4" height="2.2" rx=".4" fill="#9a6a45"/>'
  + '<circle cx="10.2" cy="13.6" r="1" fill="#ff5d5d"/><circle cx="14.3" cy="17.9" r="1" fill="#ffd36b"/><circle cx="13.6" cy="9.6" r=".85" fill="#6ec3ff"/><circle cx="9" cy="18.6" r=".85" fill="#ff5d5d"/>'
  + '<path class="xmas-star" fill="#ffd36b" d="m12 .5 1 2.1 2.3.3-1.7 1.6.4 2.3L12 5.7 10 6.8l.4-2.3-1.7-1.6 2.3-.3z"/>'
  + '</svg>';

export function initChristmasCountdown(el) {
  if (!el) return;
  el.innerHTML = TREE;
  const text = document.createElement('span');
  text.className = 'xmas-text';
  const main = document.createElement('span');
  main.className = 'xmas-main';
  const num = document.createElement('span');
  num.className = 'xmas-num';
  const unit = document.createElement('span');
  unit.className = 'xmas-unit';
  main.append(num, unit);
  const sub = document.createElement('span');
  sub.className = 'xmas-sub';
  text.append(main, sub);
  el.append(text);

  let shown = null;
  function render() {
    const today = londonDateKey();
    if (today === shown) return;
    shown = today;
    const days = daysUntilChristmas(today);
    const isDay = days === 0;
    el.classList.toggle('is-christmas', isDay);
    num.textContent = isDay ? 'Merry' : String(days);
    unit.textContent = isDay ? '' : days === 1 ? 'day' : 'days';
    if (isDay) {
      const long = document.createElement('span');
      long.className = 'xmas-long';
      long.textContent = 'Christmas!';
      const short = document.createElement('span');
      short.className = 'xmas-short';
      short.textContent = 'Xmas!';
      sub.replaceChildren(long, short);
    } else {
      sub.textContent = 'to Christmas';
    }
    const label = isDay ? 'Merry Christmas!' : `${days} ${days === 1 ? 'day' : 'days'} until Christmas`;
    el.setAttribute('aria-label', label);
    el.title = label;
    el.hidden = false;
  }
  render();
  window.setInterval(render, 60000);
  document.addEventListener('visibilitychange', render);
}
