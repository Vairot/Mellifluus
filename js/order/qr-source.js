// Demo-Start: der eine QR-Code für alle Tische (druckbar als Tischaufsteller) + Links zu den Tablets.

import QRCode from 'qrcode';
import {resetDemo} from './store.js';

const COPIES_PRINTED = 6; // ein A4-Blatt voller Tischaufsteller

const url = `${location.origin}/bestellen.html`;
QRCode.toString(url, {type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: {dark: '#1f3529', light: '#ffffff'}})
  .then((svg) => {
    const card = (i) => `
      <a class="t-card${i ? ' print-only' : ''}" href="bestellen.html" target="_blank" rel="noopener">
        <span class="t-num">Hier bestellen</span>
        <span class="t-qr">${svg}</span>
        <span class="t-cta">Scannen, bestellen, bezahlen.<br>Mit Ihrer Abholnummer holen Sie alles an der Theke ab.</span>
      </a>`;
    document.getElementById('grid').innerHTML = Array.from({length: COPIES_PRINTED}, (_, i) => card(i)).join('');
  });

document.getElementById('resetBtn').addEventListener('click', () => {
  resetDemo();
  document.getElementById('resetBtn').textContent = 'Gelöscht ✓';
});
