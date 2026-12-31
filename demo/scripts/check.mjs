// Opens the built site in a real browser and uses it. Run with: npm run check
// As if it were another day, German time: npm run check -- --date 2027-07-06T11:00
// FAIL stops a release. LOOK is a lead for a person: fix it, or say why not.
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { chromium } from "playwright";
import { business } from "../src/data/business.ts";
import { holidays } from "../src/lib/holidays.ts";
import { addDays, berlin, namesSpan, nextSlot, spansOn, status, weeks } from "../src/lib/hours.ts";

process.env.TZ = "Europe/Berlin";
const at = process.argv.indexOf("--date");
const now = at < 0 ? new Date() : new Date(process.argv[at + 1]);
if (isNaN(now)) { console.error("Usage: npm run check -- --date 2027-07-06T11:00"); process.exit(1); }

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const shots = join(root, ".check");
const WIDTHS = [320, 390, 820, 1280];
const found = new Map();
const add = (level, text) => found.set(`${level} ${text}`, { level, text });
const fail = (text) => add("FAIL", text);
const look = (text) => add("LOOK", text);

const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".svg": "image/svg+xml", ".webp": "image/webp", ".avif": "image/avif", ".jpg": "image/jpeg", ".png": "image/png",
  ".woff2": "font/woff2", ".mp4": "video/mp4", ".xml": "application/xml", ".txt": "text/plain", ".ico": "image/x-icon",
};
function fileFor(path) {
  const base = join(dist, normalize(decodeURIComponent(path)));
  if (!base.startsWith(dist)) return null;
  return [base, `${base}.html`, join(base, "index.html")].find((f) => existsSync(f) && statSync(f).isFile()) ?? null;
}
const server = createServer((request, response) => {
  const file = fileFor(new URL(request.url, "http://x").pathname);
  response.writeHead(file ? 200 : 404, { "Content-Type": TYPES[extname(file ?? "")] ?? "application/octet-stream" });
  response.end(file ? readFileSync(file) : "not found");
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const origin = `http://127.0.0.1:${server.address().port}`;

const files = (dir) => readdirSync(dir, { recursive: true }).map(String);
const pages = files(dist).filter((f) => f.endsWith(".html"))
  .map((f) => `/${f.replaceAll("\\", "/").replace(/(^|\/)index\.html$/, "").replace(/\.html$/, "")}`);

rmSync(shots, { recursive: true, force: true });
mkdirSync(shots);
if (readFileSync(join(root, "src/styles/look.css"), "utf8").includes("LOOK-NOT-CHOSEN")) (process.env.STARTER === "true" ? console.log("note: starter has no look, as intended") : fail("src/styles/look.css: no look chosen yet"));

const browser = await chromium.launch();

const formAddress = business.form.endpoint;
async function open(path, width, testingForm = false) {
  const context = await browser.newContext({ viewport: { width, height: width < 800 ? 844 : 800 }, reducedMotion: "reduce", locale: "de-DE", timezoneId: "Europe/Berlin" });
  if (at > 0) await context.clock.setFixedTime(now);
  const page = await context.newPage();
  page.on("pageerror", (e) => fail(`${path}: script error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && path !== "/404" && !testingForm && fail(`${path}: console error: ${m.text()}`));
  page.on("response", (r) => r.status() >= 400 && r.url().startsWith(origin) && fail(`${path}: missing file ${new URL(r.url()).pathname}`));
  page.on("request", (r) => /^https?:/.test(r.url()) && !r.url().startsWith(origin) && !(testingForm && r.url().startsWith(formAddress)) && fail(`${path}: loads from another company without consent: ${new URL(r.url()).host}`));
  await page.goto(origin + path, { waitUntil: "networkidle" });
  // Pictures further down load late. Load them now, so that they are tested and visible in the screenshots.
  await page.evaluate(() => Promise.all([...document.images].map((i) => { i.loading = "eager"; return i.decode().catch(() => {}); })));
  return page;
}

const name = (path) => (path === "/" ? "start" : path.slice(1).replaceAll("/", "-"));
const LARGE_TEXT = { content: "html { font-size: 200% !important; }" }; // as visitors set it in the phone
const tooWide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const TIMES = String.raw`(?<![\d.])\d{1,2}([:.]\d\d)?( Uhr)?\s*(bis|–|-)\s*\d{1,2}[:.]\d\d(?![\d.])`;
/** Text that a line end cuts in two: words in headings and buttons (without a hyphen in the text), or "09:00 bis 12:00" anywhere. */
const cut = (page, pattern = String.raw`[\p{L}\d]+`, where = "h1, h2, h3, a, button, label") => page.evaluate(([pattern, where]) => {
  const found = [];
  for (const e of document.querySelectorAll(where)) {
    if (e.classList.contains("skip") || getComputedStyle(e).hyphens === "auto") continue;
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(); node; node = walk.nextNode())
      for (const word of node.data.matchAll(new RegExp(pattern, "gu"))) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        if (new Set([...range.getClientRects()].filter((r) => r.width).map((r) => Math.round(r.top))).size > 1) found.push(word[0]);
      }
  }
  return [...new Set(found)];
}, [pattern, where]);
async function checkTimes(page, where) {
  for (const t of await cut(page, TIMES, "body")) fail(`${where}: opening hours break over two lines: ${t}`);
}
/** Nothing may be chosen that the visitor did not choose. Only a number of people may start with 1. */
const preselected = (page) => page.evaluate(() => [
  ...[...document.querySelectorAll("form :is([type=radio], [type=checkbox])")].filter((e) => e.checked && !(e.name === "people" && e.value === "1")),
  ...[...document.querySelectorAll("form select")].filter((e) => e.value && !(e.name === "people" && e.value === "1")),
  ...[...document.querySelectorAll("form :is([type=date], [type=time])")].filter((e) => e.value),
  ...document.querySelectorAll("form [aria-pressed=true]"),
].map((e) => `${e.name || e.getAttribute("aria-label") || e.textContent} ${e.value ?? ""}`.trim()));

/** Buttons and links with less than 44 px of height to tap. Counts what really reacts: padding, ::before/::after, the label of a tick box. */
const smallTargets = (page) => page.evaluate(() => {
  const small = [...document.querySelectorAll("button, input, select, textarea, a, summary")].filter((e) => {
    const box = e.getBoundingClientRect();
    if (!box.width || !box.height || getComputedStyle(e).visibility === "hidden" || e.closest("[aria-hidden=true], .skip")) return false;
    if (e.tagName === "A" && getComputedStyle(e).display === "inline") return false;
    const labels = /^(checkbox|radio)$/.test(e.type) ? [...e.labels] : [];
    if ([e, ...labels].some((x) => x.getBoundingClientRect().height >= 43.5)) return false;
    e.scrollIntoView({ block: "center", behavior: "instant" });
    const { left, top, width, height } = e.getBoundingClientRect();
    const reacts = (dy) => e.contains(document.elementFromPoint(left + width / 2, top + height / 2 + dy));
    let tall = 0;
    for (const step of [-1, 1]) for (let dy = step; Math.abs(dy) < 44 && reacts(dy); dy += step) tall++;
    return tall < 42; // whole pixels only, so 44 px can count as 42
  }).map((e) => `<${e.tagName.toLowerCase()}> "${(e.innerText || e.getAttribute("aria-label") || e.id || "").trim().slice(0, 40)}"`);
  scrollTo({ top: 0, behavior: "instant" });
  return small;
});

const anchors = {};
const links = [];
async function checkPage(path) {
  for (const width of WIDTHS) {
    const page = await open(path, width);
    const seen = await page.evaluate(() => {
      const name = (e) => `<${e.tagName.toLowerCase()}> "${(e.innerText || e.getAttribute("aria-label") || e.id || "").trim().slice(0, 40)}"`;
      const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest("[aria-hidden=true]"); };
      const wide = document.documentElement.clientWidth;
      return {
        text: document.body.innerText,
        ids: [...document.querySelectorAll("[id]")].map((e) => e.id),
        links: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")),
        h1: document.querySelectorAll("h1").length,
        noindex: /noindex/.test(document.querySelector("meta[name=robots]")?.content ?? ""),
        description: document.querySelector("meta[name=description]")?.content ?? "",
        icon: !!document.querySelector("link[rel~=icon]"),
        overflow: document.documentElement.scrollWidth - wide,
        overflowers: [...document.querySelectorAll("body *")].filter((e) => shown(e) && e.getBoundingClientRect().right > wide + 1 && getComputedStyle(e).position !== "fixed").slice(0, 3).map(name),
        broken: [...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => i.getAttribute("src")),
        noAlt: [...document.images].filter((i) => !i.hasAttribute("alt")).map((i) => i.getAttribute("src")),
        blurry: [...document.images].filter((i) => i.naturalWidth && !/\.svg/.test(i.currentSrc) && i.clientWidth > i.naturalWidth * 1.15).map((i) => i.getAttribute("src")),
      };
    });
    if (seen.overflow > 0) fail(`${path} at ${width} px: page is ${seen.overflow} px too wide ${seen.overflowers.join(", ")}`);
    await checkTimes(page, `${path} at ${width} px`);
    seen.broken.forEach((s) => fail(`${path}: picture does not load: ${s}`));
    if (width === 390) {
      anchors[path] = new Set(seen.ids);
      links.push(...seen.links.map((href) => ({ path, href })));
      if (seen.h1 !== 1) fail(`${path}: ${seen.h1} main headings (h1), should be 1`);
      if (!business.live && !seen.noindex) fail(`${path}: no noindex although live is false`);
      if (business.live && path === "/" && seen.noindex) fail("/: noindex although live is true");
      for (const what of await preselected(page)) fail(`${path}: already chosen before the visitor did anything: ${what}`);
      if (!seen.description) fail(`${path}: no description for search engines`);
      if (/TODO|lorem ipsum/i.test(seen.text)) (business.live ? fail : look)(`${path}: open fact on the page: ${seen.text.match(/(TODO|lorem ipsum).{0,50}/gi).join(" | ")}`);
      if (!seen.icon) look(`${path}: no favicon`);
      seen.noAlt.forEach((s) => fail(`${path}: picture without alt text: ${s}`));
      const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      axe.violations.forEach((v) => (["serious", "critical"].includes(v.impact) ? fail : look)(`${path}: ${v.help} (${v.nodes.length}×, ${v.nodes[0].target})`));
    }
    if (width === 390 || width === 1280) {
      await page.screenshot({ path: join(shots, `${name(path)}-${width}-first.png`) });
      (await cut(page)).forEach((w) => fail(`${path} at ${width} px: word breaks in the middle: ${w}`));
    }
    if (width >= 390) seen.blurry.forEach((s) => look(`${path} at ${width} px: picture is stretched: ${s}`));
    await page.screenshot({ path: join(shots, `${name(path)}-${width}.png`), fullPage: true });
    if (width === 390) (await smallTargets(page)).forEach((s) => look(`${path}: lower than 44 px on a phone: ${s}`));
    if (width !== 820) {
      await page.addStyleTag(LARGE_TEXT);
      const wide = await tooWide(page);
      if (wide > 0) fail(`${path} at ${width} px: with text at 200 % the page is ${wide} px too wide`);
      await checkTimes(page, `${path} at ${width} px with text at 200 %`);
      await page.screenshot({ path: join(shots, `${name(path)}-${width}-bigtext.png`), fullPage: true });
    }
    await page.context().close();
  }
}

// ---------- the form, used like a visitor ----------
const f = business.form;
const today = berlin(now).date;
const known = (rule, otherwise) => (typeof rule === "number" ? rule : otherwise); // a TODO limits nothing
const notice = { days: 0, minutes: 0, ...(typeof f.minNotice === "object" && f.minNotice) };
const ahead = known(f.maxDaysAhead, 365);
const beforeClosing = known(f.lastBookingMinutesBeforeClosing, 0);
/** Days that are surely far enough ahead and still inside the booking period. */
const first = Math.max(2, notice.days, Math.ceil(notice.minutes / 1440) + 1);
const days = Array.from({ length: Math.max(0, ahead - first + 1) }, (_, i) => addDays(today, first + i));
/** Read straight from business.ts, so that a mistake in hours.ts does not hide itself. */
const surelyClosed = (d) => business.closures.some((c) => d >= c.from && d <= c.to)
  || (business.specialDays[d] ? !business.specialDays[d].length : !!business.holidays && !business.holidays.hours.length && holidays(Number(d.slice(0, 4)), business.holidays.state).includes(d));
async function checkForm(path) {
  const open390 = async (status) => {
    const page = await open(path, 390, true);
    const sent = [];
    if (business.form.endpoint)
      await page.route((url) => url.href.startsWith(business.form.endpoint), (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ status, json: {}, headers: { "access-control-allow-origin": "*" } }); });
    return { page, sent };
  };
  const errors = (page) => page.locator("[data-form] .error:not(:empty)").count();
  const result = (page) => page.locator("[data-result]");
  const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const send = (page) => page.locator("[data-form] button[type=submit]").click();
  const booking = business.form.kind === "booking";
  const lastStarts = (d) => spansOn(business, d).map(([from, to]) => [minutesOf(from), minutesOf(to) - beforeClosing]).filter(([from, last]) => last >= from);
  const openDay = days.find((d) => lastStarts(d).length);
  if (booking && !openDay) return fail(`${path}: no day can be booked within ${ahead} days`);
  const button = (page, d) => page.locator(`[data-days] [data-day="${d}"]`);
  const times = (page) => page.locator("[data-times] input").evaluateAll((all) => all.map((i) => i.value));
  const chosenTime = (page) => page.locator("[data-times] input:checked").evaluateAll((all) => all.map((i) => i.value).join());
  const shownMonth = (page) => page.locator("[data-month]").getAttribute("data-month");
  /** Turns the pages of the calendar. false = the calendar ends before that month. */
  const turnTo = async (page, month) => {
    for (let shown = await shownMonth(page); shown !== month; shown = await shownMonth(page)) {
      const turn = page.locator(`[data-turn="${shown < month ? 1 : -1}"]`);
      if (await turn.isDisabled()) return false;
      await turn.click();
    }
    return true;
  };
  const pickDay = async (page, d) => { await turnTo(page, d.slice(0, 7)); await button(page, d).click({ timeout: 2000 }).catch(() => fail(`${path}: the open day ${d} cannot be tapped`)); };
  const fill = async (page) => {
    await page.locator("[data-form] [name=name]").fill("Test Person");
    // Optional fields stay empty: that must be enough.
    if (f.email !== "none") await page.locator("[data-form] [name=email]").fill(f.email === "required" ? "test@example.com" : "");
    if (f.phone !== "none") await page.locator("[data-form] [name=phone]").fill(f.phone === "required" ? "0571 000000" : "");
    if (booking) {
      await pickDay(page, openDay);
      await page.locator("[data-times] input").first().check({ timeout: 2000 }).catch(() => fail(`${path}: no time can be chosen on ${openDay}`));
    }
    await page.locator("[data-form] [name=message]").fill("Automatischer Test");
  };

  const contrast = async (page, state) => {
    const axe = await new AxeBuilder({ page }).include("[data-form]").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    axe.violations.filter((v) => ["serious", "critical"].includes(v.impact)).forEach((v) => fail(`${path}, form with ${state}: ${v.help} (${v.nodes[0].target})`));
  };

  let { page, sent } = await open390(200);
  await send(page);
  if (!(await errors(page))) fail(`${path}: empty form shows no error`);
  await contrast(page, "errors");
  await page.screenshot({ path: join(shots, "form-errors-390.png"), fullPage: true });
  await fill(page);
  if (await errors(page)) fail(`${path}: form still shows an error after correct input: ${await page.locator("[data-form] .error").allInnerTexts()}`);
  const summary = (await page.locator("[data-form] [role=alert]").allInnerTexts()).join(" ").trim();
  if (summary) fail(`${path}: error summary stays after correct input: ${summary}`);
  await contrast(page, "a chosen day and time");
  for (const [field, value] of [["email", "12"], ["phone", "12"], ["phone", "0571 12345 abc"]].filter(([x]) => f[x] !== "none")) {
    await fill(page);
    await page.locator(`[data-form] [name=${field}]`).fill(value);
    await send(page);
    if (!(await errors(page))) fail(`${path}: form accepts a wrong ${field}: ${value}`);
  }
  if (booking) {
    // Every day of the calendar: can it be tapped exactly when the rules allow it?
    const enabled = [];
    for (let month = today.slice(0, 7); await turnTo(page, month); month = addDays(`${month}-15`, 30).slice(0, 7))
      enabled.push(...await page.locator("[data-day]:enabled").evaluateAll((all) => all.map((e) => e.dataset.day)));
    for (const d of enabled) {
      const why = surelyClosed(d) || !lastStarts(d).length ? "a closed day" : d < addDays(today, notice.days) ? "a day after the notice period" : d > addDays(today, ahead) ? "a day too far ahead" : "";
      if (why) fail(`${path}: ${why} can be tapped in the calendar: ${d}`);
    }
    for (const d of days) if (lastStarts(d).length && !enabled.includes(d)) fail(`${path}: the open day ${d} cannot be tapped`);
    // One day for every different set of opening hours: other seasons, holidays and special days included.
    const kinds = new Map(days.filter((d) => enabled.includes(d)).map((d) => [JSON.stringify(spansOn(business, d)), d]));
    for (const d of kinds.values()) {
      await pickDay(page, d);
      const offered = await times(page);
      const wrong = offered.filter((t) => !lastStarts(d).some(([from, last]) => minutesOf(t) >= from && minutesOf(t) <= last));
      if (wrong.length) fail(`${path}: not possible on ${d} (open ${spansOn(business, d).join(" and ") || "never"}), but offered: ${wrong.join(", ")}`);
      if (!offered.length) fail(`${path}: no time offered on the open day ${d}`);
    }
    // A fresh page: a tapped day must not bring a time with it, and the quick button fills both.
    const fresh = (await open390(200)).page;
    await pickDay(fresh, openDay);
    if (await chosenTime(fresh)) fail(`${path}: a time is already chosen when the visitor has only tapped a day: ${await chosenTime(fresh)}`);
    const next = nextSlot(business, f, now);
    if (next && !(at < 0 && next.date === today)) { // today the next time can change while the check runs
      const quick = fresh.locator("[data-next]");
      if (!(await quick.innerText()).includes(`${next.time} Uhr`)) fail(`${path}: the quick button does not say ${next.time}`);
      await quick.click();
      if (!(await button(fresh, next.date).getAttribute("aria-pressed") === "true" && await chosenTime(fresh) === next.time)) fail(`${path}: the quick button does not fill in ${next.date}, ${next.time}`);
    }
    await fresh.context().close();
  }
  for (const width of [320, 390]) {
    const large = await open(path, width, true);
    await large.addStyleTag(LARGE_TEXT);
    await send(large);
    if (booking) await pickDay(large, openDay);
    const wide = await tooWide(large);
    if (wide > 0) fail(`${path} at ${width} px: the used form with text at 200 % is ${wide} px too wide`);
    await checkTimes(large, `${path} at ${width} px, form with text at 200 %`);
    await large.screenshot({ path: join(shots, `form-${width}-bigtext.png`), fullPage: true });
    await large.context().close();
  }
  if (sent.length) fail(`${path}: a wrong form was sent`);
  await fill(page);
  await send(page);
  await page.locator("[data-sent]").waitFor({ timeout: 5000 }).catch(() => fail(`${path}: no confirmation after sending`));
  await page.screenshot({ path: join(shots, "form-sent-390.png") });
  const said = await page.locator("[data-sent]").innerText();
  if (!f.endpoint && (!/nichts gesendet/i.test(said) || /danke|angekommen|erhalten|eingegangen|bestätig|melden uns/i.test(said) || said.includes(f.sent) || said.includes(f.next)))
    fail(`${path}: nothing was sent, but the form says: ${said.replace(/\s+/g, " ")}`);
  if (business.form.endpoint && sent.length !== 1) fail(`${path}: form sent ${sent.length} times instead of once`);
  await page.context().close();

  if (business.form.endpoint) {
    ({ page } = await open390(500));
    await fill(page);
    await send(page);
    await result(page).filter({ hasText: business.phone || business.email }).waitFor({ timeout: 5000 })
      .catch(() => fail(`${path}: when sending fails, the visitor gets no other way to reach the business`));
    if (!(await page.locator("[data-form] [name=name]").inputValue())) fail(`${path}: input is lost when sending fails`);
    await page.context().close();
  } else (business.live ? fail : look)("the form has no address to send to");
}

for (let i = 0; i < pages.length; i += 3) await Promise.all(pages.slice(i, i + 3).map(checkPage));
for (const { path, href } of links) {
  if (/^(https?:)?\/\//.test(href)) { if (!href.startsWith("https://")) look(`${path}: link without https: ${href}`); continue; }
  if (/^mailto:/.test(href)) { if (!/^mailto:\S+@\S+\.\S+$/.test(href) && business.live) fail(`${path}: broken mail link ${href}`); continue; }
  if (/^tel:/.test(href)) { if (!/^tel:\+\d{6,15}$/.test(href)) fail(`${path}: phone link must look like tel:+49571…: ${href}`); continue; }
  const [target, hash] = [href.split(/[?#]/)[0], href.split("#")[1]];
  const clean = (target || path).replace(/(.)\/$/, "$1");
  if (!fileFor(clean)) fail(`${path}: dead link ${href}`);
  else if (hash && anchors[clean] && !anchors[clean].has(hash)) fail(`${path}: jump link goes nowhere: ${href}`);
}
for (const need of ["/impressum", "/datenschutz"])
  for (const path of pages) if (!links.some((l) => l.path === path && l.href.replace(/\/$/, "") === need)) fail(`${path}: no link to ${need}`);

// ---------- without JavaScript ----------
{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
  const page = await context.newPage();
  const text = {};
  for (const path of pages) {
    await page.goto(origin + path);
    text[path] = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    if (await page.locator("[data-form]").count()) {
      if (await page.locator("[data-form]").isVisible()) fail(`${path} without JavaScript: the form is shown but cannot work`);
      if (!text[path].includes(business.phone || business.email)) fail(`${path} without JavaScript: neither phone nor mail instead of the form`);
    }
    if (path === "/") await page.screenshot({ path: join(shots, "start-390-nojs.png"), fullPage: true });
  }
  const somewhere = (what) => Object.values(text).some((t) => t.includes(what));
  const buildDay = berlin(new Date()).date;
  const german = (d) => d.split("-").reverse().join(".");
  for (const [from, to] of weeks(business).flatMap((w) => Object.values(w.hours).flat())) if (!Object.values(text).some((t) => namesSpan(t, from, to))) fail(`without JavaScript: opening hours ${from} bis ${to} are not on the page`);
  if (business.phone && !somewhere(business.phone)) fail("without JavaScript: the phone number is not on the page");
  for (const c of business.closures) if (c.to >= buildDay && !somewhere(german(c.to))) fail(`without JavaScript: the closure until ${german(c.to)} is not on the page`);
  for (const d of Object.keys(business.specialDays)) if (d >= buildDay && !somewhere(german(d))) fail(`without JavaScript: the special day ${german(d)} is not on the page`);
  await context.close();
}

if (business.form.kind !== "none") {
  const probe = await browser.newPage();
  const withForm = [];
  for (const path of pages) { await probe.goto(origin + path); if (await probe.locator("[data-form]").count()) withForm.push(path); }
  await probe.close();
  if (!withForm.length) fail("business.ts asks for a form, but no page has one");
  await Promise.all(withForm.map(checkForm));
}
await browser.close();

if (business.live) {
  const facts = f.kind === "booking" ? business : { ...business, form: { ...f, minNotice: 0, maxDaysAhead: 0, lastBookingMinutesBeforeClosing: 0 } };
  if (JSON.stringify(facts).includes("TODO")) fail("src/data/business.ts still has a TODO");
  if (business.url.includes("example.invalid")) fail("src/data/business.ts: url is not set");
}
if (!weeks(business).some((w) => Object.values(w.hours).some((spans) => spans.length))) look("no opening hours in business.ts");
for (const x of business.seasons) for (const d of [x.from, x.to]) if (!/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d)) fail(`season must be given as "MM-DD": ${d}`);
for (const c of business.closures) if (c.from > c.to) fail(`closure ends before it starts: ${c.from}`);

// ---------- design habits (rule-based, no AI) ----------
for (const args of [["src"], ["--viewport", "390x844", `${origin}/`]]) {
  const run = await new Promise((done) =>
    execFile("npx", ["impeccable", "detect", "--json", ...args], { cwd: root, env: { ...process.env, DO_NOT_TRACK: "1" }, maxBuffer: 1e7, timeout: 90000 },
      (error, stdout, stderr) => done({ error, stdout, stderr })));
  try {
    const list = JSON.parse(run.stdout);
    for (const f of Array.isArray(list) ? list : list.findings ?? []) look(`design habit: ${f.name ?? f.antipattern ?? f.rule ?? f.id}: ${String(f.snippet ?? f.detail ?? f.description ?? "").slice(0, 90)}`);
  } catch { look(`design check did not run for ${args.at(-1)}: ${(run.stderr || run.error?.message || "").slice(0, 120)}`); }
}
server.close();

const list = [...found.values()].sort((a, b) => a.level.localeCompare(b.level));
list.forEach((f) => console.log(`${f.level}  ${f.text}`));
const failed = list.filter((f) => f.level === "FAIL").length;
console.log(`\nTime of the check: ${now.toLocaleString("de-DE")}. Status line: ${status(business, now) || "none"}`);
console.log(`${pages.length} pages, ${WIDTHS.length} widths: ${failed} FAIL, ${list.length - failed} LOOK. Pictures: .check/`);
process.exit(failed ? 1 : 0);
