// Consent page. The link fragment is `#<token>` or `#<token>.<name>`, where <name> is the child's
// first name as base64url UTF-8 (GRF-622 C1). The fragment is read once, removed from the address
// bar at once (history.replaceState), kept only in this closure; the token is sent only in POST
// bodies (SR-2) and the name is never sent anywhere: it is shown with textContent only.
(() => {
  'use strict';
  const raw = location.hash.slice(1);
  if (location.hash) history.replaceState(null, '', location.pathname);
  const NAME_MAX = 30;
  const dot = raw.indexOf('.');
  const tokenPart = dot === -1 ? raw : raw.slice(0, dot);
  const token = /^[A-Za-z0-9_-]{43}$/.test(tokenPart) ? tokenPart : null;

  /** The first name from the fragment, or null (then the page says "your child"). Never throws. */
  function childName(enc) {
    try {
      if (!token || !enc || enc.length > 4 * NAME_MAX * 2 || !/^[A-Za-z0-9_-]+$/.test(enc)) return null;
      const bin = atob(enc.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (enc.length % 4)) % 4));
      const s = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
        .normalize('NFC').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim();
      if (!s || [...s].length > NAME_MAX || !/^[\p{L}\p{M}]+(?:[ '’.-][\p{L}\p{M}]+)*\.?$/u.test(s)) return null;
      return s;
    } catch {
      return null;
    }
  }
  const child = dot === -1 ? null : childName(raw.slice(dot + 1));
  const WHO = child || 'your child';

  const $ = (id) => document.getElementById(id);
  // Wording not approved (L6 open): short copy as relayed, 24 Nov (GRF-551); title and question
  // retitled per GRF-566 design rev 3 (Year 4 Christmas, dlphn Advent Calendar; DRAFT, L6 open).
  // See wording/CONSENT-WORDING-DRAFT.md for every string and the choices still to confirm.
  // GRF-622: {child} is the first name from the link, or "your child". A parent's own change from
  // Yes to No (WITHDRAWN) reads as their answer, "You said No." (C3).
  const LABELS = {
    NO_RESPONSE: `Do you consent to photos of ${WHO} being included in the dlphn Advent Calendar, shared with the Year 4 WhatsApp group?`,
    GRANTED: 'You said Yes.',
    DECLINED: 'You said No.',
    WITHDRAWN: 'You said No.',
  };
  const PAUSED = 'Answers are paused. Please try again later.';
  const CLOSED = 'The time to answer has passed.';
  const INVALID = 'This link is not working. Please open your link from the message again.';
  const BUSY = 'Too many tries. Please try again later.';
  const FAILED = 'Sorry, that did not work. Please try again.';
  // Party section (GRF-566 rev 3 §3.3 rows 2-18; DRAFT, L6-R open). Stored times are 24-hour;
  // this one table maps them to what a parent reads.
  const PARTY_WORDING = 'rsvp-v1';
  const TIMES = { '15:30': '3:30 pm', '16:30': '4:30 pm' };
  const PARTY_PAUSED = 'Party replies are paused. Please try again later.';
  // GRF-660 (Mark, 28 Nov): with a time, two more optional boxes, "I can give other children a lift"
  // and "We'd like to bring siblings"; "How many siblings?" (a drop-down, 1 to 3) shows only while
  // siblings is ticked. The server checks the count and stores no extras for "We can't make it".
  const COUNTS = ['1', '2', '3'];
  function partyAnswer(v) {
    if (v.choice === 'cannot') return 'Thank you. You said: we can\'t make it.';
    const n = v.siblings === true ? v.siblingCount : null;
    const bring = v.siblings !== true ? '' : n ? `, bringing ${n} sibling${n === 1 ? '' : 's'}` : ', bringing siblings';
    return `Thank you. You said: ${TIMES[v.choice]}${v.lift === true ? ', we need a lift' : ''}${v.liftOffer === true ? ', we can give other children a lift' : ''}${bring}.`;
  }
  let nonce = null;
  let partyNonce = null;
  let noAction = null; // 'decline' before any answer, 'withdraw' after a Yes (server flags decide)
  let photoState = 'NO_RESPONSE'; // last photo state the server told us (to tell a first answer from a change)
  let partyHadAnswer = false;     // whether the server already holds a party answer

  function say(text) { $('message').textContent = text; }

  async function post(path, body) {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    let data = {};
    try { data = await res.json(); } catch { /* ignore */ }
    return { status: res.status, data };
  }

  // ---- save confirmation (Mark, 27 Nov test feedback) ----
  // A small toast, shown only AFTER the server has answered. It sits in an always-present aria-live region so screen readers announce it.
  // Text is set with textContent only. New strings: "Saved" and "Change saved". Failure texts reuse the existing messages.
  let toastHide = null, toastShow = null;
  function toast(text, kind) {
    const t = $('toast');
    clearTimeout(toastHide); clearTimeout(toastShow);
    t.classList.remove('show');
    t.textContent = '';                      // clear first, so an identical message is announced and shown again
    t.dataset.kind = kind;
    toastShow = setTimeout(() => { t.textContent = text; t.classList.add('show'); }, 40);
    toastHide = setTimeout(() => { t.classList.remove('show'); t.textContent = ''; }, kind === 'error' ? 6000 : 3000);
  }
  /** Like post(), but a network failure becomes status 0 instead of an exception, so a failed save can say so. */
  async function postSave(path, body) {
    try { return await post(path, body); } catch { return { status: 0, data: {} }; }
  }

  /** Presentation only: which card style to show. The server's publicView decides what is allowed. */
  function view(name) { $('choice').dataset.view = name; }

  /**
   * Parents answer on this page and can change the photo answer both ways (Mark, 24 and 26 Nov).
   * Before any answer, Yes and No show together while the server allows a Yes. After a Yes, No
   * shows (it sends withdraw; publicView.canWithdraw). After a No (DECLINED, or WITHDRAWN after a
   * Yes), Yes shows again while the server still allows one: before the deadline and not paused
   * (publicView.canGrant). The party answer is a separate record and is never touched here.
   */
  function render(v) {
    const state = LABELS[v.state] ? v.state : 'NO_RESPONSE';
    photoState = state;
    const ask = state === 'NO_RESPONSE' && v.canGrant === true && v.canDecline === true;
    const yesAgain = (state === 'DECLINED' || state === 'WITHDRAWN') && v.canGrant === true;
    const noAgain = state === 'GRANTED' && v.canWithdraw === true;
    let name = { NO_RESPONSE: 'ask', GRANTED: 'yes', DECLINED: 'no', WITHDRAWN: 'withdrawn' }[state];
    let text = LABELS[state];
    if (state === 'NO_RESPONSE' && !ask) {
      name = v.maintenance ? 'paused' : 'closed';
      text = v.maintenance ? PAUSED : CLOSED;
    }
    noAction = ask ? 'decline' : noAgain ? 'withdraw' : null;
    view(name);
    $('status').textContent = text;
    $('grant').hidden = !(ask || yesAgain);
    $('decline').hidden = !(ask || noAgain);
    $('actions').hidden = !(ask || yesAgain || noAgain);
  }

  /** A dead link or a lockout: one message at the top, both sections hidden (no party call). */
  function pageMessage(name, text) {
    view(name);
    $('status').textContent = text;
    $('actions').hidden = true;
    $('party').hidden = true;
    $('photos-h').hidden = true;
    $('photos-private').hidden = true;
  }

  /** The photo section. Returns true on a 200, so the page may go on to load the party section. */
  async function loadPhotos() {
    if (!token) { pageMessage('invalid', INVALID); return false; }
    const { status, data } = await post('/api/consent/state', { token });
    if (status === 200) { nonce = data.nonce; render(data); return true; }
    if (status === 429) { pageMessage('busy', BUSY); return false; }
    pageMessage('invalid', INVALID);
    return false;
  }

  // ---- party section ---------------------------------------------------------------
  function partyView(name) { $('party').dataset.view = name; }
  function partySay(text) { $('party-message').textContent = text; }
  function chosen() { const r = document.querySelector('#party-form input[name="choice"]:checked'); return r ? r.value : null; }

  /**
   * The three boxes (need a lift, can give a lift, siblings) show only while a time is chosen;
   * hiding one clears it, and a box that reappears is un-ticked (TS-R22, GRF-660).
   */
  const EXTRAS = [['lift-row', 'lift'], ['offer-row', 'offer'], ['siblings-row', 'siblings']];
  function syncLift() {
    const c = chosen();
    const show = c === '15:30' || c === '16:30';
    for (const [row, box] of EXTRAS) {
      if (!show || $(row).hidden) $(box).checked = false;
      $(row).hidden = !show;
    }
    syncCount();
    $('party-send').disabled = !c;
  }
  /** "How many siblings?" shows only while siblings is ticked; hiding it resets it to 1 (GRF-660). */
  function syncCount() {
    const show = !$('siblings-row').hidden && $('siblings').checked;
    if (!show) $('sibling-count').value = '1';
    $('count-row').hidden = !show;
  }

  function renderParty(v) {
    const answered = v.choice === '15:30' || v.choice === '16:30' || v.choice === 'cannot';
    partyHadAnswer = answered;
    const status = answered ? partyAnswer(v) : '';
    $('party').hidden = false;
    // C2: the location comes only from this authenticated response (settings/party); none => no line.
    const where = typeof v.location === 'string' ? v.location : '';
    $('party-where').textContent = where;
    $('party-where').hidden = !where;
    if (v.paused) {
      partyView('paused');
      $('party-status').textContent = answered ? `${status} ${PARTY_PAUSED}` : PARTY_PAUSED;
      $('party-form').hidden = true;
      return;
    }
    partyView(answered ? (v.choice === 'cannot' ? 'cannot' : (v.lift ? 'time-lift' : 'time')) : 'ask');
    $('party-status').textContent = status;
    for (const r of document.querySelectorAll('#party-form input[name="choice"]')) r.checked = answered && r.value === v.choice;
    const time = answered && v.choice !== 'cannot';
    $('lift-row').hidden = !time;
    $('lift').checked = time && v.lift === true;
    $('offer-row').hidden = !time;
    $('offer').checked = time && v.liftOffer === true;
    $('siblings-row').hidden = !time;
    $('siblings').checked = time && v.siblings === true;
    const count = time && v.siblings === true ? String(v.siblingCount) : '1';
    $('sibling-count').value = COUNTS.includes(count) ? count : '1';
    $('count-row').hidden = !(time && v.siblings === true);
    $('party-send').disabled = !answered;
    $('party-hint').hidden = !answered;
    $('party-form').hidden = false;
  }

  async function loadParty() {
    const { status, data } = await post('/api/consent/rsvp/state', { token });
    if (status === 200) { partyNonce = data.nonce; renderParty(data); return; }
    partyNonce = null;
    $('party-form').hidden = true;
    if (status === 429) { $('party').hidden = false; partyView('busy'); $('party-status').textContent = BUSY; return; }
    // 404: no party for this link, or the party routes are shut (end of the party): the section is hidden.
    partyView('hidden');
    $('party').hidden = true;
  }

  async function sendParty(ev) {
    ev.preventDefault();
    const choice = chosen();
    if (!partyNonce || !choice) return;
    const body = { token, nonce: partyNonce, choice, wordingVersion: PARTY_WORDING };
    if (choice !== 'cannot') {
      body.lift = $('lift').checked === true;
      body.liftOffer = $('offer').checked === true;
      body.siblings = $('siblings').checked === true;
      if (body.siblings) body.siblingCount = Number($('sibling-count').value);
    }
    $('party-send').disabled = true;
    const hadAnswer = partyHadAnswer;
    const { status, data } = await postSave('/api/consent/rsvp/respond', body);
    partyNonce = null;
    if (status === 200 && !data.error) { partySay(''); toast(hadAnswer ? 'Change saved' : 'Saved', 'ok'); }
    else if (data.error === 'no_change') { partySay(''); toast('Saved', 'ok'); }      // the server already holds exactly this answer
    else if (data.error === 'maintenance') { partySay(''); toast(PARTY_PAUSED, 'error'); } // the reload shows the paused line
    else if (status === 429) { partySay(BUSY); toast(BUSY, 'error'); }
    else { partySay(FAILED); toast(FAILED, 'error'); }
    syncLift();                                                                       // a failed save must not leave Send disabled
    await loadParty(); // this section only: unsent photo input is untouched
  }

  async function load() {
    // Sequential (F3): the party call is made only after the photo call succeeds, so a dead link
    // costs one unknown-token count per page load.
    if (await loadPhotos()) await loadParty();
  }

  async function act(action) {
    if (!nonce || !action) return;
    const confirmText = { grant: 'Say Yes?', decline: 'Say No?', withdraw: 'Say No?' }[action];
    if (!confirmText || !window.confirm(confirmText)) return;
    for (const b of document.querySelectorAll('#actions button')) b.disabled = true;
    const hadAnswer = photoState !== 'NO_RESPONSE';
    const { status, data } = await postSave('/api/consent/respond', { token, nonce, action });
    nonce = null;
    if (status === 200) { say('Thank you.'); toast(hadAnswer ? 'Change saved' : 'Saved', 'ok'); }
    else if (data.error === 'deadline_passed') { say(CLOSED); toast(CLOSED, 'error'); }
    else if (data.error === 'maintenance') { say(PAUSED); toast(PAUSED, 'error'); }
    else if (status === 429) { say(BUSY); toast(BUSY, 'error'); }
    else { say(FAILED); toast(FAILED, 'error'); }
    for (const b of document.querySelectorAll('#actions button')) b.disabled = false;
    await loadPhotos(); // this section only: unsent party input is untouched
  }

  // GRF-622 C3: a parent who reopens their link in the same tab (e.g. after a Reload showed the
  // invalid view) causes a fragment-only navigation, which does not rerun this script. Reload so
  // the new fragment is read the normal way. replaceState above never fires hashchange.
  window.addEventListener('hashchange', () => location.reload());

  document.addEventListener('DOMContentLoaded', () => {
    $('grant').addEventListener('click', () => act('grant'));
    $('decline').addEventListener('click', () => act(noAction));
    for (const e of document.querySelectorAll('[data-slot="child"]')) e.textContent = WHO;
    for (const r of document.querySelectorAll('#party-form input[name="choice"]')) r.addEventListener('change', syncLift);
    $('siblings').addEventListener('change', syncCount);
    $('party-form').addEventListener('submit', sendParty);
    load();
  });
})();
