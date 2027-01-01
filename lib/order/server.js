// Gemeinsame Server-Logik der Tisch-Bestellung. Der Server ist die einzige Wahrheit: Preise, Ausverkauft,
// Bestellnummern und Status entstehen hier, nie im Handy oder Tablet.
//
// Speicher: Upstash Redis (in Vercel: Storage -> Marketplace). Ohne Datenbank nimmt Vercel KEINE Bestellungen an,
// damit keine verloren gehen; nur lokal (npm run dev) wird im Arbeitsspeicher gearbeitet.

import {closedMessage} from './hours.js';
import {toPay} from './pay.js';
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
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: `Bearer ${stripeKey()}`,
      ...(form ? {'Content-Type': 'application/x-www-form-urlencoded'} : {}),
      ...(idempotencyKey ? {'Idempotency-Key': idempotencyKey} : {}),
    },
    body: form ? new URLSearchParams(form) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw Object.assign(new Error(data?.error?.message || `Stripe ${res.status}`), {code: data?.error?.code, status: res.status});
  return data;
}

export const today = (at) => new Date(at || Date.now()).toLocaleDateString('sv-SE', {timeZone: 'Europe/Berlin'});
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
export function checkStaff(request) {
  const key = env.STAFF_KEY || '';
  if (key.length < 16) return json(503, {error: 'Bildschirm-Zugang ist nicht eingerichtet (STAFF_KEY, mindestens 16 Zeichen).'});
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

// Schalter: ORDER_CASH_FIRST=1 schickt Barzahlungen erst nach dem Kassieren in Küche und Bar (Entscheidung Chef, noch offen).
export const cashFirst = () => env.ORDER_CASH_FIRST === '1';

// Status liegt getrennt von der Bestellung: so überschreiben sich Küche und Bar nie.
function withStatus(order, flags) {
  const out = {...order, stations: {...order.stations}, times: {}, served: false, stationServed: {}};
  if (order.payment?.method === 'cash') {
    const cash = flags.get(`${order.id}:cash`);
    out.payment = {...order.payment, unpaid: !cash, ...(cash ? {paidAt: Number(cash)} : {})};
    if (cashFirst()) {
      // Küche und Bar sehen sie erst nach dem Kassieren. Was schon angefangen wurde, verschwindet nicht wieder.
      if (!cash && !Object.keys(order.stations).some((st) => flags.has(`${order.id}:${st}`) || flags.has(`${order.id}:served:${st}`))) out.held = true;
      if (cash) out.paidAt = Number(cash); // die Wartezeit in Küche und Bar zählt ab dem Kassieren
    }
  }
  for (const station of Object.keys(out.stations)) {
    const status = flags.get(`${order.id}:${station}`);
    if (status) {
      const {s, t} = JSON.parse(status);
      out.stations[station] = s;
      out.times[`${station}-${s}`] = t;
    }
    const part = flags.get(`${order.id}:served:${station}`);
    // Serviert gilt: ein gleichzeitiges „Rückgängig“ aus Küche/Bar öffnet den Teil nicht wieder.
    if (part) { out.stations[station] = 'fertig'; out.stationServed[station] = true; out.times[`${station}-served`] = Number(part); }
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
  return {soldOut, paused: paused === '1', closed, cashFirst: cashFirst()};
}

// ---------------------------------------------------------------- Online-Zahlungen (Stripe)
// Offene Bezahlseiten: mf:pending:<id> = {order, session}; mf:open listet ihre IDs.
const OPEN = 'mf:open';
const CLOSING_GRACE_MS = 15 * 60000; // kurz nach Feierabend bezahlt wird noch gemacht

export async function pendingOf(id) {
  const raw = await one('GET', `mf:pending:${id}`);
  return raw ? JSON.parse(raw) : null;
}
export async function setPending(order, session) {
  const key = `mf:pending:${order.id}`;
  await db(['SET', key, JSON.stringify({order, session})], ['EXPIRE', key, KEEP], ['SADD', OPEN, order.id], ['EXPIRE', OPEN, KEEP]);
}
// Zähler je Bestellung: nach dem Schließen einer Bezahlseite muss Stripe eine neue anlegen.
export const generation = async (id) => Number(await one('GET', `mf:gen:${id}`) || 0);

// Nicht mehr bezahlbare Seiten werden gemerkt statt gelöscht: eine neuere Seite derselben Bestellung bleibt so erhalten.
const markDead = (session) => [['SET', `mf:dead:${session}`, 1], ['EXPIRE', `mf:dead:${session}`, KEEP]];

// Bezahlseite schließen, damit sie nicht mehr bezahlt werden kann. false = ging nicht (schon bezahlt oder abgelaufen).
export async function closeSession({order, session}) {
  try {
    await stripe(`checkout/sessions/${session}/expire`, {form: {}});
  } catch (err) {
    console.error(err.message);
    // Schon abgelaufen ist auch geschlossen; alles andere kann noch zu Geld führen.
    const now = await stripe(`checkout/sessions/${session}`).catch(() => null);
    if (now?.status !== 'expired') return false;
  }
  await db(['INCR', `mf:gen:${order.id}`], ['EXPIRE', `mf:gen:${order.id}`, KEEP], ['SREM', OPEN, order.id], ...markDead(session));
  return true;
}
// Ausverkauft oder pausiert: noch offene Bezahlseiten schließen, bevor jemand dafür bezahlt.
export async function closeSessions(match = () => true) {
  if (!stripeKey()) return;
  for (const id of await one('SMEMBERS', OPEN)) {
    const pending = await pendingOf(id);
    if (!pending) await db(['SREM', OPEN, id]);
    else if (match(pending.order)) await closeSession(pending);
  }
}

// Erstattungen (alle Tage zusammen): Feld <id>:<Zahlung>. done = Stripe hat bestätigt; seen = Service hat es erledigt.
const REFUNDS = 'mf:refunds';
export async function allRefunds() {
  const list = [...pairs(await one('HGETALL', REFUNDS))].map(([key, raw]) => ({...JSON.parse(raw), key}));
  // Nach 30 Tagen weg, aber nie eine Erstattung, die weder bestätigt noch von Hand erledigt ist.
  const old = list.filter((r) => (r.done || r.seen) && Date.now() - r.at > KEEP * 1000);
  if (old.length) await db(...old.map((r) => ['HDEL', REFUNDS, r.key]));
  return list.filter((r) => !old.includes(r)).sort((a, b) => a.at - b.at);
}
export const refundOf = async (id) => (await allRefunds()).find((r) => r.id === id);
export async function seenRefund(key) {
  const raw = await one('HGET', REFUNDS, key);
  if (raw) await db(['HSET', REFUNDS, key, JSON.stringify({...JSON.parse(raw), seen: true})]);
}
// Rückzahlung bei Stripe versuchen. Nach einer Fehlerantwort braucht Stripe einen neuen Schlüssel, sonst wiederholt
// es 24 Stunden lang denselben Fehler; nach einer Zeitüberschreitung bleibt der Schlüssel.
// done erst, wenn Stripe „succeeded“ meldet; bis dahin (pending) wird nachgefragt.
async function payBack(key) {
  // Frisch lesen: inzwischen kann jemand „Erledigt“ getippt haben.
  const record = JSON.parse(await one('HGET', REFUNDS, key));
  if (record.done || record.seen) return record;
  let res;
  try {
    res = record.refundId
      ? await stripe(`refunds/${record.refundId}`)
      : await stripe('refunds', {form: {payment_intent: record.ref}, idempotencyKey: `refund:${record.ref}:${record.tries}`});
  } catch (err) {
    if (err.code === 'charge_already_refunded') return saveRefund(key, {done: true, pending: false});
    if (err.status && !record.refundId) await saveRefund(key, {tries: record.tries + 1});
    throw err;
  }
  if (res.status === 'succeeded') return saveRefund(key, {done: true, pending: false});
  if (res.status === 'failed' || res.status === 'canceled') {
    await saveRefund(key, {tries: record.tries + 1, refundId: null, pending: false});
    throw new Error(`Erstattung ${res.status}: ${record.ref}`);
  }
  return saveRefund(key, {refundId: res.id, pending: true});
}
// Auf dem gespeicherten Stand ändern, damit ein inzwischen getipptes „Erledigt“ nicht verloren geht.
async function saveRefund(key, changes) {
  const record = {...JSON.parse(await one('HGET', REFUNDS, key)), ...changes};
  await db(['HSET', REFUNDS, key, JSON.stringify(record)]);
  return record;
}
async function refund(order, ref, reason) {
  const key = `${order.id}:${ref}`;
  const old = await one('HGET', REFUNDS, key);
  const record = old ? JSON.parse(old) : {id: order.id, table: order.table, name: order.name, amount: toPay(order), reason, ref, tries: 0, at: Date.now(), done: false};
  if (record.done || record.seen) return record; // „Erledigt“: Personal hat von Hand erstattet
  // Der Eintrag steht vor dem Versuch: schlägt er fehl, bleibt er „offen“ am Service-Bildschirm.
  await db(['HSET', REFUNDS, key, JSON.stringify(record)]); // ohne EXPIRE: Offenes darf nicht von selbst verschwinden
  return payBack(key);
}

// Warum eine gerade bezahlte Bestellung nicht mehr gemacht werden kann ('' = sie wird gemacht).
async function blockReason(order) {
  const {soldOut, closed} = await shopState();
  const gone = [...new Set(order.lines.filter((l) => soldOut.includes(l.id)).map((l) => l.name))];
  if (gone.length) return `Ausverkauft: ${gone.join(', ')}.`;
  if (dayOf(order.id) !== today() || (closed && closedMessage(Date.now() - CLOSING_GRACE_MS))) return 'Wir haben inzwischen geschlossen.';
  return '';
}

// Bezahlt: Bestellung annehmen oder Geld zurück. Webhook, Handy und Nachfrage dürfen gleichzeitig und
// beliebig oft kommen; die erste Entscheidung je Bestellung gilt. Eine zweite Zahlung wird erstattet.
export async function settle(order, ref, test) {
  // Erst wenn Bestellung oder Erstattung gespeichert ist, fällt die ID aus der Liste; vorher holt sweep() es nach.
  const result = await decide(order, ref, test);
  await db(['SREM', OPEN, order.id]);
  return result;
}
async function decide(order, ref, test) {
  const day = dayOf(order.id);
  const done = await getOrder(order.id);
  if (done) {
    if (done.payment.ref !== ref) await refund(order, ref, 'Doppelt bezahlt.');
    return done;
  }
  const key = `mf:decision:${day}`;
  const mine = {ref, reason: await blockReason(order)};
  const [added] = await db(['HSETNX', key, order.id, JSON.stringify(mine)], ['EXPIRE', key, KEEP]);
  const first = added ? mine : JSON.parse(await one('HGET', key, order.id));
  if (first.ref !== ref) return refund(order, ref, 'Doppelt bezahlt.');
  if (first.reason) return refund(order, ref, first.reason);
  // Entschieden, aber nie gespeichert (Ausfall dazwischen) und erst an einem anderen Tag nachgeholt: nicht mehr machen.
  if (day !== today()) return refund(order, ref, 'Wir haben inzwischen geschlossen.');
  // Wurde der Tisch während des Bezahlens freigegeben, gehört die Bestellung zu den Gästen, die jetzt dort sitzen.
  const createdAt = Math.max(order.createdAt, await visitOf(order.table) + 1);
  return acceptOrder({...order, createdAt}, {method: 'stripe', ref, test});
}

// Bei Stripe nachfragen, falls (noch) kein Webhook kam. null = nicht bezahlt, sonst Bestellung oder Erstattung.
export async function confirmPaid(id) {
  if (paymentMode() !== 'stripe') return null;
  const pending = await pendingOf(id);
  if (!pending || await one('GET', `mf:dead:${pending.session}`)) return null;
  const s = await stripe(`checkout/sessions/${pending.session}`);
  if (s.status === 'expired') await db(['SREM', OPEN, id], ...markDead(pending.session));
  if (s.payment_status !== 'paid' || s.amount_total !== toPay(pending.order)) return null;
  return settle(pending.order, s.payment_intent || s.id, true);
}

// Der Service-Bildschirm holt nach, was ohne Webhook und ohne offenes Handy liegen geblieben wäre (höchstens jede Minute).
export async function sweep() {
  if (paymentMode() !== 'stripe') return;
  if (Date.now() - Number(await one('GET', 'mf:swept') || 0) < 60000) return;
  await db(['SET', 'mf:swept', Date.now()]);
  for (const id of await one('SMEMBERS', OPEN)) {
    try {
      if (!await pendingOf(id)) await db(['SREM', OPEN, id]);
      else await confirmPaid(id);
    } catch (err) {
      console.error(err.message);
    }
  }
  // Offene Erstattungen noch einmal versuchen.
  for (const {key, done, seen} of await allRefunds()) {
    if (done || seen) continue;
    await payBack(key).catch((err) => console.error(err.message));
  }
}
