// Screenshots of the three sketches: first phone screen, a middle screen and desktop.
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".woff2": "font/woff2", ".mp4": "video/mp4" };
const server = createServer(async (q, r) => { try { const p = join("sketch", decodeURIComponent(q.url.split("?")[0])); const d = await readFile(p); r.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream" }); r.end(d); } catch { r.writeHead(404); r.end(); } }).listen(4321);
const browser = await chromium.launch();
for (const n of process.argv.slice(2)) {
  for (const [tag, viewport, dpr] of [["m", { width: 390, height: 844 }, 2], ["d", { width: 1280, height: 800 }, 1]]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: dpr, hasTouch: tag === "m", isMobile: tag === "m" });
    const errors = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text())); page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`http://localhost:4321/${n}.html`, { waitUntil: "networkidle" });
    await page.waitForTimeout(2600);
    await page.screenshot({ path: `.check/${n}-${tag}-1.png` });
    const h = await page.evaluate(() => document.documentElement.scrollHeight);
    let i = 2;
    for (const f of tag === "m" ? [0.2, 0.34, 0.5, 0.66, 0.85] : [0.45]) {
      await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), (h - viewport.height) * f);
      await page.waitForTimeout(900);
      await page.screenshot({ path: `.check/${n}-${tag}-${i++}.png` });
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    console.log(n, tag, "height", h, "overflow", wide, errors.join(" | "));
    await page.close();
  }
}
await browser.close(); server.close();
