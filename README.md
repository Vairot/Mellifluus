# Mellifluus – Website

Static one-page business-card website for Mellifluus (Specialty Coffee, 100% Halal — Kampstraße 7, 32423 Minden).

## Folder structure

```
Mellifluus/
├── index.html              Main page (hero, menu, map, hours, reservation form)
├── danke.html               Thank-you page shown after a reservation is submitted
├── datenschutz.html         Privacy policy (Datenschutzerklärung)
├── impressum.html           Legal notice (Impressum, § 5 DDG)
├── api/
│   └── sanity-rebuild.js    Vercel Function: Sanity webhook → rebuild (see MONATSSPECIAL-SETUP.md)
├── css/
│   ├── style.css            All site styling
│   └── fonts.css            Self-hosted fonts (@font-face)
├── js/
│   └── script.js            Mobile nav, menu tabs, form date validation
├── assets/
│   ├── fonts/                Playfair Display + Karla (.woff2)
│   ├── images/
│   │   └── logo/             mellifluus-logo.jpg
│   └── video/
│       └── hero-background.mp4   Full-bleed hero background loop
└── materiarls/                Original raw files as provided — kept for reference only,
                                not used by the live site. Safe to delete once you've
                                confirmed everything needed was copied into assets/.
```

The menu (`#speisekarte` in `index.html`) is hand-coded HTML/CSS styled to match the
original photographed menu cards (cream card with a double hairline frame,
gold/green wave corners, dotted price leaders between item names and prices) — it's no longer built from the
`assets/images/menu/*.jpg` photos, so prices/items can be edited directly in the
markup with no risk of stale or blurry scans. Those source photos still live under
`materiarls/images/Menu/` for reference if you ever need to re-check an item.

## Running locally

### Setup

First, install dependencies:

```bash
npm install
```

### Development

```bash
npm run dev
```

This bundles `js/script-source.js` (with Speed Insights) into `js/script.js` via
`npm run build`, then serves the folder on `http://localhost:3000`.

To just rebuild the bundle without serving (e.g. before committing), run
`npm run build` on its own.

**Note:** If you modify `js/script-source.js`, run `npm run build` again to rebuild the bundle.

## Reservation form

The form on the Reservierung section sends to [Web3Forms](https://web3forms.com), which
forwards submissions straight to **info@mellifluus.de** — no backend/server needed.
(It used FormSubmit until October 2026, when formsubmit.co went down.)

**Access key:** the hidden `access_key` field in `index.html` ties the form to that
inbox. A key is created on [web3forms.com](https://web3forms.com) by entering the
inbox address (no account or password) and is emailed there. It is meant to be
public in the HTML — it can only send to the inbox it was created for.

Notes:
- The form submits via `fetch` (`js/script.js`) instead of a plain HTML POST and
  redirects to `danke.html` itself on success, so the guest stays on our site
  instead of landing on Web3Forms' result page.
- If Web3Forms is unreachable or answers `success: false`, the guest is not sent
  to `danke.html`. Instead the form shows a `mailto:` link to the address in the
  form's `data-mailto` attribute, with the reservation details pre-filled, so no
  booking is lost.
- **Booking times:** guests can book from opening until 30 minutes before that day's
  closing time, with the shorter hours on public holidays in NRW. To change the limit,
  edit `LAST_BOOKING_BEFORE_CLOSING` (minutes) in `js/script-source.js`. If the opening
  hours change, edit `CLOSING_TIMES` / `HOLIDAY_CLOSING_TIME` there as well as the hours
  in `index.html`. Then run `npm run build`.
- The script formats the reservation email (free plan: content only, not the
  layout): the subject shows the booking at a glance
  (`Reservierung: Fr, 30.10. · 12:30 Uhr · 2 Personen · Name`), the date gets its
  weekday, the booking details come first, and empty fields are left out.
- Spam: Web3Forms runs a server-side spam check, plus a hidden `botcheck`
  checkbox (honeypot) catches basic bots.
- Free plan: 250 submissions per month.
- The guest only sees the on-page `danke.html` thank-you — there's no follow-up
  confirmation email to them (Web3Forms' autoresponder is a paid Pro feature).
- To switch the recipient address, create a new access key for the new address,
  put it in `access_key`, and update `data-mailto` on the form.

## Betriebsurlaub (closure notice)

A popup in the middle of the screen (`#closureNotice` in `index.html`, dimmed backdrop, **OK** button)
announces a closure, a matching note appears under "Öffnungszeiten" in the reservation section, and the
form blocks those days.

- **Only the two dates are set**, as `data-from` / `data-to` on `#closureNotice` (first and last closed
  day, `YYYY-MM-DD`, inclusive; both empty = off). `js/script-source.js` shows the popup and the note until
  the last closed day is over — then everything disappears by itself.
- **All wording is generated from the dates**: `[data-closure-range]` becomes e.g. "vom 25. bis 30. November"
  (with the year when the break crosses New Year), `[data-closure-reopen]` the first open day after it,
  e.g. "Mittwoch, 2. Dezember" (a Tuesday is skipped, as it is the Ruhetag).
- **The popup appears on every visit/page load.** OK, Escape or a click on the backdrop closes it for that
  page view only; nothing is stored in the browser. The reservation note stays.
- The cookie banner is shown at the same time and stays on top (higher `z-index`). On phones the popup
  centres in the space above it (`padding-bottom` while `#cookieBanner` exists) so they don't overlap.
- **The reservation form stays fully usable.** Only the closed days are refused: picking one of them shows a
  red text box under the date/time row (`#closureWarning`, with the vacation dates) and the browser's
  message "Vom 25. bis 30. November sind wir im Betriebsurlaub …"; the form can't be sent with such a date.
  All other days (before and after the break) can be booked as usual.
- This is a browser-side check like the Tuesday rule — there is no backend behind the form that could
  enforce it.
- **Next closure:** set `data-from` / `data-to` in `index.html` and deploy — nothing else to edit, no JS rebuild.
  After the break, the dates can stay (it is off once they are past) or be cleared.

## Analytics

### Web Analytics

`js/script-source.js` injects Vercel's vanilla-JS Web Analytics snippet
(`/_vercel/insights/script.js`) at runtime — not the `@vercel/analytics` package/its
`/next` import, since there's no framework build here beyond the esbuild bundling step.
It's only injected after a visitor accepts "Alle akzeptieren" in the cookie banner (see
"Cookie consent & legal pages" below), and it's inert on any host other than Vercel; it
only reports data once the site is deployed there with **Web Analytics** enabled for the
project in the Vercel dashboard.

### Speed Insights

The site includes Vercel Speed Insights via the `@vercel/speed-insights` package, which
is bundled into `js/script.js` during the build process. This tracks real-user performance
metrics (Core Web Vitals) and requires:

1. **Enabling Speed Insights** in your Vercel project dashboard (under the Speed Insights section)
2. **Deploying to Vercel** — the tracking script will be available at `/_vercel/speed-insights/*` after deployment

Speed Insights will only collect data when deployed on Vercel with the feature enabled. It remains
inactive during local development and on other hosting platforms.

## Cookie consent & legal pages

`datenschutz.html` (privacy policy) and `impressum.html` (legal notice) are linked from every
page's footer, alongside a "Cookie-Einstellungen" button. The consent logic lives in
`js/script-source.js`:

- On first visit, a banner (bottom of the page) asks visitors to accept all or essential-only.
  The choice is stored in `localStorage` under `mellifluus-consent` (`"all"` or `"essential"`)
  so they aren't asked again, and can be changed anytime via the footer's "Cookie-Einstellungen".
- Only if a visitor accepts "Alle akzeptieren" are the Google Maps embed and Vercel Web
  Analytics/Speed Insights actually loaded. Otherwise the map stays a click-to-load placeholder
  (clicking it loads the map for that visit only, independent of the general banner choice) and
  the two Vercel scripts are never injected.
- The fonts (Playfair Display, Karla) are self-hosted: `css/fonts.css` + `assets/fonts/*.woff2`.
  No page contacts Google for fonts, so they need no consent (see `datenschutz.html` §7).

**Before going live, edit the placeholders:**
- The controller name/address/email in `datenschutz.html` and `impressum.html` (currently
  "Mellifluus", Kampstraße 7, 32423 Minden, `info@mellifluus.de`) — confirm that inbox actually
  exists and is monitored.
- The `<!-- TODO (Betreiber): ... -->` comment near the top of `impressum.html`: if Mellifluus
  operates as a sole proprietorship, German law (§ 5 DDG) expects the owner's full name too, and
  a VAT ID/Handelsregister number should be added if you have one.

## Things to double check before going live

- **Video codec**: the original phone export (`materiarls/Background.MP4`) is HEVC
  (H.265), which is why the hero video wouldn't autoplay in Safari and would freeze
  after the first loop in Chromium-based browsers — support for HEVC in `<video>` is
  inconsistent across browsers/hardware. `assets/video/hero-background.mp4` has been
  re-encoded to H.264 (`ffmpeg -c:v libx264 -profile:v high -pix_fmt yuv420p -movflags
  +faststart`, audio stripped since the tag is muted anyway), which autoplays and
  loops reliably everywhere. This also dropped the file from ~38 MB to ~2.2 MB. If you
  ever replace this clip with a new export, re-encode it to H.264 the same way rather
  than dropping in a raw phone recording.
- **Video resolution**: the source clip is 1080×608, and the hero stretches it
  full-bleed across the whole viewport (`object-fit: cover` on `.hero-video`), so on
  very large screens it can look softly upscaled — that's inherent to the source
  footage, not a bug. A higher-resolution export would sharpen it further.
- **Map**: the embedded Google Map points at "Kampstraße 7, 32423 Minden" via a plain
  search query (no API key required). Verify the pin lands on the right building.
- **Menu content**: prices/items are typed out in `index.html` (matched against the
  original menu photos). If the café changes prices or items, edit the relevant
  `<li class="menu-item">` block directly — search for the item name.
