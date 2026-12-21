// Gemeinsame Server-Logik der Tisch-Bestellung. Der Server ist die einzige Wahrheit: Preise, Ausverkauft,
// Bestellnummern und Status entstehen hier, nie im Handy oder Tablet.
//
// Speicher: Upstash Redis (in Vercel: Storage -> Marketplace). Ohne Datenbank nimmt Vercel KEINE Bestellungen an,
// damit keine verloren gehen; nur lokal (npm run dev) wird im Arbeitsspeicher gearbeitet.

import {createHash, timingSafeEqual} from 'node:crypto';

export const FIRST_NUMBER = 101; // Nummern beginnen jeden Tag neu
const KEEP = 30 * 24 * 3600; // Bestellungen werden nach 30 Tagen gelöscht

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
  if (!hasRedis()) return commands.map(memory);
  const res = await fetch(`${redisUrl()}/pipeline`, {
    method: 'POST',
    headers: {Authorization: `Bearer ${redisToken()}`, 'Content-Type': 'application/json'},
    body: JSON.stringify(commands.map((c) => c.map(String))),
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
  if (stripeKey()) return 'stripe';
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

export const today = () => new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Berlin'});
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

// null = Zugang ok, sonst die Fehlerantwort.
export async function checkStaff(request) {
  const pin = env.STAFF_PIN || '';
  if (pin.length < 6) return json(503, {error: 'Personal-Zugang ist nicht eingerichtet (STAFF_PIN, mindestens 6 Zeichen).'});
  const key = `mf:limit:pin:${clientIp(request)}`;
  if (Number(await one('GET', key)) >= 10) return json(429, {error: 'Zu viele Fehlversuche. Bitte in 10 Minuten erneut.'});
  const hash = (s) => createHash('sha256').update(s).digest();
  if (timingSafeEqual(hash(decodeURIComponent(request.headers.get('x-staff-pin') || '')), hash(pin))) return null;
  await overLimit(`pin:${clientIp(request)}`, 10, 600);
  return json(401, {error: 'Falsche PIN.'});
}

// Macht aus einer geprüften Bestellung eine bezahlte mit Nummer. Mehrfacher Aufruf (Webhook + Rückkehr) ist harmlos.
export async function markPaid(base, payment) {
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
  const served = flags.get(`${order.id}:served`);
  if (served) { out.served = true; out.times.served = Number(served); }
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

// served=true: ganz serviert, wenn alle Stationen fertig sind, sonst nur der Teil dieser Station.
export async function setServed(order, station, served) {
  const key = `mf:status:${dayOf(order.id)}`;
  if (!served) return db(['HDEL', key, `${order.id}:served`], ['HDEL', key, `${order.id}:served:${station}`]);
  const all = Object.values(order.stations).every((s) => s === 'fertig');
  return db(['HSET', key, `${order.id}:${all ? 'served' : `served:${station}`}`, Date.now()], ['EXPIRE', key, KEEP]);
}

export async function shopState() {
  const [soldOut, paused] = await db(['SMEMBERS', 'mf:soldout'], ['GET', 'mf:paused']);
  return {soldOut, paused: paused === '1'};
}
