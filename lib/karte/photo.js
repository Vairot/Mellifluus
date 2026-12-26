// Foto verbessern: Farbstich, Licht, Kontrast, Farbkraft, Schärfe. Rechnet nur mit den vorhandenen Bildpunkten,
// es wird nichts dazuerfunden: das Dessert sieht aus wie auf dem Teller, nur besser beleuchtet.
// data = RGBA (canvas ImageData.data), wird direkt geändert. brightness: -1 (dunkler) bis 1 (heller).

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;

function histogram(data) {
  const h = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) h[Math.round(luma(data[i], data[i + 1], data[i + 2]))]++;
  return h;
}
function percentile(h, share) {
  const goal = h.reduce((a, b) => a + b, 0) * share;
  let sum = 0;
  for (let v = 0; v < 256; v++) if ((sum += h[v]) >= goal) return v;
  return 255;
}

// Farbstich nur messen, wo es fast neutral und hell ist (Teller, Tisch). Gibt es das nicht, bleibt die Farbe:
// sonst würde ein Brownie in Nahaufnahme blau.
function whiteBalance(data, bright) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += 4) {
    const max = Math.max(data[i], data[i + 1], data[i + 2]), min = Math.min(data[i], data[i + 1], data[i + 2]);
    if (max > 250 || max < bright || (max - min) / max > 0.38) continue;
    r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
  }
  if (n < data.length / 4 * 0.03) return [1, 1, 1];
  const mean = (r + g + b) / 3;
  return [r, g, b].map((c) => 1 + (clamp(mean / c, 0.8, 1.25) - 1) * 0.7);
}

export function enhance(data, width, height, {brightness = 0} = {}) {
  const gain = whiteBalance(data, Math.max(90, percentile(histogram(data), 0.6)));
  for (let i = 0; i < data.length; i += 4) for (let c = 0; c < 3; c++) data[i + c] = clamp(data[i + c] * gain[c], 0, 255);

  // Tonwerte strecken und die Mitte aufhellen, beides begrenzt: dunkle Schokolade bleibt dunkel.
  const h = histogram(data);
  const lo = Math.min(percentile(h, 0.005), 24);
  const hi = Math.max(percentile(h, 0.995), 170);
  const mid = clamp((percentile(h, 0.5) - lo) / (hi - lo), 0.05, 0.95);
  const gamma = clamp(1 + (Math.log(0.48) / Math.log(mid) - 1) * 0.6, 0.65, 1.1) * 2 ** (-brightness * 0.8);
  const curve = new Float32Array(256);
  for (let v = 0; v < 256; v++) {
    const x = clamp((v - lo) / (hi - lo), 0, 1) ** gamma;
    curve[v] = 255 * (x + 0.12 * (x * x * (3 - 2 * x) - x)); // leichte S-Kurve
  }
  const light = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const before = luma(r, g, b);
    const l = curve[Math.round(before)];
    const max = Math.max(r, g, b);
    const sat = max ? (max - Math.min(r, g, b)) / max : 0;
    // Farbe wächst nur mit der Helligkeit mit, damit das Dessert seinen echten Farbton behält; blasse Farben etwas kräftiger.
    const k = Math.min(before ? l / before : 1, 1.8) * (1 + 0.15 * (1 - sat));
    data[i] = l + (r - before) * k; data[i + 1] = l + (g - before) * k; data[i + 2] = l + (b - before) * k;
    light[p] = l;
  }
  // Leicht schärfen (nur Helligkeit, damit keine Farbsäume entstehen).
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      const d = clamp(0.35 * (light[p] - (light[p - 1] + light[p + 1] + light[p - width] + light[p + width]) / 4), -12, 12);
      const i = p * 4;
      data[i] += d; data[i + 1] += d; data[i + 2] += d; // Uint8Clamped begrenzt selbst
    }
  }
}
