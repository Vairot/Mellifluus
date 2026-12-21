// Demo-Start: Service-Variante wählen (A/B/C), Tablets öffnen, QR-Aufsteller (druckbar).
// A: ein QR-Code je Tisch (mit Tischnummer). B und C: ein QR-Code für alle Tische.

import QRCode from 'qrcode';
import {TABLES} from '../../lib/order/tables.js';
import {MODES} from '../../lib/order/modes.js';
import {subscribe, setMode, resetDemo, getRoom, setRoom, newRoomCode} from './store.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const qrSvg = (url) => QRCode.toString(url, {type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: {dark: '#1f3529', light: '#ffffff'}});
const SHARED_COPIES = 4;
// Kopf jeder Karte: Logo + Name, wie auf der Website.
const brand = `<span class="t-brand"><img src="assets/images/logo/mellifluus-logo.jpg" alt="" width="34" height="34">Mellifluus</span>`;

let shown = null;
const room = getRoom();
// Im Live-Modus tragen alle Links und QR-Codes den Raumcode, damit sich die Geräte finden.
const link = (path) => `${path}${room ? `${path.includes('?') ? '&' : '?'}room=${room}` : ''}`;

async function renderGrid(mode) {
  const grid = document.getElementById('grid');
  if (mode === 'tisch') {
    const svgs = await Promise.all(TABLES.map((t) => qrSvg(`${location.origin}/${link(`bestellen.html?t=${encodeURIComponent(t)}`)}`)));
    grid.innerHTML = TABLES.map((t, i) => `
      <a class="t-card" href="${link(`bestellen.html?t=${encodeURIComponent(t)}`)}" target="_blank" rel="noopener">
        ${brand}
        <span class="t-num"><small>Tisch</small>${esc(t)}</span>
        <span class="t-qr">${svgs[i]}</span>
        <span class="t-steps-line">Scannen · Bestellen · Bezahlen</span>
        <span class="t-cta">Ohne Warteschlange. Wir bringen alles an Ihren Tisch.</span>
      </a>`).join('');
  } else {
    const svg = await qrSvg(`${location.origin}/${link('bestellen.html')}`);
    const cta = mode === 'nummer'
      ? 'Scannen, bestellen, bezahlen.<br>Ihr Handy meldet sich, dann bitte an der Theke abholen.'
      : 'Scannen, bestellen, bezahlen.<br>Bitte die Tischnummer vom Schild eingeben.';
    grid.innerHTML = Array.from({length: SHARED_COPIES}, (_, i) => `
      <a class="t-card${i ? ' t-copy' : ''}" href="${link('bestellen.html')}" target="_blank" rel="noopener">
        ${brand}
        <span class="t-num t-num-text">Hier bestellen</span>
        <span class="t-qr">${svg}</span>
        <span class="t-steps-line">Scannen · Bestellen · Bezahlen</span>
        <span class="t-cta">${cta}</span>
      </a>`).join('');
  }
}

const GUEST_STEP = {
  tisch: 'Den QR-Code von „Tisch 5“ scannen.',
  nummer: 'Den gemeinsamen QR-Code scannen, keine Tischnummer nötig.',
  beides: 'Den gemeinsamen QR-Code scannen und vor dem Bezahlen die Tischnummer wählen.',
};
const SERVE_STEP = {
  tisch: 'Wenn beide Tablets „Fertig“ zeigen, am Tablet „Serviert“ drücken, so als würde das Personal an Tisch 5 liefern.',
  nummer: 'Wenn beide fertig sind, zeigt das Handy „Bitte abholen“ und piept; am Tablet „Ausgegeben“ drücken.',
  beides: 'Wenn beide Tablets „Fertig“ zeigen, am Tablet „Serviert“ drücken, wie bei der Lieferung an den Tisch.',
};

function render(mode) {
  document.getElementById('stepGuest').textContent = GUEST_STEP[mode];
  document.getElementById('stepServe').textContent = SERVE_STEP[mode];
  document.getElementById('modes').innerHTML = Object.entries(MODES).map(([id, m]) => `
    <button type="button" class="t-mode${id === mode ? ' active' : ''}" role="radio" aria-checked="${id === mode}" data-mode="${id}">
      <span class="t-mode-letter">${m.letter}</span>
      <span class="t-mode-title">${esc(m.title)}${id === 'tisch' ? ' <small>(Standard)</small>' : ''}</span>
      <span class="t-mode-text">${esc(m.short)}</span>
    </button>`).join('');
  document.getElementById('howto').textContent = mode === 'tisch'
    ? 'Einen Tisch unten anklicken (oder den QR-Code mit dem Handy scannen) und etwas bestellen. Küche und Bar sehen „Tisch 5“; wenn beide fertig sind, bringt das Personal alles und drückt „Serviert“.'
    : mode === 'nummer'
      ? 'Den QR-Code unten anklicken und bestellen. Küche und Bar sehen nur die Nummer. Wenn beide fertig sind, zeigt das Handy „Bitte abholen“; nach der Übergabe drückt das Personal „Ausgegeben“.'
      : 'Den QR-Code unten anklicken, bestellen und vor dem Bezahlen die Tischnummer wählen. Küche und Bar sehen „Nr. 101 · Tisch 5“; das Personal bringt alles an den Tisch.';
  if (shown !== mode) {
    shown = mode;
    renderGrid(mode);
  }
}

subscribe((s) => render(s.mode));

// Vorführ-Skript: Häkchen merkt sich der Tab, damit man beim Wechseln der Fenster den Faden nicht verliert.
const STEPS_KEY = 'mellifluus-script-steps';
const done = new Set(JSON.parse(sessionStorage.getItem(STEPS_KEY) || '[]'));
document.querySelectorAll('[data-step]').forEach((box) => {
  box.checked = done.has(box.dataset.step);
  box.addEventListener('change', () => {
    box.checked ? done.add(box.dataset.step) : done.delete(box.dataset.step);
    sessionStorage.setItem(STEPS_KEY, JSON.stringify([...done]));
  });
});
document.getElementById('scriptReset').addEventListener('click', () => {
  done.clear();
  sessionStorage.removeItem(STEPS_KEY);
  document.querySelectorAll('[data-step]').forEach((box) => { box.checked = false; });
});

document.getElementById('modes').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (b) setMode(b.dataset.mode);
});

document.getElementById('resetBtn').addEventListener('click', () => {
  resetDemo();
  const btn = document.getElementById('resetBtn');
  const label = btn.textContent;
  btn.textContent = 'Gelöscht ✓';
  setTimeout(() => { btn.textContent = label; }, 2000);
});

// ---------------------------------------------------------------- Mehrere Geräte (Live-Raum)
const liveBox = document.getElementById('live');
async function renderLive(mode) {
  document.getElementById('kitchenLink').href = link('station.html?s=kueche');
  document.getElementById('barLink').href = link('station.html?s=bar');
  if (!room) {
    liveBox.innerHTML = `
      <p>Aktuell: <strong>nur dieser Browser</strong>. Für Handy + Tablets auf verschiedenen Geräten den Live-Modus starten.</p>
      <button type="button" class="o-btn o-btn-primary" id="liveStart">Live-Modus starten</button>`;
    document.getElementById('liveStart').addEventListener('click', () => setRoom(newRoomCode()));
    return;
  }
  const guestUrl = `${location.origin}/${link('bestellen.html' + (mode === 'tisch' ? '?t=5' : ''))}`;
  const svg = await qrSvg(guestUrl);
  liveBox.innerHTML = `
    <p><strong>Live-Modus an · Raum ${esc(room)}.</strong> Alle Geräte mit diesem Raumcode sehen dieselben Bestellungen.</p>
    <div class="t-live-grid">
      <div class="t-qr t-live-qr">${svg}</div>
      <div>
        <p>1. Mit dem <strong>Handy</strong> diesen Code scannen und bestellen (Probe-Tisch 5).<br>
        2. Auf dem <strong>Küchen-</strong> und <strong>Bar-Tablet</strong> die Links unten öffnen (oder diese Seite am Tablet öffnen: Raumcode ${esc(room)} wird gemerkt).<br>
        3. Die Tablets bekommen die Bestellung nach 1–2 Sekunden.</p>
        <p class="t-live-status" id="liveStatus">Verbindung wird geprüft …</p>
        <button type="button" class="o-btn" id="liveStop">Live-Modus beenden</button>
      </div>
    </div>`;
  document.getElementById('liveStop').addEventListener('click', () => setRoom(null));
  try {
    const res = await fetch('/api/sync');
    const data = await res.json();
    document.getElementById('liveStatus').textContent = data.store === 'redis'
      ? 'Verbindung ok · Datenbank eingerichtet, Bestellungen bleiben zuverlässig erhalten.'
      : 'Verbindung ok · ohne Datenbank: Speicher kann zwischendurch geleert werden. Für die Vorführung meist ausreichend, Details in QR-BESTELLUNG.md.';
  } catch {
    document.getElementById('liveStatus').textContent = 'Der Live-Server ist hier nicht erreichbar (nur auf der Vercel-Vorschau vorhanden). Es gilt weiter: nur dieser Browser.';
  }
}
let liveKey = null;
subscribe((s) => { if (liveKey !== s.mode) { liveKey = s.mode; renderLive(s.mode); } });
