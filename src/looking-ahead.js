// Pure selection/date helpers, shared with node:test.
export function londonDateKey(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const LONDON_WEEKDAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/** 0 = Sunday … 6 = Saturday, for a London civil date (YYYY-MM-DD). */
export function londonWeekday(iso) {
  const short = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short' }).format(
    new Date(`${iso}T12:00:00`)
  );
  return LONDON_WEEKDAY[short] ?? 0;
}
function validDate(key) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key || '')) return false;
  const date = new Date(`${key}T12:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === key;
}
// A prepared next-week page must not lead with the outgoing week's closure/reminders.
// After that week starts, continue expiring entries against the actual London date.
export function lookingAheadDate(weekData, today = londonDateKey()) {
  if (!weekData) return today;
  const start = `${weekData.year}-${String(weekData.startMonth).padStart(2, '0')}-${String(weekData.startDay).padStart(2, '0')}`;
  return validDate(start) && start > today ? start : today;
}
export function upcomingFor(data, views, today = londonDateKey()) {
  const relevant = item => Array.isArray(item.views) && item.views.some(v => views.includes(v));
  const seen = new Set();
  const events = (data.events || []).filter(item => {
    if (!relevant(item) || !validDate(item.date) || (item.endDate && (!validDate(item.endDate) || item.endDate < item.date))) return false;
    if ((item.endDate || item.date) < today || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  }).sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
  const reminders = (data.reminders || []).filter(item => relevant(item) && validDate(item.expires) && item.expires >= today);
  return { events, reminders };
}
export function dateLabel(item) {
  const format = key => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(`${key}T12:00:00Z`));
  return item.endDate ? `${format(item.date)} – ${format(item.endDate)}` : format(item.date);
}

function node(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
function appendLinks(container, links) {
  const allowed = (links || []).filter(link => /^https:\/\//.test(link.href || ''));
  if (!allowed.length) return;
  const list = node('div', 'ahead-links');
  for (const link of allowed) {
    const a = node('a', null, link.label);
    a.href = link.href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    list.append(a);
  }
  container.append(list);
}
export function renderLookingAhead(container, data, views, today = londonDateKey()) {
  if (!container) return;
  const { events, reminders } = upcomingFor(data, views, today);
  const signature = views.join(' ');
  const sameView = container.dataset.views === signature;
  const wasOpen = sameView && container.querySelector('details')?.open;
  const hadFocus = sameView && container.contains(document.activeElement);
  container.dataset.views = signature;
  container.replaceChildren();
  const panel = node('details', 'ahead-panel');
  panel.open = !!wasOpen;
  const summary = node('summary', 'ahead-summary');
  summary.append(node('span', 'ahead-title', 'Looking ahead'));
  summary.append(node('span', 'ahead-next', events.length ? `${dateLabel(events[0])} · ${events[0].title}` : 'No upcoming dates'));
  const caret = node('span', 'ahead-caret', '⌄');
  caret.setAttribute('aria-hidden', 'true');
  summary.append(caret);
  panel.append(summary);
  const body = node('div', 'ahead-body');
  const label = views.length > 1 ? 'Year 4 and Reception' : views[0] === 'reception' ? 'Reception' : 'Year 4';
  body.tabIndex = 0;
  body.setAttribute('role', 'region');
  body.setAttribute('aria-label', `${label}, upcoming dates and reminders`);
  body.append(node('p', 'ahead-intro', `${label} · School calendar and parent updates`));
  let month = null;
  let list = null;
  for (const item of events) {
    const key = item.date.slice(0, 7);
    if (month !== key) {
      month = key;
      body.append(node('h2', 'ahead-month', new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${item.date}T12:00:00Z`))));
      list = node('ul', 'ahead-list');
      body.append(list);
    }
    const li = node('li', 'ahead-event');
    li.dataset.event = item.id;
    const time = node('time', 'ahead-date', dateLabel(item));
    time.dateTime = item.date;
    const copy = node('div', 'ahead-copy');
    copy.append(node('h3', 'ahead-event-title', item.title));
    if (item.note) copy.append(node('p', 'ahead-note', item.note));
    appendLinks(copy, item.links);
    copy.append(node('span', 'ahead-source', item.source));
    li.append(time, copy);
    list.append(li);
  }
  if (!events.length) body.append(node('p', 'ahead-note', 'No upcoming dates have been added yet.'));
  if (reminders.length) {
    body.append(node('h2', 'ahead-month', 'Reminders'));
    const list = node('ul', 'ahead-reminders');
    for (const item of reminders) {
      const li = node('li'); li.dataset.reminder = item.id;
      li.append(node('strong', null, `${item.title}: `), node('span', null, item.note));
      appendLinks(li, item.links);
      list.append(li);
    }
    body.append(list);
  }
  panel.append(body);
  container.append(panel);
  if (hadFocus) summary.focus({ preventScroll: true });
}
