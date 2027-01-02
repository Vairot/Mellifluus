// Prüft die Server-Regeln der Tisch-Bestellung (Speicher im Arbeitsspeicher, keine Netzzugriffe).
import {setStation} from '../lib/order/server.js';
import {infoText, NOT_ENTERED} from '../lib/order/food-info.js';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';

for (const k of ['VERCEL', 'KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL', 'STRIPE_SECRET_KEY']) delete process.env[k];
process.env.STAFF_KEY = 'geheim-geheim-geheim';
const guest = await import('../api/order.js');
const staff = await import('../api/staff.js');
const webhook = await import('../api/stripe-webhook.js');
const {paymentMode} = await import('../lib/order/server.js');
const {ITEMS} = await import('../lib/order/menu-data.js');
const {parseTip} = await import('../lib/order/pay.js');
const {closedMessage, CLOSURE} = await import('../lib/order/hours.js');

const drink = ITEMS.find((i) => i.station === 'bar').id;
const food = ITEMS.find((i) => i.station === 'kitchen').id;
const call = async (fn, path, {body, key: staffKey} = {}) => {
  const res = await fn(new Request(`http://x${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: staffKey ? {'x-staff-key': staffKey} : {},
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  }));
  return {status: res.status, ...(await res.json())};
};
const buy = (key, extra = {}) => call(guest.POST, '/api/order', {body: {table: '5', key, name: 'Test', method: 'digital', cart: [{id: drink, qty: 1, price: 1}, {id: food, qty: 2}], ...extra}});
const seen2 = async (id) => (await call(guest.GET, `/api/order?ids=${id}`)).orders[0];
const act = (body) => call(staff.POST, '/api/staff', {body, key: 'geheim-geheim-geheim'});

// Bestellen: Server rechnet, nummeriert, und dieselbe Bestellung entsteht nie doppelt
const a = await buy('aaaaaaaaaaaaaaaa');
assert.equal(a.order.number, 101);
assert.ok(a.order.total > 100, 'Preis vom Handy wird ignoriert');
assert.equal((await buy('aaaaaaaaaaaaaaaa')).order.number, 101);
assert.equal((await buy('bbbbbbbbbbbbbbbb')).order.number, 102);
assert.equal((await call(guest.POST, '/api/order', {body: {table: '99', key: 'c'.repeat(16), cart: [{id: drink, qty: 1}]}})).status, 400);
assert.equal((await call(guest.GET, `/api/order?ids=${a.order.id},quatsch`)).orders.length, 1);
assert.equal((await call(guest.GET, '/api/order')).orders.length, 0, 'ohne ID sieht niemand Bestellungen');

// Bildschirme: nur mit Schlüssel
assert.equal((await call(staff.GET, '/api/staff')).status, 401);
assert.equal((await call(staff.POST, '/api/staff', {body: {action: 'pause', on: true}, key: 'falsch'})).status, 401);
assert.equal((await call(staff.GET, '/api/staff', {key: 'geheim-geheim-geheim'})).orders.length, 2);

// Servieren: nur Fertiges, jeder Teil einzeln; ganz serviert erst, wenn beide Teile da sind
const id = a.order.id;
const see = async () => (await call(guest.GET, `/api/order?ids=${id}`)).orders[0];
assert.equal((await act({action: 'served', id, station: 'bar', served: true})).status, 409);
await act({action: 'station', id, station: 'bar', status: 'fertig'});
await act({action: 'served', id, station: 'bar', served: true});
assert.deepEqual([(await see()).served, (await see()).stationServed.bar], [false, true]);
await act({action: 'station', id, station: 'kitchen', status: 'fertig'});
assert.equal((await see()).served, false, 'fertig ist noch nicht serviert');
await act({action: 'served', id, station: 'kitchen', served: true});
assert.equal((await see()).served, true);
const listed = async () => (await call(staff.GET, '/api/staff', {key: 'geheim-geheim-geheim'})).orders.some((o) => o.id === id);
assert.equal(await listed(), true, 'gerade Serviertes bleibt zum Zurücknehmen');
const realNow = Date.now;
Date.now = () => realNow() + 16 * 60000;
assert.equal(await listed(), false, 'länger Serviertes wird nicht mehr geschickt');
Date.now = realNow;
await act({action: 'served', id, station: 'kitchen', served: false});
assert.equal((await see()).served, false);
assert.equal((await act({action: 'station', id, station: 'keller', status: 'fertig'})).status, 400);

// Ausverkauft und Pause gelten auf dem Server
await act({action: 'soldout', item: drink, on: true});
assert.equal((await buy('dddddddddddddddd')).status, 400);
await act({action: 'soldout', item: drink, on: false});
await act({action: 'pause', on: true});
assert.equal((await buy('eeeeeeeeeeeeeeee')).status, 409);
await act({action: 'pause', on: false});

// Fehlversuche (z. B. eines Gastes im selben WLAN) sperren die Bildschirme nicht aus
for (let i = 0; i < 12; i++) await call(staff.GET, '/api/staff', {key: 'falsch'});
assert.equal((await call(staff.GET, '/api/staff', {key: 'geheim-geheim-geheim'})).status, 200);
process.env.STAFF_KEY = 'kurz';
assert.equal((await call(staff.GET, '/api/staff', {key: 'kurz'})).status, 503);
process.env.STAFF_KEY = 'geheim-geheim-geheim';

// Service-Ruf: je Tisch einer, nur gültige Tische, Personal mit Schlüssel erledigt, verfällt von selbst
const ring = (table) => call(guest.POST, '/api/order', {body: {table, call: true}});
const calls = async () => (await call(staff.GET, '/api/staff', {key: 'geheim-geheim-geheim'})).calls;
const called = async (table) => (await call(guest.GET, `/api/order?table=${table}`)).called;
assert.equal((await ring('99')).status, 400);
assert.equal((await ring('<img>')).status, 400);
assert.equal((await ring('5')).called, '5');
const [first] = await calls();
await ring(5);
assert.deepEqual(await calls(), [first], 'erneutes Tippen ändert nichts');
assert.deepEqual([await called('5'), await called('6')], ['5', null]);
await ring('6');
assert.equal((await call(staff.POST, '/api/staff', {body: {action: 'call-done', ...first}, key: 'falsch'})).status, 401);
assert.equal((await act({action: 'call-done', table: '99', t: 1})).status, 400);
await act({action: 'call-done', table: '5', t: first.t - 1});
assert.equal(await called('5'), '5', 'veralteter Bildschirm löscht keinen neueren Ruf');
await act({action: 'call-done', ...first});
assert.deepEqual((await calls()).map((c) => c.table), ['6']);
const before4h = Date.now;
Date.now = () => before4h() + 4 * 3600000 + 1;
assert.deepEqual(await calls(), [], 'verfallen');
await ring('6');
assert.equal((await calls()).length, 1, 'nach Verfall geht ein neuer Ruf');
Date.now = before4h;
await act({action: 'pause', on: true});
assert.equal((await ring('7')).status, 200, 'Rufen geht auch bei Pause');
await act({action: 'pause', on: false});
for (let i = 0; i < 300; i++) await ring('8');
assert.equal((await ring('8')).status, 429);
await (await import('../lib/order/server.js')).db(['DEL', 'mf:limit:call:local']);

// Getrennt zahlen: vier Personen an Tisch 9, bar und digital gemischt
const gast = (n, name, method, extra) => buy(`split000000000000${n}`, {table: '9', name, method, ...extra});
for (const bad of [undefined, '', '   ', '\u200b', '...', 'x'.repeat(21), 5]) assert.equal((await gast(0, bad, 'cash')).status, 400, `Name ${bad}`);
for (const bad of [undefined, 'bar', 'stripe']) assert.equal((await gast(0, 'Anna', bad)).status, 400, `Zahlart ${bad}`);
for (const bad of [-1, 1.5, 5001, '100', null]) assert.equal((await gast(0, 'Anna', 'digital', {tip: bad})).status, 400, `Trinkgeld ${bad}`);
assert.deepEqual([parseTip('1,5'), parseTip('2 €'), parseTip('50'), parseTip('50,01'), parseTip('-1'), parseTip('a')], [150, 200, 5000, null, null, null]);
const anna = (await gast(1, '  Anna \n  Lena ', 'cash')).order;
const ben = (await gast(2, 'Ben', 'digital', {tip: 100})).order;
const cem = (await gast(3, 'Cem', 'cash', {tip: 200})).order;
const dora = (await gast(4, '<b>Dora</b>', 'cash')).order;
assert.deepEqual([anna.name, anna.tip, anna.payment.method, anna.payment.unpaid, anna.stations.bar], ['Anna Lena', 0, 'cash', true, 'neu']);
assert.deepEqual([ben.payment.method, Boolean(ben.payment.unpaid), ben.tip, ben.total], ['test', false, 100, anna.total]);
assert.equal(cem.tip, 0, 'bar nie mit Trinkgeld');
assert.deepEqual([ben.total, ben.vat, ben.lines.length], [anna.total, anna.vat, anna.lines.length], 'Trinkgeld steht getrennt');
assert.equal((await gast(1, 'Anna Lena', 'cash')).order.number, anna.number, 'Wiederholung bestellt nicht doppelt');
const view = async () => (await call(staff.GET, '/api/staff', {key: 'geheim-geheim-geheim'})).orders;
const due = async () => (await view()).filter((o) => o.table === '9' && o.payment.unpaid).map((o) => o.name);
const cash = (ids, paid = true, at) => act({action: 'paid', ids, paid, at});
assert.deepEqual(await due(), ['Anna Lena', 'Cem', '<b>Dora</b>']);
assert.equal((await call(staff.POST, '/api/staff', {body: {action: 'paid', ids: [cem.id], paid: true}, key: 'falsch'})).status, 401);
for (const ids of [[], 'x', [ben.id], [cem.id, ben.id], [cem.id, 'quatsch'], [`${cem.id.slice(0, 11)}unbekannt0000000`]]) assert.equal((await cash(ids)).status, 400, String(ids));
assert.equal((await act({action: 'paid', ids: [cem.id]})).status, 400);
assert.equal((await due()).length, 3, 'abgelehnt ändert nichts');

// Kassiert werden nur die gezeigten Bestellungen; eine neue derselben Person bleibt offen
const later = (await gast(5, 'Anna Lena', 'cash')).order;
await cash([anna.id]);
const paidAt = (await seen2(anna.id)).payment.paidAt;
assert.ok(paidAt);
await cash([anna.id]);
assert.equal((await seen2(anna.id)).payment.paidAt, paidAt, 'zweimal tippen ändert nichts');
assert.deepEqual(await due(), ['Cem', '<b>Dora</b>', 'Anna Lena']);
assert.equal((await seen2(later.id)).payment.unpaid, true);
await cash([anna.id], false, paidAt - 1);
assert.equal((await seen2(anna.id)).payment.unpaid, false, 'veraltetes Zurücknehmen wirkt nicht');
await cash([anna.id], false, paidAt);
assert.equal((await seen2(anna.id)).payment.unpaid, true);

// Serviert, aber unbezahlt: bleibt stehen; serviert und bezahlt: nach 15 min weg
for (const o of [ben, cem, dora]) for (const station of ['bar', 'kitchen']) {
  await act({action: 'station', id: o.id, station, status: 'fertig'});
  await act({action: 'served', id: o.id, station, served: true});
}
await cash([dora.id]);
const t0 = Date.now;
Date.now = () => t0() + 16 * 60000;
const names = (await view()).filter((o) => o.table === '9').map((o) => o.name);
assert.ok(names.includes('Cem') && !names.includes('Ben') && !names.includes('<b>Dora</b>'), String(names));
await cash([cem.id]);
assert.ok((await view()).some((o) => o.id === cem.id), 'spät kassiert: noch zurücknehmbar');
Date.now = () => t0() + 32 * 60000;
assert.ok(!(await view()).some((o) => o.id === cem.id));
Date.now = t0;

// Tische: erste Bestellung besetzt, „Tisch frei“ beendet den Besuch, Offenes bleibt als „vorherige Gäste“
const staffView = () => call(staff.GET, '/api/staff', {key: 'geheim-geheim-geheim'});
const tableNo = async (n) => (await staffView()).tables.find((x) => x.table === n);
const visit = async (n) => (await call(guest.GET, `/api/order?table=${n}`)).visit.id;
const free = async (n) => act({action: 'free', table: n, t: await visit(n)});
assert.equal((await staffView()).tables.length, 12);
assert.deepEqual([(await tableNo('2')).occupied, await visit('2')], [false, 0]);
const unpaid = (await buy('table00000000001', {table: '2', name: 'Alt', method: 'cash', visit: 0})).order;
const paid = (await buy('table00000000002', {table: '2', name: 'Weg', visit: 0})).order;
for (const station of ['bar', 'kitchen']) {
  await act({action: 'station', id: paid.id, station, status: 'fertig'});
  await act({action: 'served', id: paid.id, station, served: true});
}
assert.equal((await tableNo('2')).occupied, true);
assert.equal((await call(staff.POST, '/api/staff', {body: {action: 'free', table: '2', t: 0}, key: 'falsch'})).status, 401);
assert.equal((await act({action: 'free', table: '99', t: 0})).status, 400);
await call(guest.POST, '/api/order', {body: {table: '2', call: true, visit: 0}});
const callsBefore = (await staffView()).calls;
await free('2');
const ended = await visit('2');
assert.ok(ended > 0);
await act({action: 'free', table: '2', t: 0});
assert.equal(await visit('2'), ended, 'veralteter Bildschirm ändert nichts');
let v = await staffView();
assert.deepEqual([(await tableNo('2')).occupied, (await tableNo('2')).undo, v.calls.some((c) => c.table === '2')], [false, true, false]);
assert.equal(v.orders.find((o) => o.id === unpaid.id).previous, true);
assert.ok(!v.orders.some((o) => o.id === paid.id), 'erledigt: nicht mehr zu sehen');
for (const body of [{table: '2', key: 'table00000000003', name: 'Alt', method: 'cash', cart: [{id: drink, qty: 1}], visit: 0}, {table: '2', call: true, visit: 0}]) {
  const stale = await call(guest.POST, '/api/order', {body});
  assert.equal(stale.status, 409);
  assert.match(stale.error, /abgeschlossen/);
}
assert.equal((await buy('table00000000001', {table: '2', visit: 0})).order.number, unpaid.number, 'Wiederholung nach dem Freigeben findet die Bestellung');

// Zurücknehmen: nur mit Schlüssel, stellt Ruf und Besuch her, Wiederholen ändert nichts
await act({action: 'free-undo', table: '2', t: ended});
await act({action: 'free-undo', table: '2', t: ended});
v = await staffView();
assert.deepEqual([await visit('2'), v.calls.length, (await tableNo('2')).occupied], [0, callsBefore.length, true]);
assert.ok(v.orders.some((o) => o.id === paid.id) && !v.orders.find((o) => o.id === unpaid.id).previous);

// Neue Gäste: kein Zurücknehmen mehr
await free('2');
const second = await visit('2');
assert.equal((await buy('table00000000004', {table: '2', name: 'Alt', method: 'cash', visit: second})).status, 200);
assert.equal((await act({action: 'free-undo', table: '2', t: second})).status, 409);
assert.deepEqual((await staffView()).orders.filter((o) => o.table === '2').map((o) => Boolean(o.previous)), [true, false]);

// Von Hand besetzen; später als 15 min lässt sich nichts zurücknehmen
await act({action: 'occupy', table: '3'});
assert.equal((await tableNo('3')).occupied, true);
await free('3');
assert.equal((await tableNo('3')).occupied, false);
const third = await visit('3');
const beforeUndo = Date.now;
Date.now = () => beforeUndo() + 16 * 60000;
assert.equal((await tableNo('3')).undo, false);
assert.equal((await act({action: 'free-undo', table: '3', t: third})).status, 409);
Date.now = beforeUndo;

// Auf Vercel ohne Datenbank: geschlossen. Live-Schlüssel werden nie benutzt.
process.env.VERCEL = '1';
assert.equal(paymentMode(), null);
assert.equal((await buy('ffffffffffffffff')).status, 503);
assert.equal((await buy('ffffffffffffffff', {method: 'cash'})).status, 503, 'auch bar gesperrt');
Object.assign(process.env, {KV_REST_API_URL: 'x', KV_REST_API_TOKEN: 'x', ORDER_TEST_PAYMENT: '1', VERCEL_ENV: 'preview'});
assert.equal(paymentMode(), 'test');
process.env.VERCEL_ENV = 'production';
assert.equal(paymentMode(), null, 'Testzahlung nie auf der echten Seite');
assert.equal((await buy('ffffffffffffffff', {method: 'cash'})).status, 503, 'bar auch auf der echten Seite gesperrt');
for (const k of ['VERCEL', 'VERCEL_ENV', 'KV_REST_API_URL', 'KV_REST_API_TOKEN', 'ORDER_TEST_PAYMENT']) delete process.env[k];
process.env.STRIPE_SECRET_KEY = 'sk_live_x';
assert.equal(paymentMode(), 'test');
delete process.env.STRIPE_SECRET_KEY;

// Webhook: nur mit gültiger Signatur
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test';
const payload = JSON.stringify({type: 'other'});
const t = Math.floor(Date.now() / 1000);
const sig = createHmac('sha256', 'whsec_test').update(`${t}.${payload}`).digest('hex');
assert.ok(webhook.validSignature(payload, `t=${t},v1=${sig}`, 'whsec_test'));
assert.ok(!webhook.validSignature(`${payload} `, `t=${t},v1=${sig}`, 'whsec_test'));
assert.ok(!webhook.validSignature(payload, `t=${t},v1=${sig}`, 'whsec_test', Date.now() + 600000));
assert.equal((await call(webhook.POST, '/api/stripe-webhook', {body: payload})).status, 400);

// Stripe (nachgestellt, Antworten wie dokumentiert): erst die bestätigte Zahlung macht daraus eine Bestellung
process.env.STRIPE_SECRET_KEY = 'sk_test_x';
process.env.VERCEL_ENV = 'production';
assert.equal(paymentMode(), null, 'Testschlüssel nie auf der echten Seite');
delete process.env.VERCEL_ENV;
const realFetch = globalThis.fetch;
const sessions = new Map(); // Idempotency-Key -> Session
let lastForm;
const refunds = new Map(); // Idempotency-Key -> Zahlung
let refundFails = 0;
let refundStatus = 'succeeded';
globalThis.fetch = async (url, opts) => {
  if (url.endsWith('/expire')) {
    const session = [...sessions.values()].find((x) => url.endsWith(`/${x.id}/expire`));
    if (session.status !== 'open') return Response.json({error: {message: 'not open'}}, {status: 400});
    session.status = 'expired';
    return Response.json(session);
  }
  if (url.endsWith('/refunds')) {
    if (refundFails) { refundFails--; return Response.json({error: {message: 'stripe down'}}, {status: 500}); }
    refunds.set(opts.headers['Idempotency-Key'], opts.body.get('payment_intent'));
    return Response.json({id: 're_1', status: refundStatus});
  }
  if (url.includes('/refunds/')) return Response.json({id: 're_1', status: refundStatus});
  if (!opts.body) return Response.json([...sessions.values()].find((x) => url.endsWith(`/${x.id}`)));
  const form = String(opts.body);
  const key = opts.headers['Idempotency-Key'];
  const old = sessions.get(key);
  if (old && old.form !== form) return Response.json({error: {type: 'idempotency_error', message: 'Keys for idempotent requests can only be used with the same parameters'}}, {status: 400});
  lastForm = opts.body;
  if (old) return Response.json(old);
  if (Number(opts.body.get('expires_at')) - Date.now() / 1000 < 30 * 60) return Response.json({error: {message: 'expires_at too soon'}}, {status: 400});
  const amount_total = [...Array(10).keys()].reduce((sum, i) => sum + Number(opts.body.get(`line_items[${i}][quantity]`) || 0) * Number(opts.body.get(`line_items[${i}][price_data][unit_amount]`) || 0), 0);
  const n = sessions.size + 1;
  const session = {form, id: `cs_test_${n}`, url: `https://stripe.example/pay/${n}`, status: 'open', payment_status: 'unpaid', amount_total, payment_intent: null, metadata: {order_id: opts.body.get('metadata[order_id]')}};
  sessions.set(key, session);
  return Response.json(session);
};
const sessionOf = (orderId) => [...sessions.values()].find((x) => x.metadata.order_id === orderId);
const pay = (orderId, payment_status = 'paid') => Object.assign(sessionOf(orderId), {status: 'complete', payment_status, payment_intent: `pi_${orderId}`});
const hook = (orderId, type = 'checkout.session.completed') => {
  const body = JSON.stringify({type, livemode: false, data: {object: sessionOf(orderId)}});
  const at = Math.floor(Date.now() / 1000);
  return webhook.POST(new Request('http://x/api/stripe-webhook', {method: 'POST', body,
    headers: {'stripe-signature': `t=${at},v1=${createHmac('sha256', 'whsec_test').update(`${at}.${body}`).digest('hex')}`}}));
};
const seen = async (orderId) => (await call(guest.GET, `/api/order?ids=${orderId}`)).orders[0];
const count = async () => (await call(staff.GET, '/api/staff', {key: 'geheim-geheim-geheim'})).orders.length;

// Anlegen; Wiederholung ist dieselbe Stripe-Anfrage
const emil = {name: 'Emil', tip: 150};
const s = await buy('9999999999999999', emil);
assert.equal(s.url, 'https://stripe.example/pay/1');
assert.equal((await buy('9999999999999999', emil)).url, s.url);
assert.equal(lastForm.get('line_items[2][price_data][product_data][name]'), 'Trinkgeld');
assert.equal(lastForm.get('line_items[2][price_data][unit_amount]'), '150');
assert.equal([...sessions.keys()][0].split(':')[2], '150', 'Trinkgeld im Idempotency-Key');
assert.equal(lastForm.get('excluded_payment_method_types[0]'), 'sepa_debit');
assert.equal(await seen(s.id), undefined, 'unbezahlt: keine Bestellung');

assert.equal((await buy('4444444444444444', {method: 'cash'})).order.payment.unpaid, true, 'bar geht auch mit Stripe ohne Bezahlseite');
// Betrag ohne Trinkgeld bezahlt: weder Webhook noch Nachfrage nehmen an
const short = await buy('3333333333333333', {tip: 100});
pay(short.id);
sessionOf(short.id).amount_total -= 100;
console.error = ((orig) => (...args) => (String(args[0]).startsWith('Betrag') ? null : orig(...args)))(console.error);
assert.equal((await hook(short.id)).status, 500);
assert.equal(await seen(short.id), undefined);

// Bezahlt per Webhook, doppelt zugestellt
const before = await count();
pay(s.id);
assert.equal((await hook(s.id)).status, 200);
assert.equal((await hook(s.id)).status, 200);
assert.equal(await count(), before + 1);
assert.equal((await seen(s.id)).payment.method, 'stripe');
assert.deepEqual([(await seen(s.id)).name, (await seen(s.id)).tip], ['Emil', 150], 'Name und Trinkgeld kommen über den Webhook mit');
assert.equal((await buy('9999999999999999')).order.number, (await seen(s.id)).number);

// Bezahlt, Webhook fehlt: Rückkehr des Gastes fragt bei Stripe nach; der späte Webhook ändert nichts
const g = await buy('8888888888888888');
pay(g.id);
const viaGet = await seen(g.id);
assert.equal(viaGet.payment.ref, `pi_${g.id}`);
assert.equal((await hook(g.id)).status, 200);
assert.equal((await seen(g.id)).number, viaGet.number);
assert.equal(await count(), before + 2);

// Verzögerte Zahlung: erst async_payment_succeeded zählt
const d = await buy('7777777777777777');
pay(d.id, 'unpaid');
assert.equal((await hook(d.id)).status, 200);
assert.equal(await seen(d.id), undefined);
pay(d.id);
assert.equal((await hook(d.id, 'checkout.session.async_payment_succeeded')).status, 200);
assert.ok(await seen(d.id));

// Abgelaufene Session: keine Bestellung
const x = await buy('6666666666666666');
sessionOf(x.id).status = 'expired';
assert.equal((await hook(x.id, 'checkout.session.expired')).status, 200);
assert.equal(await seen(x.id), undefined);

// Kurz vor einer halben Stunde bleibt genug Abstand zu Stripes Mindestlaufzeit
const clock = Date.now;
const edge = (Math.floor(clock() / 1800000) + 1) * 1800000 - 500;
Date.now = () => edge;
assert.ok((await buy('5555555555555555')).url);
assert.ok(Number(lastForm.get('expires_at')) - edge / 1000 >= 31 * 60);
Date.now = clock;

// ---------------------------------------------------------------- Bezahlt, aber nicht mehr machbar
const errors = console.error;
console.error = () => {}; // erwartete Fehlermeldungen
const other = ITEMS.filter((i) => i.station === 'bar')[1].id;
const order = (key, extra) => buy(key, {table: '7', name: 'Ria', cart: [{id: other, qty: 1}], ...extra});
const viewOf = (oid) => call(guest.GET, `/api/order?ids=${oid}`);
const staffNow = () => call(staff.GET, '/api/staff', {key: 'geheim-geheim-geheim'});
const soldOut = (on) => act({action: 'soldout', item: other, on});
const pagesOf = (oid) => [...sessions.values()].filter((x) => x.metadata.order_id === oid);
const hookAt = (session, oid) => {
  const body = JSON.stringify({type: 'checkout.session.completed', livemode: false, data: {object: session}});
  const at = Math.floor(Date.now() / 1000);
  return webhook.POST(new Request('http://x/api/stripe-webhook', {method: 'POST', body,
    headers: {'stripe-signature': `t=${at},v1=${createHmac('sha256', 'whsec_test').update(`${at}.${body}`).digest('hex')}`}}));
};

// Ausverkauft, solange noch nicht bezahlt: die Bezahlseite wird geschlossen, derselbe Warenkorb bekommt danach eine neue
const r1 = await order('aa11aa11aa11aa11');
await soldOut(true);
assert.equal(sessionOf(r1.id).status, 'expired');
await soldOut(false);
const r1b = await order('aa11aa11aa11aa11');
assert.notEqual(r1b.url, r1.url);
assert.equal(pagesOf(r1.id).at(-1).status, 'open');

// Bezahlt, dann erst ausverkauft: keine Bestellung, Geld zurück, genau einmal
const r2 = await order('bb22bb22bb22bb22');
pay(r2.id);
await soldOut(true);
const ordersBefore = await count();
assert.equal((await hook(r2.id)).status, 200);
assert.equal((await hook(r2.id)).status, 200);
assert.equal(await count(), ordersBefore);
assert.deepEqual([...refunds.values()], [`pi_${r2.id}`]);
let got = await viewOf(r2.id);
assert.deepEqual([got.orders.length, got.refunds[0].done, got.refunds[0].amount], [0, true, sessionOf(r2.id).amount_total]);
assert.match(got.refunds[0].reason, /Ausverkauft/);
const shown = (await staffNow()).refunds.filter((r) => r.id === r2.id);
assert.equal(shown.length, 1);
await act({action: 'refund-seen', key: shown[0].key});
assert.equal((await staffNow()).refunds.filter((r) => r.id === r2.id).length, 0);
await soldOut(false);
assert.equal((await hook(r2.id)).status, 200);
assert.equal(await count(), ordersBefore, 'wieder lieferbar ändert die Entscheidung nicht');
const again = await order('bb22bb22bb22bb22');
assert.deepEqual([again.status, again.refunded], [409, true]);

// Ohne Webhook: die Nachfrage des Handys entscheidet genauso
const r3 = await order('cc33cc33cc33cc33');
pay(r3.id);
await soldOut(true);
got = await viewOf(r3.id);
assert.deepEqual([got.orders.length, got.refunds.length, refunds.size], [0, 1, 2]);
await soldOut(false);

// Erstattung schlägt fehl: am Service als offen sichtbar, der nächste Versuch holt sie nach
const r4 = await order('dd44dd44dd44dd44');
pay(r4.id);
await soldOut(true);
refundFails = 1;
assert.equal((await hook(r4.id)).status, 500, 'Stripe versucht es erneut');
assert.equal((await staffNow()).refunds.find((r) => r.id === r4.id).done, false);
assert.equal((await hook(r4.id)).status, 200);
assert.equal((await staffNow()).refunds.find((r) => r.id === r4.id).done, true);
assert.equal(refunds.size, 3);
await soldOut(false);

// Pause schließt offene Bezahlseiten; schon Bezahltes wird noch gemacht
const p1 = await order('ee55ee55ee55ee55');
const p2 = await order('ff66ff66ff66ff66');
pay(p2.id);
await act({action: 'pause', on: true});
assert.deepEqual([sessionOf(p1.id).status, sessionOf(p2.id).status], ['expired', 'complete']);
assert.equal((await hook(p2.id)).status, 200);
assert.ok((await viewOf(p2.id)).orders.length, 'vor der Pause bezahlt');
await act({action: 'pause', on: false});

// Abbrechen: die Seite ist danach nicht mehr bezahlbar; war sie schon bezahlt, kommt die Bestellung zurück
const cancel = (oid) => call(guest.POST, '/api/order', {body: {cancel: oid}});
const c1 = await order('ab12ab12ab12ab12');
assert.equal((await cancel(c1.id)).cancelled, true);
assert.equal(sessionOf(c1.id).status, 'expired');
const c2 = await order('cd34cd34cd34cd34');
pay(c2.id);
assert.equal((await cancel(c2.id)).order.payment.method, 'stripe');
assert.equal((await cancel(c2.id)).order.payment.method, 'stripe', 'wiederholt harmlos');
assert.equal((await cancel('quatsch')).status, 400);
assert.equal((await cancel(`${c1.id.slice(0, 11)}0000000000000000`)).cancelled, true, 'unbekannt ist harmlos');

// Zweimal bezahlt (zwei Seiten für dieselbe Bestellung): die zweite Zahlung geht zurück
const d1 = await order('12ab12ab12ab12ab');
const oldPage = sessionOf(d1.id);
const t1 = Date.now;
Date.now = () => t1() + 31 * 60000; // neue halbe Stunde, also neue Stripe-Anfrage
await order('12ab12ab12ab12ab');
Date.now = t1;
const newPage = pagesOf(d1.id).at(-1);
assert.notEqual(newPage.id, oldPage.id);
assert.equal(oldPage.status, 'expired', 'nie zwei bezahlbare Seiten');
Object.assign(newPage, {status: 'complete', payment_status: 'paid', payment_intent: 'pi_new'});
assert.equal((await hookAt(newPage)).status, 200);
const refundsBefore = refunds.size;
Object.assign(oldPage, {status: 'complete', payment_status: 'paid', payment_intent: 'pi_old'}); // Zahlung lief gleichzeitig durch
assert.equal((await hookAt(oldPage)).status, 200);
assert.equal((await hookAt(newPage)).status, 200);
assert.equal(refunds.size, refundsBefore + 1);
assert.equal(refunds.get('refund:pi_old:0'), 'pi_old');
assert.equal((await viewOf(d1.id)).orders[0].payment.ref, 'pi_new');

// Bezahlt, Webhook fehlt und das Handy ist weg: der Service-Bildschirm holt die Bestellung nach
const w1 = await order('34cd34cd34cd34cd');
pay(w1.id);
const t2 = Date.now;
Date.now = () => t2() + 61000;
assert.ok((await staffNow()).orders.some((o) => o.id === w1.id));
Date.now = t2;

// Tisch während des Bezahlens freigegeben: die Bestellung gehört zu den Gästen, die jetzt dort sitzen
const f1 = await order('56ef56ef56ef56ef');
await free('7');
pay(f1.id);
assert.equal((await hook(f1.id)).status, 200);
const late = (await staffNow()).orders.find((o) => o.id === f1.id);
assert.ok(late && !late.previous);
assert.equal((await tableNo('7')).occupied, true);

// Zahlung kommt erst am nächsten Tag an: nicht in die Küche, Geld zurück
const n1 = await order('78ab78ab78ab78ab');
pay(n1.id);
const t3 = Date.now;
Date.now = () => t3() + 24 * 3600000;
const body = JSON.stringify({type: 'checkout.session.completed', livemode: false, data: {object: sessionOf(n1.id)}});
const at = Math.floor(Date.now() / 1000);
const lateHook = await webhook.POST(new Request('http://x/api/stripe-webhook', {method: 'POST', body,
  headers: {'stripe-signature': `t=${at},v1=${createHmac('sha256', 'whsec_test').update(`${at}.${body}`).digest('hex')}`}}));
assert.equal(lateHook.status, 200);
Date.now = t3;
got = await viewOf(n1.id);
assert.equal(got.orders.length, 0);
assert.match(got.refunds[0].reason, /geschlossen/);

// Schalter „erst kassieren“: Küche und Bar sehen Barzahlungen erst danach
process.env.ORDER_CASH_FIRST = '1';
const h = (await order('90cd90cd90cd90cd', {method: 'cash'})).order;
assert.deepEqual([h.held, h.payment.unpaid, (await viewOf(h.id)).cashFirst], [true, true, true]);
assert.equal((await act({action: 'station', id: h.id, station: 'bar', status: 'in-arbeit'})).status, 409);
await act({action: 'paid', ids: [h.id], paid: true});
assert.equal((await viewOf(h.id)).orders[0].held, undefined);
assert.equal((await act({action: 'station', id: h.id, station: 'bar', status: 'in-arbeit'})).status, 200);
delete process.env.ORDER_CASH_FIRST;
assert.equal((await order('91cd91cd91cd91cd', {method: 'cash'})).order.held, undefined, 'Standard: sofort in Küche und Bar');
// Webhook fehlt und die Erstattung scheitert: der Service-Bildschirm versucht es wieder, auch am nächsten Tag
const s1 = await order('a1a1a1a1a1a1a1a1');
pay(s1.id);
await soldOut(true);
refundFails = 2; // beim ersten Versuch und beim sofortigen zweiten
const t4 = Date.now;
Date.now = () => t4() + 24 * 3600000;
const open1 = (await staffNow()).refunds.find((r) => r.id === s1.id);
assert.equal(open1.done, false, 'auch von gestern sichtbar');
Date.now = () => t4() + 24 * 3600000 + 61000;
assert.equal((await staffNow()).refunds.find((r) => r.id === s1.id).done, true);
assert.ok(refunds.has(`refund:pi_${s1.id}:2`), 'neuer Schlüssel nach einer Fehlerantwort');
Date.now = t4;
await soldOut(false);

// Bezahlseite lässt sich nicht schließen (Zahlung läuft noch): weder „abgebrochen“ noch eine zweite Seite
const q1 = await order('b2b2b2b2b2b2b2b2');
pay(q1.id, 'unpaid');
assert.equal((await cancel(q1.id)).status, 502);
Date.now = () => t4() + 31 * 60000;
assert.equal((await order('b2b2b2b2b2b2b2b2')).status, 502);
Date.now = t4;
// Abbrechen einer inzwischen erstatteten Zahlung nennt die Erstattung
const q2 = await order('c3c3c3c3c3c3c3c3');
pay(q2.id);
await soldOut(true);
assert.match((await cancel(q2.id)).refund.reason, /Ausverkauft/);
await soldOut(false);

process.env.ORDER_CASH_FIRST = '1';
const k1 = (await order('d4d4d4d4d4d4d4d4', {method: 'cash'})).order;
Date.now = () => t4() + 12 * 60000;
await act({action: 'paid', ids: [k1.id], paid: true});
const released = (await viewOf(k1.id)).orders[0];
assert.ok(released.paidAt >= k1.paidAt + 12 * 60000 - 1000, 'Wartezeit ab dem Kassieren');
Date.now = t4;
await act({action: 'station', id: k1.id, station: 'bar', status: 'in-arbeit'});
await act({action: 'paid', ids: [k1.id], paid: false, at: released.payment.paidAt});
assert.equal((await viewOf(k1.id)).orders[0].held, undefined, 'Angefangenes bleibt sichtbar');
delete process.env.ORDER_CASH_FIRST;
// „Erledigt“ bei offener Erstattung: danach wird nicht mehr zurückgezahlt
const e1 = await order('e5e5e5e5e5e5e5e5');
pay(e1.id);
await soldOut(true);
refundFails = 1;
assert.equal((await hook(e1.id)).status, 500);
await act({action: 'refund-seen', key: (await staffNow()).refunds.find((r) => r.id === e1.id).key});
const paidBack = refunds.size;
Date.now = () => t4() + 61000;
await staffNow();
await viewOf(e1.id);
assert.equal((await hook(e1.id)).status, 200);
Date.now = t4;
assert.equal(refunds.size, paidBack, 'von Hand erstattet: nicht noch einmal');
await soldOut(false);

// Alter Küchenbildschirm: Serviertes bleibt serviert
const v1 = (await order('f6f6f6f6f6f6f6f6', {method: 'cash'})).order;
await act({action: 'station', id: v1.id, station: 'bar', status: 'fertig'});
await act({action: 'served', id: v1.id, station: 'bar', served: true});
assert.equal((await act({action: 'station', id: v1.id, station: 'bar', status: 'in-arbeit'})).status, 409);

// Allergene: nichts eingetragen ist nicht dasselbe wie „keine“
assert.deepEqual([infoText(undefined), infoText([]), infoText(['keine']), infoText(['Milch', 'Gluten'])],
  [NOT_ENTERED, NOT_ENTERED, 'keine', 'Milch, Gluten']);
// Offene Erstattungen überleben die 30 Tage, erledigte nicht
const g1 = await order('a7a7a7a7a7a7a7a7');
pay(g1.id);
await soldOut(true);
refundFails = 1;
assert.equal((await hook(g1.id)).status, 500);
await soldOut(false);
refundFails = 99;
Date.now = () => t4() + 31 * 24 * 3600000;
const kept = (await staffNow()).refunds;
assert.deepEqual(kept.map((r) => r.done), kept.map(() => false));
assert.ok(kept.some((r) => r.id === g1.id), 'offen bleibt sichtbar');
refundFails = 0;
Date.now = t4;
// Rückzahlung „pending“ ist noch nicht erledigt; scheitert sie später, wird neu versucht
const h1 = await order('b8b8b8b8b8b8b8b8');
pay(h1.id);
await soldOut(true);
refundStatus = 'pending';
assert.equal((await hook(h1.id)).status, 200);
const row = async () => (await staffNow()).refunds.find((r) => r.id === h1.id);
assert.deepEqual([(await row()).done, (await row()).pending], [false, true]);
refundStatus = 'failed';
await (await import('../lib/order/server.js')).db(['DEL', 'mf:swept']); // nächster Abgleich sofort
assert.deepEqual([(await row()).done, (await row()).pending], [false, false]);
refundStatus = 'succeeded';
await (await import('../lib/order/server.js')).db(['DEL', 'mf:swept']); // nächster Abgleich sofort
assert.equal((await row()).done, true);
assert.ok(refunds.has(`refund:pi_${h1.id}:1`));
Date.now = t4;
await soldOut(false);

// Serviertes bleibt fertig, auch wenn „Rückgängig“ gleichzeitig ankommt
const u1 = (await order('c9c9c9c9c9c9c9c9', {method: 'cash'})).order;
await act({action: 'station', id: u1.id, station: 'bar', status: 'fertig'});
await act({action: 'served', id: u1.id, station: 'bar', served: true});
await setStation(u1.id, 'bar', 'in-arbeit');
assert.equal((await viewOf(u1.id)).orders[0].stations.bar, 'fertig');

// Die echte Seite nimmt keine Test-Zahlung über den Webhook an
process.env.VERCEL_ENV = 'production';
assert.equal((await hook(h1.id)).status, 503);
delete process.env.VERCEL_ENV;
console.error = errors;
delete process.env.STRIPE_SECRET_KEY;

// Upstash (nachgestellt): /pipeline mit Texten hinein, [{result}|{error}] heraus
const {db, dayOrders} = await import('../lib/order/server.js');
Object.assign(process.env, {UPSTASH_REDIS_REST_URL: 'https://redis.example', UPSTASH_REDIS_REST_TOKEN: 'tok'});
let reply;
let sent;
globalThis.fetch = async (url, opts) => { sent = {url, ...opts}; return reply(); };
reply = () => Response.json([{result: 'OK'}, {result: 1}, {result: null}, {result: ['a', '1']}]);
assert.deepEqual(await db(['SET', 'k', 0, 'EX', 60, 'NX'], ['INCR', 'k'], ['HGET', 'h', 'x'], ['HGETALL', 'h']), ['OK', 1, null, ['a', '1']]);
assert.equal(sent.url, 'https://redis.example/pipeline');
assert.equal(sent.headers.Authorization, 'Bearer tok');
assert.deepEqual(JSON.parse(sent.body)[0], ['SET', 'k', '0', 'EX', '60', 'NX']);
const stored = {id: '2027-01-04_x', number: 101, stations: {bar: 'neu'}};
reply = () => Response.json([{result: [stored.id, JSON.stringify(stored)]}, {result: [`${stored.id}:served:bar`, '123']}]);
assert.equal((await dayOrders('2027-01-04'))[0].times.served, 123);
reply = () => Response.json([{error: 'WRONGTYPE'}]);
await assert.rejects(db(['GET', 'k']), /WRONGTYPE/);
reply = () => Response.json({error: 'Unauthorized'}, {status: 401});
await assert.rejects(db(['GET', 'k']), /401/);
delete process.env.UPSTASH_REDIS_REST_URL;
delete process.env.UPSTASH_REDIS_REST_TOKEN;
globalThis.fetch = realFetch;

// Öffnungszeiten (deutsche Zeit), nur auf der echten Seite
const open = (iso, closure) => closedMessage(Date.parse(iso), closure) === null;
for (const [iso, expected] of [
  ['2027-01-04T08:59+01:00', false], ['2027-01-04T09:00+01:00', true], // Montag
  ['2027-01-04T17:59+01:00', true], ['2027-01-04T18:00+01:00', false],
  ['2027-01-05T12:00+01:00', false], // Dienstag
  ['2027-01-08T18:59+01:00', true], ['2027-01-08T19:00+01:00', false], // Freitag
  ['2027-07-05T15:59Z', true], ['2027-07-05T16:00Z', false], // Sommerzeit: 18 Uhr in Minden
  ['2027-03-29T15:59+02:00', true], ['2027-03-29T16:00+02:00', false], // Ostermontag
  ['2027-05-27T16:00+02:00', false], // Fronleichnam
]) assert.equal(open(iso), expected, iso);
const holiday = {from: '2027-07-12', to: '2027-07-25'};
assert.equal(open('2027-07-12T12:00+02:00', holiday), false);
assert.equal(open('2027-07-25T12:00+02:00', holiday), false);
assert.equal(open('2027-07-26T12:00+02:00', holiday), true);
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const [, from, to] = html.match(/id="closureNotice" data-from="([^"]*)" data-to="([^"]*)"/);
assert.deepEqual(CLOSURE, {from, to}, 'Betriebsurlaub in lib/order/hours.js wie in index.html');

Date.now = () => Date.parse('2027-01-04T03:00+01:00');
assert.equal((await buy('1111111111111111')).status, 200, 'lokal/Vorschau auch nachts');
process.env.VERCEL_ENV = 'production';
const night = await buy('2222222222222222');
assert.equal(night.status, 409);
assert.match(night.error, /geschlossen/);
assert.equal((await call(guest.POST, '/api/order', {body: {table: '5', call: true}})).status, 409, 'geschlossen: kein Ruf');
assert.equal((await call(guest.GET, '/api/order')).closed, night.error);
Date.now = () => Date.parse('2027-01-04T12:00+01:00');
assert.equal((await call(guest.GET, '/api/order')).closed, null);
Date.now = realNow;
delete process.env.VERCEL_ENV;

console.log('✓ Bestell-Server ok');
