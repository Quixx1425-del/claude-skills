# Lumora Demo-Casino – Hinweise für Claude

- Nur virtuelles Geld. Keine Einzahlungen/Auszahlungen einbauen.
- **Sound ist standardmäßig aus.** Browser-Tests immer mit `chromium.launch({ args: ['--mute-audio'] })`. Niemals mit Ton testen.
- Live-Version: Cloudflare Worker `lumora-casino` + D1-Datenbank `lumora` (Ordner `worker/`).
  Der Server ist maßgeblich: Guthaben, Bonus (Serveruhr) und Plinko-Physik laufen in `worker/src/index.js`,
  die Seite (`index.html`, `css/`, `js/`) wird als statische Assets mit ausgeliefert.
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
   Fehlt der Token, mit `request_credential` (Host `api.cloudflare.com`) danach fragen – nie im Chat.

## Neues Spiel
Karte in `js/games.js` auf live setzen, View in `js/views/` anlegen, Route in `js/app.js`.
Ergebnis und Buchung gehören auf den Server (neuer Endpoint in `worker/src/index.js`), nie nur in den Browser.
