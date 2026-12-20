// Demo-Speicher für Bestellungen: localStorage + BroadcastChannel.
//
// Alle Seiten (Bestellseite, Küchen- und Bar-Tablet) sehen dieselben Daten, solange sie im
// SELBEN Browser laufen (z. B. drei Tabs oder Fenster). Für echte Geräte (Handy des Gastes,
// zwei Tablets) wird dieses Modul später durch eine Datenbank mit Live-Updates ersetzt
// (Plan: Supabase). Die Funktionen unten sind die Schnittstelle, die dann gleich bleibt.

import {DEFAULT_MODE} from '../../lib/order/modes.js';

const KEY = 'mellifluus-qr-demo-v1';
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(KEY) : null;
const listeners = new Set();

// Bestellnummern starten jeden Tag neu bei FIRST_NUMBER (Abstand zu Nummern der Kasse, falls es dort welche gibt).
export const FIRST_NUMBER = 101;

const empty = () => ({orders: [], soldOut: [], counter: {day: '', n: FIRST_NUMBER - 1}, mode: DEFAULT_MODE});

function read() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    return data && Array.isArray(data.orders) ? {...empty(), ...data} : empty();
  } catch {
    return empty();
  }
}

function write(data) {
  // Ältere Bestellungen als 2 Tage fliegen raus, damit der Demo-Speicher klein bleibt.
  const cutoff = Date.now() - 2 * 24 * 3600 * 1000;
  data.orders = data.orders.filter((o) => o.createdAt > cutoff);
  localStorage.setItem(KEY, JSON.stringify(data));
  channel?.postMessage('changed');
  emit();
}

function emit() {
  const data = read();
  listeners.forEach((fn) => fn(data));
}

channel?.addEventListener('message', emit);
window.addEventListener('storage', (e) => { if (e.key === KEY) emit(); });

export function subscribe(fn) {
  listeners.add(fn);
  fn(read());
  return () => listeners.delete(fn);
}

export const getState = read;

const today = () => new Date().toLocaleDateString('sv-SE'); // JJJJ-MM-TT, lokale Zeit

// priced = Ergebnis von priceCart(); payment = {method, ref}
export function createOrder({priced, payment, table, mode, paid = false}) {
  const data = read();
  // Schon bezahlte Bestellungen (Stripe) werden nie abgelehnt.
  const gone = paid ? null : priced.lines.find((l) => data.soldOut.includes(l.id));
  if (gone) throw new Error(`${gone.name} ist gerade ausverkauft.`);
  if (data.counter.day !== today()) data.counter = {day: today(), n: FIRST_NUMBER - 1};
  data.counter.n += 1;
  const stations = {};
  for (const l of priced.lines) stations[l.station] = 'neu';
  const now = Date.now();
  const order = {
    id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    number: data.counter.n, // persönliche Bestellnummer des Gastes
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
  };
  data.orders.push(order);
  write(data);
  return order;
}

export function setStationStatus(orderId, station, status) {
  const data = read();
  const order = data.orders.find((o) => o.id === orderId);
  if (!order || !(station in order.stations)) return;
  order.stations[station] = status;
  order.times[`${station}-${status}`] = Date.now();
  write(data);
}

// Am Tisch serviert: verschwindet aus der Liste "Fertig, noch nicht serviert".
// Mit station: nur der Teil dieser Station ist serviert (die andere ist noch nicht fertig).
export function setServed(orderId, served, station) {
  const data = read();
  const order = data.orders.find((o) => o.id === orderId);
  if (!order) return;
  order.stationServed ||= {};
  if (served && station && !Object.values(order.stations).every((s) => s === 'fertig')) {
    order.stationServed[station] = true;
    order.times[`${station}-served`] = Date.now();
    write(data);
    return;
  }
  if (station) { delete order.stationServed[station]; delete order.times[`${station}-served`]; }
  order.served = served;
  if (served) order.times.served = Date.now(); else delete order.times.served;
  write(data);
}

export function setSoldOut(itemId, soldOut) {
  const data = read();
  const set = new Set(data.soldOut);
  soldOut ? set.add(itemId) : set.delete(itemId);
  data.soldOut = [...set];
  write(data);
}

// Demo: Service-Variante umschalten (A/B/C), gilt für alle Seiten im selben Browser.
export function setMode(mode) {
  const data = read();
  data.mode = mode;
  write(data);
}

export function resetDemo() {
  const {mode} = read();
  write({...empty(), mode});
}
