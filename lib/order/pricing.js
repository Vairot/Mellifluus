// Preisberechnung für QR-Bestellungen. Läuft im Browser (Anzeige) UND auf dem Server
// (api/checkout.js): der Server rechnet immer selbst nach und vertraut nie dem Preis vom Handy.

import {ITEMS} from './menu-data.js';

export const MAX_QTY = 20;
export const MAX_LINES = 40;
export const MAX_NOTE = 140;

const byId = new Map(ITEMS.map((i) => [i.id, i]));
export const getItem = (id) => byId.get(id);

// Normalisiert die Auswahl eines Gerichts und prüft sie gegen die Karte.
// sel: { optionId: choiceId } für type "one", { optionId: [choiceId, ...] } für type "many".
// Fehlt eine "one"-Auswahl, gilt die erste Möglichkeit (Standard).
export function resolveOptions(item, sel = {}) {
  const chosen = [];
  let extra = 0;
  for (const opt of item.options || []) {
    const raw = sel[opt.id];
    if (opt.type === 'one') {
      const choice = raw == null ? opt.choices[0] : opt.choices.find((c) => c.id === raw);
      if (!choice) throw new Error(`Ungültige Auswahl für ${item.name}`);
      extra += choice.price;
      // Nur Abweichungen vom Standard anzeigen, damit Bons kurz bleiben. Bei echten Wahlen
      // (Sorte, Größe, Belag: showDefault) steht die Auswahl immer auf dem Bon.
      if (choice !== opt.choices[0] || choice.price || opt.showDefault) chosen.push({option: opt.name, choice: choice.name, price: choice.price});
    } else {
      const ids = raw == null ? [] : Array.isArray(raw) ? raw : [raw];
      if (new Set(ids).size !== ids.length) throw new Error(`Doppelte Extras bei ${item.name}`);
      for (const cid of ids) {
        const choice = opt.choices.find((c) => c.id === cid);
        if (!choice) throw new Error(`Ungültiges Extra für ${item.name}`);
        extra += choice.price;
        chosen.push({option: opt.name, choice: choice.name, price: choice.price});
      }
    }
  }
  return {extra, chosen};
}

// cart: [{ id, qty, sel, note }] -> geprüfte Positionen, Summe und MwSt.-Aufteilung (alles in Cent).
// today = Desserts und Specials, die gerade auf der Karte stehen (lib/karte); alles andere Unbekannte wird abgelehnt.
export function priceCart(cart, {soldOut = [], today = []} = {}) {
  if (!Array.isArray(cart) || cart.length === 0) throw new Error('Der Warenkorb ist leer.');
  if (cart.length > MAX_LINES) throw new Error('Zu viele Positionen.');
  const unavailable = new Set(soldOut);
  const lines = cart.map((row) => {
    const item = getItem(row?.id) || today.find((i) => i.id === row?.id);
    if (!item) throw new Error('Ein Artikel steht nicht mehr auf der Karte. Bitte entfernen Sie ihn.');
    if (unavailable.has(item.id)) throw new Error(`${item.name} ist gerade ausverkauft.`);
    const qty = Number(row.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) throw new Error(`Ungültige Menge bei ${item.name}.`);
    const {extra, chosen} = resolveOptions(item, row.sel || {});
    const note = String(row.note || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE);
    const unit = item.price + extra;
    return {
      id: item.id, name: item.name, station: item.station, vat: item.vat,
      qty, unit, total: unit * qty, options: chosen, note,
    };
  });
  const total = lines.reduce((s, l) => s + l.total, 0);
  return {lines, total, vat: vatBreakdown(lines)};
}

// Bruttopreise -> je Steuersatz: brutto, netto, Steuer (in Cent, kaufmännisch gerundet).
export function vatBreakdown(lines) {
  const sums = {};
  for (const l of lines) sums[l.vat] = (sums[l.vat] || 0) + l.total;
  return Object.keys(sums).map(Number).sort((a, b) => a - b).map((rate) => {
    const gross = sums[rate];
    const net = Math.round(gross / (1 + rate / 100));
    return {rate, gross, net, tax: gross - net};
  });
}

export const euro = (cents) =>
  (cents / 100).toLocaleString('de-DE', {style: 'currency', currency: 'EUR'});
