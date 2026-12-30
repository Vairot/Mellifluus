// After a release: is the newest commit really online, and does the site work there?
// npm run live -- https://www.example.de
import { execSync } from "node:child_process";
import { chromium } from "playwright";

const url = process.argv[2];
if (!url) { console.error("Usage: npm run live -- https://address"); process.exit(1); }
const problems = [];
const wanted = execSync("git fetch -q origin main && git rev-parse origin/main").toString().trim();
const version = await fetch(new URL("/version.json", url), { cache: "no-store" }).then((r) => r.json()).catch(() => null);
if (!version) problems.push("version.json cannot be read");
else {
  if (version.commit !== wanted) problems.push(`online is commit ${version.commit.slice(0, 7)}, but main is ${wanted.slice(0, 7)}`);
  if (!version.live) problems.push("the online version is still marked as a test (live: false)");
}
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.on("pageerror", (e) => problems.push(`script error: ${e.message}`));
for (const path of ["/", "/impressum", "/datenschutz"]) {
  const response = await page.goto(new URL(path, url).href, { waitUntil: "networkidle" }).catch(() => null);
  if (!response?.ok()) problems.push(`${path} does not open`);
  else if (path === "/" && (await page.locator("meta[name=robots][content*=noindex]").count())) problems.push("the start page is hidden from search engines");
}
await browser.close();
console.log(problems.length ? `NOT OK\n- ${problems.join("\n- ")}` : `OK: ${url} runs ${wanted.slice(0, 7)}`);
console.log("Still to do by hand: send the form once and see the mail arrive; open the site on a real phone.");
process.exit(problems.length ? 1 : 0);
