// Foto-Fenster: Ausschnitt schieben und zoomen, Vorher/Nachher vergleichen. Alles rechnet auf dem Gerät.

import {enhance} from '../../lib/karte/photo.js';

const ORIGINAL_MAX = 2400; // längste Seite des aufbewahrten Originals
const PREVIEW = 600; // Breite der Vorschau in Bildpunkten, damit Schieben flüssig bleibt
const OUTPUT = 1200;

const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), {width: Math.round(w), height: Math.round(h)});
const toBlob = (canvas, quality) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Das Foto konnte nicht gespeichert werden.'))), 'image/jpeg', quality);
});

async function loadImage(url) {
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch { throw new Error('Dieses Foto lässt sich nicht öffnen. Bitte ein anderes wählen (JPG oder PNG).'); }
  return img;
}

// Hintergrund beruhigen: der Rand wird weich, die Mitte mit dem Dessert bleibt unberührt.
function softenEdges(canvas) {
  const {width: w, height: h} = canvas;
  const soft = canvasOf(w, h);
  let from = canvas;
  for (const div of [4, 10, 20, 10, 4]) { // stufenweise klein und wieder groß = weich, geht in jedem Browser
    const step = canvasOf(w / div, h / div);
    step.getContext('2d').drawImage(from, 0, 0, step.width, step.height);
    from = step;
  }
  const ctx = soft.getContext('2d');
  ctx.drawImage(from, 0, 0, w, h);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.translate(w / 2, h / 2);
  ctx.scale(w / 2, h / 2);
  const hole = ctx.createRadialGradient(0, 0, 0.85, 0, 0, 1.2);
  hole.addColorStop(0, 'rgba(0,0,0,1)');
  hole.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hole;
  ctx.fillRect(-1, -1, 2, 2);
  canvas.getContext('2d').drawImage(soft, 0, 0);
}

// ratio = Breite / Höhe des Ausschnitts. source: Datei oder Adresse des gespeicherten Originals.
export async function openPhoto(source, ratio) {
  const url = typeof source === 'string' ? source : URL.createObjectURL(source);
  const img = await loadImage(url);
  // Das Original wird nur verkleinert, sonst nicht verändert.
  const scale = Math.min(1, ORIGINAL_MAX / Math.max(img.naturalWidth, img.naturalHeight));
  const original = canvasOf(img.naturalWidth * scale, img.naturalHeight * scale);
  original.getContext('2d').drawImage(img, 0, 0, original.width, original.height);
  if (typeof source !== 'string') URL.revokeObjectURL(url);

  const view = {x: 0.5, y: 0.5, zoom: 1, brightness: 0, soft: true, better: true};

  function crop() {
    const base = Math.min(original.width, original.height * ratio);
    const w = base / view.zoom, h = w / ratio;
    view.x = Math.min(1 - w / 2 / original.width, Math.max(w / 2 / original.width, view.x));
    view.y = Math.min(1 - h / 2 / original.height, Math.max(h / 2 / original.height, view.y));
    return {x: view.x * original.width - w / 2, y: view.y * original.height - h / 2, w, h};
  }
  function render(canvas, width) {
    const c = crop();
    canvas.width = width;
    canvas.height = Math.round(width / ratio);
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(original, c.x, c.y, c.w, c.h, 0, 0, canvas.width, canvas.height);
    if (!view.better) return;
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    enhance(pixels.data, canvas.width, canvas.height, view);
    ctx.putImageData(pixels, 0, 0);
    if (view.soft) softenEdges(canvas);
  }
  return {
    view,
    preview: (canvas) => {
      if (view.better) { render(canvas, PREVIEW); return; }
      // Original: ganzes Foto ohne Zuschnitt (z. B. ein fertiges Poster).
      canvas.width = PREVIEW;
      canvas.height = Math.round(PREVIEW * original.height / original.width);
      canvas.getContext('2d').drawImage(original, 0, 0, canvas.width, canvas.height);
    },
    // dx, dy = Anteil der Vorschau, um den der Finger geschoben hat
    move: (dx, dy) => { const c = crop(); view.x -= dx * c.w / original.width; view.y -= dy * c.h / original.height; crop(); },
    // Nie größer als der Ausschnitt wirklich hergibt.
    result: async () => {
      if (!view.better) return null;
      const canvas = canvasOf(1, 1);
      render(canvas, Math.round(Math.min(OUTPUT, Math.max(PREVIEW, crop().w))));
      return toBlob(canvas, 0.88);
    },
    original: () => toBlob(original, 0.9),
  };
}
