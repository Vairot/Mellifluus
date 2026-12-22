// Speicher für Desserts und Monatsspecials samt Fotos: dasselbe Sanity-Projekt, aus dem schon die Monatsspecials kommen.
// Lesen geht ohne Schlüssel (öffentliches Dataset), Schreiben braucht SANITY_WRITE_TOKEN.
// Nur lokal ohne Token: Ordner data/karte (gitignored), damit Tests nie die echte Karte ändern.

import {createHash, randomBytes} from 'node:crypto';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {FILE_RE, cleanItem, inputError, isActive, monthEnd, nextMonth, shiftDay, specialGap, toOrderItem} from './item.js';
import {euro} from '../order/pricing.js';
import {today} from '../order/server.js';

const PROJECT = 'nzfdq0wm'; // wie build.js
const DATASET = 'production';
const TYPES = {dessert: 'dessert', special: 'monatsspecial'};
const env = process.env;
const isLocal = () => !env.VERCEL && !env.SANITY_WRITE_TOKEN;
export const canWrite = () => isLocal() || Boolean(env.SANITY_WRITE_TOKEN);

// ---------------------------------------------------------------- lokal
const dir = () => env.KARTE_DIR || path.join(process.cwd(), 'data/karte');
const localRead = () => { const f = path.join(dir(), 'karte.json'); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : []; };
const localWrite = (items) => { mkdirSync(dir(), {recursive: true}); writeFileSync(path.join(dir(), 'karte.json'), JSON.stringify(items, null, 2)); };

// ---------------------------------------------------------------- Sanity
async function sanity(route, options = {}) {
  const res = await fetch(`https://${PROJECT}.api.sanity.io/v2022-03-07/${route}`, {
    ...options,
    signal: AbortSignal.timeout(15000),
    headers: {...options.headers, ...(env.SANITY_WRITE_TOKEN ? {Authorization: `Bearer ${env.SANITY_WRITE_TOKEN}`} : {})},
  });
  if (!res.ok) throw new Error(`Sanity ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}
const mutate = (mutations) => sanity(`data/mutate/${DATASET}?visibility=sync`, {
  method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({mutations}),
});
const GROQ = `*[_type in ["dessert", "monatsspecial"] && defined(poster.asset) && !(_id in path("drafts.**"))]
  | order(coalesce(sortOrder, 999) asc, _createdAt asc){
  "id": _id, "kind": select(_type == "dessert" => "dessert", "special"), "name": coalesce(name, ""), "desc": coalesce(description, ""),
  price, "drink": drink == true, allergens, "photo": poster.asset->url, "original": original.asset->url,
  "alt": coalesce(altText, ""), "start": coalesce(startDate, ""), "end": coalesce(endDate, "")}`;
const fileOf = (url) => url?.split('/').pop() || null;
const imageRef = (file) => ({_type: 'image', asset: {_type: 'reference', _ref: `image-${file.replace('.', '-')}`}});

// ---------------------------------------------------------------- gemeinsam
export async function allItems() {
  if (isLocal()) return localRead();
  const {result} = await sanity(`data/query/${DATASET}?query=${encodeURIComponent(GROQ)}`);
  return result.map((i) => ({...i, photo: fileOf(i.photo), original: fileOf(i.original)})).filter((i) => FILE_RE.test(i.photo));
}
export const activeItems = async () => { const day = today(); return (await allItems()).filter((i) => isActive(i, day)); };

// Bestellbares von heute. Handys fragen alle paar Sekunden nach, das Gratis-Kontingent von Sanity soll reichen:
// zum Anzeigen höchstens 20 Sekunden alt, beim Bestellen (fresh) immer frisch.
let cache = {at: 0, items: null}; // items null = noch nie gelesen
async function cachedItems(maxAge) {
  if (Date.now() - cache.at < maxAge) return cache.items;
  try {
    cache = {at: Date.now(), items: await allItems()};
  } catch (err) {
    if (!maxAge) throw err;
    console.error(err);
    cache = {at: Date.now(), items: cache.items}; // die übrige Karte geht weiter
  }
  return cache.items;
}
export async function todayItems(fresh = false) {
  const items = await cachedItems(fresh ? 0 : 20000);
  const day = today();
  return (items || []).filter((i) => isActive(i, day)).map(toOrderItem).filter(Boolean);
}

// Erinnerung für den Küchen-Bildschirm: {day, gap}, gap = erster Tag ohne Monatsspecial. null = nichts zu tun oder unbekannt.
export async function specialReminder() {
  const items = canWrite() ? await cachedItems(60000) : null;
  const day = today();
  const gap = items && specialGap(items, day);
  return gap ? {day, gap} : null;
}

export async function saveItem(raw, show) {
  const old = raw?.id ? (await allItems()).find((i) => i.id === raw.id) : null;
  if (raw?.id && !old) throw inputError('Dieser Eintrag wurde inzwischen gelöscht.');
  const kind = old?.kind || raw?.kind;
  if (!Object.hasOwn(TYPES, kind)) throw inputError('Ungültige Anfrage.');
  const item = cleanItem(raw, kind);
  if (kind === 'dessert') Object.assign(item, show ? {start: today(), end: today()} : {start: old?.start || '', end: old?.end || ''});
  item.alt = `${item.name}${item.desc ? `: ${item.desc}` : ''} – ${euro(item.price)}`;
  const id = old?.id || `${kind}-${randomBytes(8).toString('hex')}`;
  cache.at = 0;
  if (isLocal()) {
    const next = {id, kind, ...item};
    localWrite(old ? localRead().map((i) => (i.id === id ? next : i)) : [...localRead(), next]);
    return;
  }
  const set = {name: item.name, description: item.desc, price: item.price, drink: item.drink, altText: item.alt, startDate: item.start, endDate: item.end,
    poster: imageRef(item.photo), ...(item.original ? {original: imageRef(item.original)} : {}), ...(item.allergens ? {allergens: item.allergens} : {})};
  const unset = [...(item.original ? [] : ['original']), ...(item.allergens ? [] : ['allergens'])];
  for (const key of ['startDate', 'endDate']) if (!set[key]) { delete set[key]; unset.push(key); }
  await mutate([{createIfNotExists: {_id: id, _type: TYPES[kind]}}, {patch: {id, set, unset}}]);
}

// Auf die Karte: Dessert für heute, Special bis Monatsende oder (next) nächsten Monat; ein laufendes läuft dann einfach weiter.
// Herunter: gilt ab sofort nicht mehr, auch wenn es erst geplant war.
export async function showItem(id, on, next = false) {
  const item = (await allItems()).find((i) => i.id === id);
  if (!item) throw inputError('Dieser Eintrag wurde inzwischen gelöscht.');
  const day = today();
  const yesterday = shiftDay(day, -1);
  const from = nextMonth(day);
  const dates = !on ? {start: item.start > yesterday ? yesterday : item.start, end: yesterday}
    : item.kind === 'dessert' ? {start: day, end: day}
      : next ? {start: isActive(item, day) ? item.start : from, end: monthEnd(from)} : {start: day, end: monthEnd(day)};
  cache.at = 0;
  if (isLocal()) localWrite(localRead().map((i) => (i.id === id ? {...i, ...dates} : i)));
  else await mutate([{patch: {id, set: {endDate: dates.end, ...(dates.start ? {startDate: dates.start} : {})}}}]);
}

export async function deleteItem(id) {
  if (!(await allItems()).some((i) => i.id === id)) return;
  cache.at = 0;
  if (isLocal()) localWrite(localRead().filter((i) => i.id !== id));
  else await mutate([{delete: {id}}]);
}

// ---------------------------------------------------------------- Fotos
const TYPE_OF = {jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp'};
export function imageType(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  return b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP' ? 'webp' : null;
}

export async function savePhoto(bytes, ext) {
  if (isLocal()) {
    const file = `${createHash('sha1').update(bytes).digest('hex')}-0x0.${ext}`;
    mkdirSync(dir(), {recursive: true});
    writeFileSync(path.join(dir(), file), bytes);
    return file;
  }
  const {document} = await sanity(`assets/images/${DATASET}`, {method: 'POST', headers: {'Content-Type': TYPE_OF[ext]}, body: bytes});
  return fileOf(document.url);
}

// Fotos laufen über die eigene Adresse, damit Gäste nichts von Dritten laden. file ist mit FILE_RE geprüft.
export async function loadPhoto(file, width) {
  if (isLocal()) {
    const full = path.join(dir(), file);
    return existsSync(full) ? {bytes: readFileSync(full), type: TYPE_OF[file.split('.').pop()]} : null;
  }
  const res = await fetch(`https://cdn.sanity.io/images/${PROJECT}/${DATASET}/${file}?w=${width}&q=80&fm=webp&fit=max`, {signal: AbortSignal.timeout(15000)});
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Sanity Foto ${res.status}`);
  return {bytes: Buffer.from(await res.arrayBuffer()), type: 'image/webp'};
}
