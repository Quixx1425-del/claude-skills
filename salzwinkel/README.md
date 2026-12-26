# Salzwinkel

Ein entspanntes 3D-Bauspiel für den Browser: Mit Klicks wächst eine kleine Hafenstadt aus dem Meer. Es gibt keine Ziele und keine Kosten. Dächer, Türen, Treppen, Stege, Bögen und Gärten entstehen von selbst aus dem, was nebeneinander steht.

Salzwinkel ist ein eigenständiges Spiel mit eigenem Namen, eigener Architektur und eigenen Regeln. Modelle, Muster und Klänge entstehen im Code; es gibt keine Bild-, Modell- oder Audiodateien.

Beim Start wählst du zwischen zwei Welten:

- **Hafenstadt:** Giebelhäuser, Plätze, Stege und Leuchttürme.
- **Goldriff:** eine Tropeninsel mit Villen, Pools, Gärten, Auffahrten, Strandbars, Landeplätzen, Fels, Stegen und Yachten.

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

Tasten: `H` Haus, `L` Laden, `I` Einrichten, `P` Platz, `X` Abriss, `F` Umfärben (Kreativmodus), `1`–`9` und `,` `.` Farbe, `Strg+Z` / `Strg+Y`, `R` Kamera, `C` Foto, `WASD` und `Q` `E` Kamera.

## Was die Stadt von selbst macht

- **Häuser** gleicher Farbe verschmelzen; die Farbe bestimmt auch die Bauart (Putz, Fachwerk, Klinker, Planken) und das Dach (Pfannen, Reet, Schiefer).
- **Dächer** folgen dem Grundriss mit First, Grat, Kehle und Giebel und laufen gegen höhere Nachbarwände.
- **Türen** öffnen sich zu Plätzen, sonst mit kleinem Anleger zum Wasser.
- **Pflaster auf einem Dach** wird zur Terrasse, bei Anschluss mit Freitreppe.
- **Stege** überspannen eine oder zwei Zellen Wasser zwischen zwei Plätzen.
- **Überbauungen** werden zu Bögen, Arkaden, Streben oder Stelzen.
- **Freistehende Säulen** werden ab drei Etagen Rundtürme, ab fünf Leuchttürme.
- **Umschlossene Plätze** werden Gärten, große Plätze bekommen einen Brunnen.

## Goldriff

- **Villen** gleichen Stils verschmelzen; „Wasservilla“ steht auf Stelzen und trägt Reetdach.
- **Pools** auf Fels oder Dach laufen über freie Kanten als Wasserfall bis auf die nächste Fläche.
- **Yachten** wachsen in einer geraden Reihe vom Sportboot bis zur Megayacht (fünf Felder).
- **Landeplätze** werden vom Hubschrauber angeflogen.
- **Inselruhm** steigt mit jedem Baustück und mit guter Nachbarschaft; ein neuer Rang wird mit Feuerwerk gefeiert.
- Tasten: `1`–`0` Baustück, `,` `.` Villenstil, `N` Tag und Nacht (in beiden Welten).

## Läden, Menschen, Räume

- **Laden eröffnen** (`L`): Haus antippen macht daraus einen von acht Läden, nochmal antippen schließt ihn. Auf freiem Feld entsteht gleich ein Haus dazu. Die Front bekommt Schaufenster, Schild und Markise, innen steht eine passende Einrichtung.
- **Einrichten** (`I`): Haus oder Laden antippen öffnet den Raum. Zusammenhängende Felder derselben Farbe auf einer Etage sind ein Raum, 4 m je Feld. Es gibt 50 Möbel, 8 Wände und 6 Böden. Tippen setzt oder wählt, Ziehen verschiebt, `R` dreht, `Entf` löscht, „Einrichten lassen“ schlägt etwas vor.
- **Menschen** wohnen in den Häusern, laufen um Bäume, Bänke und Autos herum, über Stege und Treppen, und kaufen in Läden ein, die an begehbarem Boden liegen. Nachts sind es weniger. Im Laden sieht man die Kundschaft stöbern und zahlen.

**Entdeckungen** (18 über beide Welten) stehen in `core/discoveries.ts` und prüfen dieselben Regeln, nach denen gezeichnet wird.

## Aufbau

```
src/core     Gitter, Zellen, Architektur-Regeln, Zielen, Inselgenerator (ohne React und Three.js)
src/build    Geometrie: Hülle, Fassaden, Tragwerk, Ausstattung → ein Mesh je 6×6-Abschnitt
src/goldriff Regeln und Geometrie der Tropeninsel
src/people   Figuren: Distanzfunktionen → Netz, Gelenke im Vertex-Shader
src/room     Raumansicht: Möbelmodelle, Tapeten, Bewohner und Kundschaft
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

Inseln tragen `"version": 2` und `"world": "goldriff"`; dort stehen `-3` bis `-11` für die Baustücke aus `core/world.ts`, Werte ab 0 für einen Villenstil. Dateien der Version 1 bleiben Hafenstädte.

Optional kommen `shops` (`[x, Etage, z, Ladenart]`) und `rooms` (`[x, Etage, z, Wand, Boden, Möbel]`, ein Möbel ist `[id, x, z, Drehung, Farbe]` im 25-cm-Raster) dazu. Unbekannte Möbel oder Läden werden beim Laden übergangen.
