// Puts first screens side by side for the client: npm run abc -- sketch/a.html sketch/b.html sketch/c.html
// Each one shows the first phone screen (390 x 844), a red line, and one screen from the middle of the page. Sketches live in sketch/ (not in git).
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const files = process.argv.slice(2);
if (files.length < 2) { console.error("Usage: npm run abc -- sketch/a.html sketch/b.html sketch/c.html"); process.exit(1); }
const browser = await chromium.launch();
const pictures = await Promise.all(files.map(async (file) => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(resolve(file)).href, { waitUntil: "networkidle" });
  const screens = [await page.screenshot()];
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  if (height > 844) {
    await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), Math.max(844, (height - 844) / 2));
    await page.waitForTimeout(800); // late pictures and scroll effects
    screens.push(await page.screenshot());
  }
  return screens.map((s) => s.toString("base64"));
}));
const sheet = await browser.newPage({ viewport: { width: 40 + files.length * 430, height: 1800 }, deviceScaleFactor: 2 });
await sheet.setContent(`<body style="margin:0;padding:20px;background:#e4e4e4;font:700 28px sans-serif;display:flex;gap:40px;position:relative;width:max-content">
  <div style="position:absolute;left:0;right:0;top:${20 + 48 + 844}px;border-top:3px dashed #c00"></div>
  ${pictures.map((p, i) => `<div><div style="height:48px">${"ABCDEF"[i]}</div>${p.map((s) => `<img width="390" style="display:block" src="data:image/png;base64,${s}">`).join("")}</div>`).join("")}</body>`);
await sheet.locator("body").screenshot({ path: "abc.png" });
await browser.close();
console.log("abc.png is ready");
