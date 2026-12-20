// Vercel Function: /api/checkout — Stripe Checkout im TESTMODUS für die QR-Bestellung.
//
//   GET  /api/checkout                    -> {stripe: true|false}  (ist ein Testschlüssel gesetzt?)
//   POST /api/checkout {table, cart}      -> {url}  Stripe-Bezahlseite; Preise rechnet der Server selbst
//   GET  /api/checkout?session_id=cs_...  -> {paid, amount, table, cartHash}  nach der Rückkehr von Stripe
//
// Umgebungsvariable (Vercel -> Settings -> Environment Variables, nur "Preview"):
//   STRIPE_SECRET_KEY   ein TEST-Schlüssel "sk_test_..." aus einem Stripe-Konto des Cafés.
// Live-Schlüssel ("sk_live_...") werden absichtlich abgelehnt: das hier ist ein Prototyp ohne TSE.
// Ohne Schlüssel nutzt die Bestellseite eine simulierte Testzahlung im Browser.

import {createHash} from 'node:crypto';
import {priceCart} from '../lib/order/pricing.js';

const json = (status, data) => Response.json(data, {status});
const MAX_TABLE = 99;

function testKey() {
  const key = process.env.STRIPE_SECRET_KEY || '';
  return key.startsWith('sk_test_') ? key : null;
}

export const cartHash = (cart) =>
  createHash('sha256').update(JSON.stringify(cart)).digest('hex').slice(0, 32);

async function stripe(path, key, {method = 'GET', form} = {}) {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      ...(form ? {'Content-Type': 'application/x-www-form-urlencoded'} : {}),
    },
    body: form ? new URLSearchParams(form) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `Stripe ${res.status}`);
  return data;
}

// Positionen als Stripe-Formularfelder: line_items[0][price_data][...]
export function checkoutForm({table, cart, priced, origin}) {
  const form = {
    mode: 'payment',
    locale: 'de',
    success_url: `${origin}/bestellen.html?t=${table}&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/bestellen.html?t=${table}&abgebrochen=1`,
    'metadata[table]': String(table),
    'metadata[cart_hash]': cartHash(cart),
    'payment_intent_data[description]': `Mellifluus Tisch ${table} (Test)`,
  };
  priced.lines.forEach((l, i) => {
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

export async function GET(request) {
  const key = testKey();
  const sessionId = new URL(request.url).searchParams.get('session_id');
  if (!sessionId) return json(200, {stripe: Boolean(key)});
  if (!key) return json(503, {error: 'Stripe ist nicht eingerichtet.'});
  if (!/^cs_test_[A-Za-z0-9]+$/.test(sessionId)) return json(400, {error: 'Ungültige Sitzung.'});
  try {
    const s = await stripe(`checkout/sessions/${sessionId}`, key);
    return json(200, {
      paid: s.payment_status === 'paid',
      amount: s.amount_total,
      table: Number(s.metadata?.table),
      cartHash: s.metadata?.cart_hash,
      ref: s.payment_intent || s.id,
    });
  } catch (err) {
    return json(502, {error: err.message});
  }
}

export async function POST(request) {
  const key = testKey();
  if (!key) return json(503, {error: 'Stripe ist nicht eingerichtet.'});
  let body;
  try {
    body = await request.json();
  } catch {
    return json(400, {error: 'Ungültige Anfrage.'});
  }
  const table = Number(body?.table);
  if (!Number.isInteger(table) || table < 1 || table > MAX_TABLE) return json(400, {error: 'Ungültiger Tisch.'});
  let priced;
  try {
    // Ausverkauft-Liste liegt im Prototyp nur im Browser; mit Datenbank wird sie hier geprüft.
    priced = priceCart(body.cart);
  } catch (err) {
    return json(400, {error: err.message});
  }
  const origin = new URL(request.url).origin;
  try {
    const session = await stripe('checkout/sessions', key, {
      method: 'POST',
      form: checkoutForm({table, cart: body.cart, priced, origin}),
    });
    return json(200, {url: session.url, total: priced.total});
  } catch (err) {
    return json(502, {error: err.message});
  }
}
