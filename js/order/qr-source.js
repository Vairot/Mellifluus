// Demo-Start: ein QR-Aufsteller je Tisch (druckbar) + Links zu den Tablets.
// Der QR-Code enthält die Tischnummer, damit das Personal weiß, wohin es die Bestellung bringt.

import QRCode from 'qrcode';
import {TABLES} from '../../lib/order/tables.js';
import {resetDemo} from './store.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));

Promise.all(TABLES.map((t) => QRCode.toString(`${location.origin}/bestellen.html?t=${encodeURIComponent(t)}`,
  {type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: {dark: '#1f3529', light: '#ffffff'}})))
  .then((svgs) => {
    document.getElementById('grid').innerHTML = TABLES.map((t, i) => `
      <a class="t-card" href="bestellen.html?t=${encodeURIComponent(t)}" target="_blank" rel="noopener">
        <span class="t-num">Tisch ${esc(t)}</span>
        <span class="t-qr">${svgs[i]}</span>
        <span class="t-cta">Scannen, bestellen, bezahlen.<br>Wir bringen alles an Ihren Tisch.</span>
      </a>`).join('');
  });

document.getElementById('resetBtn').addEventListener('click', () => {
  resetDemo();
  document.getElementById('resetBtn').textContent = 'Gelöscht ✓';
});
