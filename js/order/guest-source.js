// Bestellseite für Gäste, wie am Bestell-Terminal: ein Schritt je Bildschirm.
// Name -> Karte -> Prüfen (+ Trinkgeld) -> Zahlart -> Bestellnummer mit Live-Status und Beleg.
// Jeder Tisch hat einen eigenen QR-Code (bestellen.html?t=5); das Personal bringt an den Tisch.
// Ohne Tisch im Link wählt der Gast ihn vor dem Bezahlen selbst.

import {CATEGORIES, GROUPS, ITEMS} from '../../lib/order/menu-data.js';
import {priceCart, resolveOptions, euro, MAX_QTY} from '../../lib/order/pricing.js';
import {watchGuest, placeOrder, findOrder, callService, cancelOrder, offlineBadge} from './store.js';
import {FOOD_INFO, infoText} from '../../lib/order/food-info.js';
import {TABLES, isTable} from '../../lib/order/tables.js';
import {PAY_TEXT, NAME_MAX, NAME_ERROR, TIP_ERROR, cleanName, parseTip, toPay} from '../../lib/order/pay.js';
import {receiptHtml, GUEST_STATION_NAMES, STATUS_TEXT, esc, setHtml, berlinDay} from './shared.js';
import {DRINK_TEXT} from '../../lib/order/drink-text.js';
import {PICKS, SWEET_WITH_DRINKS, DRINKS_WITH_FOOD} from '../../lib/order/picks.js';

const params = new URLSearchParams(location.search);

const app = document.getElementById('app');
const sheet = document.getElementById('sheet');
const sheetForm = document.getElementById('sheetForm');
const cartBar = document.getElementById('cartBar');
const toastEl = document.getElementById('toast');

const CARTS_KEY = 'mellifluus-carts'; // je Name: {name, rows, tip, own}
const NAMES_KEY = 'mellifluus-names'; // wer auf diesem Handy heute bestellt hat
const MINE_KEY = 'mellifluus-mine';
const AWAIT_KEY = 'mellifluus-awaiting'; // Stripe-Bestellung, deren Zahlung noch bestätigt wird
const KEY_KEY = 'mellifluus-order-key';
const TABLE_KEY = 'mellifluus-table';
const VISITS_KEY = 'mellifluus-visits'; // je Tisch der zuletzt gesehene Besuch (ändert sich, wenn der Service ihn freigibt)
const NAME_KEY = 'mellifluus-name'; // wer in diesem Tab gerade bestellt
const ACKED_KEY = 'mellifluus-refunds-seen'; // Erstattungen, deren Hinweis der Gast geschlossen hat
const ORDER_ID = /^\d{4}-\d{2}-\d{2}_[a-z0-9]{16,32}$/; // wie ID_RE auf dem Server

// Warenkörbe nur für diesen Tab; "meine Bestellungen" bleiben auch nach Neuladen/Schließen erhalten.
const carts = loadJSON(sessionStorage, CARTS_KEY, {});
let guest = sessionStorage.getItem(NAME_KEY) || '';
let mine = loadJSON(localStorage, MINE_KEY, []);
const announced = new Set(); // Bestellungen, für die "fertig" schon gemeldet wurde

// Tisch aus dem QR-Code (?t=5) hat Vorrang, sonst der zuletzt gewählte in diesem Tab.
// Ein neuer Scan (anderer ?t= als zuletzt in diesem Tab) setzt den Tisch neu; beim Neuladen derselben Adresse
// bleibt eine vom Gast geänderte Wahl erhalten.
const SCANNED_KEY = 'mellifluus-table-scanned';
const urlTable = isTable(params.get('t')) ? params.get('t') : null;
const rescanned = urlTable && urlTable !== sessionStorage.getItem(SCANNED_KEY);
if (urlTable) sessionStorage.setItem(SCANNED_KEY, urlTable);
let table = rescanned ? urlTable : (sessionStorage.getItem(TABLE_KEY) || urlTable);
if (!isTable(table)) table = null;
const lastTable = sessionStorage.getItem(TABLE_KEY);
if (table) sessionStorage.setItem(TABLE_KEY, table);
const badTable = params.has('t') && !isTable(params.get('t'));
let tableClosed = false; // Hinweis auf dem Namens-Bildschirm
let activeCat = CATEGORIES[0].id;
// Eine offene Kartenzahlung steht auch in localStorage: ein zweiter Tab schließt sie, bevor er neu bezahlt.
let awaiting = loadJSON(sessionStorage, AWAIT_KEY, null) || loadJSON(localStorage, AWAIT_KEY, null); // {id, rows: gesendete Positionen, name, table, visit, stripe, returned}
let noticeId = '';
let notice = ''; // kommt nach Neuladen mit der nächsten Abfrage wieder
// Der Schritt steckt im Verlauf: Zurück-Taste = ein Schritt zurück, Neuladen bleibt stehen.
let step = history.state?.step || 'start';
let depth = history.state?.depth || 0;
let pending = null; // Bestellstatus, der nach dem Zurückspulen gezeigt wird
let stepAt = 0;
const TAP_LOCK_MS = 700; // Doppeltipp auf „Weiter“ darf nicht gleich eine Zahlart treffen
// Gemerkte Bestellungen früherer Tage nicht mehr abfragen.
// Auch die von gestern: eine Erstattung kann über Nacht kommen.
const polledIds = () => [...new Set([...mine.filter((id) => id.slice(0, 10) >= berlinDay(Date.now() - 86400000)), awaiting?.id].filter(Boolean))];
const store = watchGuest(polledIds, () => table, onState, () => awaiting?.returned);
let state = store.get();
const closed = () => state.closed || (state.loaded && (!state.payment || state.paused)
  ? 'Online-Bestellen ist gerade nicht möglich. Bitte bestellen Sie an der Theke.' : '');

function loadJSON(store, key, fallback) {
  try { return JSON.parse(store.getItem(key)) ?? fallback; } catch { return fallback; }
}
const keyOf = (name) => name.toLocaleLowerCase('de');

// Dieser Tab, sonst dieses Handy; undefined = noch nie gesehen.
function visitOf(t) {
  return tabVisit(t) ?? loadJSON(localStorage, VISITS_KEY, {})[t];
}
// Nur was dieser Tab selbst gesehen hat, darf Eingaben als veraltet werten.
function tabVisit(t) {
  return loadJSON(sessionStorage, VISITS_KEY, {})[t];
}
function setVisit(t, id) {
  for (const s of [sessionStorage, localStorage]) s.setItem(VISITS_KEY, JSON.stringify({...loadJSON(s, VISITS_KEY, {}), [t]: id}));
}
// Von den Gästen, die jetzt am Tisch sind (Server-Zeit gegen Server-Zeit).
const current = (o) => !(o.createdAt <= visitOf(o.table));
// Wer den Tisch wechselt, nimmt seinen Warenkorb mit.
function carryCart(t) {
  const cart = carts[keyOf(guest)];
  if (!cart || cart.table === t) return;
  Object.assign(cart, {table: t, visit: undefined});
  sessionStorage.setItem(CARTS_KEY, JSON.stringify(carts));
}
if (rescanned) { // neuer Scan in diesem Tab
  if (lastTable && lastTable !== table) setVisit(table, undefined); // umgesetzt, wie in setTable
  carryCart(table);
}
// true = der Tisch wurde freigegeben, seit dieser Tab ihn zuletzt gesehen hat.
// Nur ein neuerer Besuch beendet etwas: beim Zurücknehmen wird die Nummer wieder kleiner.
function followVisit({table: t, id}) {
  const ended = id > tabVisit(t);
  // Neu geöffnet: nichts zurückzusetzen, nur der Hinweis, falls von diesem Handy heute dort bestellt wurde.
  if (id > visitOf(t) && loadJSON(localStorage, NAMES_KEY, []).some((n) => n.day === berlinDay() && n.table === t && n.t <= id)) tableClosed = true;
  setVisit(t, id);
  for (const [name, cart] of Object.entries(carts)) {
    if (cart.table !== t) continue;
    if (cart.visit < id) delete carts[name];
    else cart.visit = id;
  }
  saveCart();
  return ended;
}
function endVisit(id) {
  guest = '';
  sessionStorage.removeItem(NAME_KEY);
  sessionStorage.removeItem(KEY_KEY);
  if (awaiting?.table === table && awaiting.visit !== id && !awaiting.stripe) setAwaiting(null);
  tableClosed = true;
  closeSheet();
  toStart();
}
const basket = (name = guest) => (carts[keyOf(name)] ||= {name, rows: [], tip: '0', own: ''});
const saveCart = () => sessionStorage.setItem(CARTS_KEY, JSON.stringify(carts));
function knownNames() {
  const stored = loadJSON(localStorage, NAMES_KEY, []).filter((n) => n.day === berlinDay() && (!table || n.table === table) && !(n.t <= visitOf(n.table)));
  const open = Object.values(carts).filter((c) => c.rows.length);
  return [...new Map([...stored, ...open].map((c) => [keyOf(c.name), c.name])).values()];
}
function rememberName({name, table: at, createdAt}) {
  if (!name) return;
  const rest = loadJSON(localStorage, NAMES_KEY, []).filter((n) => n.day === berlinDay() && !(n.table === at && keyOf(n.name) === keyOf(name)));
  localStorage.setItem(NAMES_KEY, JSON.stringify([...rest, {day: berlinDay(), table: at, name, t: createdAt}]));
}
const saveMine = () => {
  // Andere Tabs desselben Browsers können inzwischen Bestellungen ergänzt haben: nicht überschreiben.
  const stored = loadJSON(localStorage, MINE_KEY, []);
  mine = [...new Set([...stored, ...mine])];
  localStorage.setItem(MINE_KEY, JSON.stringify(mine.slice(-20)));
};

function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => toastEl.classList.remove('show'), 2200);
}

// ---------------------------------------------------------------- Schritte
function go(next) {
  history.pushState({step: next, depth: ++depth}, '');
  enter(next);
}
const back = () => history.back();
const toStart = () => { if (depth) history.go(-depth); else enter('start'); };
function enter(next) {
  step = next;
  stepAt = Date.now();
  toastEl.classList.remove('show'); // sonst verdeckt eine Meldung die Knöpfe
  draw(true);
  window.scrollTo(0, 0);
  app.querySelector('h1')?.focus({preventScroll: true});
}

const heading = (text) => `<h1 tabindex="-1">${text}</h1>`;
const backHtml = () => (depth ? '<button type="button" class="o-link o-back" data-back>‹ Zurück</button>' : '');
const closedHtml = () => (closed() ? `<p class="o-error">${closed()}</p>` : '');
const noticeHtml = () => (notice
  ? `<div class="o-error" role="alert">${esc(notice)} <button type="button" class="o-link" data-notice-ok>Verstanden</button></div>`
  : awaiting?.returned ? '<p class="o-called" role="status">Zahlung wird bestätigt … Bitte einen Moment.</p>' : '');
function setNotice(text) {
  notice = text;
}
const tableClosedHtml = () => (tableClosed ? '<p class="o-called" role="status">Der Tisch wurde abgeschlossen.</p>' : '');

function nameHtml() {
  return `${backHtml()}${noticeHtml()}${tableClosedHtml()}${closedHtml()}
    <form class="o-screen" data-form="name">
      <p class="o-claim">Specialty Coffee · 100% Halal</p>
      ${heading('Wie heißen Sie?')}
      <input type="text" class="o-big-input" name="guest" required maxlength="${NAME_MAX}" autocomplete="given-name" aria-label="Ihr Vorname" placeholder="Vorname">
      <button type="submit" class="o-btn o-btn-primary o-btn-block o-btn-big">Weiter</button>
    </form>
    ${callHtml()}`;
}

function startHtml() {
  const names = knownNames();
  if (!names.length) return nameHtml() + myOrdersHtml();
  const buttons = names.map((n) => {
    const count = (carts[keyOf(n)]?.rows || []).reduce((s, r) => s + r.qty, 0);
    return `<button type="button" class="o-btn o-btn-block o-btn-big" data-name="${esc(n)}">${esc(n)}${count ? ` <small>· ${count} im Warenkorb</small>` : ''}</button>`;
  }).join('');
  return `${noticeHtml()}${tableClosedHtml()}${closedHtml()}
    <div class="o-screen">
      ${heading('Wer bestellt?')}
      ${buttons}
      <button type="button" class="o-btn o-btn-primary o-btn-block o-btn-big" data-new-name>Neuer Name</button>
    </div>
    ${callHtml()}
    ${myOrdersHtml()}`;
}

const descOf = (item) => item.desc || DRINK_TEXT[item.id];

function itemHtml(item, out, img) {
  const tags = (item.tags || []).map((t) => `<span class="o-tag">${esc(t)}</span>`).join('');
  const desc = descOf(item);
  return `
    <li>
      <button type="button" class="o-item${img ? ' o-item-photo' : ''}" data-item="${item.id}" ${out ? 'disabled' : ''}>
        ${img ? `<img src="${esc(img)}" alt="" width="64" height="64">` : ''}
        <span class="o-item-text">
          <span class="o-item-name">${esc(item.name)} ${tags}</span>
          ${desc ? `<span class="o-item-desc">${esc(desc)}</span>` : ''}
          ${out ? '<span class="o-soldout">Gerade ausverkauft</span>' : ''}
        </span>
        <span class="o-item-price">${euro(item.price)}${item.options.some((o) => o.id === 'size') ? '<small>ab</small>' : ''}</span>
        <span class="o-item-add" aria-hidden="true">+</span>
      </button>
    </li>`;
}

// Nur in der ersten Kategorie, damit die anderen Listen direkt beginnen.
function picksHtml(soldOut) {
  if (activeCat !== CATEGORIES[0].id) return '';
  const items = PICKS.filter((p) => !soldOut.has(p.id)).map((p) => {
    const item = ITEMS.find((i) => i.id === p.id);
    return item ? itemHtml(item, false, p.img) : '';
  }).join('');
  return items && `<section class="o-group o-picks"><h2>Unsere Empfehlung</h2><ul>${items}</ul></section>`;
}

function menuHtml() {
  const soldOut = new Set(state.soldOut);
  const tabs = CATEGORIES.map((c) => `
    <button type="button" class="o-tab${c.id === activeCat ? ' active' : ''}" data-cat="${c.id}" aria-pressed="${c.id === activeCat}">${esc(c.name)}</button>`).join('');
  const groups = GROUPS.filter((g) => g.category === activeCat).map((g) => {
    const items = ITEMS.filter((i) => i.group === g.id).map((i) => itemHtml(i, soldOut.has(i.id))).join('');
    return `<section class="o-group"><h2>${esc(g.name)}${g.subtitle ? ` <small>${esc(g.subtitle)}</small>` : ''}</h2><ul>${items}</ul></section>`;
  }).join('');

  return `
    <div class="o-topline">${backHtml()}${callHtml()}</div>${closedHtml()}
    ${heading(`Hallo ${esc(guest)}, was darf es sein?`)}
    <nav class="o-tabs" aria-label="Kategorien">${tabs}</nav>
    ${picksHtml(soldOut)}
    ${groups}
    <p class="o-footnote"><strong>Allergene &amp; Zusatzstoffe:</strong> Bitte fragen Sie unser Personal.
    Alle Preise in Euro inkl. MwSt.</p>`;
}

// Bedienung an den Tisch holen (zahlen, fragen). Geht auch bei pausiertem Bestellen.
function callHtml() {
  if (!state.loaded || !state.payment || state.closed) return '';
  return table && state.called === table
    ? '<p class="o-call o-called" role="status">Service ist gerufen. Wir kommen an Ihren Tisch.</p>'
    : '<p class="o-call"><button type="button" class="o-btn" data-call>Service rufen</button></p>';
}

async function ringService(button) {
  if (!table) { openTablePicker(false, true); return; }
  if (button) button.disabled = true;
  try {
    await callService(table, visitOf(table));
    await store.refresh();
  } catch (err) {
    toast(err.message);
    store.refresh(); // z. B. Tisch inzwischen abgeschlossen
  }
  if (button) button.disabled = false;
}

function myOrdersHtml() {
  // Serviert, aber noch nicht bezahlt, bleibt oben stehen.
  const isOpen = (o) => !o.served || o.payment.unpaid;
  const orders = state.orders.filter((o) => mine.includes(o.id) && current(o) && isOpen(o));
  const served = state.orders.filter((o) => mine.includes(o.id) && current(o) && !isOpen(o)).slice(-5).reverse();
  const receipts = served.length ? `<p class="o-receipts">Belege: ${served.map((o) => `<button type="button" class="o-link" data-receipt="${o.id}">Nr. ${o.number}</button>`).join('')}</p>` : '';
  if (!orders.length) return receipts ? `<section class="o-mine">${receipts}</section>` : '';
  const rows = orders.slice().reverse().map((o) => `
    <li><button type="button" class="o-mine-row" data-show-order="${o.id}">
      <span>Nr. <strong>${o.number}</strong>${o.table ? ` · Tisch ${esc(o.table)}` : ''}${o.name ? ` · ${esc(o.name)}` : ''}</span>
      <span>${o.served ? 'Serviert' : isReady(o) ? '<span class="o-status o-status-fertig">Kommt gleich</span>' : stationSummary(o)}</span>
      ${payLine(o)}
    </button></li>`).join('');
  return `<section class="o-mine"><h2>Ihre Bestellungen</h2><ul>${rows}</ul>${receipts}</section>`;
}

const payLine = (o) => `<span class="o-pay${o.payment.unpaid ? ' o-pay-due' : ''}">${esc(o.payment.unpaid ? PAY_TEXT.due : PAY_TEXT.paid)} · ${euro(toPay(o))}${o.tip ? ` (inkl. ${euro(o.tip)} ${PAY_TEXT.tip})` : ''}</span>`;

function stationSummary(o) {
  if (o.held) return '<span class="o-status">Wartet auf Zahlung</span>';
  return Object.entries(o.stations)
    .map(([st, s]) => `${GUEST_STATION_NAMES[st]}: <span class="o-status o-status-${s}">${STATUS_TEXT[s]}</span>`)
    .join(' · ');
}

function renderCartBar() {
  const cart = basket().rows;
  const count = cart.reduce((s, r) => s + r.qty, 0);
  cartBar.hidden = count === 0 || step !== 'menu';
  if (!count) return;
  let total = 0;
  const off = new Set(state.soldOut);
  try { total = priceCart(cart.filter((r) => !off.has(r.id))).total; } catch { /* veraltete Position, wird im Warenkorb gemeldet */ }
  document.getElementById('cartCount').textContent = count;
  document.getElementById('cartTotal').textContent = total ? euro(total) : ''; // alles ausverkauft: kein „0,00“
}

// ---------------------------------------------------------------- Artikel-Auswahl
function openItem(id) {
  const item = ITEMS.find((i) => i.id === id);
  if (!item) return;
  const opts = item.options.map((o) => {
    const inputs = o.choices.map((c, idx) => `
      <label class="o-choice">
        <input type="${o.type === 'one' ? 'radio' : 'checkbox'}" name="${o.id}" value="${c.id}" ${o.type === 'one' && idx === 0 ? 'checked' : ''}>
        <span>${esc(c.name)}</span>
        <span class="o-choice-price">${c.price ? `+ ${euro(c.price)}` : ''}</span>
      </label>`).join('');
    return `<fieldset class="o-fieldset"><legend>${esc(o.name)}${o.type === 'many' ? ' <small>(optional)</small>' : ''}</legend>${inputs}</fieldset>`;
  }).join('');
  sheetForm.innerHTML = `
    <div class="o-sheet-head">
      <h2 id="sheetTitle">${esc(item.name)}</h2>
      <button type="button" class="o-close" data-close aria-label="Schließen">×</button>
    </div>
    ${descOf(item) ? `<p class="o-sheet-desc">${esc(descOf(item))}</p>` : ''}
    <p class="o-sheet-desc">${FOOD_INFO.map(([field, label]) => `${label}: ${esc(infoText(item[field]))}`).join('<br>')}
      ${FOOD_INFO.every(([field]) => item[field]?.length) ? '' : '<br>Bitte fragen Sie vor dem Bestellen unser Personal.'}</p>
    ${opts}
    <label class="o-note-label">Hinweis zum ${item.station === 'kitchen' ? 'Essen' : 'Getränk'} <small>(optional)</small>
      <input type="text" name="note" maxlength="140" placeholder="${item.station === 'kitchen' ? 'z. B. ohne Zwiebeln' : 'z. B. extra heiß, wenig Eis'}">
    </label>
    <div class="o-sheet-foot">
      <div class="o-qty" role="group" aria-label="Menge">
        <button type="button" data-qty="-1" aria-label="Weniger">−</button>
        <output name="qty">1</output>
        <button type="button" data-qty="1" aria-label="Mehr">+</button>
      </div>
      <button type="submit" class="o-btn o-btn-primary" id="addBtn">Hinzufügen</button>
    </div>`;
  sheetForm.dataset.item = id;
  sheetForm.dataset.mode = 'item';
  updateItemPrice();
  openSheet();
}

function readItemForm() {
  const item = ITEMS.find((i) => i.id === sheetForm.dataset.item);
  const fd = new FormData(sheetForm);
  const sel = {};
  for (const o of item.options) sel[o.id] = o.type === 'one' ? fd.get(o.id) : fd.getAll(o.id);
  const qty = Number(sheetForm.querySelector('output[name=qty]').value);
  return {item, sel, qty, note: String(fd.get('note') || '').trim()};
}

function updateItemPrice() {
  const {item, sel, qty} = readItemForm();
  const {extra} = resolveOptions(item, sel);
  document.getElementById('addBtn').textContent = `Hinzufügen · ${euro((item.price + extra) * qty)}`;
}

const rowKey = (r) => JSON.stringify([r.id, r.sel, r.note]);

function addToCart({item, sel, qty, note}) {
  if (state.soldOut.includes(item.id)) { toast(`${item.name} ist gerade ausverkauft.`); return; }
  const cart = basket().rows;
  const key = rowKey({id: item.id, sel, note});
  const existing = cart.find((r) => rowKey(r) === key);
  if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + qty);
  else cart.push({id: item.id, qty, sel, note});
  const inCart = (existing || cart[cart.length - 1]).qty;
  if (basket().table !== table) Object.assign(basket(), {table, visit: tabVisit(table)});
  saveCart();
  renderCartBar();
  toast(inCart === qty ? `${qty}× ${item.name} im Warenkorb` : `${item.name}: jetzt ${inCart}× im Warenkorb${inCart === MAX_QTY ? ' (Maximum)' : ''}`);
}

// ---------------------------------------------------------------- Prüfen
// null = etwas ist ausverkauft oder nicht mehr auf der Karte.
function price(rows) {
  try { return priceCart(rows, {soldOut: state.soldOut}); } catch { return null; }
}
const TIPS = [['0', 'Keins'], ['100', euro(100)], ['200', euro(200)], ['10%', '10 %'], ['own', 'Betrag']];
// Gewähltes Trinkgeld in Cent; null = eigene Eingabe ungültig.
function tipCents(total) {
  const {tip, own} = basket();
  if (tip === '10%') return Math.round(total / 10);
  if (tip !== 'own') return Number(tip);
  return own.trim() ? parseTip(own) : 0;
}

// Nur Getränke im Korb: etwas Süßes; nur Essen: ein Getränk. Legt nie selbst etwas hinein.
function suggestHtml(cart) {
  const stations = new Set(cart.map((r) => ITEMS.find((i) => i.id === r.id)?.station));
  if (stations.has('bar') === stations.has('kitchen')) return '';
  const rows = (stations.has('bar') ? SWEET_WITH_DRINKS : DRINKS_WITH_FOOD)
    .filter((id) => !state.soldOut.includes(id))
    .map((id) => ITEMS.find((i) => i.id === id)).filter(Boolean).slice(0, 2)
    .map((i) => `
      <li><span>${esc(i.name)}</span><span>${euro(i.price)}</span>
        <button type="button" class="o-item-add" data-suggest="${i.id}" aria-label="${esc(i.name)} hinzufügen">+</button></li>`).join('');
  return rows && `<div class="o-suggest"><p>Dazu passt:</p><ul>${rows}</ul></div>`;
}

// Mit Auswahl (Milch, Sorte …) öffnet sich der normale Dialog.
function reviewHtml() {
  const cart = basket().rows;
  const priced = price(cart);
  let problem = '';
  try { priceCart(cart, {soldOut: state.soldOut}); } catch (err) { problem = err.message; }
  const rows = cart.map((r, idx) => {
    const item = ITEMS.find((i) => i.id === r.id);
    const line = price([r])?.lines[0];
    const name = item ? item.name : 'Nicht mehr verfügbar';
    return `
      <li class="o-cart-row${line ? '' : ' o-cart-row-bad'}">
        <div class="o-cart-main">
          <span class="o-cart-name">${esc(name)}</span>
          ${line && line.options.length ? `<span class="o-cart-opts">${esc(line.options.map((o) => o.choice).join(', '))}</span>` : ''}
          ${r.note ? `<span class="o-cart-opts">„${esc(r.note)}“</span>` : ''}
          ${line ? '' : '<span class="o-soldout">Gerade nicht verfügbar. Bitte entfernen Sie den Artikel.</span>'}
        </div>
        <div class="o-qty o-qty-small" role="group" aria-label="Menge ${esc(name)}">
          <button type="button" data-cart-qty="${idx}" data-delta="-1" aria-label="Weniger">−</button>
          <output>${r.qty}</output>
          <button type="button" data-cart-qty="${idx}" data-delta="1" aria-label="Mehr">+</button>
        </div>
        <span class="o-cart-price">${line ? euro(line.total) : ''}</span>
        <button type="button" class="o-link o-remove" data-remove="${idx}" aria-label="${esc(name)} entfernen">Entfernen</button>
      </li>`;
  }).join('');
  return `${backHtml()}${noticeHtml()}
    <form class="o-screen" data-form="review">
      ${heading(`${esc(guest)}, passt alles?`)}
      <ul class="o-cart">${rows}</ul>
      ${priced && cart.length ? `
        <p class="o-vat">enthält ${priced.vat.map((v) => `${v.rate} % MwSt. ${euro(v.tax)}`).join(', ')}</p>
        <div class="o-total"><span>Gesamt</span><strong>${euro(priced.total)}</strong></div>
        ${closed() ? '' : suggestHtml(cart)}
        <div class="o-place">
          <span>Ihr Platz: <strong>${table ? `Tisch ${esc(table)}` : 'noch nicht gewählt'}</strong></span>
          <button type="button" class="o-link" data-pick-table>${table ? 'ändern' : 'Tisch wählen'}</button>
        </div>
        ${closed() ? closedHtml() : '<button type="submit" class="o-btn o-btn-primary o-btn-block o-btn-big">Weiter</button>'}`
      : `<p class="o-error">${cart.length ? esc(problem) : 'Ihr Warenkorb ist leer.'}</p>`}
    </form>`;
}

const icon = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const PAY_ICONS = {
  cash: icon('<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M5.5 9.5v5M18.5 9.5v5"/>'),
  digital: icon('<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M10.5 18.5h3M9.5 9.5c1.5-1.5 3.5-1.5 5 0M11 11.5c.6-.6 1.4-.6 2 0"/>'),
};
// Nur Testmodus: Zahlarten mit erfundenen Daten. Auf der echten Seite wählt der Gast bei Stripe.
const WALLETS = [
  ['applepay', 'Apple Pay', 'Testkarte •••• 4242'],
  ['googlepay', 'Google Pay', 'gast@example.com'],
  ['paypal', 'PayPal', 'gast@example.com'],
  ['karte', 'Kredit- oder Debitkarte', 'Visa, Mastercard'],
];
const walletsHtml = () => `
  <fieldset class="o-fieldset"><legend>Zahlart <small>(Testdaten)</small></legend>${WALLETS.map(([id, name, detail]) => `
    <label class="o-choice o-wallet"><input type="radio" name="wallet" value="${id}"><span>${name}<small>${detail}</small></span></label>`).join('')}
    <div class="o-testcard" id="testCard" hidden>
      <label>Kartennummer <input type="text" value="4242 4242 4242 4242" readonly></label>
      <label>Gültig bis <input type="text" value="12/30" readonly></label>
      <label>Prüfziffer <input type="text" value="123" readonly></label>
    </div>
  </fieldset>`;
const tipFieldsHtml = () => `
  <fieldset class="o-fieldset"><legend>${PAY_TEXT.tip} <small>(freiwillig)</small></legend>
    <div class="o-tips">${TIPS.map(([value, label]) => `
      <label class="o-tip"><input type="radio" name="tip" value="${value}"><span>${label}</span></label>`).join('')}
    </div>
    <label class="o-note-label" id="tipOwn" hidden>${PAY_TEXT.tip} in Euro
      <input type="text" name="tipAmount" inputmode="decimal" maxlength="7" placeholder="z. B. 1,50">
    </label>
  </fieldset>`;

// Fenster „Digital bezahlen“ über der Auswahl Bar/Digital. Trinkgeld gibt es nur hier; bar bekommt es der Service direkt.
function tipHtml() {
  const priced = price(basket().rows);
  if (!priced || !priced.lines.length || closed() || !state.payment) return payHtml();
  const test = state.payment === 'test';
  return `
    <div class="o-window-wrap">
      <form class="o-window o-screen" data-form="tip">
        <div class="o-window-head">
          ${heading(PAY_TEXT.digitalChoice)}
          <button type="button" class="o-close" data-back aria-label="Schließen">×</button>
        </div>
        ${test ? walletsHtml() : ''}
        ${tipFieldsHtml()}
        <div class="o-total"><span>Gesamt</span><strong id="tipTotal">${euro(priced.total)}</strong></div>
        <button type="button" class="o-btn o-btn-primary o-btn-block o-btn-big" data-pay="digital">Zahlungspflichtig bestellen</button>
        <p class="o-fine">${esc(test ? PAY_TEXT.digitalTestHint : PAY_TEXT.digitalStripeHint)}</p>
      </form>
    </div>
    <div inert>${payHtml()}</div>`;
}

// Trinkgeld nach dem Zeichnen einsetzen: sonst zeichnet jede Eingabe den Bildschirm neu.
function fillTip() {
  const form = app.querySelector('[data-form=tip]');
  if (!form) return;
  form.elements.tip.value = basket().tip;
  if (form.elements.wallet) form.elements.wallet.value = basket().wallet || 'applepay';
  form.elements.tipAmount.value = basket().own;
  updateTip();
}
function updateTip() {
  const card = document.getElementById('testCard');
  if (card) card.hidden = basket().wallet !== 'karte';
  document.getElementById('tipOwn').hidden = basket().tip !== 'own';
  const {total} = price(basket().rows);
  document.getElementById('tipTotal').textContent = euro(total + (tipCents(total) || 0));
}

function changeCartQty(idx, delta) {
  const cart = basket().rows;
  const row = cart[idx];
  if (!row) return;
  row.qty += delta;
  if (row.qty < 1) cart.splice(idx, 1);
  else row.qty = Math.min(MAX_QTY, row.qty);
  saveCart();
  if (!cart.length) { back(); return; }
  draw();
  (app.querySelector(`[data-cart-qty="${idx}"][data-delta="${delta}"]`) || app.querySelector('h1')).focus();
}

// ---------------------------------------------------------------- Zahlung
function payHtml() {
  const priced = price(basket().rows);
  if (!priced || !priced.lines.length || closed() || !state.payment) {
    const why = closed() || (!state.loaded ? 'Einen Moment …' : priced?.lines.length ? 'Keine Verbindung zum Server.' : 'Bitte prüfen Sie den Warenkorb.');
    return `${backHtml()}${heading('Bezahlen')}<p class="o-error">${why}</p>`;
  }
  return `${backHtml()}
    <div class="o-screen">
      ${heading('Wie möchten Sie zahlen?')}
      <p class="o-total"><span>${esc(guest)}${table ? ` · Tisch ${esc(table)}` : ''}</span><strong>${euro(priced.total)}</strong></p>
      ${[
    ['cash', PAY_TEXT.cashChoice, `Zahlungspflichtig bestellen · ${euro(priced.total)}`, state.cashFirst ? PAY_TEXT.cashFirstHint : PAY_TEXT.cashHint],
    ['digital', PAY_TEXT.digitalChoice, state.payment === 'test' ? 'Apple Pay, Google Pay, PayPal, Karte' : 'Karte und weitere Zahlarten', state.payment === 'test' ? PAY_TEXT.digitalTestHint : PAY_TEXT.digitalStripeHint],
  ].map(([value, label, line, hint]) => `
      <button type="button" class="o-paybtn" ${value === 'cash' ? 'data-pay="cash"' : 'data-tip'}>
        <span class="o-payicon">${PAY_ICONS[value]}</span>
        <span class="o-paytext"><strong>${esc(label)}</strong><span>${line}</span><small>${esc(hint)}</small></span>
        <span class="o-paygo" aria-hidden="true">›</span>
      </button>`).join('')}
      <p class="o-fine">Es gelten die Preise laut Karte. Bei Problemen hilft unser Personal gern.
        <a href="datenschutz.html">Datenschutz</a> · <a href="impressum.html">Impressum</a></p>
    </div>`;
}

function invalid(input, message) {
  input.setCustomValidity(message);
  input.reportValidity();
}

// Gleicher Warenkorb, Tisch, Name, Zahlart und Trinkgeld = gleicher Schlüssel, damit Wiederholen nie doppelt bestellt.
function orderKey(rows, name, method, tip) {
  const signature = JSON.stringify([table, rows, name, method, tip]);
  const saved = loadJSON(sessionStorage, KEY_KEY, null);
  if (saved?.signature === signature) return saved.key;
  const key = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
  sessionStorage.setItem(KEY_KEY, JSON.stringify({signature, key}));
  return key;
}

async function pay(method, btn) {
  if (paying) return;
  if (!table) { openTablePicker(); return; }
  const name = guest;
  const rows = basket().rows.map((r) => ({...r}));
  const priced = price(rows);
  const tip = priced && (method === 'cash' ? 0 : tipCents(priced.total));
  if (!rows.length || !priced) { back(); return; }
  if (tip === null) { invalid(app.querySelector('input[name=tipAmount]'), TIP_ERROR); return; }
  const at = table;
  carryCart(at);
  const visit = basket().visit ?? visitOf(at);
  const label = btn.innerHTML;
  const buttons = app.querySelectorAll('[data-pay]');
  buttons.forEach((b) => { b.disabled = true; });
  btn.textContent = 'Wird gesendet …';
  paying = true;
  let sent = false;
  try {
    // Eine frühere Bestellung ist noch unbestätigt: erst nachfragen, sonst wird evtl. doppelt bestellt.
    awaiting ||= loadJSON(localStorage, AWAIT_KEY, null); // in einem anderen Tab begonnen
    if (awaiting) {
      const earlier = await findOrder(awaiting.id);
      if (earlier) {
        paying = false;
        finishOrder(earlier);
        toast('Ihre frühere Bestellung ist angekommen. Bitte prüfen Sie den Warenkorb.');
        return;
      }
      // Eine noch offene Bezahlseite schließen, sonst könnte später doppelt bezahlt werden.
      if (awaiting.stripe) {
        const closedPage = await cancelOrder(awaiting.id);
        if (closedPage.refund) {
          paying = false;
          showRefund(closedPage.refund);
          return;
        }
        if (closedPage.order) {
          paying = false;
          finishOrder(closedPage.order);
          toast('Ihre frühere Bestellung ist angekommen. Bitte prüfen Sie den Warenkorb.');
          return;
        }
        sessionStorage.removeItem(KEY_KEY);
      }
      setAwaiting(null);
    }
    const key = orderKey(rows, name, method, tip);
    // ID schon vor dem Senden merken: geht die Antwort verloren, findet die Abfrage die Bestellung trotzdem.
    const from = {table: at, visit};
    setAwaiting(`${berlinDay()}_${key}`, rows, name, from);
    sent = true;
    const result = await placeOrder({table: at, cart: rows, key, name, method, tip, visit});
    if (result.url) {
      setAwaiting(result.id, rows, name, {...from, stripe: true});
      mine.push(result.id); // auch in localStorage: Tab zu und neu gescannt zeigt die bezahlte Bestellung
      saveMine();
      location.href = result.url;
      return;
    }
    paying = false;
    finishOrder(result.order, rows, name);
  } catch (err) {
    if (sent && (err.status < 500 || err.status === 503)) setAwaiting(null); // sicher abgelehnt
    if (err.refunded) sessionStorage.removeItem(KEY_KEY); // diese Bestellung ist erledigt, neu beginnen
    toast(sent ? err.message : 'Keine Verbindung zum Server.');
    buttons.forEach((b) => { b.disabled = false; });
    btn.innerHTML = label;
    store.refresh();
  } finally {
    paying = false;
  }
}

function setAwaiting(id, rows = [], name = '', from = {}) {
  const old = awaiting?.id;
  awaiting = id ? {id, rows, name, ...from} : null;
  if (id) sessionStorage.setItem(AWAIT_KEY, JSON.stringify(awaiting));
  else sessionStorage.removeItem(AWAIT_KEY);
  if (awaiting?.stripe) localStorage.setItem(AWAIT_KEY, JSON.stringify(awaiting));
  else if (loadJSON(localStorage, AWAIT_KEY, null)?.id === old) localStorage.removeItem(AWAIT_KEY);
}

// Nur die bestellten Mengen aus dem Warenkorb nehmen; später Hinzugefügtes bleibt.
function finishOrder(order, rows = awaiting?.id === order.id ? awaiting.rows : [], name = awaiting?.name || order.name || '') {
  mine.push(order.id);
  saveMine();
  rememberName(order);
  const owner = carts[keyOf(name)];
  const cart = owner?.rows || [];
  for (const done of rows) {
    const i = cart.findIndex((r) => rowKey(r) === rowKey(done));
    if (i >= 0 && (cart[i].qty -= done.qty) < 1) cart.splice(i, 1);
  }
  if (owner && !cart.length) delete carts[keyOf(name)];
  saveCart();
  sessionStorage.removeItem(KEY_KEY);
  setAwaiting(null);
  setNotice('');
  closeSheet();
  store.add(order);
  state = store.get();
  showOrder(order.id);
}

// Rückkehr von Stripe: bestellen.html?t=7&order=… (oder &abgebrochen=1)
function handleStripeReturn() {
  if (params.get('abgebrochen')) {
    closeAwaiting();
    toast('Zahlung abgebrochen. Ihr Warenkorb ist noch da.');
    if (guest && carts[keyOf(guest)]?.rows.length) { // Verlauf nachbauen, damit Zurück Schritt für Schritt geht
      history.replaceState({step: 'start', depth: 0}, '');
      depth = 0;
      for (const next of ['menu', 'review']) history.pushState({step: next, depth: ++depth}, '');
      step = 'review';
    }
  } else if (ORDER_ID.test(params.get('order'))) {
    // Anderer Tab/Browser: ohne gemerkte Positionen trotzdem abfragen, der Warenkorb bleibt unberührt.
    if (params.get('order') !== awaiting?.id) setAwaiting(params.get('order'));
    awaiting.returned = true;
    sessionStorage.setItem(AWAIT_KEY, JSON.stringify(awaiting));
  }
  if (params.has('order') || params.has('abgebrochen')) history.replaceState(history.state, '', `${location.pathname}${table ? `?t=${table}` : ''}`);
}

// Abgebrochen: die Bezahlseite schließen. Gelingt das nicht (offline), holt es der nächste Bezahlversuch nach.
async function closeAwaiting() {
  const was = awaiting;
  if (!was) return;
  try {
    const result = await cancelOrder(was.id);
    if (result.order) { finishOrder(result.order, was.rows, was.name); return; }
    if (result.refund) { showRefund(result.refund); return; }
    if (awaiting?.id === was.id) setAwaiting(null);
    sessionStorage.removeItem(KEY_KEY);
  } catch (err) {
    console.error(err);
  }
}

// Bezahlt, aber nicht bestellt: der Hinweis bleibt stehen, der Warenkorb auch.
function showRefund(back) {
  if (back.id === awaiting?.id) {
    setAwaiting(null);
    sessionStorage.removeItem(KEY_KEY);
  }
  noticeId = back.id;
  setNotice(`Ihre Zahlung von ${euro(back.amount)} wird erstattet, es wurde nichts bestellt. ${back.reason}${back.done ? '' : ' Bitte sprechen Sie uns an.'}`);
  closeSheet();
  draw(true);
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- Status nach der Bestellung
function showOrder(id) {
  if (!depth) { go(`order:${id}`); return; }
  pending = `order:${id}`; // erst zum Anfang zurück, damit Zurück nicht in die bezahlte Bestellung führt
  history.go(-depth);
}

function updateLabel() {
  const label = document.getElementById('tableLabel');
  label.textContent = table ? `Tisch ${table}` : 'Tisch wählen';
  label.setAttribute('aria-label', table ? `Tisch ${table}, ändern` : 'Tisch wählen');
}

const isReady = (o) => !o.served && Object.values(o.stations).every((st) => st === 'fertig');

function orderHtml(id) {
  const o = state.orders.find((x) => x.id === id);
  if (!o) return `${backHtml()}${heading('Ihre Bestellung')}<p>${state.loaded ? 'Diese Bestellung wird gerade nicht gefunden.' : 'Einen Moment …'}</p>`;
  const ready = isReady(o);
  const steps = Object.entries(o.stations).map(([st, s]) => `
    <li class="o-step o-step-${s}">
      <span class="o-step-name">${GUEST_STATION_NAMES[st]}</span>
      <span class="o-step-items">${o.lines.filter((l) => l.station === st).map((l) => `<span>${esc(`${l.qty}× ${l.name}`
        + `${l.options.length ? ` · ${l.options.map((x) => x.choice).join(', ')}` : ''}${l.note ? ` · „${l.note}“` : ''}`)}</span>`).join('')}</span>
      <span class="o-status o-status-${s}">${o.stationServed?.[st] ? 'Serviert' : o.held ? 'Wartet auf Zahlung' : STATUS_TEXT[s]}</span>
    </li>`).join('');
  const lead = o.served
    ? 'Serviert. Guten Appetit!'
    : o.held
      ? `${PAY_TEXT.cashFirstHint} Wir bringen sie an Tisch ${esc(o.table)}.`
      : ready
      ? `Alles ist fertig und kommt gleich an Tisch ${esc(o.table)}.`
      : `Wir bringen Ihre Bestellung an Tisch ${esc(o.table)}. Diese Seite aktualisiert sich von selbst.`;
  const kicker = ready ? 'Fertig · kommt gleich' : `${o.payment.unpaid ? 'Bestellt' : PAY_TEXT.paid} · Bestellung Nr. ${o.number}`;
  return `${backHtml()}
    <section class="o-confirm${ready ? ' o-confirm-ready' : ''}">
      ${heading(o.name ? `Danke, ${esc(o.name)}!` : 'Danke!')}
      <p class="o-confirm-kicker">${kicker}</p>
      <p class="o-pickup">Tisch ${esc(o.table)}</p>
      <p>${lead}</p>
      <p>${payLine(o)}</p>
      <ul class="o-steps">${steps}</ul>
      ${callHtml()}
      <div class="o-confirm-actions">
        <button type="button" class="o-btn" data-receipt="${o.id}">Beleg anzeigen</button>
        <button type="button" class="o-btn o-btn-primary" data-more>Mehr bestellen</button>
      </div>
    </section>`;
}

// Tischwahl, wenn der QR-Code keinen Tisch mitbringt oder der Gast umgezogen ist.
function openTablePicker(thenPay, thenCall) {
  if (paying) return;
  sheetForm.dataset.mode = 'table';
  sheetForm.dataset.thenPay = thenPay ? '1' : '';
  sheetForm.dataset.thenCall = thenCall ? '1' : '';
  sheetForm.innerHTML = `
    <div class="o-sheet-head">
      <h2 id="sheetTitle">Wo sitzen Sie?</h2>
      <button type="button" class="o-close" data-close aria-label="Schließen">×</button>
    </div>
    <p class="o-sheet-desc">Die Nummer steht auf dem Schild an Ihrem Tisch. Wir bringen Ihre Bestellung dorthin.</p>
    <div class="o-tables">${TABLES.map((t) => `
      <button type="button" class="o-table-btn${t === table ? ' active' : ''}" data-table="${esc(t)}" aria-pressed="${t === table}">${esc(t)}</button>`).join('')}
    </div>`;
  openSheet();
}

function setTable(t) {
  if (t !== table) {
    setVisit(t, undefined); // neu hingesetzt: was früher an diesem Tisch war, meldet nichts
    carryCart(t);
  }
  table = t;
  sessionStorage.setItem(TABLE_KEY, t);
  updateLabel();
}

// Meldet einmal pro Bestellung, wenn alles fertig ist: Vibration (Android) + kurzer Ton.
function announceReady() {
  for (const o of state.orders) {
    if (!mine.includes(o.id) || !current(o) || announced.has(o.id) || !isReady(o)) continue;
    announced.add(o.id);
    navigator.vibrate?.([200, 100, 200]);
    try {
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      osc.frequency.value = 988;
      osc.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.2);
    } catch { /* Ton ist ohne vorheriges Tippen evtl. blockiert */ }
    toast(`Nr. ${o.number} ist fertig und kommt gleich an Ihren Tisch.`);
    if (step === 'start' && !sheet.open && !app.querySelector('input[name=guest]')?.value && mine.filter((id) => state.orders.some((x) => x.id === id && current(x) && !x.served)).length === 1) showOrder(o.id); // nur wenn der Gast nichts anderes tut
  }
}

function openReceipt(id) {
  const o = state.orders.find((x) => x.id === id);
  if (!o) return;
  sheetForm.dataset.mode = 'receipt';
  sheetForm.innerHTML = `
    <div class="o-sheet-head">
      <h2 id="sheetTitle">Beleg</h2>
      <button type="button" class="o-close" data-close aria-label="Schließen">×</button>
    </div>
    <div class="o-receipt">${receiptHtml(o)}</div>
    <button type="button" class="o-btn o-btn-block" data-print="${o.id}">Drucken / als PDF speichern</button>`;
  openSheet();
}

function printReceipt(id) {
  const o = state.orders.find((x) => x.id === id);
  const w = window.open('', '_blank');
  if (!w) { toast('Bitte Pop-ups erlauben.'); return; }
  w.document.write(`<!DOCTYPE html><html lang="de"><head><meta charset="UTF-8"><title>Beleg #${o.number}</title>
    <link rel="stylesheet" href="${location.origin}/css/order.css"></head>
    <body class="o-print"><div class="o-receipt">${receiptHtml(o)}</div><script>window.onload=()=>print()<\/script></body></html>`);
  w.document.close();
}

// ---------------------------------------------------------------- Dialog
let opener = null;
let paying = false; // währenddessen bleibt der Bildschirm stehen
function openSheet() {
  if (!sheet.open) { opener = document.activeElement; sheet.showModal(); }
  sheetForm.scrollTop = 0;
}
function closeSheet() {
  if (sheet.open) sheet.close();
}

// Nach dem Schließen neu zeichnen (z. B. ausverkauft-Status, der währenddessen kam).
sheet.addEventListener('close', () => { draw(); (opener?.isConnected ? opener : app.querySelector('h1'))?.focus?.({preventScroll: true}); });

sheet.addEventListener('click', (e) => {
  if (e.target === sheet) closeSheet(); // Klick neben das Blatt
});

sheetForm.addEventListener('click', (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.hasAttribute('data-close')) { closeSheet(); return; }
  if (t.dataset.qty) {
    const out = sheetForm.querySelector('output[name=qty]');
    out.value = Math.max(1, Math.min(MAX_QTY, Number(out.value) + Number(t.dataset.qty)));
    updateItemPrice();
  }
  if (t.dataset.table) {
    setTable(t.dataset.table);
    store.refresh(); // Service-Ruf gilt je Tisch
    closeSheet();
    if (sheetForm.dataset.thenCall) ringService(); else if (sheetForm.dataset.thenPay) go('pay');
  }
  if (t.dataset.print) printReceipt(t.dataset.print);
});

sheetForm.addEventListener('change', () => { if (sheetForm.dataset.mode === 'item') updateItemPrice(); });

sheetForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (sheetForm.dataset.mode !== 'item') return;
  addToCart(readItemForm());
  closeSheet();
});

app.addEventListener('click', (e) => {
  const t = e.target.closest('button');
  if (!t || paying) return;
  if (t.dataset.pay) { if (Date.now() - stepAt >= TAP_LOCK_MS) pay(t.dataset.pay, t); return; }
  if (t.hasAttribute('data-back')) back();
  if (t.hasAttribute('data-notice-ok')) {
    if (noticeId) localStorage.setItem(ACKED_KEY, JSON.stringify([...loadJSON(localStorage, ACKED_KEY, []), noticeId].slice(-20)));
    setNotice('');
    draw(true);
  }
  if (t.hasAttribute('data-tip') && Date.now() - stepAt >= TAP_LOCK_MS) go('tip');
  if (t.hasAttribute('data-more')) toStart();
  if (t.hasAttribute('data-new-name')) go('name');
  if (t.dataset.name) chooseName(t.dataset.name);
  if (t.hasAttribute('data-call')) ringService(t);
  if (t.dataset.cat) showCategory(t.dataset.cat);
  if (t.dataset.item) openItem(t.dataset.item);
  if (t.dataset.suggest) openItem(t.dataset.suggest); // Allergene vor dem Hinzufügen sehen
  if (t.dataset.cartQty) changeCartQty(Number(t.dataset.cartQty), Number(t.dataset.delta));
  if (t.dataset.remove) changeCartQty(Number(t.dataset.remove), -MAX_QTY);
  if (t.hasAttribute('data-pick-table')) openTablePicker();
  if (t.dataset.showOrder) showOrder(t.dataset.showOrder);
  if (t.dataset.receipt) openReceipt(t.dataset.receipt);
});

// Neue Liste von oben zeigen, falls schon nach unten gescrollt wurde; die Kategorienleiste bleibt, wo sie war.
function showCategory(id) {
  const left = app.querySelector('.o-tabs').scrollLeft;
  activeCat = id;
  draw();
  const tabs = app.querySelector('.o-tabs');
  tabs.scrollLeft = left;
  tabs.querySelector('.active').scrollIntoView({inline: 'nearest', block: 'nearest'}); // auch halb verdeckte ganz zeigen
  const gap = app.querySelector('.o-group').getBoundingClientRect().top - tabs.getBoundingClientRect().bottom;
  if (gap < 0) scrollBy({top: gap, behavior: 'instant'});
}

function chooseName(name) {
  guest = name;
  tableClosed = false;
  sessionStorage.setItem(NAME_KEY, name);
  go('menu');
}

app.addEventListener('input', (e) => {
  e.target.setCustomValidity?.('');
  const name = e.target.name;
  if (!['tip', 'tipAmount', 'wallet'].includes(name)) return;
  basket()[name === 'tipAmount' ? 'own' : name] = e.target.value;
  saveCart();
  updateTip();
});

app.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.dataset.form === 'name') {
    const name = cleanName(form.elements.guest.value);
    if (!name) { invalid(form.elements.guest, NAME_ERROR); return; }
    // Gleicher Name in anderer Schreibweise ist dieselbe Person.
    chooseName(knownNames().find((n) => keyOf(n) === keyOf(name)) || name);
  } else if (form.dataset.form !== 'review') {
    return; // Enter im Trinkgeld-Feld bestellt nicht
  } else if (!table) {
    openTablePicker(true);
  } else {
    go('pay');
  }
});

document.getElementById('cartOpenBtn').addEventListener('click', () => go('review'));
addEventListener('popstate', (e) => {
  // Während der Zahlung bleibt der Bildschirm stehen.
  if (paying) { history.pushState({step, depth}, ''); return; }
  depth = e.state?.depth || 0;
  if (sheet.open) sheet.close();
  if (pending) {
    const next = pending;
    pending = null;
    go(next);
  } else enter(e.state?.step || 'start');
});

// Zurück von Stripe aus dem Seiten-Cache: die Bezahlknöpfe stünden sonst weiter auf „wird gesendet“.
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  paying = false;
  draw(true);
  store.refresh();
});

// ---------------------------------------------------------------- Start
function draw(force) {
  if (!guest && ['menu', 'review', 'pay', 'tip'].includes(step)) step = 'start';
  if (force) setHtml(app, ''); // neuer Schritt: auch gleiches HTML frisch zeichnen (leere Felder, Knöpfe)
  const html = step === 'name' ? nameHtml() : step === 'menu' ? menuHtml() : step === 'review' ? reviewHtml()
    : step === 'pay' ? payHtml() : step === 'tip' ? tipHtml() : step.startsWith('order:') ? orderHtml(step.slice(6)) : startHtml();
  if (setHtml(app, html) && step === 'tip') fillTip();
  renderCartBar();
}

function onState(s) {
  state = s;
  offlineBadge(s.online);
  document.querySelector('.o-demo-bar').hidden = s.payment !== 'test';
  // Nur mit frischer Antwort für genau diesen Tisch; sonst wird nichts vergessen.
  if (s.online && s.visit?.table === table && !paying && followVisit(s.visit)) { endVisit(s.visit.id); return; }
  // Auch nach geschlossenem Tab: noch nicht bestätigte Erstattungen eigener Bestellungen zeigen.
  const acked = loadJSON(localStorage, ACKED_KEY, []);
  const back = s.refunds?.find((r) => r.id === awaiting?.id)
    || (!notice && s.refunds?.find((r) => mine.includes(r.id) && !acked.includes(r.id)));
  if (back && !paying) {
    showRefund(back);
    return;
  }
  const paid = s.orders.find((o) => o.id === awaiting?.id);
  if (paid && !paying) { finishOrder(paid); return; } // während des Bezahlens übernimmt pay()
  // Kein Neuzeichnen, während der Gast im Dialog etwas auswählt oder die Zahlung läuft.
  // Auch nicht, solange er seinen Namen tippt.
  if (!sheet.open && !paying && !app.querySelector('input[name=guest]')?.value) draw();
  // Schon fertige Bestellungen beim Öffnen nicht erneut melden.
  if (!s.loaded) return;
  if (!onState.started) {
    onState.started = true;
    s.orders.filter(isReady).forEach((o) => announced.add(o.id));
  } else {
    announceReady();
  }
}

updateLabel();
document.getElementById('tableLabel').addEventListener('click', () => openTablePicker(false));
history.replaceState({step, depth}, '');
handleStripeReturn();
draw();
store.refresh();
if (badTable) toast('Dieser Tisch ist nicht bekannt. Bitte Tisch wählen.');
