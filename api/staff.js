// Vercel Function für die Bildschirme von Küche, Bar und Service. Jede Anfrage braucht den Schlüssel aus dem privaten Link (x-staff-key).
//   GET  /api/staff                      -> heute Offenes, noch nicht bar Bezahltes, in den letzten 15 min Serviertes/Kassiertes, Tische, Service-Rufe, Ausverkauft, pausiert
//   POST /api/staff {action, ...}        -> station {id, station, status} | served {id, station, served}
//                                           | paid {ids, paid: true} | paid {ids, paid: false, at}
//                                           | soldout {item, on} | pause {on} | call-done {table, t}
//                                           | occupy {table} | free {table, t: Besuch} | free-undo {table, t: Besuch}

import {getItem} from '../lib/order/pricing.js';
import {isTable} from '../lib/order/tables.js';
import {ID_RE, json, db, checkStaff, dayOrders, getOrder, setStation, setServed, setCashPaid, shopState, openCalls, endCall, tableStates, occupyTable, freeTable, undoFree, UNDO_KEEP_MS,
  closeSessions, sweep, allRefunds, seenRefund} from '../lib/order/server.js';

const STATUS = ['neu', 'in-arbeit', 'fertig'];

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
  await sweep();
  const all = await dayOrders();
  const calls = await openCalls();
  const tables = await tableStates(all, calls);
  const visits = new Map(tables.map((x) => [x.table, x.visit]));
  // Offenes der vorherigen Gäste bleibt (Essen und Geld dürfen nicht verschwinden); Erledigtes geht mit dem Freigeben.
  const orders = all.map((o) => (o.createdAt <= visits.get(o.table) ? {...o, previous: true} : o)).filter((o) => {
    if (!o.served || o.payment.unpaid) return true;
    const done = Math.max(o.times.served, o.payment.method === 'cash' ? o.payment.paidAt : 0);
    return recent(done) && !(o.previous && done <= visits.get(o.table));
  });
  const refunds = (await allRefunds()).filter((r) => !r.seen);
  return json(200, {orders, calls, tables, refunds, ...(await shopState())});
});

export const POST = (request) => handle(request, async () => {
  let body;
  try { body = await request.json(); } catch { body = null; }
  const {action, id, station, status, served, item, on, table, t, ids, paid, at} = body || {};
  const bad = () => json(400, {error: 'Ungültige Anfrage.'});
  // Fällt Stripe aus, gilt Ausverkauft bzw. Pause trotzdem; bezahlte Bestellungen werden dann beim Annehmen geprüft.
  const closeOpen = (match) => closeSessions(match).catch((err) => console.error(err));
  if (action === 'call-done') {
    if (!isTable(table)) return bad();
    await endCall(String(table), t);
  } else if (action === 'occupy' || action === 'free' || action === 'free-undo') {
    if (!isTable(table)) return bad();
    if (action === 'occupy') await occupyTable(String(table));
    else if (action === 'free') await freeTable(String(table), t);
    else if (!await undoFree(String(table), t)) return json(409, {error: 'Zurücknehmen geht nicht mehr.'});
  } else if (action === 'paid') {
    // Nur die IDs, die der Bildschirm gezeigt hat: eine inzwischen neue Bestellung bleibt offen.
    if (!Array.isArray(ids) || !ids.length || ids.length > 100 || typeof paid !== 'boolean'
      || !ids.every((x) => typeof x === 'string' && ID_RE.test(x))) return bad();
    const orders = await Promise.all(ids.map((x) => getOrder(x)));
    if (!orders.every((o) => o?.payment.method === 'cash')) return bad();
    await setCashPaid(ids, paid, at);
  } else if (action === 'refund-seen') {
    if (typeof body.key !== 'string') return bad();
    await seenRefund(body.key);
  } else if (action === 'soldout') {
    if (!getItem(item)) return bad();
    await db([on ? 'SADD' : 'SREM', 'mf:soldout', item]);
    if (on) await closeOpen((order) => order.lines.some((l) => l.id === item));
  } else if (action === 'pause') {
    await db(['SET', 'mf:paused', on ? '1' : '0']);
    if (on) await closeOpen();
  } else if (action === 'station' || action === 'served') {
    const order = ID_RE.test(id || '') ? await getOrder(id) : null;
    if (!order || !Object.hasOwn(order.stations, station)) return bad();
    if (order.held) return json(409, {error: 'Erst kassieren: diese Bestellung ist noch nicht bezahlt.'});
    if (action === 'station') {
      if (!STATUS.includes(status)) return bad();
      // Ein Bildschirm mit altem Stand darf Serviertes nicht zurück in die Küche holen.
      if (order.stationServed[station]) return json(409, {error: 'Dieser Teil ist schon serviert.'});
      await setStation(id, station, status);
    } else {
      if (served && order.stations[station] !== 'fertig') return json(409, {error: 'Dieser Teil ist noch nicht fertig.'});
      await setServed(id, station, Boolean(served));
    }
  } else return bad();
  return json(200, {ok: true});
});
