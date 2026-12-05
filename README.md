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
  (eigene HTML-Datei, z. B. interaktive Zeichnung).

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

## Lokal testen

```
python -m http.server 8771
```

Dann http://localhost:8771 öffnen (direkt per Doppelklick geht nicht, weil die JSON-Dateien per `fetch` geladen werden).

## Datenschutz

Die Seite ist öffentlich. Keine Namen, Fotos von Kindern oder Klassenlisten einchecken; Schule ggf. nur allgemein
benennen. `noindex` ist gesetzt, damit Suchmaschinen die Seite nicht aufnehmen.
