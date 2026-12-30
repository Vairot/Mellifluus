import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".woff2": "font/woff2", ".mp4": "video/mp4" };
const server = createServer(async (q, r) => { try { const p = join("sketch", q.url.split("?")[0]); const d = await readFile(p); r.writeHead(200, { "content-type": types[extname(p)] ?? "application/octet-stream" }); r.end(d); } catch { r.writeHead(404); r.end(); } }).listen(4322);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text())); page.on("pageerror", (e) => errors.push(e.message)); page.on("response", (r) => r.status() >= 400 && errors.push(r.status() + " " + r.url()));
await page.goto("http://localhost:4322/index.html", { waitUntil: "networkidle" });
const frame = () => page.frameLocator("iframe");
console.log("lamp", await frame().locator(".lamp").evaluate((e) => e.style.rotate));
await page.getByRole("button", { name: "B · Matcha" }).click(); await page.waitForTimeout(800);
await frame().locator(".swap").tap(); await page.waitForTimeout(700);
console.log("B swap", await frame().locator("#tn").textContent());
await frame().getByRole("tab", { name: "Speisen" }).tap();
console.log("B tab", await frame().locator('[data-list="s"]').isVisible(), await frame().locator('[data-list="m"]').isVisible());
await page.screenshot({ path: ".check/try-b.png" });
await page.getByRole("button", { name: "C · Honig" }).click(); await page.waitForTimeout(1500);
const f = page.frames().find((x) => x.url().endsWith("c.html"));
console.log("video playing", await f.evaluate(() => { const v = document.querySelector("video"); return !v.paused && v.currentTime > 0; }));
for (const p of [0.02, 0.4, 0.7, 0.98]) {
  await f.evaluate((p) => { const s = document.querySelector(".film"); scrollTo({ top: s.offsetTop + (s.offsetHeight - innerHeight) * p, behavior: "instant" }); }, p);
  await page.waitForTimeout(700);
  console.log("film", p, await f.evaluate(() => document.querySelector(".words p.on b").textContent + " " + document.querySelector("canvas").toDataURL().length));
}
console.log("errors", errors);
await browser.close(); server.close();
