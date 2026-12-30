import { chromium } from "playwright";
const b = await chromium.launch(); const errs = [];
for (const [w, h, m, tag] of [[390, 844, true, "m"], [1280, 800, false, "d"]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: m, hasTouch: m });
  const p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (x) => x.type() === "error" && errs.push(x.text()));
  await p.goto("http://127.0.0.1:4398/", { waitUntil: "networkidle" }); await p.waitForTimeout(1500);
  await p.screenshot({ path: `/tmp/s/${tag}-0.png` });
  let i = 1;
  for (const sel of ["#karte", "#special", "#raum", "#zeiten", "#reservieren", ".foot"]) {
    await p.evaluate((sel) => document.querySelector(sel).scrollIntoView({ behavior: "instant" }), sel); await p.waitForTimeout(800);
    await p.screenshot({ path: `/tmp/s/${tag}-${i++}.png` });
  }
  await p.evaluate(() => scrollTo({ top: 0, behavior: "instant" })); await p.locator('[data-open="matcha"]').click(); await p.waitForTimeout(900);
  await p.screenshot({ path: `/tmp/s/${tag}-7.png` });
  await c.close();
}
console.log("errors", errs); await b.close();
