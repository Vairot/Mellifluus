// Gemeinsame Helfer für Bestellseite und Tablets.

import {euro} from '../../lib/order/pricing.js';
import {PAY_TEXT, PAY_NAMES, toPay} from '../../lib/order/pay.js';

export const STATION_NAMES = {kitchen: 'Küche', bar: 'Bar'}; // Personal
export const GUEST_STATION_NAMES = {kitchen: 'Essen', bar: 'Getränke'};
export const STATUS_TEXT = {neu: 'Eingegangen', 'in-arbeit': 'In Zubereitung', fertig: 'Fertig'};

// Wie der Server (today): Bestell-IDs beginnen mit diesem Tag.
export const berlinDay = () => new Date().toLocaleDateString('sv-SE', {timeZone: 'Europe/Berlin'});

// Nur neu zeichnen, wenn sich etwas ändert: sonst geht bei jeder Abfrage ein gerade laufendes Tippen verloren.
const shown = new WeakMap();
export function setHtml(el, html) {
  if (shown.get(el) === html) return false;
  shown.set(el, html);
  el.innerHTML = html;
  return true;
}

export const photoUrl = (file, width) => `/api/karte?foto=${file}&w=${width}`;

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]
));

// Bestellübersicht. Kein Kassenbeleg, solange keine TSE angebunden ist.
export function receiptHtml(o) {
  const when = new Date(o.paidAt).toLocaleString('de-DE', {dateStyle: 'medium', timeStyle: 'short'});
  const rows = o.lines.map((l) => `
    <tr><td>${l.qty}× ${esc(l.name)}${l.options.length ? `<br><small>${esc(l.options.map((x) => x.choice).join(', '))}</small>` : ''}</td>
    <td class="o-r-vat">${l.vat === 7 ? 'B' : 'A'}</td><td class="o-r-num">${euro(l.total)}</td></tr>`).join('');
  const vat = o.vat.map((v) => `
    <tr><td>${v.rate === 7 ? 'B' : 'A'} = ${v.rate} %</td><td class="o-r-num">${euro(v.net)}</td><td class="o-r-num">${euro(v.tax)}</td><td class="o-r-num">${euro(v.gross)}</td></tr>`).join('');
  return `
    <p class="o-r-warn">${o.payment.test ? 'TEST · ' : ''}Bestellübersicht, kein Kassenbeleg</p>
    <p class="o-r-head"><strong>Mellifluus</strong><br>Kampstraße 7, 32423 Minden</p>
    <p class="o-r-meta">Bestellung Nr. ${o.number}${o.table ? ` · Tisch ${esc(o.table)}` : ''}${o.name ? ` · ${esc(o.name)}` : ''}<br>${when}</p>
    <table class="o-r-table">${rows}</table>
    <p class="o-r-total"><span>Summe</span><strong>${euro(o.total)}</strong></p>
    ${o.tip ? `<p class="o-r-total"><span>${PAY_TEXT.tip}</span><span>${euro(o.tip)}</span></p>
    <p class="o-r-total"><span>Gesamt inkl. ${PAY_TEXT.tip}</span><strong>${euro(toPay(o))}</strong></p>` : ''}
    <table class="o-r-table o-r-vattable">
      <tr><th>MwSt.</th><th class="o-r-num">Netto</th><th class="o-r-num">Steuer</th><th class="o-r-num">Brutto</th></tr>${vat}
    </table>
    <p class="o-r-meta">${o.payment.unpaid ? esc(PAY_TEXT.due) : `Bezahlt mit ${esc(PAY_NAMES[o.payment.method] || o.payment.method)}`}${o.payment.ref ? `<br>Zahlungs-Ref.: ${esc(o.payment.ref)}` : ''}</p>`;
}
