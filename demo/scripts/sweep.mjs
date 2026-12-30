// Scrolls a finished page at many screen sizes, motion on, and reports what a reviewer would find by eye.
// Run: npm run sweep -- [dist | a folder with index.html | https://address] [path]
// LOOK is a lead: open .check/sweep-*.png and decide. It cannot judge beauty or see what a picture shows.
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright";

const SIZES = [[360, 640], [390, 844], [430, 932], [844, 390], [768, 1024], [820, 1180], [1024, 768], [1024, 1024], [1280, 800], [1440, 900], [1920, 1080]];
const PHONE_BUDGET = { load: 1.5e6, scrolled: 4e6 };

const target = process.argv[2] ?? "dist";
let origin = target.replace(/\/$/, "");
let server;
if (!/^https?:/.test(target)) {
  const root = resolve(target);
  if (!existsSync(join(root, "index.html"))) { console.error(`No index.html in ${root}. Build first.`); process.exit(1); }
  const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".avif": "image/avif", ".woff2": "font/woff2", ".mp4": "video/mp4", ".webm": "video/webm" };
  server = createServer((request, response) => {
    const base = join(root, normalize(decodeURIComponent(new URL(request.url, "http://x").pathname)));
    const file = base.startsWith(root) && [base, `${base}.html`, join(base, "index.html")].find((f) => existsSync(f) && statSync(f).isFile());
    response.writeHead(file ? 200 : 404, { "Content-Type": TYPES[extname(file || "")] ?? "application/octet-stream" });
    response.end(file ? readFileSync(file) : "not found");
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${server.address().port}`;
}
const path = process.argv[3] ?? "/";
const out = resolve(".check");
mkdirSync(out, { recursive: true });

const found = new Map(); // message -> sizes
const look = (text, size) => (found.get(text) ?? found.set(text, new Set()).get(text)).add(size);
const browser = await chromium.launch();
const helper = await browser.newPage(); // decodes screenshots and builds the sheets

/** Every line of text on screen, what covers it, and its colour. */
const textLines = () => {
  const lines = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const paints = (e) => /^(IMG|VIDEO|CANVAS|svg)$/i.test(e.tagName) || [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())
    || !/rgba\(.*, 0\)|transparent/.test(getComputedStyle(e).backgroundColor);
  const seen = (e) => { let o = 1; for (; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; };
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const el = node.parentElement;
    if (!node.data.trim() || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest("[aria-hidden=true], .skip, select, option")) continue;
    if (seen(el) < 0.5) continue; // fading in or out
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.width < 4 || r.height < 8 || r.bottom <= 0 || r.top >= innerHeight) continue;
      const label = `"${node.data.trim().replace(/\s+/g, " ").slice(0, 40)}"`;
      // Visually hidden helper text (1 px box, clipped) is not on screen.
      const box = el.getBoundingClientRect();
      if (box.width < 4 || box.height < 4) break;
      const cut = r.right > innerWidth + 2 || r.left < -2;
      const y = r.top + r.height / 2;
      const over = new Set();
      let covered = 0, inside = 0;
      for (let i = 1; i <= 7; i++) {
        const x = r.left + (r.width * i) / 8;
        if (x < 0 || x >= innerWidth || y < 0 || y >= innerHeight) continue;
        inside++;
        for (const top of document.elementsFromPoint(x, y)) {
          if (top === el || el.contains(top) || top.contains(el)) break;
          if (paints(top) && seen(top) >= 0.3 && getComputedStyle(top).visibility !== "hidden") { covered++; over.add(`<${top.tagName.toLowerCase()}${top.className && typeof top.className === "string" ? "." + top.className.split(" ")[0] : ""}>`); break; }
        }
      }
      const s = getComputedStyle(el);
      lines.push({
        label, cut, covered: covered >= 2, over: [...over].join(" "), inside,
        rect: [r.left, r.top, r.width, r.height], color: (s.webkitTextFillColor || s.color),
        large: parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && Number(s.fontWeight) >= 700),
      });
    }
  }
  return lines;
};

/** Share of the pixels behind a line of text against which its colour is too weak. */
const weak = (png, lines) => helper.evaluate(async ([png, lines]) => {
  const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
  const canvas = new OffscreenCanvas(image.width, image.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  return lines.map(({ rect: [x, y, w, h], color, large }) => {
    const rgb = color.match(/[\d.]+/g)?.slice(0, 4).map(Number);
    if (!rgb || !/^rgb/.test(color) || rgb[3] === 0) return 0; // gradient text and other colour spaces: left to the eye
    const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y + h * 0.2));
    const width = Math.min(image.width - x0, Math.ceil(w)), height = Math.min(image.height - y0, Math.ceil(h * 0.6));
    if (width < 1 || height < 1) return 0;
    const data = ctx.getImageData(x0, y0, width, height).data;
    let bad = 0, all = 0;
    for (let i = 0; i < data.length; i += 4 * 3) {
      const back = [data[i], data[i + 1], data[i + 2]];
      const front = rgb[3] === undefined ? rgb : back.map((v, k) => v + (rgb[k] - v) * rgb[3]);
      const [a, b] = [lum(front.slice(0, 3)), lum(back)].sort((p, q) => q - p);
      all++;
      if ((a + 0.05) / (b + 0.05) < (large ? 3 : 4.5)) bad++;
    }
    return bad / all;
  });
}, [png, lines]);

async function sweep([width, height]) {
  const size = `${width}x${height}`;
  const phone = Math.min(width, height) < 600;
  const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, locale: "de-DE", timezoneId: "Europe/Berlin" });
  const page = await context.newPage();
  let bytes = 0;
  const reading = [];
  page.on("response", (r) => reading.push(r.body().then((b) => (bytes += b.length), () => {})));
  page.on("pageerror", (e) => look(`script error: ${e.message}`, size));
  await page.goto(origin + path, { waitUntil: "networkidle" });
  await page.waitForTimeout(2000); // entrance motion
  await Promise.all(reading);
  const atLoad = bytes;
  const endless = await page.evaluate(() => [...new Set(document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getTiming().iterations === Infinity)
    .map((a) => a.animationName ?? a.id ?? "script animation"))]);
  endless.forEach((n) => look(`moves for ever: ${n} (does the visitor need that?)`, size));
  const shots = [];
  let previous = -1;
  for (let step = 0; step < 24; step++) {
    const top = await page.evaluate((y) => { scrollTo({ top: y, behavior: "instant" }); return scrollY; }, step * height * 0.75);
    if (top <= previous) break;
    previous = top;
    await page.waitForTimeout(900);
    shots.push((await page.screenshot({ type: "jpeg", quality: 60 })).toString("base64"));
    // pointer-events:none would hide a covering element from elementsFromPoint
    const probe = await page.addStyleTag({ content: "*, *::before, *::after { pointer-events: auto !important; }" });
    const lines = await page.evaluate(textLines);
    await probe.evaluate((e) => e.remove());
    const hide = await page.addStyleTag({ content: "* { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; transition: none !important; }" });
    const behind = (await page.screenshot({ scale: "css" })).toString("base64");
    await hide.evaluate((e) => e.remove());
    const share = await weak(behind, lines);
    lines.forEach((l, i) => {
      if (l.cut) look(`text runs off the side: ${l.label}`, size);
      // A line half under a fixed bar is normal while scrolling; report only what is well inside the screen.
      const middle = l.rect[1] > height * 0.12 && l.rect[1] + l.rect[3] < height * 0.88;
      if (l.covered && (middle || top === 0)) look(`text is covered: ${l.label} by ${l.over}`, size);
      else if (share[i] > 0.2 && (middle || top === 0)) look(`hard to read on what is behind it: ${l.label}`, size);
    });
  }
  await page.waitForLoadState("networkidle");
  await Promise.all(reading);
  if (width === 390) {
    if (atLoad > PHONE_BUDGET.load) look(`heavy first load on a phone: ${(atLoad / 1e6).toFixed(1)} MB (aim under ${PHONE_BUDGET.load / 1e6})`, size);
    if (bytes > PHONE_BUDGET.scrolled) look(`heavy page on a phone: ${(bytes / 1e6).toFixed(1)} MB after scrolling (aim under ${PHONE_BUDGET.scrolled / 1e6})`, size);
    console.log(`Phone weight: ${(atLoad / 1e6).toFixed(2)} MB at load, ${(bytes / 1e6).toFixed(2)} MB after scrolling.`);
  }
  await context.close();
  const sheet = await browser.newPage({ viewport: { width: 1600, height: 600 } });
  const tile = width > height ? 390 : 250;
  await sheet.setContent(`<body style="margin:0;padding:8px;background:#f0f;display:flex;flex-wrap:wrap;gap:8px">${shots.map((s) => `<img style="width:${tile}px" src="data:image/jpeg;base64,${s}">`).join("")}</body>`);
  await sheet.screenshot({ path: join(out, `sweep-${size}.png`), fullPage: true });
  await sheet.close();
}

for (let i = 0; i < SIZES.length; i += 3) await Promise.all(SIZES.slice(i, i + 3).map(sweep));
await browser.close();
server?.close();
for (const [text, sizes] of found) console.log(`LOOK  ${text}  [${[...sizes].join(", ")}]`);
console.log(`\n${SIZES.length} screen sizes: ${found.size} LOOK. Screens in .check/sweep-*.png`);
