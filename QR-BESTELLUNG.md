# QR-Bestellung am Tisch (Prototyp, Testmodus)

Gäste scannen den QR-Aufsteller an ihrem Tisch, bestellen und bezahlen am Handy und bekommen eine
**persönliche Bestellnummer**. Jeder Aufsteller trägt eine Tischnummer, die im QR-Code steckt
(`bestellen.html?t=5`); so weiß das Personal, wohin es die Bestellung bringt. Wer umgezogen ist oder einen
Code ohne Tisch scannt, wählt den Tisch auf der Bestellseite. Speisen erscheinen auf dem Küchen-Tablet,
Getränke auf dem Bar-Tablet, jeweils mit Tisch und Nummer. Das Personal serviert wie im Restaurant. Plan und Hintergründe (TSE, Kosten, Recht):
siehe den Plan im Projekt.

**Status: Prototyp.** Keine echten Zahlungen, keine TSE, kein gültiger Kassenbeleg. Nicht für den
echten Betrieb freigegeben. Die bestehende Website ist unverändert; es gibt nur neue Seiten.

## Seiten

| Seite | Wofür |
| --- | --- |
| `qr.html` | Demo-Start: QR-Aufsteller je Tisch (druckbar), Links zu den Tablets, Demo zurücksetzen |
| `bestellen.html?t=5` | Bestellseite für Tisch 5: Karte, Optionen, Warenkorb, Tischwahl, Testzahlung, Bestellnummer, Live-Status, Beleg |
| `station.html?s=kueche` | Küchen-Tablet: nur Speisen, Starten / Fertig / Serviert, Ausverkauft-Schalter, Ton |
| `station.html?s=bar` | Bar-Tablet: nur Getränke |

Tische stehen in `lib/order/tables.js` (Demo: 1 bis 12). Bestellnummern starten jeden Tag bei 101
(`FIRST_NUMBER` in `js/order/store.js`), damit sie sich nicht mit Nummern der Kasse überschneiden.
„Serviert“ geht erst, wenn Küche und Bar fertig sind.

## Wie es gebaut ist

- `lib/order/menu-data.js`: die Speisekarte als Daten (aus `index.html` übernommen): Preis in Cent,
  MwSt. (Speisen 7 %, Getränke 19 %), Station (`kitchen` / `bar`), Optionen (Milch, Bohne, Größe, Extras).
  **Allergene fehlen noch** und müssen vom Café ergänzt werden.
- `lib/order/pricing.js`: Preis- und MwSt.-Berechnung, im Browser und auf dem Server gleich.
- `js/order/*-source.js`: Seiten-Code, von `build.js` mit esbuild zu `js/bestellen.js`,
  `js/station.js`, `js/tische.js` gebündelt (`npm run build`).
- `js/order/store.js`: **Demo-Speicher** im Browser (localStorage + BroadcastChannel). Bestellseite und
  Tablets sehen sich deshalb nur im **selben Browser** (mehrere Tabs/Fenster). Für echte Geräte wird
  dieses Modul durch eine Datenbank mit Live-Updates ersetzt (Plan: Supabase, EU-Region).
- `api/checkout.js`: Stripe Checkout im **Testmodus**. Ist in Vercel (nur Preview) `STRIPE_SECRET_KEY`
  mit einem `sk_test_...`-Schlüssel gesetzt, leitet die Bestellseite zur Stripe-Testkasse weiter
  (Testkarte 4242 4242 4242 4242). Live-Schlüssel werden abgelehnt. Ohne Schlüssel wird die Zahlung
  im Browser simuliert. Der Server rechnet alle Preise selbst nach.

## Lokal testen

```
npm install
npm run dev          # http://localhost:3000/qr.html
```

Küche und Bar in eigenen Fenstern öffnen, dann einen Tisch anklicken und bestellen.

## Was vor einem echten Einsatz fehlt

1. Datenbank mit Live-Updates (Supabase), damit Handy und Tablets wirklich verbunden sind; Login für die Tablets.
2. Stripe-Konto des Cafés (nicht eines Entwicklers), Webhook statt Rückleitungs-Prüfung.
3. TSE (z. B. fiskaly SIGN DE) und echter Beleg mit TSE-Daten; DSFinV-K-Export; Meldung über ELSTER.
4. Freigabe durch den Steuerberater; Datenschutzerklärung (Stripe, Supabase, fiskaly) und Impressum ergänzen.
5. Allergene je Artikel. Tischnummern im Café festlegen und Aufsteller drucken. Klären, wie Bestellungen von außerhalb verhindert werden (alle sind vorab bezahlt, das Risiko ist klein).
