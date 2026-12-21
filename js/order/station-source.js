// Tablet-Ansicht für Küche oder Bar: station.html?s=kueche | station.html?s=bar
// Zeigt nur die Positionen dieser Station aus bezahlten Bestellungen, älteste zuerst. Zugang nur mit Personal-PIN.

import {GROUPS, ITEMS} from '../../lib/order/menu-data.js';
import {watchStaff, staffAction, hasPin, setPin, offlineBadge} from './store.js';
import {STATION_NAMES, esc} from './shared.js';

const SLUGS = {kueche: 'kitchen', bar: 'bar'};
const slugParam = new URLSearchParams(location.search).get('s');
const station = Object.hasOwn(SLUGS, slugParam) ? SLUGS[slugParam] : undefined;
const board = document.getElementById('board');
const LATE_MIN = 10; // ab so vielen Minuten wird ein Bon rot markiert
const DONE_SHOWN = 24;
const SOUND_KEY = 'mellifluus-station-sound';
const UNDO_MIN = 15; // so lange kann „Serviert“ zurückgenommen werden

let state = null;
let knownIds = null;
let soundOn = localStorage.getItem(SOUND_KEY) === '1';
let audioCtx = null;

function tick() {
  document.getElementById('clock').textContent =
    new Date().toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'});
  if (state?.loaded) render();
}

const minutesSince = (t) => Math.max(0, Math.floor((Date.now() - t) / 60000));

function ticket(o, done) {
  const status = o.stations[station];
  const mine = o.lines.filter((l) => l.station === station);
  const others = Object.keys(o.stations).filter((s) => s !== station);
  const otherCount = o.lines.filter((l) => l.station !== station).reduce((s, l) => s + l.qty, 0);
  const mins = minutesSince(o.paidAt);
  const allDone = Object.values(o.stations).every((s) => s === 'fertig');
  const title = o.table ? `Tisch ${esc(o.table)}` : `Nr. ${o.number}`;
  const sub = o.table ? `Nr. ${o.number} · ` : '';
  const items = mine.map((l) => `
    <li><span class="s-qty">${l.qty}×</span> <span class="s-name">${esc(l.name)}</span>
      ${l.options.length ? `<span class="s-opts">${esc(l.options.map((x) => x.choice).join(' · '))}</span>` : ''}
      ${l.note ? `<span class="s-note">„${esc(l.note)}“</span>` : ''}</li>`).join('');
  const other = others.length
    ? `<p class="s-other">+ ${otherCount} ${otherCount === 1 ? 'Position' : 'Positionen'} von ${others.map((s) => STATION_NAMES[s]).join(', ')}: ${o.stations[others[0]] === 'fertig' ? 'fertig' : 'noch offen'}</p>`
    : '';
  const action = done
    ? `<div class="s-row">
        <button type="button" class="s-btn" data-set="in-arbeit" data-id="${o.id}">Rückgängig</button>
        <button type="button" class="s-btn ${allDone ? 's-btn-done' : 's-btn-warn'}" data-served="${o.id}">${allDone ? 'Serviert' : `Serviert (${others.map((s) => STATION_NAMES[s]).join(', ')} noch offen)`}</button>
      </div>`
    : status === 'neu'
      ? `<button type="button" class="s-btn s-btn-go" data-set="in-arbeit" data-id="${o.id}">Starten</button>`
      : `<button type="button" class="s-btn s-btn-done" data-set="fertig" data-id="${o.id}">Fertig</button>`;
  return `
    <article class="s-ticket s-ticket-${status}${!done && mins >= LATE_MIN ? ' s-late' : ''}">
      <header>
        <span class="s-table">${title}</span>
        <span class="s-meta">${sub}${done ? `${allDone ? 'bereit zum Servieren' : 'wartet auf andere Station'} · seit ${minutesSince(o.times[`${station}-fertig`] || o.paidAt)} min` : `${mins} min`}</span>
      </header>
      <ul class="s-items">${items}</ul>
      ${other}
      ${action}
    </article>`;
}

function render() {
  const mine = state.orders.filter((o) => station in o.stations);
  const open = mine.filter((o) => o.stations[station] !== 'fertig').sort((a, b) => a.paidAt - b.paidAt);
  // Fertig, aber noch nicht am Tisch.
  const done = mine.filter((o) => o.stations[station] === 'fertig' && !o.served && !(o.stationServed && o.stationServed[station]))
    .sort((a, b) => (b.times[`${station}-fertig`] || 0) - (a.times[`${station}-fertig`] || 0)); // neueste zuerst
  const doneAll = done.length;
  done.length = Math.min(done.length, DONE_SHOWN);
  const servedAt = (o) => o.times[`${station}-served`] || o.times.served || 0;
  const undo = mine.filter((o) => (o.served || (o.stationServed && o.stationServed[station])) && Date.now() - servedAt(o) < UNDO_MIN * 60000)
    .sort((a, b) => servedAt(b) - servedAt(a)).slice(0, 3);
  board.innerHTML = `
    <section class="s-open" aria-label="Offene Bons">
      ${open.length ? open.map((o) => ticket(o, false)).join('') : '<p class="s-empty">Keine offenen Bestellungen.</p>'}
    </section>
    ${done.length ? `<h2 class="s-done-title">Fertig, noch nicht serviert${doneAll > done.length ? ` (${doneAll - done.length} weitere nicht angezeigt)` : ''}</h2><section class="s-done">${done.map((o) => ticket(o, true)).join('')}</section>` : ''}
    ${undo.length ? `<h2 class="s-done-title">Gerade serviert</h2>${undo.map((o) => `<div class="s-undo"><span>${o.table ? `Tisch ${esc(o.table)} · ` : ''}Nr. ${o.number}</span><button type="button" class="s-btn" data-unserve="${o.id}">Zurücknehmen</button></div>`).join('')}` : ''}`;
  document.title = `${open.length ? `(${open.length}) ` : ''}${STATION_NAMES[station]} – Mellifluus`;
}

function beep() {
  if (!soundOn) return;
  audioCtx ||= new AudioContext();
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
  document.getElementById('soldOutList').innerHTML = groups;
}

if (!station) {
  document.getElementById('stationTitle').textContent = 'Station wählen';
  board.innerHTML = `
    <div class="s-choose">
      <a class="s-btn s-btn-big" href="?s=kueche">Küche<br><small>nur Speisen</small></a>
      <a class="s-btn s-btn-big" href="?s=bar">Bar<br><small>nur Getränke</small></a>
    </div>`;
} else {
  document.getElementById('stationTitle').textContent = `${STATION_NAMES[station]} · ${station === 'kitchen' ? 'nur Speisen' : 'nur Getränke'}`;
  document.getElementById('stationActions').hidden = false;
  const other = document.getElementById('otherStation');
  other.href = `?s=${station === 'kitchen' ? 'bar' : 'kueche'}`;
  other.textContent = `Zur ${station === 'kitchen' ? 'Bar' : 'Küche'}`;

  const store = watchStaff((s, denied) => {
    if (denied) { askPin(denied.message); return; }
    offlineBadge(s.online);
    state = s;
    if (!s.loaded) { // z. B. PIN nicht eingerichtet oder zu viele Versuche
      if (s.error) board.innerHTML = `<p class="s-empty">${esc(s.error)}</p>`;
      return;
    }
    pauseBtn.textContent = s.paused ? 'Bestellen ist PAUSIERT · fortsetzen' : 'Bestellungen pausieren';
    pauseBtn.classList.toggle('s-btn-warn', s.paused);
    const ids = new Set(s.orders.filter((o) => station in o.stations).map((o) => o.id));
    if (knownIds && [...ids].some((id) => !knownIds.has(id))) beep();
    knownIds = ids;
    render();
    if (document.getElementById('soldOutSheet').open && !saving) renderSoldOut();
  });
  let saving = 0;
  async function send(body) {
    saving++;
    try { await staffAction(body); } catch (err) { alert(`Nicht gespeichert: ${err.message}`); }
    saving--;
    store.refresh();
  }
  const pauseBtn = document.getElementById('pauseBtn');
  pauseBtn.addEventListener('click', () => {
    if (state?.loaded && (state.paused || confirm('Gäste können dann nicht mehr online bestellen. Pausieren?'))) send({action: 'pause', on: !state.paused});
  });
  function askPin(message) {
    state = null;
    knownIds = null;
    board.innerHTML = `
      <form class="s-login">
        <label>Personal-PIN <input type="password" name="pin" autocomplete="current-password" required></label>
        <button class="s-btn s-btn-go">Anmelden</button>
        ${hasPin() ? `<p class="o-error">${esc(message)}</p>` : ''}
      </form>`;
    setPin(null);
    board.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault();
      setPin(new FormData(e.target).get('pin'));
      board.innerHTML = '<p class="s-empty">Wird geladen …</p>';
      store.refresh();
    });
  }
  if (hasPin()) store.refresh(); else askPin('');

  board.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-set]');
    if (b) send({action: 'station', id: b.dataset.id, station, status: b.dataset.set});
    const p = e.target.closest('button[data-served]');
    if (p) send({action: 'served', id: p.dataset.served, station, served: true});
    const u = e.target.closest('button[data-unserve]');
    if (u) send({action: 'served', id: u.dataset.unserve, station, served: false});
  });

  const soundBtn = document.getElementById('soundBtn');
  if (soundOn) { soundBtn.textContent = 'Ton an'; soundBtn.setAttribute('aria-pressed', 'true'); } // Browser spielt Ton erst nach dem ersten Tippen
  soundBtn.addEventListener('click', () => {
    soundOn = !soundOn;
    soundBtn.textContent = soundOn ? 'Ton an' : 'Ton aus';
    soundBtn.setAttribute('aria-pressed', String(soundOn));
    localStorage.setItem(SOUND_KEY, soundOn ? '1' : '0');
    if (soundOn) beep(); // Browser erlauben Ton erst nach einem Tippen
  });

  const sheet = document.getElementById('soldOutSheet');
  document.getElementById('soldOutBtn').addEventListener('click', () => { if (!state?.loaded) return; renderSoldOut(); sheet.showModal(); });
  document.getElementById('soldOutClose').addEventListener('click', () => sheet.close());
  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
  document.getElementById('soldOutList').addEventListener('change', (e) => {
    const box = e.target.closest('input[data-soldout]');
    if (box) send({action: 'soldout', item: box.dataset.soldout, on: box.checked});
  });
}

tick();
setInterval(tick, 30000);
