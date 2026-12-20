// Gemeinsame Helfer für Bestellseite und Tablets.

import {euro} from '../../lib/order/pricing.js';

export const STATION_NAMES = {kitchen: 'Küche', bar: 'Bar'};
export const STATUS_TEXT = {neu: 'Eingegangen', 'in-arbeit': 'In Zubereitung', fertig: 'Fertig'};

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]
));

const PAY_NAMES = {applepay: 'Apple Pay', googlepay: 'Google Pay', karte: 'Karte', paypal: 'PayPal', stripe: 'Stripe (Test)'};

// Beleg im Aufbau eines Kassenbelegs. Im Prototyp ohne TSE-Signatur und deutlich als Test markiert.
export function receiptHtml(o) {
  const when = new Date(o.paidAt).toLocaleString('de-DE', {dateStyle: 'medium', timeStyle: 'short'});
  const rows = o.lines.map((l) => `
    <tr><td>${l.qty}× ${esc(l.name)}${l.options.length ? `<br><small>${esc(l.options.map((x) => x.choice).join(', '))}</small>` : ''}</td>
    <td class="o-r-vat">${l.vat === 7 ? 'B' : 'A'}</td><td class="o-r-num">${euro(l.total)}</td></tr>`).join('');
  const vat = o.vat.map((v) => `
    <tr><td>${v.rate === 7 ? 'B' : 'A'} = ${v.rate} %</td><td class="o-r-num">${euro(v.net)}</td><td class="o-r-num">${euro(v.tax)}</td><td class="o-r-num">${euro(v.gross)}</td></tr>`).join('');
  return `
    <p class="o-r-warn">TESTBELEG – kein gültiger Kassenbeleg, keine TSE-Signatur</p>
    <p class="o-r-head"><strong>Mellifluus</strong><br>Kampstraße 7, 32423 Minden</p>
    <p class="o-r-meta">Bestellung Nr. ${o.number}${o.table ? ` · Tisch ${esc(o.table)}` : ''}<br>${when}</p>
    <table class="o-r-table">${rows}</table>
    <p class="o-r-total"><span>Summe</span><strong>${euro(o.total)}</strong></p>
    <table class="o-r-table o-r-vattable">
      <tr><th>MwSt.</th><th class="o-r-num">Netto</th><th class="o-r-num">Steuer</th><th class="o-r-num">Brutto</th></tr>${vat}
    </table>
    <p class="o-r-meta">Bezahlt mit ${esc(PAY_NAMES[o.payment.method] || o.payment.method)}<br>Zahlungs-Ref.: ${esc(o.payment.ref)}</p>
    <p class="o-r-meta">TSE: hier stehen im echten Betrieb Seriennummer, Signatur, Transaktionsnummer und Start-/Endzeit.</p>`;
}
