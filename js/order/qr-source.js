// Tisch-QR-Aufsteller (druckbar, ein Code je Tisch) und Links zu den Tablets.

import QRCode from 'qrcode';
import {TABLES} from '../../lib/order/tables.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const qrSvg = (url) => QRCode.toString(url, {type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: {dark: '#1f3529', light: '#ffffff'}});
// Kopf jeder Karte: Logo + Name, wie auf der Website.
const brand = `<span class="t-brand"><img src="assets/images/logo/mellifluus-logo.jpg" alt="" width="34" height="34">Mellifluus</span>`;

async function renderGrid() {
  const paths = TABLES.map((t) => `bestellen.html?t=${encodeURIComponent(t)}`);
  const svgs = await Promise.all(paths.map((p) => qrSvg(`${location.origin}/${p}`)));
  document.getElementById('grid').innerHTML = TABLES.map((t, i) => `
    <a class="t-card" href="${paths[i]}" target="_blank" rel="noopener">
      ${brand}
      <span class="t-num"><small>Tisch</small>${esc(t)}</span>
      <span class="t-qr">${svgs[i]}</span>
      <span class="t-steps-line">Scannen · Bestellen · Bezahlen</span>
      <span class="t-cta">Ohne Warteschlange. Wir bringen alles an Ihren Tisch.</span>
      <span class="t-cta">Specialty Coffee · 100% Halal</span>
    </a>`).join('');
}
renderGrid();

// Die QR-Codes zeigen auf die Adresse, unter der diese Seite gerade offen ist.
if (location.hostname !== 'www.mellifluus.de') {
  const note = document.getElementById('originNote');
  note.hidden = false;
  note.textContent = `Achtung: Diese Codes führen zu ${location.host}. Zum Aufstellen im Café diese Seite auf www.mellifluus.de öffnen und dort drucken.`;
}
