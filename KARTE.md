# Desserts des Tages und Monatsspecial (Küchenchef-Seite)

`chef.html` ist die private Seite für den Chef (Handy oder Tablet). Einmal Foto, Name, kurzen Text, Preis und Allergene
eingeben; danach reicht ein Tippen auf **Heute anbieten**. Alles Gespeicherte bleibt in der Sammlung.

- **Desserts** stehen nur am selben Tag auf der Karte und gehen um Mitternacht von selbst herunter. **Von der Karte nehmen** (z. B. ausverkauft) wirkt sofort.
- **Monatsspecials** laufen von/bis; „Diesen Monat zeigen“ setzt heute bis Monatsende. Getränke gehen an die Bar (19 %), Speisen an die Küche (7 %).
- Zu sehen auf der Website (über der Speisekarte bzw. im Bereich Monatsspecial) und beim Bestellen am Tisch unter **Heute**.
  Die Website braucht bis zu einer Minute, Bestellen ist sofort gesperrt oder möglich.
- Ohne Allergen-Angabe steht beim Gast „Bitte fragen Sie unser Personal“. Die Seite rät nie.

## Foto

Das Gerät selbst korrigiert Farbstich, Licht, Kontrast und Schärfe, schneidet zu und macht den Rand weich. Es wird nichts
dazuerfunden. „Vorher/Nachher“ zum Vergleichen; wer „Vorher“ wählt, speichert das Foto unverändert (auch richtig für fertige
Poster und Profi-Fotos). Das Original (längste Seite 2400 Pixel) bleibt gespeichert, „Foto anpassen“ fängt wieder damit an.
Einen anderen Hintergrund einsetzen kann die Seite nicht; das ginge nur mit einem bezahlten Dienst.

## Einrichten (Inhaber)

Gespeichert wird im vorhandenen Sanity-Projekt (`nzfdq0wm`), kein neues Konto nötig.

1. [sanity.io/manage](https://www.sanity.io/manage) → Cafe Mellifluus → API → Tokens → neuer Token mit Rolle **Editor**.
2. Vercel → Project → Settings → Environment Variables, nur für **Production**:
   - `SANITY_WRITE_TOKEN` = der Token
   - `CHEF_KEY` = `openssl rand -hex 16` (ein anderer als `STAFF_KEY`)
3. Neu deployen, auf dem Gerät des Chefs einmal `https://www.mellifluus.de/chef.html#key=<CHEF_KEY>` öffnen und als Lesezeichen speichern.

Wer den Link kennt, kann die Karte ändern. Ist er bekannt geworden: `CHEF_KEY` ändern und neu deployen.
Vorschau-Deployments lesen dieselben echten Daten; ohne Token können sie nichts ändern.
Das Dataset ist öffentlich lesbar: keine vertraulichen Notizen in Texte schreiben.
Teil E in `MONATSSPECIAL-SETUP.md` (automatischer Neubau) ist für die Anzeige nicht mehr nötig; der Stand vom Build ist nur noch Reserve.

## Technik

`api/karte.js` (Zugang, Fotos), `lib/karte/store.js` (Sanity, lokal Ordner `data/karte`), `lib/karte/item.js` (Regeln, Allergene),
`lib/karte/photo.js` (Fotoverbesserung), `js/karte/` (Seite). Test: `npm test`.
