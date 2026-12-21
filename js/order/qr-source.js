// Tisch-QR-Aufsteller (druckbar, ein Code je Tisch) und Links zu den Tablets.

import QRCode from 'qrcode';
import {TABLES} from '../../lib/order/tables.js';
import {resetDemo, getRoom, setRoom, newRoomCode} from './store.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const qrSvg = (url) => QRCode.toString(url, {type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: {dark: '#1f3529', light: '#ffffff'}});
// Kopf jeder Karte: Logo + Name, wie auf der Website.
const brand = `<span class="t-brand"><img src="assets/images/logo/mellifluus-logo.jpg" alt="" width="34" height="34">Mellifluus</span>`;

const room = getRoom();
// Im Live-Modus tragen alle Links und QR-Codes den Raumcode, damit sich die Geräte finden.
const link = (path) => `${path}${room ? `${path.includes('?') ? '&' : '?'}room=${room}` : ''}`;

async function renderGrid() {
  const paths = TABLES.map((t) => link(`bestellen.html?t=${encodeURIComponent(t)}`));
  const svgs = await Promise.all(paths.map((p) => qrSvg(`${location.origin}/${p}`)));
  document.getElementById('grid').innerHTML = TABLES.map((t, i) => `
    <a class="t-card" href="${paths[i]}" target="_blank" rel="noopener">
      ${brand}
      <span class="t-num"><small>Tisch</small>${esc(t)}</span>
      <span class="t-qr">${svgs[i]}</span>
      <span class="t-steps-line">Scannen · Bestellen · Bezahlen</span>
      <span class="t-cta">Ohne Warteschlange. Wir bringen alles an Ihren Tisch.</span>
    </a>`).join('');
}
renderGrid();

document.getElementById('resetBtn').addEventListener('click', () => {
  if (!confirm('Alle Bestellungen und Ausverkauft-Markierungen löschen? Das gilt für alle verbundenen Geräte.')) return;
  resetDemo();
  const btn = document.getElementById('resetBtn');
  const label = btn.textContent;
  btn.textContent = 'Gelöscht ✓';
  setTimeout(() => { btn.textContent = label; }, 2000);
});

// ---------------------------------------------------------------- Mehrere Geräte (Live-Raum)
const liveBox = document.getElementById('live');
async function renderLive() {
  document.getElementById('kitchenLink').href = link('station.html?s=kueche');
  document.getElementById('barLink').href = link('station.html?s=bar');
  if (!room) {
    liveBox.innerHTML = `
      <p>Aktuell: <strong>nur dieser Browser</strong>. Für Handy + Tablets auf verschiedenen Geräten den Live-Modus starten.</p>
      <button type="button" class="o-btn o-btn-primary" id="liveStart">Live-Modus starten</button>`;
    document.getElementById('liveStart').addEventListener('click', () => setRoom(newRoomCode()));
    return;
  }
  const guestUrl = `${location.origin}/${link('bestellen.html?t=5')}`;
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
renderLive();
