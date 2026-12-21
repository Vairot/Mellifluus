// Prüft die Server-Regeln der Tisch-Bestellung (Speicher im Arbeitsspeicher, keine Netzzugriffe).
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';

for (const k of ['VERCEL', 'KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL', 'STRIPE_SECRET_KEY']) delete process.env[k];
process.env.STAFF_KEY = 'geheim-geheim-geheim';
const guest = await import('../api/order.js');
const staff = await import('../api/staff.js');
const webhook = await import('../api/stripe-webhook.js');
const {paymentMode} = await import('../lib/order/server.js');
const {ITEMS} = await import('../lib/order/menu-data.js');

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
const buy = (key, extra = {}) => call(guest.POST, '/api/order', {body: {table: '5', key, cart: [{id: drink, qty: 1, price: 1}, {id: food, qty: 2}]}, ...extra});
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

// Auf Vercel ohne Datenbank: geschlossen. Live-Schlüssel werden nie benutzt.
process.env.VERCEL = '1';
assert.equal(paymentMode(), null);
assert.equal((await buy('ffffffffffffffff')).status, 503);
Object.assign(process.env, {KV_REST_API_URL: 'x', KV_REST_API_TOKEN: 'x', ORDER_TEST_PAYMENT: '1', VERCEL_ENV: 'preview'});
assert.equal(paymentMode(), 'test');
process.env.VERCEL_ENV = 'production';
assert.equal(paymentMode(), null, 'Testzahlung nie auf der echten Seite');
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

// Stripe (nachgestellt): erst die bestätigte Zahlung macht daraus eine Bestellung, Webhook + Rückkehr nur einmal
process.env.STRIPE_SECRET_KEY = 'sk_test_x';
let paid = false;
let total = 0;
globalThis.fetch = async (url, opts) => {
  if (opts.body) total = [...opts.body].filter(([k]) => k.endsWith('[unit_amount]') || k.endsWith('[quantity]'))
    .reduce((acc, [k, v]) => (k.endsWith('[quantity]') ? {...acc, q: Number(v)} : {...acc, sum: acc.sum + acc.q * Number(v)}), {sum: 0, q: 0}).sum;
  return Response.json({id: 'cs_test_1', url: 'https://stripe.example/pay', payment_status: paid ? 'paid' : 'unpaid', amount_total: total, payment_intent: 'pi_1'});
};
const s = await buy('9999999999999999');
assert.equal(s.url, 'https://stripe.example/pay');
assert.equal((await call(guest.GET, `/api/order?ids=${s.id}`)).orders.length, 0, 'unbezahlt: keine Bestellung');
const before = (await call(staff.GET, '/api/staff', {key: 'geheim-geheim-geheim'})).orders?.length;
paid = true;
const done = JSON.stringify({type: 'checkout.session.completed', livemode: false, data: {object: {payment_status: 'paid', amount_total: total, payment_intent: 'pi_1', metadata: {order_id: s.id}}}});
const at = Math.floor(Date.now() / 1000);
const hook = () => webhook.POST(new Request('http://x/api/stripe-webhook', {method: 'POST', body: done,
  headers: {'stripe-signature': `t=${at},v1=${createHmac('sha256', 'whsec_test').update(`${at}.${done}`).digest('hex')}`}}));
assert.equal((await hook()).status, 200);
assert.equal((await hook()).status, 200);
const first = (await call(guest.GET, `/api/order?ids=${s.id}`)).orders[0];
assert.equal(first.payment.method, 'stripe');
assert.equal((await buy('9999999999999999')).order.number, first.number);
assert.equal((await call(staff.GET, '/api/staff', {key: 'geheim-geheim-geheim'})).orders.length, before + 1);

console.log('✓ Bestell-Server ok');
