# OPUS 5.6 in Bloom

Interaktive 3D-Partikelanimation mit Three.js, React und Vite. 190.000 Partikel formen eine Knospe, die zur Rose aufblüht, vom Wind davongetragen wird und in den Schriftzug „OPUS 5.6“ übergeht. Eine Schleife dauert 19 Sekunden.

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
