// Demo-Übersicht: QR-Code je Tisch (druckbar) + Links zu den Tablets.

import QRCode from 'qrcode';
import {resetDemo} from './store.js';

const grid = document.getElementById('grid');
const countInput = document.getElementById('tableCount');

async function render() {
  const n = Math.max(1, Math.min(99, Number(countInput.value) || 12));
  const cards = [];
  for (let t = 1; t <= n; t++) {
    const url = `${location.origin}/bestellen.html?t=${t}`;
    const svg = await QRCode.toString(url, {type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: {dark: '#1f3529', light: '#ffffff'}});
    cards.push(`
      <a class="t-card" href="bestellen.html?t=${t}" target="_blank" rel="noopener">
        <span class="t-qr">${svg}</span>
        <span class="t-num">Tisch ${t}</span>
        <span class="t-cta">Scannen, bestellen, bezahlen</span>
      </a>`);
  }
  grid.innerHTML = cards.join('');
}

countInput.addEventListener('change', render);
document.getElementById('resetBtn').addEventListener('click', () => {
  resetDemo();
  document.getElementById('resetBtn').textContent = 'Gelöscht ✓';
});
render();
