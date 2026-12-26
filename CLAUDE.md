# Mellifluus website

One-page German site for a halal specialty coffee café in Minden. Plain HTML/CSS/JS on Vercel, no framework.
Details are in `README.md`, the Monatsspecial (Sanity) in `MONATSSPECIAL-SETUP.md`. Keep facts there and only rules here.

## Commands
- `npm install`, then `npm run dev` (build + http://localhost:3000)
- `npm run build` after every change to `js/script-source.js`, and commit the result

## Rules
- **Merging to `main` puts the site live.** Work on a branch, open a pull request, and merge only when Vairot says so.
- Never edit `js/script.js`: it is generated from `js/script-source.js`. If it conflicts in a merge, run the build again.
- Text on the site is German (formal "Sie"). Commit messages and pull requests are in English.
- Never invent a price, dish, allergen, opening hour or legal detail. If two places contradict each other, ask.
- Change the existing look only when asked. Put design ideas in the reply, not in the code.
- Nothing may load from another company's server before the visitor agrees in the cookie banner. Fonts stay self-hosted. A new service also needs an entry in `datenschutz.html`.
- Never send the reservation form for real while testing: it mails the café. Intercept the request to Web3Forms.
- Prices are written `2,50`, with a comma and without €.

## One fact, several places
- **Opening hours:** in `index.html` the JSON-LD block, the hours list, the reservation note and the footer; the footers of `impressum.html` and `datenschutz.html`; the booking check in `js/script-source.js`.
- **Closure (Betriebsurlaub):** only `data-from` / `data-to` on `#closureNotice` in `index.html`. All wording is generated.

## Before you say it is done
Open the page at 390 px and 1280 px, check the browser console, and use what you changed.
