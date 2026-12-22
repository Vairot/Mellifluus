// Vercel Function: Desserts des Tages und Monatsspecials.
//   GET  /api/karte                    -> {day, items} was heute auf der Karte steht (Website)
//   GET  /api/karte?foto=DATEI&w=400   -> Foto
//   GET  /api/karte?alle=1             -> {day, items} ganze Sammlung            (Schlüssel)
//   POST /api/karte?foto=1  <Bilddatei>           -> {photo}                     (Schlüssel)
//   POST /api/karte {action, ...}                 -> {day, items}                (Schlüssel)
//        save {item, show} | show {id, on, next?} | delete {id}
// Schlüssel: x-staff-key = CHEF_KEY aus dem privaten Link (chef.html#key=…), nicht der Schlüssel der Bildschirme.

import {FILE_RE} from '../lib/karte/item.js';
import {activeItems, allItems, canWrite, deleteItem, imageType, loadPhoto, saveItem, savePhoto, showItem} from '../lib/karte/store.js';
import {checkStaff, json, today} from '../lib/order/server.js';

const WIDTHS = [400, 1100, 2400];
const MAX_PHOTO = 4 * 1024 * 1024; // Vercel nimmt höchstens 4,5 MB an

async function guard(run) {
  try { return await run(); } catch (err) {
    console.error(err);
    return json(502, {error: 'Gerade nicht erreichbar. Bitte noch einmal versuchen.'});
  }
}
const library = async () => json(200, {day: today(), items: await allItems()});

export const GET = (request) => guard(async () => {
  const query = new URL(request.url).searchParams;
  const file = query.get('foto');
  if (file) {
    const width = Number(query.get('w'));
    const photo = FILE_RE.test(file) && WIDTHS.includes(width) ? await loadPhoto(file, width) : null;
    // Gleicher Name = gleiches Bild: darf für immer im Zwischenspeicher bleiben.
    return photo ? new Response(photo.bytes, {headers: {'Content-Type': photo.type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff'}})
      : json(404, {error: 'Foto nicht gefunden.'});
  }
  if (query.has('alle')) return checkStaff(request, 'CHEF_KEY') || library();
  const items = (await activeItems()).map(({original, ...item}) => item);
  return Response.json({day: today(), items}, {headers: {'Cache-Control': 'public, max-age=0, s-maxage=20, stale-while-revalidate=40'}});
});

export const POST = (request) => guard(async () => {
  const denied = checkStaff(request, 'CHEF_KEY');
  if (denied) return denied;
  if (!canWrite()) return json(503, {error: 'Speichern ist noch nicht eingerichtet (SANITY_WRITE_TOKEN).'});
  if (new URL(request.url).searchParams.has('foto')) {
    const bytes = Buffer.from(await request.arrayBuffer());
    const ext = imageType(bytes);
    if (!ext) return json(400, {error: 'Das ist kein lesbares Foto (JPG, PNG oder WebP).'});
    if (bytes.length > MAX_PHOTO) return json(413, {error: 'Das Foto ist zu groß.'});
    return json(200, {photo: await savePhoto(bytes, ext)});
  }
  let body;
  try { body = await request.json(); } catch { body = null; }
  const {action, item, show, id, on, next} = body || {};
  try {
    if (action === 'save') await saveItem(item, show === true);
    else if (action === 'show' && typeof on === 'boolean') await showItem(id, on, next === true);
    else if (action === 'delete') await deleteItem(id);
    else return json(400, {error: 'Ungültige Anfrage.'});
  } catch (err) {
    if (!err.input) throw err;
    return json(400, {error: err.message});
  }
  return library();
});
