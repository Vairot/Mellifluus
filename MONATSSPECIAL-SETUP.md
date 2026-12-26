# Monatsspecial — Setup (Sanity CMS)

Gets the Monatsspecial section on www.mellifluus.de editable by non-technical staff.
**→ YOU** = you run it. **→ Claude** = happens in the chat.

- **Sanity project:** `Cafe Mellifluus` — Project ID `nzfdq0wm`, dataset `production` (public)
- **Code:** merged into `main` (`build.js` pulls the posters on every build;
  `api/sanity-rebuild.js` receives the Sanity webhook and starts a rebuild)

## Progress

- [x] **A. Studio created** — `studio/` scaffolded with `npm create sanity`
- [x] **B. Form added + tested** — `monatsspecial` schema; one entry published
- [x] **D. Website connected** — `build.js` pulls posters from Sanity, downloads
      them into the site, writes `data/monatsspecial.json` (both gitignored)
- [ ] **C. Deploy the Studio + invite staff** ← you are here
- [x] **E0. Rebuild endpoint written** — `api/sanity-rebuild.js` (checks the Sanity
      signature, then calls the Vercel deploy hook)
- [ ] **E. Auto-rebuild on Publish** (deploy hook + 2 env vars in Vercel, webhook in Sanity)
- [ ] **F. Go live** (real poster in Sanity, test entries deleted)

---

## C. Deploy the Studio so staff can use it

**→ YOU**:

```bash
cd Mellifluus/studio   # the studio/ folder of this repo
npm install && npm run deploy
```

- when asked for a **studio hostname**, enter `mellifluus` (if taken, try
  `cafe-mellifluus`) → editor is then permanently at
  **https://<hostname>.sanity.studio**

**Invite staff** — [sanity.io/manage](https://www.sanity.io/manage) → project
**Cafe Mellifluus** → **Members** → **Invite members** → their email → role
**Editor** (not Administrator). They get an email, set up a login, then just use
the studio URL.

> Free plan = limited editor seats (last known: 3). Check under *Plan*.

---

## E. Auto-rebuild when staff hit Publish

How it works: staff Publish → Sanity sends a signed webhook to
`https://<site>/api/sanity-rebuild` → that function checks the signature and calls the
Vercel deploy hook → Vercel rebuilds, `build.js` downloads the posters → live in ~1–2 min.
The deploy hook URL stays secret in Vercel; unsigned requests are refused (401).

**→ YOU** — four steps:

### 1. Vercel deploy hook
[vercel.com](https://vercel.com) → project **mellifluus** → **Settings → Git → Deploy Hooks**
- Name: `Sanity Monatsspecial`  ·  Branch: `main`
- **Create** → copy the URL (`https://api.vercel.com/v1/integrations/deploy/prj_…/…`)

### 2. A shared secret
Make up a long random string (e.g. run `openssl rand -hex 32`, or use a password
generator). It goes into both Vercel and Sanity, nowhere else — not into the repo.

### 3. Vercel environment variables
Project **mellifluus** → **Settings → Environment Variables** → add both for **Production**:
- `VERCEL_DEPLOY_HOOK_URL` = the URL from step 1
- `SANITY_WEBHOOK_SECRET` = the secret from step 2

Then **Deployments → ⋯ on the latest → Redeploy** (env vars only apply to new deployments).

### 4. Sanity webhook
[sanity.io/manage](https://www.sanity.io/manage) → project **Cafe Mellifluus** →
**API → Webhooks → Create webhook**
- Name: `Rebuild website`
- URL: `https://mellifluus.vercel.app/api/sanity-rebuild` (or the own domain once it points to Vercel)
- Dataset: `production`  ·  Trigger on: **Create**, **Update**, **Delete**
- Filter: `_type == "monatsspecial"`  ·  HTTP method: `POST`
- **Secret:** the secret from step 2
- Save

**Test:** Publish any small change in the Studio. In Sanity the webhook's
**Attempts log** should show `200`, and in Vercel a new deployment appears within seconds.
- `401` → the secret in Sanity and `SANITY_WEBHOOK_SECRET` differ (or no redeploy after adding it)
- `500 not configured` → an env var is missing in Vercel
- `502` → the deploy hook URL is wrong or was deleted

> Simpler alternative (no secret): put the deploy hook URL itself into the Sanity
> webhook as its URL. Works the same, but anyone who learns the URL can trigger builds.

---

## F. Go live

**→ YOU** — in the Studio: make sure the real **Blackberry Tonic Matcha** poster
is uploaded and Published (a clean export looks better than a photo of the
printed flyer). Delete test entries.

**→ YOU** — check the website: the section shows the real poster under the hero.

---

## Everyday use (for staff)

1. **<hostname>.sanity.studio** → log in
2. **Monatsspecial** → **+** (new) or click an existing entry
3. Upload the poster (portrait ~1200×1600, same image as Instagram), write the
   description, optionally set **Anzeigen ab / bis**
4. **Publish** → live in 1–2 minutes
5. Remove an old special: delete it, or let **Anzeigen bis** pass

3+ active posters → auto-scrolling carousel. 1–2 → side by side. 0 → section hidden.
