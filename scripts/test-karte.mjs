// Prüft Desserts und Monatsspecials: Zugang, Sammlung, Tageswechsel, Preis bei der Bestellung, Fotoverbesserung.
import assert from 'node:assert/strict';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';

for (const k of ['VERCEL', 'KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL', 'STRIPE_SECRET_KEY', 'SANITY_WRITE_TOKEN']) delete process.env[k];
process.env.KARTE_DIR = mkdtempSync(path.join(tmpdir(), 'karte-'));
process.env.STAFF_KEY = 'bildschirm-schluessel';
process.env.CHEF_KEY = 'chef-schluessel-lang';
const {GET, POST} = await import('../api/karte.js');
const order = await import('../api/order.js');
const {parsePrice, monthEnd, nextMonth, isActive, specialGap, REMIND_DAYS} = await import('../lib/karte/item.js');
const {enhance} = await import('../lib/karte/photo.js');

const KEY = 'chef-schluessel-lang';
const call = async (fn, url, body, key) => {
  const res = await fn(new Request(`http://x${url}`, {method: body === undefined ? 'GET' : 'POST', headers: key ? {'x-staff-key': key} : {},
    body: body === undefined ? undefined : body instanceof Uint8Array ? body : JSON.stringify(body)}));
  return {status: res.status, ...(res.headers.get('content-type').includes('json') ? await res.json() : {bytes: Buffer.from(await res.arrayBuffer())})};
};
const chef = (body) => call(POST, '/api/karte', body, KEY);
const publicItems = async () => (await call(GET, '/api/karte')).items;

// Zugang: nur der Schlüssel des Chefs, auch nicht der von Küche/Bar
assert.equal((await call(GET, '/api/karte?alle=1')).status, 401);
assert.equal((await call(GET, '/api/karte?alle=1', undefined, 'bildschirm-schluessel')).status, 401);
assert.equal((await call(POST, '/api/karte', {action: 'delete', id: 'x'})).status, 401);
assert.equal((await call(POST, '/api/karte?foto=1', new Uint8Array([0xff, 0xd8, 0xff]))).status, 401);

// Foto: nur echte Bilder, danach öffentlich abrufbar
assert.equal((await call(POST, '/api/karte?foto=1', new TextEncoder().encode('<svg onload=1>'), KEY)).status, 400);
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
const {photo} = await call(POST, '/api/karte?foto=1', jpg, KEY);
assert.deepEqual([...(await call(GET, `/api/karte?foto=${photo}&w=400`)).bytes], [...jpg]);
assert.equal((await call(GET, '/api/karte?foto=..%2Fkarte.json&w=400')).status, 404);

// Anlegen: gespeichert, aber noch nicht auf der Karte
const brownie = {kind: 'dessert', name: ' Brownie ', desc: 'Schokoladig.', price: 450, photo, original: photo, allergens: null};
for (const bad of [{name: ''}, {price: 0}, {price: 4.5}, {price: '450'}, {photo: 'https://boese.example/x.jpg'}, {allergens: ['Quatsch']}, {allergens: undefined}, {kind: 'toString'}]) {
  assert.equal((await chef({action: 'save', item: {...brownie, ...bad}})).status, 400, JSON.stringify(bad));
}
let {items} = await chef({action: 'save', item: brownie, show: false});
const id = items[0].id;
assert.equal(items[0].name, 'Brownie');
assert.deepEqual(await publicItems(), []);

// Bestellen nur, solange es auf der Karte steht; der Server bestimmt Preis, Station und Steuer
let n = 0;
const buy = (extra = {}) => call(order.POST, '/api/order', {table: '5', key: String(++n).padStart(16, 'a'), name: 'Test', method: 'cash', cart: [{id, qty: 2, price: 1}], ...extra});
assert.equal((await buy()).status, 400);
await chef({action: 'show', id, on: true});
const shown = await publicItems();
assert.equal(shown.length, 1);
assert.ok(!('original' in shown[0]));
assert.equal((await call(order.GET, '/api/order')).today[0].price, 450);
const bought = (await buy({total: 900})).order;
assert.deepEqual([bought.total, bought.lines[0].station, bought.lines[0].vat], [900, 'kitchen', 7]);
// Preis geändert, während der Gast noch den alten sieht: ablehnen statt teurer berechnen. Bleibt dabei auf der Karte.
await chef({action: 'save', item: {...brownie, id, price: 500, allergens: ['Milch', 'Eier']}, show: true});
assert.equal((await buy({total: 900})).status, 409);
assert.equal((await buy({total: 1000})).order.total, 1000);
assert.deepEqual((await publicItems())[0].allergens, ['Eier', 'Milch']);
await chef({action: 'show', id, on: false});
assert.equal((await buy()).status, 400, 'heruntergenommen = nicht bestellbar');
assert.deepEqual(await publicItems(), []);

// Morgen ist das Dessert von selbst weg, bleibt aber in der Sammlung
await chef({action: 'show', id, on: true});
const realNow = Date.now, RealDate = Date;
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [realNow() + 86400000])); } static now() { return realNow() + 86400000; } };
assert.deepEqual(await publicItems(), []);
assert.equal((await buy()).status, 400);
assert.equal((await call(GET, '/api/karte?alle=1', undefined, KEY)).items.length, 1);
globalThis.Date = RealDate;

// Monatsspecial: Zeitraum, Getränk geht an die Bar
({items} = await chef({action: 'save', item: {...brownie, kind: 'special', name: 'Winter-Latte', drink: true, start: '2020-01-01', end: '2020-01-31'}}));
const special = items.find((i) => i.kind === 'special').id;
assert.equal((await chef({action: 'save', item: {...brownie, kind: 'special', start: '2026-02-01', end: '2026-01-01'}})).status, 400);
assert.ok(!(await publicItems()).some((i) => i.id === special));
await chef({action: 'show', id: special, on: true});
const latte = (await buy({cart: [{id: special, qty: 1}]})).order.lines[0];
assert.deepEqual([latte.station, latte.vat], ['bar', 19]);
await chef({action: 'show', id: special, on: false});
assert.equal((await buy({cart: [{id: special, qty: 1}]})).status, 400);
assert.equal(isActive({kind: 'special', start: '', end: ''}, '2026-01-01'), true, 'altes Poster ohne Datum läuft weiter');
// Planen: startet und endet von selbst, die Küche wird nur erinnert, solange etwas fehlt
const staff = await import('../api/staff.js');
const remind = async () => (await call(staff.GET, '/api/staff', undefined, 'bildschirm-schluessel')).special;
const find = async (x) => (await call(GET, '/api/karte?alle=1', undefined, KEY)).items.find((i) => i.id === x);
const {day} = await call(GET, '/api/karte');
const nm = nextMonth(day);
assert.deepEqual(await remind(), {day, gap: day});
await chef({action: 'show', id: special, on: true, next: true});
let plan = await find(special);
assert.deepEqual([plan.start, plan.end], [nm, monthEnd(nm)]);
assert.ok(!(await publicItems()).some((i) => i.id === special), 'geplant = noch nicht zu sehen');
await chef({action: 'show', id: special, on: false});
plan = await find(special);
assert.ok(plan.start <= plan.end && plan.end < day, 'nicht mehr geplant');
await chef({action: 'show', id: special, on: true});
await chef({action: 'show', id: special, on: true, next: true});
plan = await find(special);
assert.deepEqual([plan.start, plan.end], [day, monthEnd(nm)], 'laufendes Special läuft weiter');
assert.equal(await remind(), null);
const run = (start, end) => ({kind: 'special', start, end});
assert.equal(REMIND_DAYS, 14);
assert.equal(specialGap([run('2026-12-01', '2026-12-31')], '2026-12-18'), null);
assert.equal(specialGap([run('2026-12-01', '2026-12-31')], '2026-12-19'), '2027-01-01');
assert.equal(specialGap([run('2026-12-01', '2026-12-31'), run('2027-01-01', '2027-01-31')], '2026-12-23'), null);
assert.equal(specialGap([run('', '')], '2026-12-23'), null, 'altes Poster ohne Ende');
assert.equal(specialGap([{kind: 'dessert', start: '2026-12-23', end: '2026-12-23'}], '2026-12-23'), '2026-12-23');
await chef({action: 'delete', id: special});
assert.equal((await chef({action: 'show', id: special, on: true})).status, 400);

assert.deepEqual(['4,5', '4.50', '4', '4,50 €', '0', '-1', '4,505', 'x'].map(parsePrice), [450, 450, 400, 450, null, null, null, null]);
assert.deepEqual(['2026-12-22', '2028-02-03'].map(monthEnd), ['2026-12-31', '2028-02-29']);

// Foto: flaues, gelbstichiges Bild wird heller und neutraler; dunkles Schokoladenbraun bleibt braun
const W = 60;
const px = new Uint8ClampedArray(W * W * 4);
for (let p = 0; p < W * W; p++) px.set(p % W < 40 ? [150, 138, 112, 255] : [70, 45, 32, 255], p * 4);
enhance(px, W, W);
const at = (x) => [...px.slice((30 * W + x) * 4, (30 * W + x) * 4 + 3)];
const [plate, cake] = [at(15), at(50)];
assert.ok(plate[0] > 170 && plate[2] / plate[0] > 0.82, `Teller ${plate}`); // vorher 112/150 = 0,75
assert.ok(cake[0] > cake[1] && cake[1] > cake[2] && cake[0] < 140, `Kuchen ${cake}`);

rmSync(process.env.KARTE_DIR, {recursive: true});
console.log('✓ Desserts und Monatsspecials ok');
