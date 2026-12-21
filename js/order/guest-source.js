// Bestellseite für Gäste. Ablauf: Karte -> Warenkorb -> (Test-)Zahlung -> Bestellnummer -> Küche/Bar ->
// Live-Status + Beleg auf dem Handy. Drei Service-Varianten (lib/order/modes.js):
//   A tisch:  bestellen.html?t=5 vom Tisch-QR-Code, Personal bringt an den Tisch.
//   B nummer: bestellen.html, nur Nummer, Gast holt an der Theke ab.
//   C beides: bestellen.html, Gast wählt seinen Tisch, bekommt eine Nummer, Personal bringt.
// Ohne Tisch im QR-Code (A) oder in C wählt der Gast den Tisch selbst.

import {CATEGORIES, GROUPS, ITEMS} from '../../lib/order/menu-data.js';
import {priceCart, resolveOptions, euro, MAX_QTY} from '../../lib/order/pricing.js';
import {subscribe, getState, createOrder} from './store.js';
import {TABLES, isTable} from '../../lib/order/tables.js';
import {modeOf} from '../../lib/order/modes.js';
import {receiptHtml, STATION_NAMES, STATUS_TEXT, esc} from './shared.js';

const params = new URLSearchParams(location.search);

const app = document.getElementById('app');
const sheet = document.getElementById('sheet');
const sheetForm = document.getElementById('sheetForm');
const cartBar = document.getElementById('cartBar');
const toastEl = document.getElementById('toast');

const CART_KEY = 'mellifluus-cart';
const MINE_KEY = 'mellifluus-mine';
const PENDING_KEY = 'mellifluus-pending';
const TABLE_KEY = 'mellifluus-table';

// Warenkorb nur für diesen Tab; "meine Bestellungen" bleiben auch nach Neuladen/Schließen erhalten.
let cart = loadJSON(sessionStorage, CART_KEY, []);
let mine = loadJSON(localStorage, MINE_KEY, []);
const announced = new Set(); // Bestellungen, für die "fertig" schon gemeldet wurde

// Tisch aus dem QR-Code (?t=5) hat Vorrang, sonst der zuletzt gewählte in diesem Tab.
// In Variante C wählt der Gast immer selbst (ein QR-Code für alle).
// Ein neuer Scan (anderer ?t= als zuletzt in diesem Tab) setzt den Tisch neu; beim Neuladen derselben Adresse
// bleibt eine vom Gast geänderte Wahl erhalten.
const SCANNED_KEY = 'mellifluus-table-scanned';
const urlTable = isTable(params.get('t')) && modeOf(getState().mode).tableFromQr ? params.get('t') : null; // in C zählt der QR-Code nicht, der Gast wählt
const rescanned = urlTable && urlTable !== sessionStorage.getItem(SCANNED_KEY);
if (urlTable) sessionStorage.setItem(SCANNED_KEY, urlTable);
let table = rescanned ? urlTable : (sessionStorage.getItem(TABLE_KEY) || urlTable);
if (!isTable(table)) table = null;
if (table) sessionStorage.setItem(TABLE_KEY, table);
let state = getState();
const badTable = params.has('t') && !isTable(params.get('t'));
let activeCat = CATEGORIES[0].id;
let view = 'menu';
let stripeEnabled = false;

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

  app.innerHTML = `
    ${myOrdersHtml()}
    <nav class="o-tabs" aria-label="Kategorien">${tabs}</nav>
    ${groups}
    <p class="o-footnote"><strong>Allergene &amp; Zusatzstoffe:</strong> Eine Übersicht liegt bereit, bitte sprechen Sie unser Personal an.
    Alle Preise in Euro inkl. MwSt.</p>`;
  renderCartBar();
}

function myOrdersHtml() {
  const orders = state.orders.filter((o) => mine.includes(o.id) && !o.served);
  const served = state.orders.filter((o) => mine.includes(o.id) && o.served).slice(-5).reverse();
  const receipts = served.length ? `<p class="o-receipts">Belege: ${served.map((o) => `<button type="button" class="o-link" data-receipt="${o.id}">Nr. ${o.number}</button>`).join('')}</p>` : '';
  if (!orders.length) return receipts ? `<section class="o-mine">${receipts}</section>` : '';
  const rows = orders.slice().reverse().map((o) => `
    <li><button type="button" class="o-mine-row" data-show-order="${o.id}">
      <span>Nr. <strong>${o.number}</strong>${o.table ? ` · Tisch ${esc(o.table)}` : ''}</span>
      <span>${isReady(o) ? `<span class="o-status o-status-fertig">${modeOf(o.mode).serve ? 'Kommt gleich' : 'Bitte abholen'}</span>` : stationSummary(o)}</span>
    </button></li>`).join('');
  return `<section class="o-mine"><h2>Ihre Bestellungen</h2><ul>${rows}</ul>${receipts}</section>`;
}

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

function addToCart({item, sel, qty, note}) {
  if (getState().soldOut.includes(item.id)) { toast(`${item.name} ist gerade ausverkauft.`); return; }
  const key = JSON.stringify([item.id, sel, note]);
  const existing = cart.find((r) => JSON.stringify([r.id, r.sel, r.note]) === key);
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
          ${line ? '' : '<span class="o-soldout">Gerade nicht verfügbar, bitte entfernen</span>'}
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
      ${mode().needsTable ? `<div class="o-place">
        <span>Ihr Platz: <strong>${table ? `Tisch ${esc(table)}` : 'noch nicht gewählt'}</strong></span>
        <button type="button" class="o-link" data-pick-table>${table ? 'ändern' : 'Tisch wählen'}</button>
      </div>` : ''}
      <p class="o-hint">${mode().serve
        ? 'Nach dem Bezahlen bekommen Sie Ihre Bestellnummer. Wir bringen alles an Ihren Tisch.'
        : 'Nach dem Bezahlen bekommen Sie Ihre persönliche Nummer. Sobald alles fertig ist, meldet sich Ihr Handy und Sie holen an der Theke ab.'}</p>
      <button type="button" class="o-btn o-btn-primary o-btn-block" data-go-pay>Weiter zur Zahlung</button>`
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
  if (cart.length) openCart();
  else closeSheet();
}

// ---------------------------------------------------------------- Zahlung
function openPay() {
  let priced;
  try { priced = priceCart(cart, {soldOut: getState().soldOut}); } catch { openCart(); return; } // etwas ist inzwischen ausverkauft: Warenkorb zeigt es
  sheetForm.dataset.mode = 'pay';
  sheetForm.innerHTML = `
    <div class="o-sheet-head">
      <h2 id="sheetTitle">Bezahlen</h2>
      <button type="button" class="o-close" data-close aria-label="Schließen">×</button>
    </div>
    <p class="o-demo-note">Testmodus: Es wird kein Geld abgebucht.${stripeEnabled ? ' Sie werden zur Stripe-Testkasse weitergeleitet. Testkarte: 4242 4242 4242 4242, beliebiges Datum in der Zukunft, beliebige Prüfziffer.' : ' Die Zahlung wird nur simuliert.'}</p>
    ${stripeEnabled ? '' : `
    <fieldset class="o-fieldset">
      <legend>Zahlungsart</legend>
      ${[['applepay', 'Apple Pay'], ['googlepay', 'Google Pay'], ['karte', 'Kredit- oder Debitkarte'], ['paypal', 'PayPal']].map(([id, name], i) => `
        <label class="o-choice"><input type="radio" name="method" value="${id}" ${i === 2 ? 'checked' : ''}><span>${name}</span><span></span></label>`).join('')}
    </fieldset>
    <label class="o-note-label">Testkarte <input type="text" value="4242 4242 4242 4242" readonly></label>`}
    <label class="o-check"><input type="checkbox" name="receiptMail" disabled> <span>Beleg per E-Mail <small>(kommt später)</small></span></label>
    <button type="submit" class="o-btn o-btn-primary o-btn-block" id="payBtn">zahlungspflichtig bestellen · ${euro(priced.total)}</button>
    <p class="o-fine">Mit der Bestellung gelten unsere Preise laut Karte. Bei Problemen hilft unser Personal gern.</p>`;
  openSheet();
}

async function pay() {
  if (mode().needsTable && !table) { openTablePicker(true); return; }
  const btn = document.getElementById('payBtn');
  btn.disabled = true;
  btn.textContent = 'Zahlung läuft …';
  paying = true;
  try { await payInner(btn); } finally { paying = false; }
  afterPay?.();
}
let afterPay = null;

async function payInner(btn) {
  let priced;
  try {
    priced = priceCart(cart, {soldOut: getState().soldOut});
  } catch (err) {
    toast(err.message);
    openCart();
    return;
  }
  if (stripeEnabled) {
    try {
      sessionStorage.setItem(PENDING_KEY, JSON.stringify({cart, table: placeFor()}));
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({cart}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Zahlung nicht möglich.');
      location.href = data.url;
    } catch (err) {
      toast(err.message);
      btn.disabled = false;
      btn.textContent = `zahlungspflichtig bestellen · ${euro(priced.total)}`;
    }
    return;
  }
  // Simulierte Testzahlung
  const method = new FormData(sheetForm).get('method') || 'karte';
  await new Promise((r) => setTimeout(r, 900));
  afterPay = () => {
    afterPay = null;
    try {
      finishOrder(priced, {method, ref: `demo_${Date.now().toString(36)}`});
    } catch (err) { // z. B. während der Zahlung ausverkauft
      toast(err.message);
      openCart();
    }
  };
}

function finishOrder(priced, payment) {
  const order = createOrder({priced, payment, table: placeFor(), mode: state.mode, paid: payment.method === 'stripe'});
  mine.push(order.id);
  saveMine();
  cart = [];
  saveCart();
  closeSheet();
  showOrder(order.id);
}

// Rückkehr von Stripe: bestellen.html?t=7&session_id=cs_test_...
async function handleStripeReturn() {
  const sessionId = params.get('session_id');
  if (params.get('abgebrochen')) {
    history.replaceState(null, '', location.pathname);
    toast('Zahlung abgebrochen. Ihr Warenkorb ist noch da.');
    return;
  }
  if (!sessionId) return;
  history.replaceState(null, '', location.pathname);
  const saved = loadJSON(sessionStorage, PENDING_KEY, null);
  if (!saved?.cart) return;
  const pending = saved.cart;
  table = isTable(saved.table) ? saved.table : table;
  try {
    const res = await fetch(`/api/checkout?session_id=${encodeURIComponent(sessionId)}`);
    const data = await res.json();
    const priced = priceCart(pending);
    const hash = await sha256(JSON.stringify(pending));
    if (!data.paid || data.amount !== priced.total || data.cartHash !== hash) {
      throw new Error('Zahlung nicht bestätigt.');
    }
    sessionStorage.removeItem(PENDING_KEY);
    finishOrder(priced, {method: 'stripe', ref: data.ref});
  } catch (err) {
    toast(err.message);
  }
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

// ---------------------------------------------------------------- Status nach der Bestellung
function showOrder(id) {
  if (view === 'menu') history.pushState({order: id}, '');
  view = `order:${id}`;
  render();
  window.scrollTo(0, 0);
}

const mode = () => modeOf(state.mode);
const placeFor = () => (mode().needsTable ? table : null);

function updateLabel() {
  const label = document.getElementById('tableLabel');
  label.hidden = !mode().needsTable;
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
      <span class="o-status o-status-${s}">${STATUS_TEXT[s]}</span>
    </li>`).join('');
  const m = modeOf(o.mode);
  const lead = o.served
    ? (m.serve ? 'Serviert. Guten Appetit!' : 'Abgeholt. Guten Appetit!')
    : ready
      ? (m.serve ? `Alles ist fertig und kommt gleich an Tisch ${esc(o.table)}.` : 'Alles ist fertig. Bitte holen Sie Ihre Bestellung an der Theke ab.')
      : (m.serve ? `Wir bringen Ihre Bestellung an Tisch ${esc(o.table)}.` : 'Wir melden uns hier, sobald alles fertig ist.') + ' Diese Seite aktualisiert sich von selbst.';
  // A: Tisch steht im Vordergrund, B und C: die persönliche Nummer.
  const big = o.mode === 'tisch' && o.table ? `Tisch ${esc(o.table)}` : String(o.number);
  const kicker = ready
    ? (m.serve ? 'Fertig · kommt gleich' : 'Bitte abholen')
    : o.mode === 'tisch' ? `Bezahlt · Bestellung Nr. ${o.number}` : `Bezahlt · Ihre Nummer${o.table ? ` · Tisch ${esc(o.table)}` : ''}`;
  app.innerHTML = `
    <section class="o-confirm${ready ? ' o-confirm-ready' : ''}">
      <p class="o-confirm-kicker">${kicker}</p>
      <p class="o-pickup">${big}</p>
      <p>${lead}</p>
      <ul class="o-steps">${steps}</ul>
      <div class="o-confirm-actions">
        <button type="button" class="o-btn" data-receipt="${o.id}">Beleg anzeigen</button>
        <button type="button" class="o-btn o-btn-primary" data-back>Noch etwas bestellen</button>
      </div>
    </section>`;
  cartBar.hidden = true;
}

// Tischwahl, wenn der QR-Code keinen Tisch mitbringt oder der Gast umgezogen ist.
function openTablePicker(thenPay) {
  sheetForm.dataset.mode = 'table';
  sheetForm.dataset.thenPay = thenPay ? '1' : '';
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
    toast(modeOf(o.mode).serve ? `Nr. ${o.number} ist fertig und kommt gleich an Ihren Tisch.` : `Nr. ${o.number}: bitte an der Theke abholen!`);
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
  if (t.hasAttribute('data-go-pay')) { if (table || !mode().needsTable) openPay(); else openTablePicker(true); }
  if (t.hasAttribute('data-pick-table')) openTablePicker(false);
  if (t.dataset.table) {
    setTable(t.dataset.table);
    if (sheetForm.dataset.thenPay) openPay(); else if (cart.length) openCart(); else closeSheet();
  }
  if (t.dataset.print) printReceipt(t.dataset.print);
});

sheetForm.addEventListener('change', () => {
  if (sheetForm.dataset.mode === 'item') updateItemPrice();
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

// ---------------------------------------------------------------- Start
function render() {
  if (view.startsWith('order:')) renderOrder(view.slice(6));
  else renderMenu();
}

let lastMode = null;
{
  const label = document.getElementById('tableLabel');
  label.addEventListener('click', () => openTablePicker(false));
  subscribe((s) => {
    const modeChanged = lastMode && lastMode !== s.mode;
    lastMode = s.mode;
    state = s;
    updateLabel();
    if (modeChanged && sheet.open && !paying) { closeSheet(); toast('Die Bestellart wurde geändert.'); }
    // Kein Neuzeichnen, während der Gast im Dialog etwas auswählt (sonst springt die Auswahl).
    if (!sheet.open) render();
    // Schon fertige Bestellungen beim Öffnen nicht erneut melden (im Live-Modus erst nach der ersten Serverantwort).
    if (!s.sync.loaded) return;
    if (!announceReady.started) {
      announceReady.started = true;
      s.orders.filter(isReady).forEach((o) => announced.add(o.id));
    } else {
      announceReady();
    }
  });
  fetch('/api/checkout')
    .then((r) => (r.ok ? r.json() : {stripe: false}))
    .then((d) => { stripeEnabled = Boolean(d.stripe); })
    .catch(() => {})
    .finally(handleStripeReturn);
}
if (badTable) toast('Dieser Tisch ist nicht bekannt. Bitte Tisch wählen.');
