// Bildschirme: station.html?s=kueche | ?s=bar | ?s=service, nur bezahlte Bestellungen.
// Küche und Bar sehen nur ihre Positionen und enden bei „Fertig“; der Service sieht alles nach Tisch und serviert. Zugang über den privaten Link, ohne Anmeldung.

import {GROUPS, ITEMS} from '../../lib/order/menu-data.js';
import {watchStaff, staffAction, offlineBadge} from './store.js';
import {euro} from '../../lib/order/pricing.js';
import {PAY_TEXT} from '../../lib/order/pay.js';
import {STATION_NAMES, esc, setHtml} from './shared.js';

const SLUGS = {kueche: 'kitchen', bar: 'bar'};
const slugParam = new URLSearchParams(location.search).get('s');
const station = Object.hasOwn(SLUGS, slugParam) ? SLUGS[slugParam] : undefined;
const isService = slugParam === 'service';
const board = document.getElementById('board');
const LATE_MIN = 10; // ab so vielen Minuten wird ein Bon rot markiert
const DONE_SHOWN = 24;
const WAIT_MIN = 5; // Service: so lange darf Fertiges stehen
const SOUND_KEY = 'mellifluus-station-sound';
const UNDO_MIN = 15; // so lange kann „Serviert“ zurückgenommen werden
const SAME_TAP_MS = 3000; // „Alles serviert“ speichert die Teile fast gleichzeitig
const TAP_LOCK_MS = 700; // Doppeltipp würde sonst einen Schritt überspringen oder den nachgerückten Bon treffen
const REMIND_MS = 120000; // solange Neues oder Fertiges liegen bleibt, erneut piepen

let state = null;
let known = null;
let soundOn = localStorage.getItem(SOUND_KEY) !== '0'; // neue Bildschirme: Ton an
let audioCtx = null;
let lastBeep = 0;

function tick() {
  document.getElementById('clock').textContent =
    new Date().toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'});
  if (state?.loaded) render();
}

const minutesSince = (t) => Math.max(0, Math.floor((Date.now() - t) / 60000));

const itemList = (lines) => `<ul class="s-items">${lines.map((l) => `
    <li><span class="s-qty">${l.qty}×</span> <span class="s-name">${esc(l.name)}</span>
      ${l.options.length ? `<span class="s-opts">${esc(l.options.map((x) => x.choice).join(' · '))}</span>` : ''}
      ${l.note ? `<span class="s-note">„${esc(l.note)}“</span>` : ''}</li>`).join('')}</ul>`;

const tableTitle = (o) => (o.table ? `Tisch ${esc(o.table)}` : `Nr. ${o.number}`);
const guestName = (o) => (o.name ? `<span class="s-guest">${esc(o.name)}</span>` : '');
// Tisch schon freigegeben, aber noch nicht serviert oder bezahlt.
const previous = (o) => (o.previous ? '<span class="s-prev">vorherige Gäste</span>' : '');

function showSummary(open, calls = 0, free) {
  const el = document.getElementById('summary');
  const text = (open.length
    ? `${open.length} offen · älteste ${minutesSince(Math.min(...open.map((o) => o.paidAt)))} min`
    : '0 offen') + (calls ? ` · ${calls} ${calls === 1 ? 'Ruf' : 'Rufe'}` : '')
    + (free === undefined ? '' : ` · ${free} ${free === 1 ? 'Tisch' : 'Tische'} frei`);
  if (el.textContent !== text) el.textContent = text; // sonst liest der Screenreader alle 4 s dasselbe vor
}

// Summe aller noch nicht fertigen Positionen, für die Vorbereitung am Stück.
function totals(open) {
  const sum = new Map();
  for (const o of open) for (const l of o.lines) if (l.station === station) sum.set(l.name, (sum.get(l.name) || 0) + l.qty);
  return `<p class="s-totals">Offen: ${[...sum].sort((a, b) => b[1] - a[1]).map(([name, qty]) => `${qty}× ${esc(name)}`).join(' · ')}</p>`;
}

// ---------------------------------------------------------------- Küche / Bar
function ticket(o, done) {
  const status = o.stations[station];
  const others = Object.keys(o.stations).filter((s) => s !== station);
  const otherCount = o.lines.filter((l) => l.station !== station).reduce((s, l) => s + l.qty, 0);
  const mins = minutesSince(o.paidAt);
  const other = others.length
    ? `<p class="s-other">+ ${otherCount} ${otherCount === 1 ? 'Position' : 'Positionen'} von ${others.map((s) => STATION_NAMES[s]).join(', ')}: ${o.stations[others[0]] === 'fertig' ? 'fertig' : 'noch offen'}</p>`
    : '';
  const action = done
    ? `<button type="button" class="s-btn" data-set="in-arbeit" data-id="${o.id}">Rückgängig</button>`
    : status === 'neu'
      ? `<button type="button" class="s-btn s-btn-go" data-set="in-arbeit" data-id="${o.id}">Starten</button>`
      : `<button type="button" class="s-btn s-btn-done" data-set="fertig" data-id="${o.id}">Fertig</button>`;
  return `
    <article class="s-ticket s-ticket-${status}${!done && mins >= LATE_MIN ? ' s-late' : ''}">
      <header>
        <span class="s-table">${tableTitle(o)}</span>
        <span class="s-meta">Nr. ${o.number} · ${done ? `seit ${minutesSince(o.times[`${station}-fertig`] || o.paidAt)} min fertig` : `${mins} min`}</span>
        ${guestName(o)}
        ${previous(o)}
      </header>
      ${itemList(o.lines.filter((l) => l.station === station))}
      ${other}
      ${action}
    </article>`;
}

function renderStation() {
  const mine = state.orders.filter((o) => station in o.stations && !o.held); // held: erst nach dem Kassieren
  const open = mine.filter((o) => o.stations[station] !== 'fertig').sort((a, b) => a.paidAt - b.paidAt);
  // Fertig, aber vom Service noch nicht mitgenommen.
  const done = mine.filter((o) => o.stations[station] === 'fertig' && !o.stationServed[station])
    .sort((a, b) => (b.times[`${station}-fertig`] || 0) - (a.times[`${station}-fertig`] || 0)); // neueste zuerst
  const doneAll = done.length;
  done.length = Math.min(done.length, DONE_SHOWN);
  showSummary(open);
  setHtml(board, `
    ${open.length ? totals(open) : ''}
    <section class="s-open" aria-label="Offene Bons">
      ${open.length ? open.map((o) => ticket(o, false)).join('') : '<p class="s-empty">Keine offenen Bestellungen.</p>'}
    </section>
    ${done.length ? `<h2 class="s-done-title">Fertig, wartet auf den Service${doneAll > done.length ? ` (${doneAll - done.length} weitere nicht angezeigt)` : ''}</h2><section class="s-done">${done.map((o) => ticket(o, true)).join('')}</section>` : ''}`);
  return open.length;
}

// ---------------------------------------------------------------- Service
const PART_NAMES = {kitchen: 'Essen', bar: 'Getränke'};
const readyParts = (o) => Object.keys(o.stations).filter((s) => o.stations[s] === 'fertig' && !o.stationServed[s]);
const readySince = (o) => Math.min(...readyParts(o).map((s) => o.times[`${s}-fertig`] || o.paidAt));

function serviceTicket(o) {
  const ready = readyParts(o);
  const waiting = ready.length ? minutesSince(readySince(o)) : minutesSince(o.paidAt);
  const parts = Object.keys(o.stations).map((s) => {
    const [cls, text] = o.stationServed[s] ? ['served', 'serviert'] : o.stations[s] === 'fertig' ? ['fertig', 'BEREIT']
      : [o.stations[s], o.stations[s] === 'neu' ? 'offen' : 'in Zubereitung'];
    return `<section class="s-part s-part-${cls}">
      <h3>${PART_NAMES[s]} <span>${text}</span></h3>
      ${itemList(o.lines.filter((l) => l.station === s))}
    </section>`;
  }).join('');
  const button = ready.length
    ? `<button type="button" class="s-btn s-btn-done" data-served="${o.id}" data-parts="${ready.join(',')}">${ready.length > 1 ? 'Alles' : PART_NAMES[ready[0]]} serviert</button>`
    : '';
  return `
    <article class="s-ticket s-ticket-${ready.length ? 'fertig' : 'neu'}${ready.length && waiting >= WAIT_MIN ? ' s-late' : ''}">
      <header>
        <span class="s-table">${tableTitle(o)}</span>
        <span class="s-meta">Nr. ${o.number} · ${ready.length ? `bereit seit ${waiting} min` : `${waiting} min`}</span>
        ${guestName(o)}
        ${previous(o)}
      </header>
      ${parts}
      ${button}
    </article>`;
}

function callTicket(c) {
  const mins = minutesSince(c.t);
  return `
    <article class="s-ticket s-call${mins >= WAIT_MIN ? ' s-late' : ''}">
      <header>
        <span class="s-table">Tisch ${esc(c.table)}</span>
        <span class="s-meta">ruft seit ${mins} min</span>
      </header>
      <button type="button" class="s-btn s-btn-go" data-call-done="${esc(c.table)}" data-t="${esc(c.t)}">Erledigt</button>
    </article>`;
}

// Barzahlungen je Person (gleicher Name am selben Tisch = eine Zeile).
function byGuest(orders) {
  const groups = new Map();
  for (const o of orders) {
    const key = JSON.stringify([o.table, o.name.toLocaleLowerCase('de'), o.payment.paidAt, o.previous]);
    const g = groups.get(key) || groups.set(key, {table: o.table, name: o.name, previous: o.previous, at: o.payment.paidAt, ids: [], numbers: [], lines: [], total: 0}).get(key);
    g.lines.push(...o.lines);
    g.ids.push(o.id);
    g.numbers.push(o.number);
    g.total += o.total;
  }
  return [...groups.values()];
}

function cashSection() {
  const due = byGuest(state.orders.filter((o) => o.payment.unpaid));
  const tables = [...new Set(due.map((g) => g.table))].sort((a, b) => a.localeCompare(b, 'de', {numeric: true}));
  const cards = tables.map((t) => {
    const guests = due.filter((g) => g.table === t).sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return `
    <article class="s-ticket">
      <header><span class="s-table">Tisch ${esc(t)}</span><span class="s-meta">offen ${euro(guests.reduce((s, g) => s + g.total, 0))}</span></header>
      ${guests.map((g) => `
      <div class="s-cash-row">
        <span class="s-cash-who"><strong>${esc(g.name)}</strong> <small>Nr. ${g.numbers.join(', ')}</small> ${previous(g)}</span>
        ${itemList(g.lines)}
        <strong>${euro(g.total)}</strong>
        <button type="button" class="s-btn s-btn-done" data-pay="${g.ids.join(',')}" aria-label="${esc(g.name)}, Tisch ${esc(t)}: ${euro(g.total)} bezahlt">${PAY_TEXT.paid}</button>
      </div>`).join('')}
    </article>`;
  }).join('');
  return cards ? `<h2 class="s-done-title">${PAY_TEXT.staffTitle}</h2><section class="s-open">${cards}</section>` : '';
}

function cashUndo() {
  const done = byGuest(state.orders.filter((o) => o.payment.method === 'cash' && Date.now() - o.payment.paidAt < UNDO_MIN * 60000))
    .sort((a, b) => b.at - a.at).slice(0, 5);
  return done.length ? `<h2 class="s-done-title">${PAY_TEXT.staffDone}</h2>${done.map((g) => `<div class="s-undo"><span>Tisch ${esc(g.table)} · ${esc(g.name)} · ${euro(g.total)} ${previous(g)}</span><button type="button" class="s-btn" data-unpay="${g.ids.join(',')}" data-t="${g.at}">Zurücknehmen</button></div>`).join('')}` : '';
}

function tableTile({table, occupied, visit, undo}) {
  const button = (attr, text, cls = '') => `<button type="button" class="s-btn${cls}" data-${attr}="${esc(table)}" data-t="${visit}" aria-label="Tisch ${esc(table)}: ${text}">${text}</button>`;
  return `
    <li class="s-tile${occupied ? ' s-tile-busy' : ''}">
      <span class="s-table">Tisch ${esc(table)}</span>
      <span class="s-meta">${occupied ? 'besetzt' : 'frei'}</span>
      ${occupied ? button('free', 'Tisch frei', ' s-btn-go') : button('occupy', 'Besetzen')}
      ${undo ? button('unfree', 'Zurücknehmen') : ''}
    </li>`;
}

// Nachfrage, falls am Tisch noch Geld oder Essen offen ist.
function confirmFree(table) {
  const orders = state.orders.filter((o) => o.table === table && !o.previous);
  const due = orders.filter((o) => o.payment.unpaid).reduce((s, o) => s + o.total, 0);
  const items = orders.flatMap((o) => o.lines.filter((l) => !o.stationServed[l.station])).reduce((s, l) => s + l.qty, 0);
  const open = [due && `${euro(due)} bar noch nicht kassiert`, items && `${items} Artikel noch nicht serviert`].filter(Boolean);
  return !open.length || confirm(`Tisch ${table}: ${open.join(', ')}.\nTrotzdem freigeben? Offenes bleibt als „vorherige Gäste“ in der Liste.`);
}

// Bezahlt, aber nicht gemacht (ausverkauft, geschlossen, doppelt): der Service sagt dem Gast Bescheid.
const refundTicket = (r) => `
    <article class="s-ticket${r.done || r.pending ? '' : ' s-late'}">
      <header>
        <span class="s-table">Tisch ${esc(r.table)}</span>
        <span class="s-meta">${euro(r.amount)}</span>
        <span class="s-guest">${esc(r.name)}</span>
      </header>
      <p class="s-note">${esc(r.reason)} ${r.done ? 'Geld wird erstattet.' : r.pending ? 'Rückzahlung läuft bei Stripe, bitte nicht von Hand erstatten.' : 'ERSTATTUNG OFFEN: wird erneut versucht, sonst in Stripe von Hand erstatten.'}</p>
      ${r.pending ? '' : `<button type="button" class="s-btn" data-refund="${esc(r.key)}"${r.done ? '' : ' data-open'}>Erledigt</button>`}
    </article>`;

function renderService() {
  const open = state.orders.filter((o) => !o.served && !o.held);
  const ready = open.filter((o) => readyParts(o).length).sort((a, b) => readySince(a) - readySince(b));
  const cooking = open.filter((o) => !readyParts(o).length).sort((a, b) => a.paidAt - b.paidAt);
  const servedAt = (o) => Math.max(...Object.keys(o.stationServed).map((s) => o.times[`${s}-served`]));
  const lastParts = (o) => Object.keys(o.stationServed).filter((s) => servedAt(o) - o.times[`${s}-served`] < SAME_TAP_MS);
  const undo = state.orders.filter((o) => Object.keys(o.stationServed).length && Date.now() - servedAt(o) < UNDO_MIN * 60000)
    .sort((a, b) => servedAt(b) - servedAt(a)).slice(0, 5);
  const tables = state.tables || []; // noch nicht neu gestarteter Server: ohne Tische statt leerem Bildschirm
  const free = tables.filter((x) => !x.occupied).length;
  showSummary(open, state.calls.length, tables.length ? free : undefined);
  // „Erst kassieren“: wartet eine Bestellung auf Geld, steht das Kassieren oben.
  const collectFirst = state.orders.some((o) => o.held);
  setHtml(board, `
    ${state.calls.length ? `<h2 class="s-done-title s-call-title">Service gerufen</h2><section class="s-open s-calls">${state.calls.map(callTicket).join('')}</section>` : ''}
    ${state.refunds?.length ? `<h2 class="s-done-title s-call-title">Nicht gemacht, Geld zurück</h2><section class="s-open">${state.refunds.map(refundTicket).join('')}</section>` : ''}
    ${collectFirst ? cashSection() : ''}
    <section class="s-open" aria-label="Jetzt bringen">
      ${ready.length ? ready.map(serviceTicket).join('') : '<p class="s-empty">Gerade nichts zu bringen.</p>'}
    </section>
    ${tables.length ? `<h2 class="s-done-title">Tische · ${free} von ${tables.length} frei</h2><ul class="s-tables">${tables.map(tableTile).join('')}</ul>` : ''}
    ${collectFirst ? '' : cashSection()}
    ${cooking.length ? `<h2 class="s-done-title">In Zubereitung</h2><section class="s-done">${cooking.map(serviceTicket).join('')}</section>` : ''}
    ${undo.length ? `<h2 class="s-done-title">Gerade serviert</h2>${undo.map((o) => `<div class="s-undo"><span>${tableTitle(o)}${o.name ? ` · ${esc(o.name)}` : ''} · Nr. ${o.number} · ${lastParts(o).map((s) => PART_NAMES[s]).join(', ')} ${previous(o)}</span><button type="button" class="s-btn" data-unserve="${o.id}" data-parts="${lastParts(o).join(',')}">Zurücknehmen</button></div>`).join('')}` : ''}
    ${cashUndo()}`);
  return ready.length + state.calls.length + (state.refunds?.length || 0);
}

const viewName = isService ? 'Service' : STATION_NAMES[station];
function render() {
  const count = isService ? renderService() : renderStation();
  document.title = `${count ? `(${count}) ` : ''}${viewName} – Mellifluus`;
}

// Gepiept wird bei Neuem: Küche/Bar bei neuer Bestellung, Service wenn ein Teil fertig wird.
const beepKeys = ({orders, calls, refunds = []}) => (isService
  ? [...calls.map((c) => `ruf:${c.table}:${c.t}`), ...refunds.map((r) => `zurueck:${r.key}`), ...orders.filter((o) => o.held).map((o) => `kasse:${o.id}`), ...orders.flatMap((o) => readyParts(o).map((s) => `${o.id}:${s}`))]
  : orders.filter((o) => station in o.stations && !o.held).map((o) => o.id));

// Was noch niemand angefasst hat: Küche/Bar „neu“, Service „bereit“.
const untouched = ({orders, calls}) => (isService && calls.length > 0) || orders.some((o) => (isService ? o.held || readyParts(o).length : !o.held && o.stations[station] === 'neu'));

// Bildschirm soll nicht einschlafen (wo der Browser das kann).
const stayAwake = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); };

// Nach dem Laden sperrt der Browser den Ton, bis jemand tippt.
function soundHint() {
  document.getElementById('soundHint').hidden = !soundOn || audioCtx?.state === 'running';
}
function audio() {
  if (!audioCtx) {
    audioCtx = new AudioContext();
    audioCtx.onstatechange = soundHint;
  }
  return audioCtx;
}

function beep() {
  lastBeep = Date.now();
  if (!soundOn) return;
  audio();
  // Gesperrt: nichts einreihen, sonst kommen alle Töne beim ersten Tippen auf einmal.
  if (audioCtx.state !== 'running' && !navigator.userActivation?.isActive) return;
  [0, 0.18].forEach((delay) => {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.25, audioCtx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + delay + 0.15);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(audioCtx.currentTime + delay);
    osc.stop(audioCtx.currentTime + delay + 0.16);
  });
}

function renderSoldOut() {
  const off = new Set(state.soldOut);
  const groups = GROUPS.map((g) => {
    const items = ITEMS.filter((i) => i.group === g.id && i.station === station);
    if (!items.length) return '';
    return `<fieldset class="o-fieldset"><legend>${esc(g.name)}</legend>${items.map((i) => `
      <label class="o-choice"><input type="checkbox" data-soldout="${i.id}" ${off.has(i.id) ? 'checked' : ''}>
      <span>${esc(i.name)}</span><span class="o-choice-price">${off.has(i.id) ? 'ausverkauft' : ''}</span></label>`).join('')}</fieldset>`;
  }).join('');
  setHtml(document.getElementById('soldOutList'), groups);
}

if (!station && !isService) {
  document.getElementById('stationTitle').textContent = 'Station wählen';
  setHtml(board, `
    <div class="s-choose">
      <a class="s-btn s-btn-big" href="?s=kueche">Küche<br><small>nur Speisen</small></a>
      <a class="s-btn s-btn-big" href="?s=bar">Bar<br><small>nur Getränke</small></a>
      <a class="s-btn s-btn-big" href="?s=service">Service<br><small>was an welchen Tisch geht</small></a>
    </div>`);
} else {
  document.getElementById('stationTitle').textContent = isService ? 'Service' : `${viewName} · ${station === 'kitchen' ? 'nur Speisen' : 'nur Getränke'}`;
  document.getElementById('stationActions').hidden = false;
  const other = document.getElementById('otherStation');
  if (isService) {
    other.hidden = true;
    document.getElementById('soldOutBtn').hidden = true; // Ausverkauft melden Küche und Bar
  } else {
    other.href = `?s=${station === 'kitchen' ? 'bar' : 'kueche'}`;
    other.textContent = `Zur ${station === 'kitchen' ? 'Bar' : 'Küche'}`;
  }
  stayAwake();
  document.addEventListener('visibilitychange', stayAwake);

  const store = watchStaff((s, denied) => {
    if (denied) {
      setHtml(board, '<p class="s-empty">Dieser Bildschirm ist nicht freigeschaltet. Bitte einmal den privaten Link öffnen.</p>');
      return;
    }
    offlineBadge(s.online);
    state = s;
    if (!s.loaded) { // z. B. Zugang nicht eingerichtet
      if (s.error) setHtml(board, `<p class="s-empty">${esc(s.error)}</p>`);
      return;
    }
    pauseBtn.textContent = s.paused ? 'Bestellen ist PAUSIERT · fortsetzen' : 'Bestellungen pausieren';
    pauseBtn.classList.toggle('s-btn-warn', s.paused);
    const keys = new Set(beepKeys(s));
    if (!known) lastBeep = Date.now();
    else if ([...keys].some((k) => !known.has(k)) || (untouched(s) && Date.now() - lastBeep >= REMIND_MS)) beep();
    known = keys;
    render();
    if (document.getElementById('soldOutSheet').open && !saving) renderSoldOut();
  });
  let saving = 0;
  let lockUntil = 0;
  async function send(body, undo) {
    saving++;
    try { await staffAction(body); } catch (err) { undo?.(); alert(`Nicht gespeichert: ${err.message}`); }
    saving--;
    await store.refresh();
    lockUntil = Date.now() + TAP_LOCK_MS; // die Bons sind gerade nachgerückt
  }
  const pauseBtn = document.getElementById('pauseBtn');
  pauseBtn.addEventListener('click', () => {
    if (state?.loaded && (state.paused || confirm('Gäste können dann nicht mehr online bestellen. Pausieren?'))) send({action: 'pause', on: !state.paused});
  });
  // Privater Link in einem schon offenen Fenster geöffnet: neu laden, damit der Schlüssel übernommen wird.
  addEventListener('hashchange', () => location.reload());
  store.refresh();

  board.addEventListener('click', async (e) => {
    const button = e.target.closest('button[data-set], button[data-served], button[data-unserve], button[data-call-done], button[data-pay], button[data-unpay], button[data-free], button[data-occupy], button[data-unfree], button[data-refund]');
    if (!button || Date.now() < lockUntil) return;
    if (button.dataset.free && !confirmFree(button.dataset.free)) return;
    if (button.hasAttribute('data-open') && !confirm('Wurde der Betrag in Stripe von Hand erstattet? Danach wird es nicht mehr versucht.')) return;
    lockUntil = Date.now() + TAP_LOCK_MS;
    button.disabled = true;
    const {set, id, served, unserve, parts, callDone, t, pay, unpay, free, occupy, unfree, refund} = button.dataset;
    await Promise.all(refund
      ? [send({action: 'refund-seen', key: refund})]
      : free || occupy || unfree
      ? [send({action: free ? 'free' : occupy ? 'occupy' : 'free-undo', table: free || occupy || unfree, t: Number(t)})]
      : callDone
      ? [send({action: 'call-done', table: callDone, t: Number(t)})]
      : pay || unpay
      ? [send({action: 'paid', ids: (pay || unpay).split(','), paid: Boolean(pay), at: Number(t)})]
      : set
      ? [send({action: 'station', id, station, status: set})]
      : parts.split(',').map((part) => send({action: 'served', id: served || unserve, station: part, served: Boolean(served)})));
    button.disabled = false; // bleibt der Bon unverändert stehen (Fehler), ist der Knopf wieder benutzbar
  });

  const soundBtn = document.getElementById('soundBtn');
  soundBtn.classList.toggle('s-sound-on', soundOn);
  if (soundOn) { soundBtn.textContent = 'Ton an'; audio(); }
  soundHint();
  // Nach dem Neuladen bleibt Ton gesperrt, bis jemand tippt. Touch zählt erst bei pointerup.
  for (const type of ['pointerdown', 'pointerup']) {
    addEventListener(type, () => { if (soundOn) audio().resume().then(soundHint); });
  }
  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    soundBtn.textContent = soundOn ? 'Ton an' : 'Ton aus';
    soundBtn.classList.toggle('s-sound-on', soundOn);
    localStorage.setItem(SOUND_KEY, soundOn ? '1' : '0');
    if (soundOn) beep(); // Browser erlauben Ton erst nach einem Tippen
    soundHint();
  });

  const sheet = document.getElementById('soldOutSheet');
  document.getElementById('soldOutBtn').addEventListener('click', () => { if (!state?.loaded) return; renderSoldOut(); sheet.showModal(); });
  document.getElementById('soldOutClose').addEventListener('click', () => sheet.close());
  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
  document.getElementById('soldOutList').addEventListener('change', (e) => {
    const box = e.target.closest('input[data-soldout]');
    if (box) send({action: 'soldout', item: box.dataset.soldout, on: box.checked}, () => { box.checked = !box.checked; });
  });
}

tick();
setInterval(tick, 30000);
