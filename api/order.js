// Vercel Function für Gäste.
//   GET  /api/order?ids=a,b             -> eigene Bestellungen (mit Status), Ausverkauft, ob bestellt werden kann
//   POST /api/order {table, cart, key}  -> {order} (Testzahlung) oder {url} (Stripe-Bezahlseite)
// Preise, Ausverkauft und Tisch prüft immer der Server.

import {priceCart} from '../lib/order/pricing.js';
import {isTable} from '../lib/order/tables.js';
import {ID_RE, KEEP, json, db, today, paymentMode, stripe, markPaid, getOrder, shopState, overLimit, clientIp} from '../lib/order/server.js';

// Kam die Zahlung an, aber (noch) kein Webhook? Dann bei Stripe nachfragen.
async function confirm(id) {
  const [raw] = await db(['GET', `mf:pending:${id}`]);
  if (!raw || paymentMode() !== 'stripe') return null;
  const {order, session} = JSON.parse(raw);
  const s = await stripe(`checkout/sessions/${session}`);
  if (s.payment_status !== 'paid' || s.amount_total !== order.total) return null;
  return markPaid(order, {method: 'stripe', ref: s.payment_intent || s.id, test: true});
}

export async function GET(request) {
  const ids = (new URL(request.url).searchParams.get('ids') || '').split(',').filter((id) => ID_RE.test(id)).slice(-20);
  try {
    const orders = [];
    for (const id of ids) {
      const order = await getOrder(id) || (await confirm(id) && await getOrder(id));
      if (order) orders.push(order);
    }
    return json(200, {orders, ...(await shopState()), payment: paymentMode()});
  } catch (err) {
    console.error(err);
    return json(502, {error: 'Gerade nicht erreichbar.'});
  }
}

function checkoutForm({order, origin, expires}) {
  const back = `${origin}/bestellen.html?t=${encodeURIComponent(order.table)}`;
  const form = {
    mode: 'payment',
    locale: 'de',
    expires_at: String(expires), // späte Zahlungen (z. B. nach Ladenschluss) verhindern
    success_url: `${back}&order=${order.id}`,
    cancel_url: `${back}&abgebrochen=1`,
    'metadata[order_id]': order.id,
    // Keine verzögerten Zahlarten: die Bestätigung käme erst Tage später, niemand würde die Bestellung servieren.
    'excluded_payment_method_types[0]': 'sepa_debit',
    'excluded_payment_method_types[1]': 'sofort',
    'payment_intent_data[description]': `Mellifluus Tisch ${order.table}`,
  };
  order.lines.forEach((l, i) => {
    const p = `line_items[${i}]`;
    const extras = l.options.map((o) => o.choice).join(', ');
    form[`${p}[quantity]`] = String(l.qty);
    form[`${p}[price_data][currency]`] = 'eur';
    form[`${p}[price_data][unit_amount]`] = String(l.unit);
    form[`${p}[price_data][product_data][name]`] = l.name;
    if (extras) form[`${p}[price_data][product_data][description]`] = extras.slice(0, 200);
  });
  return form;
}

export async function POST(request) {
  const mode = paymentMode();
  if (!mode) return json(503, {error: 'Online-Bestellung ist noch nicht freigeschaltet. Bitte bestellen Sie an der Theke.'});
  let body;
  try { body = await request.json(); } catch { return json(400, {error: 'Ungültige Anfrage.'}); }
  const {table, cart, key} = body || {};
  const id = `${today()}_${key}`;
  if (!ID_RE.test(id)) return json(400, {error: 'Ungültige Anfrage.'});
  if (!isTable(table)) return json(400, {error: 'Dieser Tisch ist nicht bekannt.'});
  try {
    const done = await getOrder(id);
    if (done) return json(200, {order: done}); // Wiederholung derselben Bestellung
    // Alle Gäste teilen sich meist die IP des Café-WLANs, deshalb großzügig.
    if (await overLimit(`order:${clientIp(request)}`, 300, 600)) return json(429, {error: 'Zu viele Bestellungen. Bitte bestellen Sie an der Theke.'});
    const shop = await shopState();
    if (shop.closed) return json(409, {error: shop.closed});
    if (shop.paused) return json(409, {error: 'Online-Bestellungen sind gerade pausiert. Bitte bestellen Sie an der Theke.'});
    let priced;
    try { priced = priceCart(cart, {soldOut: shop.soldOut}); } catch (err) { return json(400, {error: err.message}); }
    const stations = Object.fromEntries(priced.lines.map((l) => [l.station, 'neu']));
    const order = {id, table: String(table), createdAt: Date.now(), ...priced, stations};
    if (mode === 'test') {
      await markPaid(order, {method: 'test', ref: id.slice(-8), test: true});
      return json(200, {order: await getOrder(id)});
    }
    // 31 bis 61 Minuten gültig (Stripe verlangt mindestens 30, die Minute ist Reserve für Laufzeit und Uhrenabweichung);
    // auf halbe Stunden gerundet, damit eine Wiederholung dieselbe Stripe-Anfrage ist.
    const expires = (Math.ceil((Date.now() + 60000) / 1800000) + 1) * 1800;
    const session = await stripe('checkout/sessions', {
      form: checkoutForm({order, origin: new URL(request.url).origin, expires}),
      idempotencyKey: `${id}:${order.total}:${expires}`,
    });
    await db(['SET', `mf:pending:${id}`, JSON.stringify({order, session: session.id})], ['EXPIRE', `mf:pending:${id}`, KEEP]);
    return json(200, {url: session.url, id});
  } catch (err) {
    console.error(err);
    return json(502, {error: 'Das hat leider nicht geklappt. Bitte versuchen Sie es erneut.'});
  }
}
