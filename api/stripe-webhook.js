// Vercel Function: Stripe meldet bezahlte Bestellungen, auch wenn der Gast die Seite schon geschlossen hat.
// In Stripe als Webhook eintragen (…/api/stripe-webhook, Ereignisse checkout.session.completed und
// checkout.session.async_payment_succeeded) und das Geheimnis als STRIPE_WEBHOOK_SECRET in Vercel hinterlegen.

import {createHmac, timingSafeEqual} from 'node:crypto';
import {toPay} from '../lib/order/pay.js';
import {json, pendingOf, settle, getOrder, ID_RE, paymentMode} from '../lib/order/server.js';

export function validSignature(payload, header, secret, now = Date.now()) {
  const parts = (header || '').split(',').map((p) => p.split('='));
  const t = parts.find(([k]) => k === 't')?.[1];
  if (!t || Math.abs(now / 1000 - Number(t)) > 300) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex'));
  return parts.some(([k, v]) => k === 'v1' && v?.length === expected.length && timingSafeEqual(Buffer.from(v), expected));
}

export async function POST(request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return json(503, {error: 'Webhook ist nicht eingerichtet.'});
  const payload = await request.text();
  if (!validSignature(payload, request.headers.get('stripe-signature'), secret)) return json(400, {error: 'Signatur ungültig.'});
  // Die echte Seite nimmt keine Test-Zahlung an (z. B. aus der Vorschau mit derselben Datenbank).
  if (paymentMode() !== 'stripe') return json(503, {error: 'Webhook ist nicht eingerichtet.'});
  const event = JSON.parse(payload);
  if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event.type)) return json(200, {ok: true});
  const s = event.data.object;
  const id = s.metadata?.order_id;
  if (s.payment_status !== 'paid' || !ID_RE.test(id || '')) return json(200, {ok: true});
  // Fehler hier ergeben Status 500: Stripe versucht es dann erneut.
  const pending = await pendingOf(id);
  if (!pending) {
    if (await getOrder(id)) return json(200, {ok: true});
    console.error(`Bezahlt, aber Bestellung unbekannt: ${id} ${s.payment_intent}`);
    return json(500, {error: 'Bestellung unbekannt.'});
  }
  const {order} = pending;
  if (s.amount_total !== toPay(order)) {
    console.error(`Betrag passt nicht: ${id} ${s.payment_intent}`);
    return json(500, {error: 'Betrag passt nicht.'});
  }
  try {
    await settle(order, s.payment_intent || s.id, !event.livemode);
  } catch (err) {
    console.error(err);
    return json(500, {error: 'Gerade nicht möglich.'});
  }
  return json(200, {ok: true});
}
