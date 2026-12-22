// Gemeinsame Server-Logik der Tisch-Bestellung. Der Server ist die einzige Wahrheit: Preise, Ausverkauft,
// Bestellnummern und Status entstehen hier, nie im Handy oder Tablet.
//
// Speicher: Upstash Redis (in Vercel: Storage -> Marketplace). Ohne Datenbank nimmt Vercel KEINE Bestellungen an,
// damit keine verloren gehen; nur lokal (npm run dev) wird im Arbeitsspeicher gearbeitet.

import {closedMessage} from './hours.js';
import {TABLES} from './tables.js';
import {createHash, timingSafeEqual} from 'node:crypto';

export const FIRST_NUMBER = 101; // Nummern beginnen jeden Tag neu
export const KEEP = 30 * 24 * 3600; // Bestellungen werden nach 30 Tagen gelöscht

const env = process.env;
const redisUrl = () => env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
const redisToken = () => env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
const hasRedis = () => Boolean(redisUrl() && redisToken());

// Nachbau der wenigen benutzten Redis-Befehle für den lokalen Betrieb und die Tests.
const mem = (globalThis.__mellifluusStore ||= new Map());
function memory([cmd, key, a, b]) {
  const hash = () => mem.get(key) || mem.set(key, new Map()).get(key);
  switch (cmd) {
    case 'GET': return mem.get(key) ?? null;
    case 'SET': if (b === 'EX' && mem.has(key)) return null; mem.set(key, String(a)); return 'OK'; // EX wird hier nur mit NX benutzt
    case 'DEL': return Number(mem.delete(key));
    case 'INCR': { const n = Number(mem.get(key) || 0) + 1; mem.set(key, String(n)); return n; }
    case 'EXPIRE': return 1;
    case 'HGET': return mem.get(key)?.get(a) ?? null;
    case 'HSET': hash().set(a, b); return 1;
    case 'HSETNX': if (hash().has(a)) return 0; hash().set(a, b); return 1;
    case 'HDEL': return Number(mem.get(key)?.delete(a) || false);
    case 'HGETALL': return [...(mem.get(key) || [])].flat();
    case 'SADD': (mem.get(key) || mem.set(key, new Set()).get(key)).add(a); return 1;
    case 'SREM': return Number(mem.get(key)?.delete(a) || false);
    case 'SMEMBERS': return [...(mem.get(key) || [])];
    default: throw new Error(`Befehl ${cmd}`);
  }
}

export async function db(...commands) {
  // Redis kennt nur Texte: auch der Nachbau bekommt (und liefert) sie so.
  commands = commands.map((c) => c.map(String));
  if (!hasRedis()) return commands.map(memory);
  const res = await fetch(`${redisUrl()}/pipeline`, {
    method: 'POST',
    headers: {Authorization: `Bearer ${redisToken()}`, 'Content-Type': 'application/json'},
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error(`Redis ${res.status}`);
  return (await res.json()).map((r) => { if (r.error) throw new Error(r.error); return r.result; });
}
const one = async (...command) => (await db(command))[0];

export const json = (status, data) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});

// Echte Zahlungen sind absichtlich noch gesperrt: erst TSE/Kasse und Steuerberater (QR-BESTELLUNG.md).
export function stripeKey() {
  const key = env.STRIPE_SECRET_KEY || '';
  return key.startsWith('sk_test_') ? key : null;
}
// 'stripe' | 'test' (Bestellung ohne Abbuchung, nur wenn ausdrücklich erlaubt) | null (Bestellen geschlossen)
export function paymentMode() {
  if (env.VERCEL && !hasRedis()) return null;
  // Testschlüssel nie auf der echten Seite: mit Testkarten käme sonst gratis Essen in die Küche.
  if (stripeKey()) return env.VERCEL_ENV === 'production' ? null : 'stripe';
  return !env.VERCEL || (env.VERCEL_ENV !== 'production' && env.ORDER_TEST_PAYMENT === '1') ? 'test' : null;
}

export async function stripe(path, {form, idempotencyKey} = {}) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: form ? 'POST' : 'GET',
    headers: {
      Authorization: `Bearer ${stripeKey()}`,
      ...(form ? {'Content-Type': 'application/x-www-form-urlencoded'} : {}),
      ...(idempotencyKey ? {'Idempotency-Key': idempotencyKey} : {}),
    },
    body: form ? new URLSearchParams(form) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `Stripe ${res.status}`);
  return data;
}

export const today = (at) => (at ? new Date(at) : new Date()).toLocaleDateString('sv-SE', {timeZone: 'Europe/Berlin'});
// Bestell-ID: Tag + zufälliger Schlüssel vom Handy. Gleicher Schlüssel = gleiche Bestellung (kein Doppelkauf).
export const ID_RE = /^\d{4}-\d{2}-\d{2}_[a-z0-9]{16,32}$/;
const dayOf = (id) => id.slice(0, 10);

export const clientIp = (request) => (request.headers.get('x-forwarded-for') || 'local').split(',')[0].trim();
export async function overLimit(name, max, seconds) {
  const key = `mf:limit:${name}`;
  // Erst mit Ablaufzeit anlegen, dann zählen: so bleibt nie eine Sperre ohne Ende zurück.
  const [, n] = await db(['SET', key, 0, 'EX', seconds, 'NX'], ['INCR', key]);
  return n > max;
}

// null = Zugang ok, sonst die Fehlerantwort. Der Schlüssel steckt im privaten Link der Bildschirme (station.html#key=…).
// Keine Sperre nach Fehlversuchen: ein langer Schlüssel ist nicht zu erraten, und Gäste im selben WLAN
// könnten sonst Küche und Bar aussperren.
// name: CHEF_KEY für die Küchenchef-Seite, damit der Link eines Bildschirms nicht die Karte ändern kann.
export function checkStaff(request, name = 'STAFF_KEY') {
  const key = env[name] || '';
  if (key.length < 16) return json(503, {error: `Zugang ist nicht eingerichtet (${name}, mindestens 16 Zeichen).`});
  const hash = (s) => createHash('sha256').update(s).digest();
  return timingSafeEqual(hash(request.headers.get('x-staff-key') || ''), hash(key)) ? null : json(401, {error: 'Falscher Schlüssel.'});
}

// Macht aus einer geprüften Bestellung eine angenommene mit Nummer. Mehrfacher Aufruf (Webhook + Rückkehr) ist harmlos.
// paidAt = Zeitpunkt der Annahme; bei Barzahlung steht das Geld noch aus (payment.unpaid).
export async function acceptOrder(base, payment) {
  const day = dayOf(base.id);
  const key = `mf:orders:${day}`;
  const existing = await one('HGET', key, base.id);
  if (existing) return JSON.parse(existing);
  const number = FIRST_NUMBER - 1 + await one('INCR', `mf:number:${day}`);
  const order = {...base, number, paidAt: Date.now(), payment};
  const [added] = await db(['HSETNX', key, base.id, JSON.stringify(order)], ['EXPIRE', key, KEEP], ['EXPIRE', `mf:number:${day}`, KEEP]);
  return added ? order : JSON.parse(await one('HGET', key, base.id));
}

// Status liegt getrennt von der Bestellung: so überschreiben sich Küche und Bar nie.
function withStatus(order, flags) {
  const out = {...order, stations: {...order.stations}, times: {}, served: false, stationServed: {}};
  if (order.payment?.method === 'cash') {
    const cash = flags.get(`${order.id}:cash`);
    out.payment = {...order.payment, unpaid: !cash, ...(cash ? {paidAt: Number(cash)} : {})};
  }
  for (const station of Object.keys(out.stations)) {
    const status = flags.get(`${order.id}:${station}`);
    if (status) {
      const {s, t} = JSON.parse(status);
      out.stations[station] = s;
      out.times[`${station}-${s}`] = t;
    }
    const part = flags.get(`${order.id}:served:${station}`);
    if (part) { out.stationServed[station] = true; out.times[`${station}-served`] = Number(part); }
  }
  // Ganz serviert = jeder Teil serviert. Wird berechnet, damit zwei gleichzeitige Tipps sich nicht verpassen.
  const parts = Object.keys(out.stations);
  if (parts.every((station) => out.stationServed[station])) {
    out.served = true;
    out.times.served = Math.max(...parts.map((station) => out.times[`${station}-served`]));
  }
  return out;
}
const pairs = (list) => new Map(Array.from({length: list.length / 2}, (_, i) => [list[2 * i], list[2 * i + 1]]));

export async function dayOrders(day = today()) {
  const [orders, flags] = await db(['HGETALL', `mf:orders:${day}`], ['HGETALL', `mf:status:${day}`]);
  const map = pairs(flags);
  return [...pairs(orders).values()].map((x) => withStatus(JSON.parse(x), map)).sort((a, b) => a.number - b.number);
}

export async function getOrder(id) {
  const day = dayOf(id);
  const [raw, flags] = await db(['HGET', `mf:orders:${day}`, id], ['HGETALL', `mf:status:${day}`]);
  return raw ? withStatus(JSON.parse(raw), pairs(flags)) : null;
}

export async function setStation(id, station, status) {
  const key = `mf:status:${dayOf(id)}`;
  await db(['HSET', key, `${id}:${station}`, JSON.stringify({s: status, t: Date.now()})], ['EXPIRE', key, KEEP]);
}

// Der Service serviert jeden Teil (Küche, Bar) einzeln, sobald er fertig ist.
export async function setServed(id, station, served) {
  const key = `mf:status:${dayOf(id)}`;
  if (!served) return db(['HDEL', key, `${id}:served:${station}`]);
  return db(['HSET', key, `${id}:served:${station}`, Date.now()], ['EXPIRE', key, KEEP]);
}

// Barzahlung kassiert (oder zurückgenommen). Wiederholen ändert nichts; zurückgenommen wird nur genau
// das Kassieren, das der Bildschirm zeigt (at).
export async function setCashPaid(ids, paid, at) {
  const now = Date.now();
  for (const id of ids) {
    const key = `mf:status:${dayOf(id)}`;
    const field = `${id}:cash`;
    if (paid) await db(['HSETNX', key, field, now], ['EXPIRE', key, KEEP]);
    else if (Number(await one('HGET', key, field)) === at) await db(['HDEL', key, field]);
  }
}

// Service-Ruf vom Tisch: höchstens einer offen je Tisch (Feld = Tisch, Wert = Zeitpunkt), verfällt von selbst.
const CALLS = 'mf:calls';
export const CALL_KEEP_MS = 4 * 3600000;
export async function openCalls() {
  return [...pairs(await one('HGETALL', CALLS))].map(([table, t]) => ({table, t: Number(t)}))
    .filter((c) => Date.now() - c.t < CALL_KEEP_MS).sort((a, b) => a.t - b.t);
}
export async function callService(table) {
  if ((await openCalls()).some((c) => c.table === table)) return; // erneutes Tippen: Wartezeit läuft weiter
  await db(['HSET', CALLS, table, Date.now()], ['EXPIRE', CALLS, CALL_KEEP_MS / 1000]);
}
// t = der Ruf, den der Bildschirm zeigt: ein inzwischen neuer Ruf desselben Tisches bleibt stehen.
export async function endCall(table, t) {
  if (Number(await one('HGET', CALLS, table)) === t) await db(['HDEL', CALLS, table]);
}

// Tische. „Tisch frei“ beendet den Besuch: sein Zeitpunkt ist zugleich die Nummer des nächsten Besuchs (0 = noch nie).
// Gelöscht wird nichts; ältere Bestellungen gehören zu den vorherigen Gästen.
const FREED = 'mf:freed'; // Tisch -> {t, prev, call}; prev und call nur, solange „Zurücknehmen“ möglich ist
const OCCUPIED = 'mf:occupied'; // Tisch -> von Hand als besetzt markiert um …
export const UNDO_KEEP_MS = 15 * 60000; // so lange braucht der Service „Zurücknehmen“
const freedRecord = (raw) => JSON.parse(raw || '{"t":0}');
const freed = async (table) => freedRecord(await one('HGET', FREED, table));
export const visitOf = async (table) => (await freed(table)).t;

// Besetzt: nach dem letzten Freigeben von Hand markiert oder heute bestellt, oder ein Service-Ruf ist offen.
export async function tableStates(orders, calls) {
  const [records, marks] = (await db(['HGETALL', FREED], ['HGETALL', OCCUPIED])).map(pairs);
  return TABLES.map((table) => {
    const {t, prev} = freedRecord(records.get(table));
    const mark = Number(marks.get(table) || 0);
    const occupied = (mark > t && today(mark) === today()) || calls.some((c) => c.table === table)
      || orders.some((o) => o.table === table && o.createdAt > t);
    return {table, occupied, visit: t, undo: !occupied && prev !== undefined && Date.now() - t < UNDO_KEEP_MS};
  });
}
export async function occupyTable(table) {
  const at = Math.max(Date.now(), await visitOf(table) + 1);
  await db(['HSET', OCCUPIED, table, at], ['EXPIRE', OCCUPIED, KEEP]);
}
// visit = der Besuch, den der Bildschirm zeigt: ein veralteter Bildschirm beendet keinen neueren.
export async function freeTable(table, visit) {
  const {t: prev} = await freed(table);
  if (prev !== visit) return;
  const call = (await openCalls()).find((c) => c.table === table)?.t;
  const t = Math.max(Date.now(), prev + 1);
  await db(['HSET', FREED, table, JSON.stringify({t, prev, call})], ['EXPIRE', FREED, KEEP], ['HDEL', CALLS, table]);
}
// false = nicht mehr möglich (zu spät oder schon neue Gäste). Wiederholen ändert nichts.
export async function undoFree(table, t) {
  const record = await freed(table);
  if (record.t !== t || record.prev === undefined) return true;
  const state = (await tableStates(await dayOrders(), await openCalls())).find((x) => x.table === table);
  if (!state.undo) return false;
  await db(['HSET', FREED, table, JSON.stringify({t: record.prev})], ['EXPIRE', FREED, KEEP]);
  if (record.call) await db(['HSET', CALLS, table, record.call], ['EXPIRE', CALLS, CALL_KEEP_MS / 1000]);
  return true;
}

export async function shopState() {
  const [soldOut, paused] = await db(['SMEMBERS', 'mf:soldout'], ['GET', 'mf:paused']);
  // Öffnungszeiten gelten nur auf der echten Seite; Vorschau und lokal bleiben zum Testen bestellbar.
  const closed = env.VERCEL_ENV === 'production' ? closedMessage(Date.now()) : null;
  return {soldOut, paused: paused === '1', closed};
}
