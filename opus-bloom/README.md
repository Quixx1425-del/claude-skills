# OPUS 5.6 in Bloom

Interaktive 3D-Partikelanimation mit Three.js, React und Vite. 190.000 Partikel formen eine Knospe, blühen auf, lösen sich auf, falten sich zu einem Ring und bilden den Schriftzug „OPUS 5.6“. Eine Schleife dauert 28 Sekunden.

```bash
npm install
npm run dev
```

`npm run build` erzeugt eine einzelne `dist/index.html`, die ohne Server läuft.

- Ziehen dreht das Objekt, Zeigerbewegungen verdrängen die Partikel.
- `src/stage/timeline.js`: Zeitpunkte und Bewegungskurven der Sequenz
- `src/stage/shaders.js`: Formen, Licht, Farben, Partikel und Nachbearbeitung
- `src/stage/geometry.js`: Verteilung der Partikel, Schriftzug und Zeichensatz
- `src/stage/Stage.js`: Renderer, Eingabe und automatische Qualitätsanpassung
