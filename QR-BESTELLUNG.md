# Bestellen am Tisch (QR)

Jeder Tisch hat einen eigenen QR-Code (`bestellen.html?t=5`). Der Gast bestellt am Handy und bezahlt digital oder bar. Die Küche sieht nur
Speisen, die Bar nur Getränke; beide tippen „Starten“ und „Fertig“. Der Service-Bildschirm zeigt je Tisch, was bereit ist,
auch getrennt (Getränke schon fertig, Essen noch in Arbeit); der Service bringt es hin und tippt „serviert“.

## Getrennt zahlen

Alle an einem Tisch scannen denselben QR-Code, jede Person auf dem eigenen Handy oder reihum auf einem. Ein Schritt je
Bildschirm, wie am Bestell-Terminal: Name (höchstens 20 Zeichen) → Karte → Prüfen → zwei große Knöpfe
**Bar bezahlen (beim Service)** / **Digital bezahlen** (Fenster mit Trinkgeld; im Testmodus dazu Apple Pay, Google Pay, PayPal und Karte mit erfundenen Daten, auf der echten Seite wählt man bei Stripe) → Bestellnummer mit Stand „Bezahlt“ oder „Noch zu bezahlen“.
„Mehr bestellen“ zeigt die Namen, die auf diesem Handy heute an diesem Tisch bestellt haben, plus „Neuer Name“. Jeder Name
hat seinen eigenen Warenkorb. „Zurück“ und die Zurück-Taste gehen einen Schritt zurück, Neuladen bleibt auf dem Schritt.

- Der Name steht auf den Bons von Küche, Bar und Service, damit alles an die richtige Person geht.
- Barzahlung geht **sofort** in Küche und Bar, also wird gekocht, bevor kassiert ist. Wer geht, ohne zu zahlen, hat schon gegessen.
- **Schalter „erst kassieren“:** Mit `ORDER_CASH_FIRST=1` (Vercel → Environment Variables, neu deployen) geht eine Bar-Bestellung erst
  nach „Bezahlt“ in Küche und Bar. Bis dahin steht beim Gast „Wartet auf Zahlung“ und „Kassieren (Bar)“ oben am
  Service-Bildschirm (mit Ton). Ohne die Variable bleibt alles wie oben. Welche Regel gilt, entscheidet der Küchenchef.
- Der Service-Bildschirm listet unter „Kassieren (Bar)“ je Tisch und Name, was offen ist (alle Positionen aus allen Bestellungen, eine Summe), mit Tischsumme. „Bezahlt“ hakt genau
  die angezeigten Bestellungen ab, „Zurücknehmen“ korrigiert einen Fehltipp (15 Minuten lang). Offenes bleibt auch nach dem
  Servieren stehen, allerdings nur **bis Mitternacht**: vor Ladenschluss prüfen, dass die Liste leer ist.
- „Bezahlt“ auf dem Bildschirm ist **keine Kassenbuchung**: der Service muss jede Barzahlung zusätzlich in Kasse/TSE buchen.
- **Trinkgeld** gibt es nur bei digitaler Zahlung (bar bekommt es der Service direkt). Es ist freiwillig und nicht vorausgewählt (Keins, 1 €, 2 €, 10 % oder eigener Betrag, höchstens 50 €). Es steht
  getrennt von Positionen, Summe und MwSt.; bei Stripe als eigene Position.
- Die Texte zur Zahlart stehen in `lib/order/pay.js`.

## Wenn beim Bezahlen etwas schiefgeht

| Fall | Was passiert |
| --- | --- |
| Gast bricht auf der Stripe-Seite ab oder geht zurück | Die Bezahlseite wird geschlossen, der Warenkorb bleibt. |
| Artikel wird „ausverkauft“ oder Bestellen wird pausiert, während jemand bezahlt | Offene Bezahlseiten werden geschlossen. War schon bezahlt und der Artikel ist aus: nichts geht in die Küche, der **ganze** Betrag wird erstattet. |
| Zahlung kommt erst nach Ladenschluss (über 15 Minuten) oder am nächsten Tag an | Ebenso: nicht gemacht, Geld zurück. |
| Zweimal bezahlt | Eine Bestellung, die zweite Zahlung wird erstattet. |
| Stripe-Webhook kommt spät, doppelt oder gar nicht | Das Handy fragt nach, dazu prüft der Service-Bildschirm jede Minute die offenen Zahlungen. Nichts entsteht doppelt. |
| Tisch wird freigegeben, während bezahlt wird | Die Bestellung zählt für die Gäste, die jetzt dort sitzen. |

Jede Erstattung steht am Service-Bildschirm unter „Nicht gemacht, Geld zurück“ (Tisch, Name, Betrag, Grund), bis jemand
„Erledigt“ tippt (auch über Nacht); der Gast sieht den Hinweis auf seinem Handy. Steht dort „ERSTATTUNG OFFEN“, hat Stripe die
Rückzahlung noch nicht angenommen: der Service-Bildschirm versucht es jede Minute wieder. Klappt es nicht, im Stripe-Dashboard
von Hand erstatten und erst dann „Erledigt“ tippen.

## Service rufen

Der Gast tippt auf der Bestellseite „Service rufen“ (z. B. zum Zahlen oder für eine Frage). Am Service-Bildschirm erscheint
der Tisch mit Wartezeit und Ton, der Service tippt „Erledigt“; bis dahin steht beim Gast „Service ist gerufen“. Je Tisch gibt
es nur einen offenen Ruf, er verfällt nach 4 Stunden. Rufen geht auch bei pausiertem Bestellen, aber nicht außerhalb der
Öffnungszeiten und nur, wenn die Bestellung freigeschaltet ist (siehe „Einrichten“).

## Tisch frei

Der Service-Bildschirm zeigt unter „Tische“, wie viele frei sind. Ein Tisch wird mit der ersten Bestellung (oder einem Ruf)
besetzt, ohne Handy mit „Besetzen“. Gehen die Gäste: „Tisch frei“ (mit Nachfrage, wenn noch etwas offen ist). Die Handys
dieser Gäste vergessen Namen, Warenkorb und Bestellungen. Unbezahltes und nicht Serviertes bleibt als „vorherige Gäste“
stehen (wie alles Offene nur bis Mitternacht). 15 Minuten lang „Zurücknehmen“, solange niemand Neues da ist. Gelöscht wird nichts.

Grenze: Wer früher dort saß und die Adresse behält, kann den Tisch neu öffnen und bestellen; der gedruckte QR-Code ist
immer derselbe und kann das nicht verhindern.

## Seiten

| Seite | Wofür |
| --- | --- |
| `bestellen.html?t=5` | Gast: Name, Karte, Prüfen, Bezahlen, Live-Status, Bestellübersicht |
| `station.html?s=kueche` / `?s=bar` | Küche / Bar: Starten / Fertig, Ausverkauft, Bestellungen pausieren, Ton, Summe der offenen Positionen |
| `station.html?s=service` | Service: Tisch groß, Essen und Getränke mit Stand, „serviert“, Service-Rufe, Bestellungen pausieren, Ton |
| `qr.html` | Tisch-Aufsteller drucken (auf www.mellifluus.de öffnen, damit die Codes stimmen) |

Alle Bildschirme zeigen oben die Zahl der offenen Bestellungen und die längste Wartezeit. Der Ton ist auf neuen Bildschirmen an
und wiederholt sich alle 2 Minuten, solange Neues (Küche/Bar) oder Fertiges (Service) unberührt ist. Nach dem Laden erlaubt der
Browser Ton erst nach einem Tippen; dann steht unten „Für den Ton einmal tippen“. Vollständig Serviertes verschwindet nach 15 Minuten.

Tische stehen in `lib/order/tables.js` (derzeit 1 bis 12; ändern, dann `npm run build`). Bestellnummern beginnen jeden Tag bei 101.

## Einrichten (in Vercel, Project Settings)

1. **Datenbank:** Storage → Marketplace → Upstash Redis verbinden (setzt `KV_REST_API_URL` und `KV_REST_API_TOKEN` selbst).
   Ohne Datenbank nimmt die Seite auf Vercel keine Bestellungen an.
2. **`STAFF_KEY`:** ein zufälliger Schlüssel für die Bildschirme, mindestens 16 Buchstaben und Ziffern
   (z. B. `openssl rand -hex 16`). Niemand muss ihn eintippen: auf jedem Bildschirm einmal den privaten Link öffnen
   und als Lesezeichen speichern:
   `https://<Adresse>/station.html?s=kueche#key=<STAFF_KEY>` und `…?s=bar#key=<STAFF_KEY>` und `…?s=service#key=<STAFF_KEY>` (Bildschirme ohne Anmeldung).
   Wer den Link kennt, kann Bestellungen abhaken und das Bestellen pausieren, also nicht weitergeben.
   Ist er doch bekannt geworden: `STAFF_KEY` ändern, neu deployen, neue Links öffnen.
3. **Zahlung**, eines davon:
   - `STRIPE_SECRET_KEY` = `sk_test_…` (Stripe-Testmodus, Karte 4242 4242 4242 4242; nur für Preview, auf der echten Seite wirkungslos), dazu in Stripe einen Webhook auf
     `https://<Adresse>/api/stripe-webhook` mit `checkout.session.completed` und `checkout.session.async_payment_succeeded`
     anlegen und dessen Geheimnis als `STRIPE_WEBHOOK_SECRET` eintragen.
   - `ORDER_TEST_PAYMENT=1` (wirkt nur in der Vorschau, nie auf der echten Seite): Bestellen ohne Abbuchung, deutlich als Testmodus markiert.
4. Vorschau und echte Seite bekommen **getrennte Datenbanken**, und in Vercel sind die System-Variablen freigegeben
   („Automatically expose System Environment Variables“), sonst hält sich die echte Seite für einen lokalen Test.
5. Neu deployen.

Ohne Punkt 3 steht auf der Bestellseite „bitte an der Theke bestellen“.

## Lokal

```
npm install
npm run dev     # zeigt die Links (Gäste und Bildschirme), Testzahlung
npm test        # Regeln des Bestell-Servers
```

## Technik

- `lib/order/server.js`: Speicher (Upstash Redis über REST, ohne Zusatzpaket), Nummern, Schlüssel-Prüfung, Status.
- `api/order.js` (Gäste), `api/staff.js` (Tablets), `api/stripe-webhook.js`. Preise, Ausverkauft, Pause und Tisch prüft immer der Server.
- Dieselbe Bestellung kann nicht doppelt entstehen (Schlüssel pro Warenkorb); bezahlt wird erst mit Stripes Bestätigung.
- Handys und Tablets fragen regelmäßig nach (Tablets alle 4 Sekunden). Bestellungen werden nach 30 Tagen gelöscht.
- Kosten Datenbank: Upstash hat 500.000 Befehle pro Monat gratis; drei dauernd offene Tablets brauchen mehr
  (grob 3 Millionen), im Bezahltarif rund 0,20 $ je 100.000, also wenige Dollar im Monat.

## Vor dem echten Betrieb (Inhaber)

| Was | Wer |
| --- | --- |
| Vercel-Tarif: der Gratis-Tarif „Hobby“ ist nur für nicht-kommerzielle Nutzung, fürs Café braucht es „Pro“ | Inhaber |
| Upstash-Datenbank und Stripe-Konto auf den Namen des Cafés | Inhaber |
| Kasse/TSE: wie die Online-Verkäufe in die Kasse bzw. TSE kommen (z. B. fiskaly), Belegpflicht, DSFinV-K | Inhaber + Steuerberater + Kassenanbieter |
| Datenschutzerklärung um Bestellung (inkl. Name des Gasts, mit der Bestellung 30 Tage gespeichert), Stripe und Upstash ergänzen; AGB/Widerruf prüfen | Inhaber + Rechtsberatung |
| Trinkgeld getrennt erfassen: Kasse und steuerliche Behandlung, vor allem digitales Trinkgeld, das an das Personal weitergegeben wird | Inhaber + Steuerberater |
| Allergene und Zusatzstoffe je Artikel eintragen (siehe unten), dazu eine schriftliche Liste im Café | Küche |
| Anzahl und Namen der Tische | Café |

**Blocker vor echtem Einsatz: Barzahlung und TSE.** Eine App, die Barzahlungen erfasst, gilt nach unserer Recherche sehr
wahrscheinlich als elektronisches Kassensystem (§ 146a AO) und braucht dann eine zertifizierte TSE, Belege und einen Export.
Das gilt schon, weil „Bar“ als Zahlart angeboten wird: nur den Knopf „Bezahlt“ zu entfernen reicht nicht. Entweder „Bar“
fällt als Zahlart in der App weg, oder es wird eine TSE angebunden. Entscheidung: Inhaber mit Steuerberater. Bis dahin
nicht mit echten Gästen und echtem Geld nutzen. (Recherche, keine Rechtsberatung.)

**Allergene und Zusatzstoffe:** je Artikel in `lib/order/menu-data.js` die Felder `allergens` und `additives`, z. B.
`"allergens": ["Milch", "Gluten (Hafer)"], "additives": ["koffeinhaltig"]`; auch die Milchsorten zur Auswahl berücksichtigen.
Gibt es wirklich keine: `["keine"]`. Fehlt das Feld, zeigt das Artikelfenster „noch nicht eingetragen“. Danach `npm run build`.
Keine Angaben raten: sie kommen vom Café.

**Echte Zahlungen sind gesperrt:** Live-Schlüssel (`sk_live_…`) werden absichtlich ignoriert. Die Freischaltung ist eine
kleine Code-Änderung in `lib/order/server.js`, sobald TSE und Steuerberater geklärt sind. Derzeit nimmt die echte Seite deshalb gar keine Bestellungen an, auch nicht mit „Bar“.

## Noch nicht enthalten

Storno und Rückerstattung durch das Personal (über das Stripe-Dashboard; automatisch erstattet wird nur in den Fällen oben), Beleg per E-Mail.

## Öffnungszeiten

Nur auf der echten Seite (`VERCEL_ENV=production`) lässt sich außerhalb der Öffnungszeiten (deutsche Zeit,
inkl. NRW-Feiertage und Betriebsurlaub) nicht bestellen; Vorschau und lokal gehen immer. Die Zeiten stehen in
`lib/order/hours.js`: bei Änderungen in `index.html` dort mitändern (den Betriebsurlaub prüft `npm test`).
Außerplanmäßig: „Bestellungen pausieren“ am Tablet.
