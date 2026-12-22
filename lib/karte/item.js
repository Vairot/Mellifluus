// Regeln für Desserts und Monatsspecials: gemeinsam für Küchenchef-Seite (Browser) und Server.

export const NAME_MAX = 60;
export const DESC_MAX = 160;
export const FILE_RE = /^[a-f0-9]{40}-\d+x\d+\.(jpg|png|webp)$/; // Fotodatei, Name wie bei Sanity

// Kennzeichnungspflichtige Allergene. Getreide und Nüsse müssen einzeln genannt werden.
export const ALLERGENS = ['Weizen (Gluten)', 'Anderes Getreide mit Gluten', 'Eier', 'Milch', 'Haselnüsse', 'Walnüsse', 'Mandeln', 'Pistazien', 'Andere Nüsse',
  'Erdnüsse', 'Sesam', 'Soja', 'Lupinen', 'Senf', 'Sellerie', 'Sulfite', 'Fisch', 'Krebstiere', 'Weichtiere'];

// null = die Küche hat noch nichts angegeben, [] = ausdrücklich keine.
export const allergenText = (list) => (!list ? 'Allergene: Bitte fragen Sie unser Personal.'
  : list.length ? `Allergene: ${list.join(', ')}` : 'Keine kennzeichnungspflichtigen Allergene laut Küche.');

// "4,50" -> 450 Cent, sonst null
export function parsePrice(text) {
  const m = /^(\d{1,3})(?:[.,](\d{1,2}))?$/.exec(String(text).replace('€', '').trim());
  const cents = m ? Number(m[1]) * 100 + Number((m[2] || '0').padEnd(2, '0')) : 0;
  return cents > 0 ? cents : null;
}

export const shiftDay = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
export const monthEnd = (day) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 10);

// Desserts stehen nur an den gewählten Tagen auf der Karte und verschwinden danach von selbst.
// Bei Monatsspecials heißt ein leeres Datum "ohne Grenze" (wie bisher in Sanity).
export const isActive = ({kind, start, end}, day) => (kind === 'dessert' ? Boolean(start && end) : true)
  && (!start || start <= day) && (!end || day <= end);

// Erster Tag in den nächsten Tagen, an dem kein Monatsspecial läuft, sonst null. Daraus wird die Erinnerung.
export const REMIND_DAYS = 14;
export function specialGap(items, day, days = REMIND_DAYS) {
  const specials = items.filter((i) => i.kind === 'special');
  for (let n = 0; n < days; n++) {
    const d = shiftDay(day, n);
    if (!specials.some((i) => isActive(i, d))) return d;
  }
  return null;
}
export const nextMonth = (day) => shiftDay(monthEnd(day), 1);
export const dayMonth = (day) => day.split('-').reverse().slice(0, 2).join('.') + '.';
export const gapText = (gap, day) => (gap === day ? 'Gerade läuft kein Monatsspecial.' : `Ab ${dayMonth(gap)} gibt es noch kein Monatsspecial.`);

// Artikel für die Tisch-Bestellung; alte Poster ohne Name oder Preis sind nur zum Anschauen.
export const toOrderItem = (i) => (i.name && i.price ? {
  id: i.id, kind: i.kind, name: i.name, desc: i.desc, price: i.price, photo: i.photo, end: i.end, allergens: i.allergens,
  station: i.drink ? 'bar' : 'kitchen', vat: i.drink ? 19 : 7, options: [],
} : null);

// Fehler, die der Chef selbst beheben kann (alles andere ist ein Ausfall des Speichers).
export const inputError = (message) => Object.assign(new Error(message), {input: true});

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (d) => DAY_RE.test(d || '') && !Number.isNaN(Date.parse(d));
const text = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// Prüft die Eingaben der Küchenchef-Seite. Wirft eine Meldung, die der Chef versteht.
export function cleanItem(raw, kind) {
  const name = text(raw?.name);
  const desc = text(raw?.desc);
  const {price, photo, original, allergens} = raw || {};
  const fail = (message) => { throw inputError(message); };
  if (!name || name.length > NAME_MAX) fail(`Bitte einen Namen eingeben (höchstens ${NAME_MAX} Zeichen).`);
  if (desc.length > DESC_MAX) fail(`Die Beschreibung ist zu lang (höchstens ${DESC_MAX} Zeichen).`);
  if (!Number.isInteger(price) || price < 1 || price > 99999) fail('Bitte einen Preis eingeben, zum Beispiel 4,50.');
  if (!FILE_RE.test(photo || '')) fail('Bitte ein Foto aufnehmen oder auswählen.');
  if (original && !FILE_RE.test(original)) fail('Das Originalfoto ist ungültig.');
  if (allergens !== null && !(Array.isArray(allergens) && allergens.every((a) => ALLERGENS.includes(a)))) fail('Die Allergene sind ungültig.');
  const item = {name, desc, price, photo, original: original || null, allergens: allergens && ALLERGENS.filter((a) => allergens.includes(a))};
  if (kind === 'dessert') return {...item, drink: false};
  const {start, end} = raw;
  if (!isDay(start) || !isDay(end) || end < start) fail('Bitte „Zeigen ab“ und „Zeigen bis“ prüfen.');
  return {...item, drink: raw.drink === true, start, end};
}
