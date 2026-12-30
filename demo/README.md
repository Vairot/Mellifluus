# Website base

Start for a small business website in German: facts, opening hours, form, legal page skeletons and automatic checks. It has **no design on purpose**. The look comes from the client, so two clients never get the same page.

## Start a new order
1. Copy this folder (or use it as a GitHub template) and run `npm install`.
2. Fill in `src/data/business.ts`. Every page, the footer, the search data and the form read their facts from there. What is not confirmed stays `TODO: …`. Opening hours can have seasons, closures, special days and public holidays. The form takes its wording and fields from there too, and the way the answer comes (phone or mail) must be a required field. For bookings the visitor taps a day in a month calendar and then a time. `minNotice`, `maxDaysAhead` and the last time before closing are a real answer or `TODO: …` (shown on the page, limits nothing), never a guess.
3. If there is a `DESIGN.md` with a scorecard, give it to whoever builds before they build. Put three sketches in `sketch/` (plain HTML, pictures already cropped, as `<img>`), run `npm run abc -- sketch/a.html sketch/b.html sketch/c.html` and let the client pick from `abc.png`. It shows the first phone screen of each sketch plus one screen from the middle of the page, with a red line between them. Write its colours, fonts and spacing into `src/styles/look.css` and header and footer into `src/layouts/Site.astro`, and build the page in `src/pages/index.astro`. A menu or price list gets its own file in `src/data/`.
4. `npm run check` after every change. Pictures of all pages land in `.check/`. To see the page on another day, for example in a closure or another season: `npm run check -- --date 2027-07-06T11:00` (the search data still uses the real date).
5. Before anyone judges the look: `npm run check`, then `npm run sweep`. It scrolls the finished page at 11 screen sizes with motion on and lists covered or unreadable text, text off the side, endless motion and phone weight. `.check/sweep-*.png` shows the whole page at each size. Critics get screenshots of every scroll state, not only the first screen.
6. A film that follows the scroll: `npm run film -- clip.mp4` makes the frames, `src/lib/film.ts` plays them (markup, loop and large-text fallback are described at its top). Brand names on AI product frames are printed on with image code; never let the video model write text.
7. Launch: `live: true` in `business.ts`, merge, then `npm run live -- https://address`.

## What the check does
Opens every page at 320, 390, 820 and 1280 px and uses the form like a visitor.
- **FAIL** (blocks a release): page too wide, script errors, missing files, dead links, words broken in the middle, text at 200 % that makes the page too wide, opening hours that break over two lines, contrast and other serious accessibility faults, anything loaded from another company, a day or time in the calendar that is not possible, anything chosen before the visitor chose it, hours, phone or a closure missing without JavaScript, a missing `noindex` while `live` is false, a form that hides an error or claims arrival when nothing was sent, open facts when `live` is true.
- **LOOK** (a person decides): small tap areas, stretched pictures, typical AI design habits (`impeccable`, rule-based).

It cannot see whether the page is beautiful, whether a fact is true, whether the mail arrives, or how it feels on a real phone.

## Rules
- Facts only in `business.ts`. Opening hours are never typed into a page, and a sentence about booking rules comes from `ruleText` in `src/lib/hours.ts`, so page and form cannot contradict each other.
- No outside service before the visitor agrees, and each one gets its own section in `datenschutz.astro`. The base has no cookie banner because it needs none.
- Nothing is chosen for the visitor. Only a number of people may start with 1.
- After a closure or special day is added, build again: without JavaScript the page shows what was not over on the day of the build.
- The legal pages are skeletons. The owner or a lawyer approves them.
- `src/styles/base.css`, `src/lib`, `src/components` hold behaviour, not look. The calendar takes its colours from the variables in `look.css`. An improvement there goes back into the base.

## Looks already used
One line per client, so that nobody gets a copy: client, idea, type, ground colour.
- (none yet)
