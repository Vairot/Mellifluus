// Vercel Function für die Bildschirme von Küche, Bar und Service. Jede Anfrage braucht den Schlüssel aus dem privaten Link (x-staff-key).
//   GET  /api/staff                      -> heute Offenes, noch nicht bar Bezahltes, in den letzten 15 min Serviertes/Kassiertes, Service-Rufe, Ausverkauft, pausiert
//   POST /api/staff {action, ...}        -> station {id, station, status} | served {id, station, served}
//                                           | paid {ids, paid: true} | paid {ids, paid: false, at}
//                                           | soldout {item, on} | pause {on} | call-done {table, t}

import {getItem} from '../lib/order/pricing.js';
import {isTable} from '../lib/order/tables.js';
import {ID_RE, json, db, checkStaff, dayOrders, getOrder, setStation, setServed, setCashPaid, shopState, openCalls, endCall} from '../lib/order/server.js';

const STATUS = ['neu', 'in-arbeit', 'fertig'];
const UNDO_KEEP_MS = 15 * 60000; // so lange braucht der Service „Zurücknehmen“

async function handle(request, run) {
  try {
    return checkStaff(request) || (await run());
  } catch (err) {
    console.error(err);
    return json(502, {error: 'Gerade nicht erreichbar.'});
  }
}

export const GET = (request) => handle(request, async () => {
  const recent = (t) => Date.now() - t < UNDO_KEEP_MS;
  const orders = (await dayOrders()).filter((o) => !o.served || o.payment.unpaid || recent(o.times.served)
    || (o.payment.method === 'cash' && recent(o.payment.paidAt)));
  return json(200, {orders, calls: await openCalls(), ...(await shopState())});
});

export const POST = (request) => handle(request, async () => {
  let body;
  try { body = await request.json(); } catch { body = null; }
  const {action, id, station, status, served, item, on, table, t, ids, paid, at} = body || {};
  const bad = () => json(400, {error: 'Ungültige Anfrage.'});
  if (action === 'call-done') {
    if (!isTable(table)) return bad();
    await endCall(String(table), t);
  } else if (action === 'paid') {
    // Nur die IDs, die der Bildschirm gezeigt hat: eine inzwischen neue Bestellung bleibt offen.
    if (!Array.isArray(ids) || !ids.length || ids.length > 100 || typeof paid !== 'boolean'
      || !ids.every((x) => typeof x === 'string' && ID_RE.test(x))) return bad();
    const orders = await Promise.all(ids.map((x) => getOrder(x)));
    if (!orders.every((o) => o?.payment.method === 'cash')) return bad();
    await setCashPaid(ids, paid, at);
  } else if (action === 'soldout') {
    if (!getItem(item)) return bad();
    await db([on ? 'SADD' : 'SREM', 'mf:soldout', item]);
  } else if (action === 'pause') {
    await db(['SET', 'mf:paused', on ? '1' : '0']);
  } else if (action === 'station' || action === 'served') {
    const order = ID_RE.test(id || '') ? await getOrder(id) : null;
    if (!order || !Object.hasOwn(order.stations, station)) return bad();
    if (action === 'station') {
      if (!STATUS.includes(status)) return bad();
      await setStation(id, station, status);
    } else {
      if (served && order.stations[station] !== 'fertig') return json(409, {error: 'Dieser Teil ist noch nicht fertig.'});
      await setServed(id, station, Boolean(served));
    }
  } else return bad();
  return json(200, {ok: true});
});
