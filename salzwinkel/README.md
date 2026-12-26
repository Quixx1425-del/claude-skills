# Salzwinkel

Ein entspanntes 3D-Bauspiel für den Browser: Mit Klicks wächst eine kleine Hafenstadt aus dem Meer. Es gibt keine Ziele und keine Kosten. Dächer, Türen, Treppen, Stege, Bögen und Gärten entstehen von selbst aus dem, was nebeneinander steht.

Salzwinkel ist ein eigenständiges Spiel mit eigenem Namen, eigener Architektur und eigenen Regeln. Modelle, Muster und Klänge entstehen im Code; es gibt keine Bild-, Modell- oder Audiodateien.

## Starten

```bash
npm install
npm run dev
```

| Befehl | Zweck |
| --- | --- |
| `npm run build` | Typprüfung und Produktions-Build nach `dist/` |
| `npm run build:single` | Alles in einer offline lauffähigen HTML-Datei (`dist-single/index.html`) |
| `npm test` | Tests für Regeln, Geometrie, Zielen, Verlauf und Speicherformat |

## Bedienung

| | Maus | Touch |
| --- | --- | --- |
| Bauen | Klick | Tippen |
| Abreißen | Rechtsklick oder Werkzeug „Abreißen“ | lange drücken oder Werkzeug |
| Drehen | links ziehen | ein Finger |
| Verschieben | rechts ziehen | zwei Finger |
| Zoomen | Mausrad | zwei Finger spreizen |

Tasten: `H` Haus, `P` Platz, `X` Abriss, `F` Umfärben (Kreativmodus), `1`–`9` und `,` `.` Farbe, `Strg+Z` / `Strg+Y`, `R` Kamera, `C` Foto, `WASD` und `Q` `E` Kamera.

## Was die Stadt von selbst macht

- **Häuser** gleicher Farbe verschmelzen; die Farbe bestimmt auch die Bauart (Putz, Fachwerk, Klinker, Planken) und das Dach (Pfannen, Reet, Schiefer).
- **Dächer** folgen dem Grundriss mit First, Grat, Kehle und Giebel und laufen gegen höhere Nachbarwände.
- **Türen** öffnen sich zu Plätzen, sonst mit kleinem Anleger zum Wasser.
- **Pflaster auf einem Dach** wird zur Terrasse, bei Anschluss mit Freitreppe.
- **Stege** überspannen eine oder zwei Zellen Wasser zwischen zwei Plätzen.
- **Überbauungen** werden zu Bögen, Arkaden, Streben oder Stelzen.
- **Freistehende Säulen** werden ab drei Etagen Rundtürme, ab fünf Leuchttürme.
- **Umschlossene Plätze** werden Gärten, große Plätze bekommen einen Brunnen.

## Aufbau

```
src/core     Gitter, Zellen, Architektur-Regeln, Zielen, Inselgenerator (ohne React und Three.js)
src/build    Geometrie: Hülle, Fassaden, Tragwerk, Ausstattung → ein Mesh je 6×6-Abschnitt
src/render   Szene, Shader, Licht, Wasser, Kamera, Tiere, Boote
src/state    Spielzustand (Zustand), Verlauf, Speicherstände
src/ui       Oberfläche, Klang
```

- **Gitter:** ein unendliches Quadratgitter, durch eine glatte, umkehrbare Funktion verbogen (`core/grid.ts`). Nachbarschaft bleibt ganzzahlig, Gassen wirken gewachsen.
- **Regeln:** reine, lokale Funktionen der Zellen (`core/rules.ts`). Gleiche Stadt ergibt immer gleiche Architektur; eine Änderung wirkt höchstens `REACH` Zellen weit, nur diese Abschnitte werden neu gebaut.
- **Dachform:** L∞-Abstand zum Grundrissrand. Auf rechtwinkligen Grundrissen ist das genau das Straight Skeleton. Eckenrundung bildet L∞ auf L2 ab, dadurch wird aus dem Walmdach eines Turms ein Kegel.
- **Animation:** Geburtszeit und Drehpunkt stecken in den Vertexdaten; das Aufploppen läuft im Vertex-Shader. Unveränderte Details behalten ihre Zeit und bleiben ruhig.
- **Schatten** werden nur neu gezeichnet, solange sich Stadt, Licht oder Ausschnitt ändern.

## Speicherformat

```json
{ "format": "salzwinkel-stadt", "version": 1, "name": "…", "savedAt": "…",
  "palette": ["krabbe", "duene"], "cells": [[0, 0, 0, 1], [1, 0, 0, -1]] }
```

Zellen sind `[x, Etage, z, Wert]`; `-1` ist Pflaster, sonst ein Index in `palette`. Neue Farben in `core/palette.ts` nur anhängen.
