# Lumora – Demo-Casino (nur virtuelles Geld)

Casino-Plattform ausschließlich mit Spielgeld: keine Einzahlungen, keine Auszahlungen, kein echtes Geld.

## Funktionen
- **Konto**: Registrierung mit 1.000 $ Startguthaben. Guthaben in ganzen Cent gespeichert, kann nicht negativ werden.
  - **Server (Cloudflare Workers + D1, Ordner `worker/`)**: Konto mit Spielername und Passwort, auf jedem Gerät gleich. Der Server rechnet Guthaben, Bonus-Timer (Serveruhr) und die Plinko-Physik; die Seite spielt die vom Server berechnete Flugbahn ab.
  - Als Claude-Artifact: Konto am Claude-Login (`db`-Capability, `data/users/<id>/account`), auf allen Geräten gleich.
  - Eigenständig (`index.html` über einen Webserver): lokale Konten mit Passwort (PBKDF2) im `localStorage`.
- **Stündlicher Bonus**: 1.000 $ alle 60 Minuten, Countdown im Header. Vor dem Gutschreiben wird der gespeicherte Stand neu gelesen, damit Neuladen, Doppelklick oder ein zweiter Tab den Bonus nicht doppelt auszahlen. Eine zurückgestellte Uhr schaltet ihn nicht frei.
- **Ein aktives Fenster**: Öffnet man das Konto in einem zweiten Tab oder auf einem zweiten Gerät, pausiert das erste Fenster.
- **Plinko**: eigene deterministische 2D-Physik (`js/plinko-engine.js`) mit Schwerkraft, Luftwiderstand, Abprall, Reibung und Kollisionen. Je Risiko ein eigenes Brett: Low 8 Reihen, Medium 12 Reihen, High 16 Reihen. Das tatsächliche Landefeld bestimmt den Multiplikator, die Animation spielt genau diese Bahn ab. Einsatz und Auszahlung werden in einem Schritt gebucht.
- **Profil**: Statistiken, Kontostand-Verlauf und Spielhistorie (letzte 300 Runden) mit Filter.
- **Einstellungen**: Name, Sound (standardmäßig **aus**), reduzierte Animationen, Abmelden.
- Weitere Spiele sind als Karten in `js/games.js` vorbereitet. Ein neues Spiel braucht einen Eintrag dort und eine View.

## Quoten
`node tests/calibrate.mjs 400000 --write` misst die Landehäufigkeiten der Physik (`js/plinko-stats.js`). Die Multiplikator-Tabellen sind daran ausgerichtet. Auszahlungsquote: Low ≈ 99,1 %, Medium ≈ 98,8 %, High ≈ 98,5 %.

## Tests
```bash
node --test tests/account.test.mjs
```
Geprüft werden Startguthaben, Bonus-Sperren, Einsatzprüfung, Auszahlung = Einsatz × Multiplikator des Landefelds, Kontobuch, Neuladen während des Wurfs, Determinismus und dass die Kugel im Brett und in ihrem Feld bleibt.

## Lokal starten
```bash
python3 -m http.server 8765
```
Danach `http://localhost:8765/` öffnen.

## Server (Cloudflare)
```bash
cd worker
npm ci
npm run migrate:local
npx wrangler dev
```
Vorher `worker/.dev.vars` mit `SESSION_SECRET=<64 Hex-Zeichen>` anlegen. Veröffentlichen mit `npx wrangler deploy` (siehe `CLAUDE.md`).
