# CONQUER – The Online Empire

3D-Wirtschaftssimulation im Browser. Du startest mit 500 €, einem alten Laptop und einem Zimmer. Alle 3D-Objekte, Texturen und Klänge entstehen im Code, es gibt keine Modell-, Bild- oder Audiodateien. Alle Märkte sind simuliert.

## Starten

```bash
npm install
npm run dev
```

`npm test` prüft Buchhaltung, Spielregeln und Balance, `npm run build` erzeugt die Produktionsversion in `dist/`.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/engine` | Spiellogik ohne React. Deterministisch (Seed im Spielstand), ein Schritt = 10 Spielminuten. |
| `src/store` | Zustand-Stores: Spiel, Oberfläche, Einstellungen, Spielstände, Spieluhr |
| `src/world` | Three.js-Welt: Texturen, Materialien, Geometrie, Möbel, Tageslicht, Kamera |
| `src/os` | Virtueller Computer: Fenster, Browser, Websites (`sites`), Programme (`apps`) |
| `src/ui` | Designsystem, HUD, Menüs, Charts |
| `src/audio` | Synthetisierte Klänge (Web Audio) |

## Regeln für Erweiterungen

- Geld bewegt sich nur über `book()` in `engine/core.ts`. So stimmen Kontostand, Gewinnrechnung und Steuer immer überein.
- Spieleraktionen sind Funktionen `(state, …) => Result`. Bei Ablehnung ändern sie nichts und liefern eine Begründung. Die Oberfläche ruft sie über `useGame.act()` auf.
- Neue Gegenstände: Eintrag in `engine/hardware.ts`, 3D-Objekt in `world/Room.tsx`, Zeichnung in `ui/ItemArt.tsx`.
- Neue Websites: Eintrag in `os/store.ts` (`SITES`), Icon in `os/SiteIcon.tsx`, Seite in `os/Browser.tsx` (`PAGES`).
- Ändert sich das Format des Spielstands, muss `SAVE_VERSION` steigen.

## Stand

Fertig: Schlafzimmer mit elf Ausstattungsplätzen, Betriebssystem, FreelanceHub, TradeX, ShopForge, Voltkauf, Finanzen, Ziele, Speichern, Sound.

Offen: SocialUp, AdSphere, SaaSBase, Mitarbeiter, weitere Büros und Standorte, Unternehmenskäufe.

## Tastatur

`C` Computer, `I` Inventar, `Esc` zurück oder Pause, `0` `1` `2` `4` Spieltempo
