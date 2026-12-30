import { chromium } from "playwright";



const b = await chromium.launch();
const errors = [];
async function run(name, vp, dsf) {
  const p = await (await b.newContext({ viewport: vp, deviceScaleFactor: dsf, isMobile: vp.width < 800, hasTouch: vp.width < 800 })).newPage();
  p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto("http://127.0.0.1:4398/", { waitUntil: "networkidle" });
  await p.waitForTimeout(1100);
  const total = await p.evaluate(() => document.body.scrollHeight);
  let i = 0;
  for (let y = 0; y < total && i < 14; y += vp.height - 80, i++) {
    await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(450);
    await p.screenshot({ path: `/tmp/s/${name}-${String(i).padStart(2, "0")}.png` });
  }
  console.log(name, total, i);
}
await run("m", { width: 390, height: 844 }, 1);
await run("d", { width: 1280, height: 800 }, 1);
console.log("errors", errors);
await b.close(); 
