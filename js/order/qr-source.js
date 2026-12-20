// Demo-Start: Service-Variante wählen (A/B/C), Tablets öffnen, QR-Aufsteller (druckbar).
// A: ein QR-Code je Tisch (mit Tischnummer). B und C: ein QR-Code für alle Tische.

import QRCode from 'qrcode';
import {TABLES} from '../../lib/order/tables.js';
import {MODES} from '../../lib/order/modes.js';
import {subscribe, setMode, resetDemo} from './store.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const qrSvg = (url) => QRCode.toString(url, {type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: {dark: '#1f3529', light: '#ffffff'}});
const SHARED_COPIES = 4;
// Kopf jeder Karte: Logo + Name, wie auf der Website.
const brand = `<span class="t-brand"><img src="assets/images/logo/mellifluus-logo.jpg" alt="" width="34" height="34">Mellifluus</span>`;

let shown = null;

async function renderGrid(mode) {
  const grid = document.getElementById('grid');
  if (mode === 'tisch') {
    const svgs = await Promise.all(TABLES.map((t) => qrSvg(`${location.origin}/bestellen.html?t=${encodeURIComponent(t)}`)));
    grid.innerHTML = TABLES.map((t, i) => `
      <a class="t-card" href="bestellen.html?t=${encodeURIComponent(t)}" target="_blank" rel="noopener">
        ${brand}
        <span class="t-num"><small>Tisch</small>${esc(t)}</span>
        <span class="t-qr">${svgs[i]}</span>
        <span class="t-steps-line">Scannen · Bestellen · Bezahlen</span>
        <span class="t-cta">Ohne Warteschlange. Wir bringen alles an Ihren Tisch.</span>
      </a>`).join('');
  } else {
    const svg = await qrSvg(`${location.origin}/bestellen.html`);
    const cta = mode === 'nummer'
      ? 'Scannen, bestellen, bezahlen.<br>Ihr Handy meldet sich, dann bitte an der Theke abholen.'
      : 'Scannen, bestellen, bezahlen.<br>Bitte die Tischnummer vom Schild eingeben.';
    grid.innerHTML = Array.from({length: SHARED_COPIES}, (_, i) => `
      <a class="t-card${i ? ' t-copy' : ''}" href="bestellen.html" target="_blank" rel="noopener">
        ${brand}
        <span class="t-num t-num-text">Hier bestellen</span>
        <span class="t-qr">${svg}</span>
        <span class="t-steps-line">Scannen · Bestellen · Bezahlen</span>
        <span class="t-cta">${cta}</span>
      </a>`).join('');
  }
}

function render(mode) {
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

document.getElementById('modes').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (b) setMode(b.dataset.mode);
});

document.getElementById('resetBtn').addEventListener('click', () => {
  resetDemo();
  document.getElementById('resetBtn').textContent = 'Gelöscht ✓';
});
