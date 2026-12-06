# lernen.antach.at

Statische Lernseite mit Quizfragen zu Arbeitsblättern – gehostet über GitHub Pages.
Kein Build-Schritt, nur HTML/CSS/JS und JSON-Dateien.

Hierarchie: **Schule › Klasse › Gegenstand › Test-Datum**

## Aufbau

```
index.html, assets/        Seite und Quiz-Logik
data/katalog.json          Struktur (Schulen, Klassen, Gegenstände, Tests)
quiz/<schule>/<klasse>/<gegenstand>/<datum>.json   Fragen eines Tests
```

## Neuen Test anlegen

1. Fragen-Datei anlegen, z. B. `quiz/nms-sieghartskirchen/4/chemie/2026-12-10.json`
2. In `data/katalog.json` beim passenden Gegenstand unter `tests` eintragen:
   ```json
   { "datum": "2026-12-10", "titel": "Atombau", "datei": "quiz/nms-sieghartskirchen/4/chemie/2026-12-10.json" }
   ```
   Mehrere Quizze zum selben Testdatum (z. B. Grundlagen und Profis): jedem Eintrag ein eindeutiges `"id"`
   geben (z. B. `"2026-11-27-grundlagen"`), das dann statt des Datums in der URL steht.
   Neue Schule/Klasse/Gegenstand: einfach ein weiteres Objekt mit `id` (für die URL, ohne Leerzeichen) und `name` ergänzen.

## Fragetypen

```json
{
  "titel": "Der Wald",
  "mischen": true,
  "fragen": [
    { "typ": "auswahl",    "frage": "…", "optionen": ["A", "B", "C"], "richtig": 0 },
    { "typ": "mehrfach",   "frage": "…", "optionen": ["A", "B", "C"], "richtig": [0, 2] },
    { "typ": "wahrfalsch", "frage": "…", "richtig": true },
    { "typ": "text",       "frage": "…", "antworten": ["Antwort", "Alternative"], "exakt": false },
    { "typ": "zahl",       "frage": "…", "wert": 39.27, "einheit": "cm²", "toleranz": 0.05, "hinweis": "…" }
  ]
}
```

- `zahl`: Komma oder Punkt erlaubt; ohne `toleranz` gilt 1 % Abweichung (Rundung, π ≈ 3,14).
- Erklär-Seite statt Quiz: Katalog-Eintrag mit `"seite": "quiz/…/seite.html"` statt `"datei"`
  (eigene HTML-Datei, z. B. interaktive Zeichnung). Eine externe Adresse (`https://…`) erscheint als
  „Externer Link ↗“ und öffnet in einem neuen Tab.

- Lernkarten zum Vorlesen (ein Erwachsener fragt ab, das Kind antwortet) sind der Standard: Jedes Quiz öffnet
  zuerst als Lernkarten (richtige Antwort und `erklaerung` zum Aufdecken, Auswahl-Optionen und `hinweis` nur bei
  Bedarf), „Selbst lösen (Quiz)“ startet das Quiz. Reine Lernkarten-Sets: Katalog-Eintrag mit `"karten": true`,
  Datei mit `"lernzettel"` (Abschnitte mit `ueberschrift` und `punkte`) und `"karten"`
  (`frage`, `antwort` als Text oder Liste, optional `tipp`). Ablauf: Antwort zeigen → „Gewusst“/„Noch üben“,
  am Ende die Noch-üben-Karten wiederholen; der Lernzettel zeigt den Stoff auf einen Blick.

- `richtig` zählt ab 0. Antwortoptionen werden gemischt (`"mischen": false` pro Frage schaltet das ab).
- `text`: Vergleich ohne Groß/Klein und Leerzeichen; `"exakt": true` prüft Groß/Kleinschreibung (Rechtschreibung üben).
- Optional pro Frage: `"erklaerung": "…"` (wird nach dem Prüfen gezeigt), `"bild": "quiz/…/bild.png"`.
- `"mischen": false` auf Quiz-Ebene behält die Reihenfolge der Fragen bei.

## Kennwortgeschützter Bereich („Privat“)

Im öffentlichen Katalog steht nur `{ "id": "privat", "name": "Privat", "geschuetzt": "data/privat.enc" }`.
Alles andere (Katalog-Teil, Quizze, Lernkarten) liegt verschlüsselt in `data/privat.enc` und wird erst im Browser
mit dem Kennwort entschlüsselt (PBKDF2-SHA256 mit 600 000 Runden → AES-256-GCM, WebCrypto). Der abgeleitete
Schlüssel bleibt bis zum Schließen des Tabs in `sessionStorage`; „Bereich wieder sperren“ löscht ihn.

- Klartext liegt in `privat/` (steht in `.gitignore`, wird **nie** committet):
  `privat/katalog.json` (`{ "klassen": [ … ] }`) und die Quiz-Dateien, z. B. `privat/itil/praktiken.json`.
- Nach jeder Änderung neu verschlüsseln und `data/privat.enc` committen:
  ```
  node tools/privat.mjs verschluesseln
  ```
- Auf einem anderen Rechner `privat/` aus der verschlüsselten Datei wiederherstellen:
  ```
  node tools/privat.mjs entschluesseln
  ```
- `data/privat.enc` ist öffentlich abrufbar und kann offline durchprobiert werden: eine lange Passphrase verwenden.
- Zusätzlich möglich: Tests ohne `datum`, `"anleitung"` (eigener „So geht's“-Text statt Vorlesen fürs Kind) und
  Probeprüfungen mit `"pool": [dateien], "anzahl": 40, "grenze": 65` (zufällige Fragen aus mehreren Quizzen).

## Lokal testen

```
python -m http.server 8771
```

Dann http://localhost:8771 öffnen (direkt per Doppelklick geht nicht, weil die JSON-Dateien per `fetch` geladen werden).

## Datenschutz

Die Seite ist öffentlich. Keine Namen, Fotos von Kindern oder Klassenlisten einchecken; Schule ggf. nur allgemein
benennen. `noindex` ist gesetzt, damit Suchmaschinen die Seite nicht aufnehmen.
