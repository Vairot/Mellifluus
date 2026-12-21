# QR-Bestellung am Tisch (Prototyp, Testmodus)

Gäste scannen einen QR-Code, bestellen und bezahlen am Handy. Speisen erscheinen auf dem Küchen-Tablet,
Getränke auf dem Bar-Tablet.

Ablauf: Jeder Tisch hat einen eigenen QR-Code (`bestellen.html?t=5`). Der Gast bestellt und bezahlt am Handy, der Bon
zeigt „Tisch 5“ (dazu Nr. 101), das Personal bringt alles an den Tisch und tippt „Serviert“.

## Seiten

| Seite | Wofür |
| --- | --- |
| `qr.html` | QR-Aufsteller je Tisch (druckbar), Links zu den Tablets, Live-Modus, Test-Bestellungen löschen |
| `bestellen.html?t=5` | Bestellseite für Tisch 5: Karte, Optionen, Warenkorb, Tischwahl, Testzahlung, Bestellnummer, Live-Status, Beleg |
| `station.html?s=kueche` | Küchen-Tablet: nur Speisen, Starten / Fertig / Serviert, Ausverkauft-Schalter, Ton |
| `station.html?s=bar` | Bar-Tablet: nur Getränke |

Die Tische stehen in `lib/order/tables.js` (derzeit 1 bis 12, Anzahl und Namen dort ändern, dann `npm run build`). Bestellnummern starten jeden Tag bei 101
(`FIRST_NUMBER` in `js/order/store.js`), damit sie sich nicht mit Nummern der Kasse überschneiden.
Ist eine Station noch nicht fertig, kann die andere schon ihren Teil als serviert melden; die Bestellung ist erst abgeschlossen, wenn beide fertig und serviert sind.

## Wie es gebaut ist

- `lib/order/menu-data.js`: die Speisekarte als Daten (aus `index.html` übernommen): Preis in Cent,
  MwSt. (Speisen 7 %, Getränke 19 %), Station (`kitchen` / `bar`), Optionen (Milch, Bohne, Größe, Extras).
  **Allergene fehlen noch** und müssen vom Café ergänzt werden.
- `lib/order/pricing.js`: Preis- und MwSt.-Berechnung, im Browser und auf dem Server gleich.
- `js/order/*-source.js`: Seiten-Code, von `build.js` mit esbuild zu `js/bestellen.js`,
  `js/station.js`, `js/qr.js` gebündelt (`npm run build`).
- `js/order/store.js`: **Ereignisliste** statt eines großen Datensatzes: jede Aktion (Bestellung, Statuswechsel,
  ausverkauft) ist ein Eintrag, der Zustand wird daraus berechnet. Dadurch überschreiben sich zwei
  Geräte nie, und Bestellnummern sind überall gleich. Ohne Raumcode liegen die Einträge in localStorage
  (nur **derselbe Browser**). Mit Raumcode (`?room=CODE`, Live-Modus auf qr.html) laufen sie über `api/sync.js`.
- `api/sync.js`: Live-Abgleich für **mehrere Geräte** (Handy + Tablets). Die Seiten fragen alle 1,5 Sekunden nach.
  Speicher: Mit einer Upstash-Redis-Datenbank (in Vercel unter Storage / Marketplace in zwei Klicks, gratis)
  bleibt alles zuverlässig. Dabei setzt Vercel `KV_REST_API_URL` und `KV_REST_API_TOKEN` selbst; danach einmal neu
  deployen. Ohne Datenbank nutzt die Funktion ihren Arbeitsspeicher. Weil Vercel mehrere Instanzen mit getrenntem Speicher
  starten kann, trägt dann jedes Gerät seinen Verlauf bei jeder Anfrage mit (Vereinigung nach Eintrags-ID): die Geräte
  finden sich nach 1–3 Sekunden trotzdem. Für eine kurze Vorführung reicht das, aber Vercel
  kann den Speicher jederzeit leeren (qr.html zeigt im Live-Modus, ob eine Datenbank verbunden ist). Gespeichert werden nur
  Test-Bestellungen, nach 2 Tagen verfallen sie. Später ersetzt Supabase dieses Modul.
- `api/checkout.js`: Stripe Checkout im **Testmodus**. Ist in Vercel (nur Preview) `STRIPE_SECRET_KEY`
  mit einem `sk_test_...`-Schlüssel gesetzt, leitet die Bestellseite zur Stripe-Testkasse weiter
  (Testkarte 4242 4242 4242 4242). Live-Schlüssel werden abgelehnt. Ohne Schlüssel wird die Zahlung
  im Browser simuliert. Der Server rechnet alle Preise selbst nach.

## Lokal testen

```
npm install
npm run dev          # http://localhost:3000/qr.html
```

Küche und Bar in eigenen Fenstern öffnen, dann einen QR-Code anklicken und bestellen.
(Lokal gibt es `api/sync.js` nicht; für den Live-Modus die Vercel-Vorschau nutzen oder `vercel dev`.)

## Mehrere Geräte (Vorführung mit Handy und Tablets)

1. Auf der Vercel-Vorschau `qr.html` öffnen (z. B. am Laptop), **Live-Modus starten**. Es entsteht ein Raumcode.
2. Mit dem Handy den angezeigten QR-Code scannen und bestellen. Küchen- und Bar-Tablet öffnen die beiden Links
   auf derselben Seite. Der Raumcode wird auf dem Gerät gemerkt; oben rechts steht „Live · Raum …“.
3. Beenden: „Live-Modus beenden“ oder `?room=off` an die Adresse hängen.
4. Besser vorbereiten: in Vercel eine Upstash-Redis-Datenbank mit dem Projekt verbinden (siehe oben).

## Was vor einem echten Einsatz fehlt

1. Datenbank mit Live-Updates (Supabase), damit Handy und Tablets wirklich verbunden sind; Login für die Tablets.
2. Stripe-Konto des Cafés (nicht eines Entwicklers), Webhook statt Rückleitungs-Prüfung.
3. TSE (z. B. fiskaly SIGN DE) und echter Beleg mit TSE-Daten; DSFinV-K-Export; Meldung über ELSTER.
4. Freigabe durch den Steuerberater; Datenschutzerklärung (Stripe, Supabase, fiskaly) und Impressum ergänzen.
5. Allergene je Artikel. Tischnummern im Café festlegen und Aufsteller drucken. Klären, wie Bestellungen von außerhalb verhindert werden (alle sind vorab bezahlt, das Risiko ist klein).
