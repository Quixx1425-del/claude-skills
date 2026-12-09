# Lumora Demo-Casino – Hinweise für Claude

- Nur virtuelles Geld. Keine Einzahlungen/Auszahlungen einbauen.
- **Sound ist standardmäßig aus.** Browser-Tests immer mit `chromium.launch({ args: ['--mute-audio'] })`. Niemals mit Ton testen.
- Live: https://lumora-casino.quixx1425.workers.dev – Cloudflare Worker `lumora-casino` + D1-Datenbank `lumora` (Ordner `worker/`).
  Der Server ist maßgeblich: Guthaben, Bonus (Serveruhr) und Plinko-Physik laufen in `worker/src/index.js`.
  Die Seite (`index.html`, `css/`, `js/`) wird von `worker/build-assets.mjs` in den Worker gebündelt
  (läuft automatisch vor `wrangler dev/deploy`). Keine Workers-Assets verwenden: deren Upload-Token
  wird vom Proxy der Cloud-Sitzung überschrieben (401).
- Spielerkonten liegen in D1, nicht im Code: Ein Update/Deploy ändert keine Konten.
  Schemaänderungen nur als neue Datei in `worker/migrations/` (nie bestehende ändern), dann `migrate:remote`.

## Update einspielen
1. Ändern, testen: `node --test tests/account.test.mjs`, lokal `cd worker && npm run migrate:local && npx wrangler dev`
   (`.dev.vars` mit `SESSION_SECRET=<64 hex>` anlegen), Browser-Test stumm.
2. Deploy (Cloudflare-Token ist als Netzwerk-Secret für `api.cloudflare.com` in der Umgebung hinterlegt;
   die Variable bekommt nur einen Platzhalter, der Proxy setzt den echten Token ein):
   ```bash
   cd worker && npm ci
   CLOUDFLARE_API_TOKEN=placeholder WRANGLER_SEND_METRICS=false npx wrangler d1 migrations apply lumora --remote
   CLOUDFLARE_API_TOKEN=placeholder WRANGLER_SEND_METRICS=false npx wrangler deploy
   ```
   Danach Live-Test: `URL=https://lumora-casino.quixx1425.workers.dev/` mit stummem Playwright
   (Node-`fetch` braucht `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt`). Testkonten danach löschen.
   Fehlt der Token, mit `request_credential` (Host `api.cloudflare.com`) danach fragen – nie im Chat.

## Neues Spiel
Karte in `js/games.js` auf live setzen, View in `js/views/` anlegen, Route in `js/app.js`.
Ergebnis und Buchung gehören auf den Server (neuer Endpoint in `worker/src/index.js`), nie nur in den Browser.

## Plan (vom Nutzer festgelegt)
Wenn der Nutzer „starte den plan“ schreibt, genau in dieser Reihenfolge:
1. **Blackjack** bauen, live stellen, testen (stumm). Dann **fragen, ob es so passt**, und erst nach seinem OK weiter.
2. **Wheel** (Glücksrad) bauen, live stellen, testen. Dann wieder **fragen, ob es so passt**.
3. **Crash** bauen, live stellen, testen. Dann **fragen, ob es so passt**.

Für jedes Spiel: Ergebnis und Buchung auf dem Server (neuer Endpoint in `worker/src/index.js`, eigene Engine in `js/`),
Karte in `js/games.js` auf live setzen (Live-Spiele stehen in der Lobby automatisch vorne), View in `js/views/`,
Route in `js/app.js`, Verlaufsanzeige in `roundInfo` (`js/games.js`) und `GAME_NAME` (`js/views/player.js`).
Auszahlungsquote per Simulation auf 96–99 % prüfen, Tests in `tests/`. Immer **ohne Ton** testen.
Das Spiel „Drop the Rich“ (Route `freefall`) darf nicht „Drop the Boss“ heißen und keine Original-Grafiken nutzen.

## Lostopf (täglich)
Verkauf 08:00–16:00 Uhr deutscher Zeit, Ziehung 16:00 Uhr (`js/lottery.js`, Tabellen `lottery_days`/`lottery_tickets`).
Die Ziehung läuft per Cron (`[triggers]` in `worker/wrangler.toml`, 14:01 und 15:01 UTC wegen Sommer-/Winterzeit)
und zur Sicherheit auch beim nächsten Seitenaufruf. Der Gewinn kommt als Überweisung von „Lostopf“.
