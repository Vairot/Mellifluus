# Desserts des Tages und Monatsspecial (Küchenchef-Seite)

`chef.html` ist die private Seite für den Chef (Handy oder Tablet). Einmal Foto, Name, kurzen Text, Preis und Allergene
eingeben; danach reicht ein Tippen auf **Heute anbieten**. Alles Gespeicherte bleibt in der Sammlung.

- **Desserts** stehen nur am selben Tag auf der Karte und gehen um Mitternacht von selbst herunter. **Von der Karte nehmen** (z. B. ausverkauft) wirkt sofort.
- **Monatsspecials** laufen von/bis; **Diesen Monat** setzt heute bis Monatsende, **Nächsten Monat** plant den ganzen nächsten Monat. Start und Ende passieren von selbst, ohne Neubau. Ein früheres Special (auch die alten Poster aus Sanity) kommt mit einem Tippen zurück.
- Zu sehen auf der Website (Speisekarte, **Angebot nur heute** unter den Kategorien, bzw. im Bereich Monatsspecial).
  Die Website braucht bis zu einer Minute.
- **Erinnerung:** Ist an einem der nächsten 14 Tage kein Special vorgesehen, steht das oben auf der Chef-Seite.
- Der Chef braucht Sanity nicht. Wer dort trotzdem etwas einträgt: es ist dieselbe Sammlung, nichts erscheint doppelt.
- Ohne Allergen-Angabe steht beim Gast „Bitte fragen Sie unser Personal“. Die Seite rät nie.

## Foto

Das Gerät selbst korrigiert Farbstich, Licht, Kontrast und Schärfe, schneidet zu und macht den Rand weich. Es wird nichts
dazuerfunden. „Vorher/Nachher“ zum Vergleichen; wer „Vorher“ wählt, speichert das Foto unverändert (auch richtig für fertige
Poster und Profi-Fotos). Das Original (längste Seite 2400 Pixel) bleibt gespeichert, „Foto anpassen“ fängt wieder damit an.
Einen anderen Hintergrund einsetzen kann die Seite nicht; das ginge nur mit einem bezahlten Dienst.

## Einrichten (Inhaber)

Gespeichert wird im vorhandenen Sanity-Projekt (`nzfdq0wm`), kein neues Konto nötig.

1. [sanity.io/manage](https://www.sanity.io/manage) → Cafe Mellifluus → API → Tokens → neuer Token mit Berechtigung **Editor**. Das kann nur ein Mitglied mit der Rolle Administrator oder Developer. Der Token wird nur einmal angezeigt.
   Dass der Chef Mitglied im Sanity-Projekt ist, ersetzt den Token nicht.
2. Vercel → Project → Settings → Environment Variables, nur für **Production**, Typ **Secret**:
   - `SANITY_WRITE_TOKEN` = der Token
   - `CHEF_KEY` = `openssl rand -hex 16`
3. Neu deployen, auf dem Gerät des Chefs einmal `https://www.mellifluus.de/chef.html#key=<CHEF_KEY>` öffnen und als Lesezeichen speichern.

Wer den Link kennt, kann die Karte ändern. Ist er bekannt geworden: `CHEF_KEY` ändern und neu deployen.
Vorschau-Deployments lesen dieselben echten Daten; ohne Token können sie nichts ändern.
Das Dataset ist öffentlich lesbar: keine vertraulichen Notizen in Texte schreiben.
Teil E in `MONATSSPECIAL-SETUP.md` (automatischer Neubau) ist für die Anzeige nicht mehr nötig; der Stand vom Build ist nur noch Reserve.

## Erster echter Test nach dem Livegang

Kein Gast sieht dabei etwas: ein nur gespeichertes Dessert hat kein Datum und erscheint nirgends.

1. Chef-Seite über den privaten Link öffnen, **Neues Dessert**, Foto, Name „Test“, Preis 1,00, dann **Nur speichern, nicht zeigen**.
2. Prüfen: „Test“ steht mit Foto unter „Schon gespeichert“ und nicht unter `https://www.mellifluus.de/api/karte` (dort steht nur, was Gäste sehen).
3. „Test“ → **Bearbeiten** → **Für immer löschen**. Nach dem Neuladen ist es weg.

Schlägt Schritt 1 fehl, wurde kein Dessert angelegt; meist fehlt dem Token die Berechtigung **Editor**. Das Testfoto selbst bleibt unbenutzt im
Sanity-Speicher liegen und kann dort unter Media gelöscht werden. Notbremse: den vorherigen Stand in Vercel wiederherstellen (Instant Rollback).

## Technik

`api/karte.js` (Zugang, Fotos), `lib/karte/store.js` (Sanity, lokal Ordner `data/karte`), `lib/karte/item.js` (Regeln, Allergene),
`lib/karte/photo.js` (Fotoverbesserung), `js/karte/` (Seite). Test: `npm test`.
