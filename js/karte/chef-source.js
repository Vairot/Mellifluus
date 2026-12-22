// Seite für den Küchenchef: Foto machen, verbessern, Name/Text/Preis eingeben, auf die Karte setzen.
// Jedes Dessert und Special wird nur einmal angelegt und danach mit einem Tippen wieder angeboten.
// Zugang über den privaten Link chef.html#key=… (CHEF_KEY).

import {ALLERGENS, DESC_MAX, NAME_MAX, dayMonth, gapText, isActive, monthEnd, nextMonth, parsePrice, specialGap} from '../../lib/karte/item.js';
import {euro} from '../../lib/order/pricing.js';
import {karteAction, loadKarte, uploadPhoto} from '../order/store.js';
import {esc, photoUrl} from '../order/shared.js';
import {openPhoto} from './photo-editor.js';

const app = document.getElementById('app');
const sheet = document.getElementById('sheet');
const form = document.getElementById('form');
const toastEl = document.getElementById('toast');

const KINDS = {
  dessert: {tab: 'Desserts', now: 'Heute auf der Karte', none: 'Heute steht noch kein Dessert auf der Karte.', add: 'Neues Dessert', edit: 'Dessert bearbeiten',
    show: 'Heute anbieten', hide: 'Von der Karte nehmen', ratio: 1, name: 'z. B. Brownie', desc: 'z. B. Cremig und nicht zu süß.'},
  special: {tab: 'Monatsspecial', now: 'Gerade auf der Karte', none: 'Gerade läuft kein Monatsspecial.', add: 'Neues Special', edit: 'Special bearbeiten',
    show: 'Diesen Monat', hide: 'Beenden', ratio: 3 / 4, name: 'z. B. Pumpkin Spice Latte', desc: 'z. B. Herbst im Glas: warm, würzig und ein bisschen süß.'},
};

let day = '';
let items = null;
let kind = location.hash === '#special' ? 'special' : 'dessert'; // Link vom Küchen-Bildschirm
let search = '';
let editing = null; // {item (oder null), photo: geöffnetes Foto-Fenster oder null}
let busy = false;

function toast(text) {
  toastEl.textContent = text;
  toastEl.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => toastEl.classList.remove('show'), 3000);
}
const fmtDay = (iso) => iso.split('-').reverse().join('.');
const title = (i) => i.name || i.alt || 'Ohne Namen';

// ---------------------------------------------------------------- Übersicht
function period(i, active) {
  if (i.kind === 'dessert') return !active && i.start ? `zuletzt am ${fmtDay(i.start)}` : '';
  if (i.start > day) return `${fmtDay(i.start)} bis ${fmtDay(i.end)}`;
  return i.end ? `${active ? 'bis' : 'lief bis'} ${fmtDay(i.end)}` : '';
}

function actions(i, state) {
  const button = (text, attrs, primary) => `<button type="button" class="o-btn${primary ? ' o-btn-primary' : ''}" data-show="${esc(i.id)}" ${attrs} aria-label="${esc(title(i))}: ${text}">${text}</button>`;
  if (state === 'planned') return button('Nicht mehr planen', 'data-off');
  if (state === 'on') return (kind === 'special' && specialGap(items, day) ? button('Auch nächsten Monat', 'data-next', true) : '') + button(KINDS[kind].hide, 'data-off');
  return button(KINDS[kind].show, '', true) + (kind === 'special' ? button('Nächsten Monat', 'data-next', true) : '');
}

function card(i, state) { // state: 'on' läuft, 'planned' kommt noch, 'saved' nur in der Sammlung
  const active = state === 'on';
  const facts = [i.price ? euro(i.price) : '', period(i, active)].filter(Boolean).join(' · ');
  return `
    <li class="c-card${active ? ' c-card-on' : ''}">
      <img src="${esc(photoUrl(i.photo, 400))}" alt="" loading="lazy" width="96" height="96">
      <div class="c-card-text">
        <strong>${esc(title(i))}</strong>
        <span>${esc(facts)}</span>
        ${!i.name || !i.price ? '<span class="c-missing">Nur Poster. Zum Bestellen am Tisch fehlen Name und Preis.</span>' : i.allergens ? '' : '<span class="c-missing">Allergene fehlen noch</span>'}
      </div>
      <div class="c-card-actions">
        ${actions(i, state)}
        <button type="button" class="o-link" data-edit="${esc(i.id)}" aria-label="${esc(title(i))} bearbeiten">Bearbeiten</button>
      </div>
    </li>`;
}

function savedHtml(saved) {
  const found = saved.filter((i) => title(i).toLocaleLowerCase('de').includes(search.trim().toLocaleLowerCase('de')));
  return found.length ? `<ul class="c-list">${found.map((i) => card(i, 'saved')).join('')}</ul>` : '<p class="o-hint">Nichts gefunden.</p>';
}
const isPlanned = (i) => i.kind === 'special' && i.start > day;
const savedItems = () => items.filter((i) => i.kind === kind && !isActive(i, day) && !isPlanned(i))
  .sort((a, b) => b.end.localeCompare(a.end) || title(a).localeCompare(title(b), 'de'));

function draw() {
  const k = KINDS[kind];
  const now = items.filter((i) => i.kind === kind && isActive(i, day));
  const planned = items.filter((i) => i.kind === kind && isPlanned(i)).sort((a, b) => a.start.localeCompare(b.start));
  const saved = savedItems();
  const gap = specialGap(items, day);
  app.innerHTML = `
    ${gap ? `<div class="c-remind"><strong>${gapText(gap, day)}</strong>
      ${kind === 'special' ? '<span>Neues Special anlegen oder unten ein früheres wieder zeigen. Es startet und endet von selbst.</span>'
    : '<button type="button" class="o-btn" data-kind="special">Jetzt planen</button>'}</div>` : ''}
    <nav class="o-tabs c-tabs" aria-label="Bereich">${Object.entries(KINDS).map(([id, x]) => `
      <button type="button" class="o-tab${id === kind ? ' active' : ''}" data-kind="${id}" aria-pressed="${id === kind}">${x.tab}</button>`).join('')}</nav>
    <section>
      <h1 tabindex="-1">${k.now}</h1>
      ${now.length ? `<ul class="c-list">${now.map((i) => card(i, 'on')).join('')}</ul>` : `<p class="o-hint">${k.none}</p>`}
      ${kind === 'dessert' && now.length ? '<p class="o-hint">Um Mitternacht geht alles von selbst wieder herunter.</p>' : ''}
      <button type="button" class="o-btn o-btn-primary o-btn-block o-btn-big" data-new>+ ${k.add}</button>
    </section>
    ${planned.length ? `<section>
      <h2>Geplant</h2>
      <p class="o-hint">Startet von selbst.</p>
      <ul class="c-list">${planned.map((i) => card(i, 'planned')).join('')}</ul>
    </section>` : ''}
    ${saved.length ? `<section>
      <h2>Schon gespeichert</h2>
      <p class="o-hint">${kind === 'special' ? 'Wann soll es zu sehen sein? Ein Tippen genügt.' : 'Ein Tippen genügt. Foto, Text und Preis sind noch da.'}</p>
      ${saved.length > 5 ? `<input type="search" class="c-input" id="search" placeholder="Suchen" aria-label="Gespeicherte durchsuchen" value="${esc(search)}">` : ''}
      <div id="saved">${savedHtml(saved)}</div>
    </section>` : ''}`;
}

function take(data) { ({day, items} = data); draw(); }

async function load() {
  try { take(await loadKarte()); } catch (err) {
    if (items) { toast(err.message); return; }
    app.innerHTML = err.status === 401
      ? '<p class="o-error">Diese Seite ist nur für die Küche. Bitte einmal den privaten Link öffnen.</p>'
      : `<p class="o-error">${esc(err.message)}</p><button type="button" class="o-btn" data-reload>Noch einmal versuchen</button>`;
  }
}

// ---------------------------------------------------------------- Formular
const photoHtml = () => `
  <fieldset class="o-fieldset c-photo">
    <legend>Foto</legend>
    <div id="photoBox">${editing.item ? `<img class="c-saved-photo" src="${esc(photoUrl(editing.item.photo, 1100))}" alt="Gespeichertes Foto">` : '<p class="o-hint">Am Fenster, Blitz aus. Von schräg oben und nah ran. Tellerrand vorher sauber wischen.</p>'}</div>
    <div class="c-photo-buttons">
      <label class="o-btn${editing.item ? '' : ' o-btn-primary'}">${editing.item ? 'Neues Foto' : 'Foto machen oder auswählen'}<input type="file" accept="image/*" id="file" class="c-file"></label>
      ${editing.item?.original ? '<button type="button" class="o-btn" data-adjust>Foto anpassen</button>' : ''}
    </div>
  </fieldset>`;

const editorHtml = () => `
  <div class="o-tips c-compare" role="group" aria-label="Vorher und nachher vergleichen">
    <label class="o-tip"><input type="radio" name="better" value=""><span>Vorher (Original)</span></label>
    <label class="o-tip"><input type="radio" name="better" value="1" checked><span>Nachher (verbessert)</span></label>
  </div>
  <canvas id="canvas" role="img" aria-label="Vorschau des Fotos"></canvas>
  <p class="o-hint" id="photoHint"></p>
  <div id="adjust">
    <label class="c-range">Größer <input type="range" name="zoom" min="1" max="3" step="0.05" value="1"></label>
    <label class="c-range">Heller <input type="range" name="brightness" min="-1" max="1" step="0.1" value="0"></label>
    <label class="o-check"><input type="checkbox" name="soft" checked> Hintergrund weicher</label>
  </div>`;

function openForm(item) {
  editing = {item, photo: null};
  const k = KINDS[kind];
  const from = specialGap(items, day, 40) || day; // Neues Special: ab dem ersten Tag ohne Special
  const v = item || {name: '', desc: '', price: 0, allergens: null, drink: kind === 'special', start: from, end: monthEnd(from)};
  const off = !item || !isActive(item, day);
  form.innerHTML = `
    <div class="o-sheet-head">
      <h2 id="sheetTitle">${item ? k.edit : k.add}</h2>
      <button type="button" class="o-close" data-close aria-label="Schließen">×</button>
    </div>
    ${photoHtml()}
    <label class="o-note-label">Name <input type="text" name="name" maxlength="${NAME_MAX}" placeholder="${k.name}" value="${esc(v.name)}"></label>
    <label class="o-note-label">Ein Satz für den Gast <small>(wie schmeckt es, für wen ist es? Keine Zutaten.)</small>
      <textarea name="desc" class="c-input" rows="3" maxlength="${DESC_MAX}" placeholder="${k.desc}">${esc(v.desc)}</textarea></label>
    <label class="o-note-label">Preis in Euro <input type="text" name="price" inputmode="decimal" maxlength="6" placeholder="4,50" value="${v.price ? (v.price / 100).toFixed(2).replace('.', ',') : ''}"></label>
    ${kind === 'special' ? `
    <fieldset class="o-fieldset"><legend>Was ist es?</legend>
      <div class="o-tips">
        <label class="o-tip"><input type="radio" name="drink" value="1" ${v.drink ? 'checked' : ''}><span>Getränk</span></label>
        <label class="o-tip"><input type="radio" name="drink" value="" ${v.drink ? '' : 'checked'}><span>Speise</span></label>
      </div></fieldset>
    <div class="c-dates">
      <button type="button" class="o-btn" data-from="${day}">Diesen Monat</button>
      <button type="button" class="o-btn" data-from="${nextMonth(day)}">Nächsten Monat</button>
      <label class="o-note-label">Zeigen ab <input type="date" name="start" value="${esc(v.start || day)}"></label>
      <label class="o-note-label">Zeigen bis <input type="date" name="end" value="${esc(v.end || monthEnd(day))}"></label>
    </div>` : ''}
    <fieldset class="o-fieldset"><legend>Allergene <small>(das weiß nur die Küche)</small></legend>
      <div class="c-allergens">${ALLERGENS.map((a) => `
        <label class="o-choice"><input type="checkbox" name="allergen" value="${esc(a)}" ${v.allergens?.includes(a) ? 'checked' : ''}><span>${esc(a)}</span></label>`).join('')}
        <label class="o-choice"><input type="checkbox" name="noAllergens" ${v.allergens?.length === 0 ? 'checked' : ''}><span>Nichts davon ist enthalten</span></label>
      </div>
      <p class="o-hint">Ohne Angabe steht beim Gast: „Bitte fragen Sie unser Personal.“</p>
    </fieldset>
    <p class="o-error" id="formError" role="alert"></p>
    <div class="c-form-foot">
      ${kind === 'dessert' && off ? `<button type="submit" class="o-btn o-btn-primary" value="show">Auf die Karte setzen</button>
      <button type="submit" class="o-link" value="">Nur speichern, nicht zeigen</button>` : `<button type="submit" class="o-btn o-btn-primary" value="${off ? '' : 'show'}">Speichern</button>`}
    </div>
    ${item ? '<button type="button" class="o-link c-delete" data-delete>Für immer löschen</button>' : ''}`;
  if (!sheet.open) sheet.showModal();
  form.scrollIntoView();
}

async function startPhoto(source) {
  const target = editing;
  const box = document.getElementById('photoBox');
  document.getElementById('formError').textContent = '';
  try {
    const photo = await openPhoto(source, KINDS[kind].ratio);
    if (editing !== target) return; // Fenster inzwischen geschlossen
    editing.photo = photo;
    editing.fromSaved = typeof source === 'string';
    box.innerHTML = editorHtml();
    bindCanvas(document.getElementById('canvas'));
    paint();
  } catch (err) {
    document.getElementById('formError').textContent = err.message;
    document.getElementById('formError').scrollIntoView({block: 'center'});
  }
}

let frame = 0;
function paint() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    const canvas = document.getElementById('canvas');
    if (!canvas || !editing?.photo) return;
    const {better} = editing.photo.view;
    editing.photo.preview(canvas);
    canvas.classList.toggle('c-movable', better);
    document.getElementById('adjust').hidden = !better;
    document.getElementById('photoHint').textContent = better ? 'Mit dem Finger verschieben, bis das Dessert in der Mitte ist.'
      : 'So wird das ganze Foto unverändert gezeigt. Richtig für ein fertiges Poster.';
  });
}

function bindCanvas(canvas) {
  let last = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!editing.photo.view.better) return;
    last = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!last) return;
    const rect = canvas.getBoundingClientRect();
    editing.photo.move((e.clientX - last[0]) / rect.width, (e.clientY - last[1]) / rect.height);
    last = [e.clientX, e.clientY];
    paint();
  });
  for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { last = null; });
}

function readForm() {
  const data = new FormData(form);
  const allergens = data.getAll('allergen');
  return {
    id: editing.item?.id, kind, name: data.get('name'), desc: data.get('desc'), price: parsePrice(data.get('price')),
    allergens: allergens.length ? allergens : data.has('noAllergens') ? [] : null,
    ...(kind === 'special' ? {drink: data.get('drink') === '1', start: data.get('start'), end: data.get('end')} : {}),
  };
}

async function save(show, button) {
  const error = document.getElementById('formError');
  const item = readForm();
  const problem = !editing.photo && !editing.item ? 'Bitte zuerst ein Foto machen oder auswählen.'
    : !item.name.trim() ? 'Bitte einen Namen eingeben.' : !item.price ? 'Bitte einen Preis eingeben, zum Beispiel 4,50.' : '';
  error.textContent = problem;
  if (problem) return;
  const label = button.textContent;
  busy = true;
  form.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  button.textContent = 'Wird gespeichert …';
  try {
    if (editing.photo) {
      const better = await editing.photo.result();
      item.original = editing.fromSaved ? editing.item.original : await uploadPhoto(await editing.photo.original());
      item.photo = better ? await uploadPhoto(better) : item.original;
    } else Object.assign(item, {photo: editing.item.photo, original: editing.item.original});
    take(await karteAction({action: 'save', item, show}));
    sheet.close();
    const live = kind === 'dessert' ? show : isActive({...item, kind}, day);
    toast(live ? `${item.name.trim()} steht jetzt auf der Karte.` : item.start > day ? `${item.name.trim()} startet am ${dayMonth(item.start)} von selbst.` : `${item.name.trim()} ist gespeichert.`);
  } catch (err) {
    error.textContent = `Nicht gespeichert: ${err.message}`;
    form.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    button.textContent = label;
  }
  busy = false;
}

// ---------------------------------------------------------------- Bedienung
async function act(body, button, done) {
  if (busy) return;
  busy = true;
  button.disabled = true;
  try {
    take(await karteAction(body));
    toast(done);
    app.querySelector('h1').focus({preventScroll: true});
  } catch (err) {
    toast(`Nicht gespeichert: ${err.message}`);
    button.disabled = false;
  }
  busy = false;
}

app.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.kind) { kind = b.dataset.kind; search = ''; draw(); }
  if (b.hasAttribute('data-new')) openForm(null);
  if (b.hasAttribute('data-reload')) load();
  const item = items?.find((i) => i.id === (b.dataset.edit || b.dataset.show));
  if (!item) return;
  const off = b.hasAttribute('data-off');
  const next = b.hasAttribute('data-next');
  if (b.dataset.edit) openForm(item);
  else if (off || item.allergens || confirm('Allergene fehlen noch. Der Gast liest dann „Bitte fragen Sie unser Personal“. Trotzdem anbieten?')) act({action: 'show', id: item.id, on: !off, next}, b, `${title(item)} ${off ? 'ist von der Karte genommen' : !next ? 'steht jetzt auf der Karte'
    : isActive(item, day) ? `läuft weiter bis ${dayMonth(monthEnd(nextMonth(day)))}` : `startet am ${dayMonth(nextMonth(day))} von selbst`}`.replace(/\.?$/, '.'));
});
app.addEventListener('input', (e) => {
  if (e.target.id !== 'search') return;
  search = e.target.value;
  document.getElementById('saved').innerHTML = savedHtml(savedItems());
});

// Nicht aus Versehen verlieren, was schon eingegeben ist.
let touched = false;
const mayClose = () => !busy && (!touched || confirm('Eingaben verwerfen?'));
sheet.addEventListener('cancel', (e) => { if (e.target === sheet && !mayClose()) e.preventDefault(); });
sheet.addEventListener('close', () => { editing = null; touched = false; form.innerHTML = ''; });

form.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b || busy) return;
  if (b.dataset.from) {
    touched = true;
    form.elements.start.value = b.dataset.from;
    form.elements.end.value = monthEnd(b.dataset.from);
  }
  if (b.hasAttribute('data-close') && mayClose()) sheet.close();
  if (b.hasAttribute('data-adjust')) { touched = true; startPhoto(photoUrl(editing.item.original, 2400)); }
  if (b.hasAttribute('data-delete') && confirm(`„${title(editing.item)}“ mit Foto und Text für immer löschen?`)) {
    const {item} = editing;
    await act({action: 'delete', id: item.id}, b, `${title(item)} ist gelöscht.`);
    if (!items.some((i) => i.id === item.id)) sheet.close();
  }
});
form.addEventListener('input', (e) => {
  touched = true;
  const {name, value, checked, type, id} = e.target;
  if (id === 'file') { if (e.target.files[0]) startPhoto(e.target.files[0]); return; }
  if (name === 'allergen' && checked) form.elements.noAllergens.checked = false;
  if (name === 'noAllergens' && checked) form.querySelectorAll('[name=allergen]').forEach((a) => { a.checked = false; });
  if (!editing?.photo || !['better', 'zoom', 'brightness', 'soft'].includes(name)) return;
  editing.photo.view[name] = type === 'range' ? Number(value) : name === 'better' ? value === '1' : checked;
  paint();
});
form.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!busy) save(e.submitter.value === 'show', e.submitter);
});

addEventListener('hashchange', () => location.reload()); // privater Link in einem schon offenen Fenster
document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy && !sheet.open) load(); });
load();
