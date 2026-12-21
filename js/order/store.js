// Speicher für die Demo-Bestellungen als Ereignisliste ("Event Sourcing"): Jede Aktion (Bestellung,
// Statuswechsel, ausverkauft, ...) ist ein kleiner Eintrag; der Zustand wird immer aus allen Einträgen
// berechnet. Dadurch können sich zwei Geräte nie gegenseitig etwas überschreiben, und die Bestellnummern
// sind überall gleich.
//
// Zwei Betriebsarten:
//  - Lokal (Standard): Einträge liegen je einzeln in localStorage. Alle Seiten im SELBEN Browser sehen sich
//    (BroadcastChannel/storage-Ereignis).
//  - Live (Adresse mit ?room=CODE): Einträge liegen zusätzlich auf dem Server (api/sync.js). So sehen sich
//    Gast-Handy, Küchen- und Bar-Tablet auf verschiedenen Geräten. Der Raumcode bleibt auf dem Gerät
//    gespeichert; ?room=off schaltet zurück auf lokal. Später ersetzt eine Datenbank (Supabase) den Server.
//
// Die exportierten Funktionen sind die Schnittstelle, die dann gleich bleibt.

import {DEFAULT_MODE, MODES} from '../../lib/order/modes.js';

const PREFIX = 'mellifluus-qr-op:';
const ROOM_KEY = 'mellifluus-room';
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('mellifluus-qr-ops') : null;
const listeners = new Set();
const MAX_AGE = 2 * 24 * 3600 * 1000;
const POLL_MS = 1500;

// Bestellnummern starten jeden Tag neu bei FIRST_NUMBER (Abstand zu Nummern der Kasse, falls es dort welche gibt).
export const FIRST_NUMBER = 101;

// ---------------------------------------------------------------- Raum (Live-Modus)
const ROOM_RE = /^[a-z0-9]{4,16}$/i;
(() => {
  const param = new URLSearchParams(location.search).get('room');
  if (param === 'off') localStorage.removeItem(ROOM_KEY);
  else if (param && ROOM_RE.test(param)) localStorage.setItem(ROOM_KEY, param.toLowerCase());
})();
export const getRoom = () => localStorage.getItem(ROOM_KEY);
export function setRoom(room) {
  if (room) localStorage.setItem(ROOM_KEY, room.toLowerCase()); else localStorage.removeItem(ROOM_KEY);
  location.reload();
}
export function newRoomCode() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => chars[b % chars.length]).join('');
}
const room = getRoom();

// ---------------------------------------------------------------- Einträge
const today = (t = Date.now()) => new Date(t).toLocaleDateString('sv-SE'); // JJJJ-MM-TT, lokale Zeit
const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// Gemeinsamer Verlauf: Gerät merkt sich, was es vom Server kennt (überlebt Neuladen). Ohne Datenbank auf dem Server
// (store "memory") liegen die Einträge je Server-Instanz getrennt; dann trägt jedes Gerät seinen Verlauf bei
// jeder Anfrage mit und der Server bildet nur die Vereinigung ("gossip"). So finden sich alle Geräte trotzdem.
const CACHE_KEY = `mellifluus-ops-cache:${room}`;
let serverOps = room ? (() => { try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || []; } catch { return []; } })() : [];
const saveCache = () => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(serverOps.slice(-300))); } catch { /* Speicher voll */ } };
let gossip = false; // true, sobald der Server meldet: kein gemeinsamer Speicher
const byTime = (a, b) => (a.t - b.t) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const instances = new Set();
let serverN = 0;
const PENDING_KEY = `mellifluus-pending-ops:${room}`;
// Noch nicht bestätigte Einträge bleiben auf dem Gerät erhalten (Seite neu laden, Netz weg), bis der Server sie hat.
let pending = room ? (() => { try { return JSON.parse(localStorage.getItem(PENDING_KEY)) || []; } catch { return []; } })() : [];
const savePending = () => { try { pending.length ? localStorage.setItem(PENDING_KEY, JSON.stringify(pending)) : localStorage.removeItem(PENDING_KEY); } catch { /* Speicher voll */ } };
let online = true;
let loaded = !room; // Live: erst true, wenn der Server zum ersten Mal geantwortet hat

function localOps() {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k.startsWith(PREFIX)) continue;
    try { out.push([k, JSON.parse(localStorage.getItem(k))]); } catch { /* defekter Eintrag */ }
  }
  return out.sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((x) => x[1]);
}

function allOps() {
  return room ? [...serverOps, ...pending] : localOps();
}

// Schutz gegen kaputte Einträge (z. B. von außen in einen Raum geschickt): sie werden übersprungen.
const validOrder = (o) => o && typeof o === 'object' && typeof o.id === 'string' && Array.isArray(o.lines)
  && o.stations && typeof o.stations === 'object' && o.times !== null && typeof o.times === 'object' && Number.isFinite(o.createdAt);

function fold(ops) {
  const s = {orders: [], soldOut: [], mode: DEFAULT_MODE, counter: {day: '', n: FIRST_NUMBER - 1}};
  const seen = new Set();
  // Geht die Uhr eines Geräts nach, würde sein Statuswechsel VOR der Bestellung einsortiert. Solche Einträge
  // werden zurückgestellt und nach den übrigen angewendet, statt verloren zu gehen.
  const deferred = [];
  const run = (list, second) => {
  for (const op of list) {
    if (!second) {
      if (seen.has(op.id)) continue;
      seen.add(op.id);
    }
    const order = op.orderId && s.orders.find((o) => o.id === op.orderId);
    if (!second && !order && (op.type === 'station' || op.type === 'served')) { deferred.push(op); continue; }
    switch (op.type) {
      case 'create': {
        if (!validOrder(op.order)) break;
        const day = today(op.t);
        if (s.counter.day !== day) s.counter = {day, n: FIRST_NUMBER - 1};
        s.counter.n += 1;
        s.orders.push({...structuredClone(op.order), number: s.counter.n});
        break;
      }
      case 'station':
        if (order && op.station in order.stations) {
          order.stations[op.station] = op.status;
          order.times[`${op.station}-${op.status}`] = op.t;
        }
        break;
      case 'served':
        if (!order) break;
        order.stationServed ||= {};
        if (op.served && op.station && !Object.values(order.stations).every((x) => x === 'fertig')) {
          order.stationServed[op.station] = true; // nur der Teil dieser Station
          order.times[`${op.station}-served`] = op.t;
          break;
        }
        if (op.station) { delete order.stationServed[op.station]; delete order.times[`${op.station}-served`]; }
        order.served = op.served;
        if (op.served) order.times.served = op.t; else delete order.times.served;
        break;
      case 'soldout': {
        const set = new Set(s.soldOut);
        op.on ? set.add(op.item) : set.delete(op.item);
        s.soldOut = [...set];
        break;
      }
      case 'mode': if (MODES[op.mode]) s.mode = op.mode; break;
      case 'reset': s.orders = []; s.soldOut = []; s.counter = {day: '', n: FIRST_NUMBER - 1}; break;
      default:
    }
  }
  };
  run(ops, false);
  run(deferred, true);
  const cutoff = Date.now() - MAX_AGE;
  s.orders = s.orders.filter((o) => o.createdAt > cutoff);
  return s;
}

let cache = null;
const compute = () => (cache = {...fold(allOps()), sync: {room, online, loaded}});

function emit() {
  compute();
  listeners.forEach((fn) => fn(cache));
  updateBadge();
}

function push(op) {
  const full = {id: uid(), t: Date.now(), ...op};
  if (room) {
    pending.push(full);
    savePending();
    emit();
    flush();
  } else {
    localStorage.setItem(`${PREFIX}${String(full.t).padStart(14, '0')}-${full.id}`, JSON.stringify(full));
    channel?.postMessage('changed');
    emit();
  }
  return full;
}

// ---------------------------------------------------------------- Live-Abgleich mit dem Server
let inflight = false;
async function flush() {
  if (!room || inflight) return;
  inflight = true;
  try {
    const sending = gossip ? gossipOps() : pending.slice(0, 20);
    const res = await fetch('/api/sync', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({room, ops: sending, since: gossip ? 0 : serverN, gossip}),
    });
    const data = await res.json();
    if (res.status === 409) full = true;
    if (!res.ok) throw new Error(data.error || 'Sync fehlgeschlagen');
    apply(data, sending.map((o) => o.id));
  } catch (err) {
    online = false;
    lastError = err.message;
    emit();
  } finally {
    inflight = false;
  }
  if (pending.length && online) flush();
}

const gossipOps = () => {
  const map = new Map();
  for (const o of [...serverOps, ...pending]) map.set(o.id, o);
  return [...map.values()].sort(byTime).slice(-300);
};

function apply(data, sentIds = []) {
  if (data.instance) instances.add(data.instance);
  if (data.store) serverStore = data.store;
  if (gossip) {
    // Server liefert die Vereinigung: eigenen Verlauf damit zusammenführen.
    const map = new Map(serverOps.map((o) => [o.id, o]));
    for (const o of data.ops) map.set(o.id, o);
    serverOps = [...map.values()].sort(byTime);
  } else {
    serverOps.push(...data.ops);
  }
  saveCache();
  serverN = data.n;
  loaded = true;
  const known = new Set(serverOps.map((o) => o.id));
  pending = pending.filter((o) => !known.has(o.id) && !sentIds.includes(o.id));
  savePending();
  online = true;
  full = false;
  emit();
}

let lastError = '';
let full = false;
async function poll() {
  if (!room) return;
  try {
    if (pending.length) { await flush(); } else {
      if (gossip) { await flush(); return; }
      const res = await fetch(`/api/sync?room=${room}&since=${serverN}`, {cache: 'no-store'});
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sync fehlgeschlagen');
      if (data.store === 'memory') { gossip = true; await flush(); return; }
      if (data.n < serverN) { serverOps = []; serverN = 0; return; } // Raum wurde geleert: neu laden
      if (data.ops.length || !online || !loaded) apply(data);
    }
  } catch (err) {
    if (online) { online = false; lastError = err.message; emit(); }
  }
}
let serverStore = '';

// Kleine Anzeige oben rechts, damit klar ist, ob die Geräte verbunden sind.
let badge = null;
function updateBadge() {
  if (!room || typeof document === 'undefined') return;
  if (!badge) {
    badge = document.createElement('div');
    badge.className = 'o-live';
    badge.setAttribute('role', 'status');
    document.body?.appendChild(badge);
  }
  badge.classList.toggle('o-live-off', !online || full);
  badge.textContent = full ? `Raum ${room} voll · neuen Raum starten` : online ? `Live · Raum ${room}` : `Offline · Raum ${room}`;
  badge.title = online ? `Geräteübergreifend verbunden${serverStore === 'memory' ? ` (keine Datenbank eingerichtet, Abgleich über ${instances.size || 1} Server-Instanz(en))` : ''}` : (lastError || 'Keine Verbindung zum Server');
}

if (room) {
  poll();
  if (pending.length) flush();
  setInterval(poll, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
} else {
  channel?.addEventListener('message', emit);
  addEventListener('storage', (e) => { if (e.key && e.key.startsWith(PREFIX)) emit(); });
  // Alte Einträge aufräumen, damit der Demo-Speicher klein bleibt.
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(PREFIX) || Date.now() - Number(key.slice(PREFIX.length).split('-')[0]) <= MAX_AGE) continue;
    // Variante und Ausverkauft-Markierungen bleiben (sie sind kein Verlauf), alles andere verfällt.
    try { if (['create', 'station', 'served', 'reset'].includes(JSON.parse(localStorage.getItem(key)).type)) localStorage.removeItem(key); } catch { localStorage.removeItem(key); }
  }
}

export function subscribe(fn) {
  listeners.add(fn);
  fn(compute());
  if (typeof document !== 'undefined') (document.body ? updateBadge() : addEventListener('DOMContentLoaded', updateBadge));
  return () => listeners.delete(fn);
}

export const getState = () => compute();

// ---------------------------------------------------------------- Aktionen
// priced = Ergebnis von priceCart(); payment = {method, ref}
export function createOrder({priced, payment, table, mode, paid = false}) {
  // Schon bezahlte Bestellungen (Stripe) werden nie abgelehnt.
  const gone = paid ? null : priced.lines.find((l) => compute().soldOut.includes(l.id));
  if (gone) throw new Error(`${gone.name} ist gerade ausverkauft.`);
  const stations = {};
  for (const l of priced.lines) stations[l.station] = 'neu';
  const now = Date.now();
  const orderId = `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  push({
    type: 'create',
    t: now,
    order: {
      id: orderId,
      table, // wohin das Personal die Bestellung bringt (null in Variante B)
      mode, // Service-Variante zum Zeitpunkt der Bestellung
      createdAt: now,
      paidAt: now,
      payment: {...payment, test: true},
      lines: priced.lines,
      total: priced.total,
      vat: priced.vat,
      stations, // { kitchen: 'neu' | 'in-arbeit' | 'fertig', bar: ... }
      times: {},
      served: false,
    },
  });
  return compute().orders.find((o) => o.id === orderId);
}

export function setStationStatus(orderId, station, status) {
  push({type: 'station', orderId, station, status});
}

// Am Tisch serviert: verschwindet aus der Liste "Fertig, noch nicht serviert".
// Mit station: nur der Teil dieser Station ist serviert (die andere ist noch nicht fertig).
export function setServed(orderId, served, station) {
  push({type: 'served', orderId, served, station});
}

export function setSoldOut(itemId, soldOut) {
  push({type: 'soldout', item: itemId, on: soldOut});
}

// Demo: Service-Variante umschalten (A/B/C), gilt für alle Seiten im selben Browser bzw. Raum.
export function setMode(mode) {
  push({type: 'mode', mode});
}

export function resetDemo() {
  if (!room) {
    const {mode} = compute();
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key);
    push({type: 'mode', mode});
    return;
  }
  push({type: 'reset'});
}
