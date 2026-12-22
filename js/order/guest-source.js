// Bestellseite für Gäste. Ablauf: Karte -> Warenkorb -> Zahlung -> Bestellnummer -> Küche/Bar ->
// Live-Status + Beleg auf dem Handy.
// Jeder Tisch hat einen eigenen QR-Code (bestellen.html?t=5); das Personal bringt an den Tisch.
// Ohne Tisch im Link wählt der Gast ihn vor dem Bezahlen selbst.

import {CATEGORIES, GROUPS, ITEMS} from '../../lib/order/menu-data.js';
import {priceCart, resolveOptions, euro, MAX_QTY} from '../../lib/order/pricing.js';
import {watchGuest, placeOrder, findOrder, callService, offlineBadge} from './store.js';
import {TABLES, isTable} from '../../lib/order/tables.js';
import {PAY_TEXT, NAME_MAX, NAME_ERROR, TIP_ERROR, cleanName, parseTip, toPay} from '../../lib/order/pay.js';
import {receiptHtml, STATION_NAMES, STATUS_TEXT, esc, setHtml, berlinDay} from './shared.js';

const params = new URLSearchParams(location.search);

const app = document.getElementById('app');
const sheet = document.getElementById('sheet');
const sheetForm = document.getElementById('sheetForm');
const cartBar = document.getElementById('cartBar');
const toastEl = document.getElementById('toast');

const CART_KEY = 'mellifluus-cart';
const MINE_KEY = 'mellifluus-mine';
const AWAIT_KEY = 'mellifluus-awaiting'; // Stripe-Bestellung, deren Zahlung noch bestätigt wird
const KEY_KEY = 'mellifluus-order-key';
const TABLE_KEY = 'mellifluus-table';
// Name und Zahlart gelten nur für diesen Besuch (Tab).
const NAME_KEY = 'mellifluus-name';
const METHOD_KEY = 'mellifluus-method';
const ORDER_ID = /^\d{4}-\d{2}-\d{2}_[a-z0-9]{16,32}$/; // wie ID_RE auf dem Server

// Warenkorb nur für diesen Tab; "meine Bestellungen" bleiben auch nach Neuladen/Schließen erhalten.
let cart = loadJSON(sessionStorage, CART_KEY, []);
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
if (table) sessionStorage.setItem(TABLE_KEY, table);
const badTable = params.has('t') && !isTable(params.get('t'));
let activeCat = CATEGORIES[0].id;
let view = 'menu';
let awaiting = loadJSON(sessionStorage, AWAIT_KEY, null); // {id, rows: gesendete Positionen}
// Gemerkte Bestellungen früherer Tage nicht mehr abfragen.
const polledIds = () => [...new Set([...mine.filter((id) => id.startsWith(berlinDay())), awaiting?.id].filter(Boolean))];
const store = watchGuest(polledIds, () => table, onState);
let state = store.get();
const closed = () => state.closed || (state.loaded && (!state.payment || state.paused)
  ? 'Online-Bestellen ist gerade nicht möglich. Bitte bestellen Sie an der Theke.' : '');

function loadJSON(store, key, fallback) {
  try { return JSON.parse(store.getItem(key)) ?? fallback; } catch { return fallback; }
}
const saveCart = () => sessionStorage.setItem(CART_KEY, JSON.stringify(cart));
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

// ---------------------------------------------------------------- Karte
function renderMenu() {
  const soldOut = new Set(state.soldOut);
  const tabs = CATEGORIES.map((c) => `
    <button type="button" class="o-tab${c.id === activeCat ? ' active' : ''}" data-cat="${c.id}" aria-pressed="${c.id === activeCat}">${esc(c.name)}</button>`).join('');
  const groups = GROUPS.filter((g) => g.category === activeCat).map((g) => {
    const items = ITEMS.filter((i) => i.group === g.id).map((i) => {
      const out = soldOut.has(i.id);
      const tags = (i.tags || []).map((t) => `<span class="o-tag">${esc(t)}</span>`).join('');
      return `
        <li>
          <button type="button" class="o-item" data-item="${i.id}" ${out ? 'disabled' : ''}>
            <span class="o-item-text">
              <span class="o-item-name">${esc(i.name)} ${tags}</span>
              ${i.desc ? `<span class="o-item-desc">${esc(i.desc)}</span>` : ''}
              ${out ? '<span class="o-soldout">Gerade ausverkauft</span>' : ''}
            </span>
            <span class="o-item-price">${euro(i.price)}${i.options.some((o) => o.id === 'size') ? '<small>ab</small>' : ''}</span>
            <span class="o-item-add" aria-hidden="true">+</span>
          </button>
        </li>`;
    }).join('');
    return `<section class="o-group"><h2>${esc(g.name)}${g.subtitle ? ` <small>${esc(g.subtitle)}</small>` : ''}</h2><ul>${items}</ul></section>`;
  }).join('');

  setHtml(app, `
    ${closed() ? `<p class="o-error">${closed()}</p>` : ''}
    ${callHtml()}
    ${myOrdersHtml()}
    <nav class="o-tabs" aria-label="Kategorien">${tabs}</nav>
    ${groups}
    <p class="o-footnote"><strong>Allergene &amp; Zusatzstoffe:</strong> Bitte fragen Sie unser Personal.
    Alle Preise in Euro inkl. MwSt.</p>`);
  renderCartBar();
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
    await callService(table);
    await store.refresh();
  } catch (err) {
    toast(err.message);
  }
  if (button) button.disabled = false;
}

function myOrdersHtml() {
  // Serviert, aber noch nicht bezahlt, bleibt oben stehen.
  const isOpen = (o) => !o.served || o.payment.unpaid;
  const orders = state.orders.filter((o) => mine.includes(o.id) && isOpen(o));
  const served = state.orders.filter((o) => mine.includes(o.id) && !isOpen(o)).slice(-5).reverse();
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
  return Object.entries(o.stations)
    .map(([st, s]) => `${STATION_NAMES[st]}: <span class="o-status o-status-${s}">${STATUS_TEXT[s]}</span>`)
    .join(' · ');
}

function renderCartBar() {
  const count = cart.reduce((s, r) => s + r.qty, 0);
  cartBar.hidden = count === 0 || view !== 'menu';
  if (!count) return;
  let total = 0;
  const off = new Set(state.soldOut);
  try { total = priceCart(cart.filter((r) => !off.has(r.id))).total; } catch { /* veraltete Position, wird im Warenkorb gemeldet */ }
  document.getElementById('cartCount').textContent = count;
  document.getElementById('cartTotal').textContent = euro(total);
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
    ${item.desc ? `<p class="o-sheet-desc">${esc(item.desc)}</p>` : ''}
    ${item.allergens?.length ? `<p class="o-sheet-desc">Allergene: ${esc(item.allergens.join(', '))}</p>` : ''}
    ${opts}
    <label class="o-note-label">Hinweis für ${STATION_NAMES[item.station] === 'Küche' ? 'die Küche' : 'die Bar'} <small>(optional)</small>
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
  const key = rowKey({id: item.id, sel, note});
  const existing = cart.find((r) => rowKey(r) === key);
  if (existing) existing.qty = Math.min(MAX_QTY, existing.qty + qty);
  else cart.push({id: item.id, qty, sel, note});
  const inCart = (existing || cart[cart.length - 1]).qty;
  saveCart();
  renderCartBar();
  toast(inCart === qty ? `${qty}× ${item.name} im Warenkorb` : `${item.name}: jetzt ${inCart}× im Warenkorb${inCart === MAX_QTY ? ' (Maximum)' : ''}`);
}

// ---------------------------------------------------------------- Warenkorb
function openCart() {
  let priced;
  delete sheetForm.dataset.error;
  try {
    priced = priceCart(cart, {soldOut: state.soldOut});
  } catch (err) {
    // Etwas ist ausverkauft oder nicht mehr auf der Karte: betroffene Positionen markieren.
    priced = null;
    sheetForm.dataset.error = err.message;
  }
  const rows = cart.map((r, idx) => {
    const item = ITEMS.find((i) => i.id === r.id);
    let line;
    try { line = priceCart([r], {soldOut: state.soldOut}).lines[0]; } catch (err) { line = null; }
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
      </li>`;
  }).join('');
  sheetForm.dataset.mode = 'cart';
  sheetForm.innerHTML = `
    <div class="o-sheet-head">
      <h2 id="sheetTitle">Warenkorb</h2>
      <button type="button" class="o-close" data-close aria-label="Schließen">×</button>
    </div>
    <ul class="o-cart">${rows}</ul>
    ${priced ? `
      <div class="o-total"><span>Gesamt</span><strong>${euro(priced.total)}</strong></div>
      <p class="o-vat">enthält ${priced.vat.map((v) => `${v.rate} % MwSt. ${euro(v.tax)}`).join(', ')}</p>
      <div class="o-place">
        <span>Ihr Platz: <strong>${table ? `Tisch ${esc(table)}` : 'noch nicht gewählt'}</strong></span>
        <button type="button" class="o-link" data-pick-table>${table ? 'ändern' : 'Tisch wählen'}</button>
      </div>
      <p class="o-hint">Jede Person bestellt und bezahlt selbst. Wir bringen alles an Ihren Tisch.</p>
      ${closed() ? `<p class="o-error">${closed()}</p>` : '<button type="button" class="o-btn o-btn-primary o-btn-block" data-go-pay>Weiter zur Zahlung</button>'}`
    : `<p class="o-error">${esc(sheetForm.dataset.error || 'Bitte prüfen Sie den Warenkorb.')}</p>`}
  `;
  openSheet();
}

function changeCartQty(idx, delta) {
  const row = cart[idx];
  if (!row) return;
  row.qty += delta;
  if (row.qty < 1) cart.splice(idx, 1);
  else row.qty = Math.min(MAX_QTY, row.qty);
  saveCart();
  renderCartBar();
  if (cart.length) {
    openCart();
    if (cart[idx] === row) sheetForm.querySelector(`[data-cart-qty="${idx}"][data-delta="${delta}"]`).focus();
  } else closeSheet();
}

// ---------------------------------------------------------------- Zahlung
function openPay() {
  if (closed() || !state.payment) { toast(closed() || 'Keine Verbindung zum Server.'); return; }
  let priced;
  try { priced = priceCart(cart, {soldOut: state.soldOut}); } catch { openCart(); return; } // etwas ist inzwischen ausverkauft: Warenkorb zeigt es
  sheetForm.dataset.mode = 'pay';
  sheetForm.innerHTML = `
    <div class="o-sheet-head">
      <h2 id="sheetTitle">Bezahlen</h2>
      <button type="button" class="o-close" data-close aria-label="Schließen">×</button>
    </div>
    <label class="o-note-label">Ihr Name <small>(damit alles richtig ankommt)</small>
      <input type="text" name="guest" required maxlength="${NAME_MAX}" autocomplete="given-name" value="${esc(sessionStorage.getItem(NAME_KEY))}">
    </label>
    <fieldset class="o-fieldset"><legend>Zahlart</legend>${[
    ['cash', PAY_TEXT.cashChoice, PAY_TEXT.cashHint],
    ['digital', PAY_TEXT.digitalChoice, state.payment === 'test' ? PAY_TEXT.digitalTestHint : PAY_TEXT.digitalStripeHint],
  ].map(([value, label, hint]) => `
      <label class="o-choice">
        <input type="radio" name="method" value="${value}" required ${sessionStorage.getItem(METHOD_KEY) === value ? 'checked' : ''}>
        <span>${esc(label)}<small>${esc(hint)}</small></span>
      </label>`).join('')}
    </fieldset>
    <fieldset class="o-fieldset"><legend>${PAY_TEXT.tip} <small>(freiwillig)</small></legend>
      <div class="o-tips">${[['0', 'Keins'], ['100', euro(100)], ['200', euro(200)], [String(Math.round(priced.total / 10)), '10 %'], ['own', 'Betrag']].map(([value, label], i) => `
        <label class="o-tip"><input type="radio" name="tip" value="${value}" ${i ? '' : 'checked'}><span>${label}</span></label>`).join('')}
      </div>
      <label class="o-note-label" id="tipOwn" hidden>${PAY_TEXT.tip} in Euro
        <input type="text" name="tipAmount" inputmode="decimal" maxlength="7" placeholder="z. B. 1,50">
      </label>
    </fieldset>
    <div class="o-total"><span>Tisch ${esc(table)}</span><strong id="payTotal">${euro(priced.total)}</strong></div>
    <button type="submit" class="o-btn o-btn-primary o-btn-block" id="payBtn">Zahlungspflichtig bestellen · ${euro(priced.total)}</button>
    <p class="o-fine">Es gelten die Preise laut Karte. Bei Problemen hilft unser Personal gern.
      <a href="datenschutz.html">Datenschutz</a> · <a href="impressum.html">Impressum</a></p>`;
  sheetForm.dataset.total = priced.total;
  openSheet();
}

// Gewähltes Trinkgeld in Cent; null = eigene Eingabe ungültig.
function readTip() {
  const fd = new FormData(sheetForm);
  if (fd.get('tip') !== 'own') return Number(fd.get('tip'));
  return fd.get('tipAmount').trim() ? parseTip(fd.get('tipAmount')) : 0;
}

function updatePayTotal() {
  document.getElementById('tipOwn').hidden = new FormData(sheetForm).get('tip') !== 'own';
  const sum = euro(Number(sheetForm.dataset.total) + (readTip() || 0));
  document.getElementById('payTotal').textContent = sum;
  document.getElementById('payBtn').textContent = `Zahlungspflichtig bestellen · ${sum}`;
}

function invalid(input, message) { // Meldung des Browsers: ein Toast läge hinter dem Dialog
  input.setCustomValidity(message);
  input.reportValidity();
}

// Gleicher Warenkorb, Tisch, Name, Zahlart und Trinkgeld = gleicher Schlüssel, damit Wiederholen nie doppelt bestellt.
function orderKey(name, method, tip) {
  const signature = JSON.stringify([table, cart, name, method, tip]);
  const saved = loadJSON(sessionStorage, KEY_KEY, null);
  if (saved?.signature === signature) return saved.key;
  const key = [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
  sessionStorage.setItem(KEY_KEY, JSON.stringify({signature, key}));
  return key;
}

async function pay() {
  if (!table) { openTablePicker(true); return; }
  const fields = sheetForm.elements;
  const name = cleanName(fields.guest.value);
  const method = new FormData(sheetForm).get('method');
  const tip = readTip();
  if (!name) { invalid(fields.guest, NAME_ERROR); return; }
  if (tip === null) { invalid(fields.tipAmount, TIP_ERROR); return; }
  const btn = document.getElementById('payBtn');
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Wird gesendet …';
  paying = true;
  let sent = false;
  try {
    // Eine frühere Bestellung ist noch unbestätigt: erst nachfragen, sonst wird evtl. doppelt bestellt.
    if (awaiting) {
      const earlier = await findOrder(awaiting.id);
      if (earlier) {
        paying = false;
        finishOrder(earlier);
        toast('Ihre frühere Bestellung ist angekommen. Bitte prüfen Sie den Warenkorb.');
        return;
      }
      setAwaiting(null);
    }
    const key = orderKey(name, method, tip);
    const rows = cart.map((r) => ({...r}));
    // ID schon vor dem Senden merken: geht die Antwort verloren, findet die Abfrage die Bestellung trotzdem.
    setAwaiting(`${berlinDay()}_${key}`, rows);
    sent = true;
    const result = await placeOrder({table, cart, key, name, method, tip});
    if (result.url) {
      setAwaiting(result.id, rows);
      location.href = result.url;
      return;
    }
    paying = false;
    finishOrder(result.order, rows);
  } catch (err) {
    if (sent && (err.status < 500 || err.status === 503)) setAwaiting(null); // sicher abgelehnt
    toast(sent ? err.message : 'Keine Verbindung zum Server.');
    btn.disabled = false;
    btn.textContent = label;
    store.refresh();
  } finally {
    paying = false;
  }
}

function setAwaiting(id, rows = []) {
  awaiting = id ? {id, rows} : null;
  if (id) sessionStorage.setItem(AWAIT_KEY, JSON.stringify(awaiting));
  else sessionStorage.removeItem(AWAIT_KEY);
}

// Nur die bestellten Mengen aus dem Warenkorb nehmen; später Hinzugefügtes bleibt.
function finishOrder(order, rows = awaiting?.id === order.id ? awaiting.rows : []) {
  mine.push(order.id);
  saveMine();
  for (const done of rows) {
    const i = cart.findIndex((r) => rowKey(r) === rowKey(done));
    if (i >= 0 && (cart[i].qty -= done.qty) < 1) cart.splice(i, 1);
  }
  saveCart();
  sessionStorage.removeItem(KEY_KEY);
  setAwaiting(null);
  closeSheet();
  store.add(order);
  state = store.get();
  showOrder(order.id);
}

// Rückkehr von Stripe: bestellen.html?t=7&order=… (oder &abgebrochen=1)
function handleStripeReturn() {
  if (params.get('abgebrochen')) {
    setAwaiting(null);
    toast('Zahlung abgebrochen. Ihr Warenkorb ist noch da.');
  } else if (ORDER_ID.test(params.get('order'))) {
    // Anderer Tab/Browser: ohne gemerkte Positionen trotzdem abfragen, der Warenkorb bleibt unberührt.
    if (params.get('order') !== awaiting?.id) setAwaiting(params.get('order'));
    toast('Zahlung wird bestätigt …');
  }
  if (params.has('order') || params.has('abgebrochen')) history.replaceState(null, '', `${location.pathname}${table ? `?t=${table}` : ''}`);
}

// ---------------------------------------------------------------- Status nach der Bestellung
function showOrder(id) {
  if (view === 'menu') history.pushState({order: id}, '');
  view = `order:${id}`;
  toastEl.classList.remove('show'); // sonst verdeckt die Warenkorb-Meldung die Knöpfe
  render();
  window.scrollTo(0, 0);
}

function updateLabel() {
  const label = document.getElementById('tableLabel');
  label.textContent = table ? `Tisch ${table}` : 'Tisch wählen';
  label.setAttribute('aria-label', table ? `Tisch ${table}, ändern` : 'Tisch wählen');
}

const isReady = (o) => !o.served && Object.values(o.stations).every((st) => st === 'fertig');

function renderOrder(id) {
  const o = state.orders.find((x) => x.id === id);
  if (!o) { view = 'menu'; renderMenu(); return; }
  const ready = isReady(o);
  const steps = Object.entries(o.stations).map(([st, s]) => `
    <li class="o-step o-step-${s}">
      <span class="o-step-name">${STATION_NAMES[st]}</span>
      <span class="o-step-items">${esc(o.lines.filter((l) => l.station === st).map((l) => `${l.qty}× ${l.name}`).join(', '))}</span>
      <span class="o-status o-status-${s}">${o.stationServed?.[st] ? 'Serviert' : STATUS_TEXT[s]}</span>
    </li>`).join('');
  const lead = o.served
    ? 'Serviert. Guten Appetit!'
    : ready
      ? `Alles ist fertig und kommt gleich an Tisch ${esc(o.table)}.`
      : `Wir bringen Ihre Bestellung an Tisch ${esc(o.table)}. Diese Seite aktualisiert sich von selbst.`;
  const kicker = ready ? 'Fertig · kommt gleich' : `${o.payment.unpaid ? 'Bestellt' : PAY_TEXT.paid} · Bestellung Nr. ${o.number}`;
  setHtml(app, `
    <section class="o-confirm${ready ? ' o-confirm-ready' : ''}">
      <p class="o-confirm-kicker">${kicker}</p>
      <p class="o-pickup">Tisch ${esc(o.table)}</p>
      <p>${o.name ? `<strong>${esc(o.name)}</strong> · ` : ''}${lead}</p>
      <p>${payLine(o)}</p>
      <ul class="o-steps">${steps}</ul>
      ${callHtml()}
      <div class="o-confirm-actions">
        <button type="button" class="o-btn" data-receipt="${o.id}">Beleg anzeigen</button>
        <button type="button" class="o-btn o-btn-primary" data-back>Noch etwas bestellen</button>
      </div>
    </section>`);
  cartBar.hidden = true;
}

// Tischwahl, wenn der QR-Code keinen Tisch mitbringt oder der Gast umgezogen ist.
function openTablePicker(thenPay, thenCall) {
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
  table = t;
  sessionStorage.setItem(TABLE_KEY, t);
  updateLabel();
}

// Meldet einmal pro Bestellung, wenn alles fertig ist: Vibration (Android) + kurzer Ton.
function announceReady() {
  for (const o of state.orders) {
    if (!mine.includes(o.id) || announced.has(o.id) || !isReady(o)) continue;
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
    if (view === 'menu' && !sheet.open && mine.filter((id) => state.orders.some((x) => x.id === id && !x.served)).length === 1) showOrder(o.id); // nur wenn der Gast nichts anderes tut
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
let paying = false; // während der Zahlung lässt sich das Blatt nicht schließen
function openSheet() {
  if (!sheet.open) { opener = document.activeElement; sheet.showModal(); }
  sheetForm.scrollTop = 0;
}
function closeSheet() {
  if (paying) return;
  if (sheet.open) sheet.close();
}

// Nach dem Schließen neu zeichnen (z. B. ausverkauft-Status, der währenddessen kam).
sheet.addEventListener('close', () => {
  if (paying) { sheet.showModal(); return; } // Chromium lässt ein zweites Escape durch: Blatt bleibt während der Zahlung offen
  render(); if (opener?.isConnected) opener.focus?.(); });
sheet.addEventListener('cancel', (e) => { if (paying) e.preventDefault(); }); // Escape während der Zahlung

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
  if (t.dataset.cartQty) changeCartQty(Number(t.dataset.cartQty), Number(t.dataset.delta));
  if (t.hasAttribute('data-go-pay')) { if (table) openPay(); else openTablePicker(true); }
  if (t.hasAttribute('data-pick-table')) openTablePicker(false);
  if (t.dataset.table) {
    setTable(t.dataset.table);
    store.refresh(); // Service-Ruf gilt je Tisch
    if (sheetForm.dataset.thenCall) { closeSheet(); ringService(); } else if (sheetForm.dataset.thenPay) openPay(); else if (cart.length) openCart(); else closeSheet();
  }
  if (t.dataset.print) printReceipt(t.dataset.print);
});

sheetForm.addEventListener('change', (e) => {
  if (sheetForm.dataset.mode === 'item') updateItemPrice();
  if (e.target.name === 'method') sessionStorage.setItem(METHOD_KEY, e.target.value);
});

sheetForm.addEventListener('input', (e) => {
  if (sheetForm.dataset.mode !== 'pay') return;
  e.target.setCustomValidity('');
  if (e.target.name === 'guest') sessionStorage.setItem(NAME_KEY, e.target.value);
  updatePayTotal();
});

sheetForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (sheetForm.dataset.mode === 'item') {
    addToCart(readItemForm());
    closeSheet();
  } else if (sheetForm.dataset.mode === 'pay') {
    pay();
  }
});

app.addEventListener('click', (e) => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.hasAttribute('data-call')) ringService(t);
  if (t.dataset.cat) { activeCat = t.dataset.cat; renderMenu(); }
  if (t.dataset.item) openItem(t.dataset.item);
  if (t.dataset.showOrder) showOrder(t.dataset.showOrder);
  if (t.dataset.receipt) openReceipt(t.dataset.receipt);
  if (t.hasAttribute('data-back')) {
    if (history.state?.order) history.back(); // popstate zeichnet die Karte
    else { view = 'menu'; render(); window.scrollTo(0, 0); }
  }
});

document.getElementById('cartOpenBtn').addEventListener('click', openCart);
addEventListener('popstate', () => { view = 'menu'; render(); window.scrollTo(0, 0); }); // Zurück-Taste: von der Bestellung zur Karte

// Zurück von Stripe aus dem Seiten-Cache: der Bezahlknopf stünde sonst weiter auf „Zahlung läuft“.
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  paying = false;
  if (sheet.open && sheetForm.dataset.mode === 'pay') { if (closed()) closeSheet(); else openPay(); }
  store.refresh();
});

// ---------------------------------------------------------------- Start
function render() {
  if (view.startsWith('order:')) renderOrder(view.slice(6));
  else renderMenu();
}

function onState(s) {
  state = s;
  offlineBadge(s.online);
  document.querySelector('.o-demo-bar').hidden = s.payment !== 'test';
  const paid = s.orders.find((o) => o.id === awaiting?.id);
  if (paid && !paying) { finishOrder(paid); return; } // während des Bezahlens übernimmt pay()
  // Kein Neuzeichnen, während der Gast im Dialog etwas auswählt (sonst springt die Auswahl).
  if (!sheet.open) render();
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
handleStripeReturn();
render();
store.refresh();
if (badTable) toast('Dieser Tisch ist nicht bekannt. Bitte Tisch wählen.');
