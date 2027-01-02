// Prüft, dass Namen und Preise der Bestellkarte zur Speisekarte in index.html passen.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {GROUPS, ITEMS} from '../lib/order/menu-data.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const menu = html.slice(html.indexOf('id="speisekarte"'), html.indexOf('id="lage"'));
const text = (s) => s.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').trim();
const cents = (s) => Math.round(Number(s.replace(',', '.')) * 100);
const bare = (s) => s.replace(/\s*\(.*?\)/g, ''); // Zusatz wie "(Mercimek)"

const shown = [];
const extras = [];
for (const panel of menu.split(/(?=class="menu-panel[ "][^>]*id=)/).slice(1)) {
  const category = panel.match(/id="(\w+)"/)[1];
  for (const block of panel.split('<h3 class="menu-group-title">').slice(1)) {
    const group = text(block.slice(0, block.indexOf('</h3>')).split('<span')[0]);
    for (const li of block.split('<li class="menu-item">').slice(1)) {
      const name = li.match(/class="menu-item-name">(.*?)<\/span><span class="menu-item-price">/)[1]
        .replace(/<span class="menu-(item-note|tag-vegan|badge-gf)".*$/, '');
      const price = li.match(/class="menu-item-price">([^<]*)/)[1].split('/').map(cents);
      const key = `${category}|${group}|${text(name)}`;
      shown.push(`${key}|${price[0]}`);
      if (price[1]) extras.push(`${key}|Double|${price[1] - price[0]}`);
      for (const [, extra, p] of li.matchAll(/<li><span>\+ ([^<]*)<\/span><span>([\d.,]+)/g)) extras.push(`${key}|${extra}|${cents(p)}`);
      for (const [, extra, p] of li.matchAll(/mit cremigem (Ei) \+([\d.,]+)/g)) extras.push(`${key}|Cremiges ${extra}|${cents(p)}`);
    }
  }
}

// In index.html anders benannt: Saft = "Orangensaft / Apfelsaft"; "Iced" steht dort nur in der Gruppenüberschrift.
const ALIAS = {Saft: 'Orangensaft / Apfelsaft'};
const keyOf = (item) => {
  const group = GROUPS.find((g) => g.id === item.group);
  let name = ALIAS[item.name] || bare(item.name);
  if (group.name === 'Iced Matcha') name = name.replace(/^Iced /, '');
  return `${group.category}|${group.name}|${name}`;
};
assert.deepEqual(ITEMS.map((i) => `${keyOf(i)}|${i.price}`).sort(), shown.sort(), 'Namen/Grundpreise wie index.html');

// Aufpreise: Größe und Extras je Gericht; Milch und Bohne stehen als allgemeiner Hinweis auf der Karte.
const own = ITEMS.flatMap((i) => i.options.filter((o) => o.id === 'size' || o.id === 'extras')
  .flatMap((o) => o.choices.filter((c) => c.price).map((c) => `${keyOf(i)}|${c.name}|${c.price}`)));
assert.deepEqual(own.sort(), extras.sort(), 'Größen/Extras wie index.html');
const milk = cents(menu.match(/menu-milk-price">\+([\d.,]+)/)[1]);
const bean = cents(menu.match(/Spezialitätenkaffee erhältlich \(\+([\d.,]+)\)/)[1]);
for (const item of ITEMS) {
  for (const option of item.options) {
    for (const c of option.choices) {
      if (option.id === 'milch' && c.price) assert.equal(c.price, milk, `${item.name}: ${c.name}`);
      if (option.id === 'bohne' && c.price) assert.equal(c.price, bean, `${item.name}: ${c.name}`);
    }
  }
}

console.log(`✓ Speisekarte ok (${ITEMS.length} Artikel)`);

// Jedes Getränk hat einen Kurztext, und kein Text hängt an einer unbekannten ID.
{
  const {ITEMS} = await import('../lib/order/menu-data.js');
  const {DRINK_TEXT} = await import('../lib/order/drink-text.js');
  const drinks = ITEMS.filter((i) => i.station === 'bar').map((i) => i.id);
  const missing = drinks.filter((id) => !DRINK_TEXT[id]), unknown = Object.keys(DRINK_TEXT).filter((id) => !drinks.includes(id));
  if (missing.length || unknown.length) throw new Error(`Getränketexte: fehlen ${missing}, unbekannt ${unknown}`);
}
