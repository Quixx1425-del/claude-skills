import { connectCloud, LocalStore, hashPassword } from './store.js';
import { detectServer, ServerStore, RemoteAccount, api } from './remote.js';
import { Account, newAccountState, normalizeState, NAME_RE, GameError, BONUS_INTERVAL } from './account.js';
import { h, $, $$, esc, fmtMoney, fmtSigned, fmtCountdown, toast, tweenNumber, initials, ICON } from './ui.js';
import { setSoundEnabled, sfx } from './sound.js';
import { renderLobby, decorBoard } from './views/lobby.js';
import { createPlinkoView } from './views/plinko.js';
import { renderMines } from './views/mines.js';
import { renderFreefall } from './views/freefall.js';
import { renderLeaderboard } from './views/leaderboard.js';
import { renderSend } from './views/send.js';
import { renderBlackjack } from './views/blackjack.js';
import { renderCrash } from './views/crash.js';
import { renderWheel } from './views/wheel.js';
import { renderRoulette } from './views/roulette.js';
import { renderDice } from './views/dice.js';
import { renderLimbo } from './views/limbo.js';
import { renderSlots } from './views/slots.js';
import { renderKeno } from './views/keno.js';
import { renderChicken } from './views/chicken.js';
import { renderMissions } from './views/missions.js';
import { renderLottery } from './views/lottery.js';
import { renderParty, showInvite, showGameCall } from './views/party.js';
import { renderScratch } from './views/scratch.js';
import { renderProfile } from './views/profile.js';
import { renderSettings } from './views/settings.js';

const root = document.getElementById('app');
const TAB = Math.random().toString(36).slice(2, 10);
const ROUTES = {
  lobby: { title: 'Lobby', icon: 'lobby', render: renderLobby },
  plinko: { title: 'Plinko', icon: 'plinko' },
  mines: { title: 'Mines', icon: 'mines', render: renderMines },
  freefall: { title: 'Drop the Rich', short: 'Drop', icon: 'freefall', render: renderFreefall },
  // phone tab bar has room for 6: Blackjack is reached from the lobby there
  blackjack: { title: 'Blackjack', icon: 'blackjack', render: renderBlackjack, noTab: true },
  crash: { title: 'Crash', icon: 'crash', render: renderCrash, noTab: true },
  wheel: { title: 'Glücksrad', icon: 'wheel', render: renderWheel, noTab: true },
  roulette: { title: 'Roulette', icon: 'roulette', render: renderRoulette, noTab: true },
  dice: { title: 'Dice', icon: 'dice', render: renderDice, noTab: true },
  limbo: { title: 'Limbo', icon: 'limbo', render: renderLimbo, noTab: true },
  slots: { title: 'Spielautomat', icon: 'slots', render: renderSlots, noTab: true },
  chicken: { title: 'Hühnerlauf', icon: 'chicken', render: renderChicken, noTab: true },
  keno: { title: 'Keno', icon: 'keno', render: renderKeno, noTab: true },
  scratch: { title: 'Rubbellos', icon: 'scratch', render: renderScratch, noTab: true },
  party: { title: 'Party', icon: 'party', render: renderParty, noTab: true },
  missions: { title: 'Aufgaben', icon: 'missions', render: renderMissions, noTab: true },
  lottery: { title: 'Lostopf', icon: 'lottery', render: renderLottery, noTab: true },
  leaderboard: { title: 'Rangliste', icon: 'trophy', render: renderLeaderboard },
  profile: { title: 'Profil', icon: 'profile', render: renderProfile },
  // on phones the settings are reached from the profile page (bottom bar has room for 6)
  // the phone tab bar has room for 6: these two are linked from the profile there
  send: { title: 'Geld schicken', short: 'Senden', icon: 'send', render: renderSend, noTab: true },
  settings: { title: 'Einstellungen', short: 'Optionen', icon: 'settings', render: renderSettings, noTab: true },
};

const app = {
  store: null,
  account: null,
  view: null,
  plinko: null,
  cleanup: [],
};
window.__lumora = app; // handy for debugging in the console

// ---------------------------------------------------------------- boot
async function boot() {
  root.innerHTML = `<div class="boot"><div style="text-align:center"><div class="spin"></div><p class="muted" id="boot-msg">Konto wird geladen …</p><p id="boot-slow"></p></div></div>`;
  // Hosted on the Lumora server: accounts live in its database.
  if (!window.claude) {
    const server = await detectServer();
    if (server) {
      app.store = new ServerStore();
      app.inbox = server.inbox;
      if (server.user) start(server.user);
      else renderAuth('server-register');
      return;
    }
  }
  let settled = false;
  const cloud = await connectCloud(() => {
      if (settled) return;
      $('#boot-msg').textContent = 'Verbindung zu deinem Konto dauert länger als üblich …';
      const b = h('<button class="btn" style="margin-top:14px">Lokal in diesem Browser spielen</button>');
      b.onclick = () => { settled = true; startLocal(); };
      $('#boot-slow').append(b);
  });
  if (settled) return;
  settled = true;
  if (cloud) {
    app.store = cloud;
    let state = null;
    try { state = await cloud.load(); } catch (e) {
      root.innerHTML = `<div class="boot"><div class="dialog"><h2>Konto nicht erreichbar</h2><p>Dein Konto konnte gerade nicht geladen werden. Bitte versuche es gleich noch einmal.</p><div class="row"><button class="btn primary" onclick="location.reload()">Erneut versuchen</button></div></div></div>`;
      return;
    }
    if (state) start(state);
    else if (LocalStore.available() && new LocalStore().session()) startLocal(); // a guest who already plays in this browser
    else renderAuth('cloud');
  } else startLocal();
}

function startLocal() {
  if (!LocalStore.available()) {
    root.innerHTML = `<div class="boot"><div class="dialog"><h2>Speicher nicht verfügbar</h2><p>Dein Browser blockiert den lokalen Speicher. Ohne ihn kann kein Konto angelegt werden.</p></div></div>`;
    return;
  }
  const store = new LocalStore();
  app.store = store;
  const sess = store.session();
  if (sess && store.exists(sess)) { store.use(sess); store.load().then(start); }
  else renderAuth('register');
}

// ---------------------------------------------------------------- auth
const GUEST_NOTE = 'Achtung: Über diesen geteilten Link kann dein Spielstand nicht dauerhaft gespeichert werden. Er liegt nur vorübergehend in diesem Browser und kann verloren gehen, zum Beispiel in der Claude-App, in einem anderen Browser oder nach einiger Zeit.';
function renderAuth(kind, notice = '') {
  const cloud = kind === 'cloud';
  const server = kind.startsWith('server');
  const login = kind === 'login' || kind === 'server-login';
  root.innerHTML = '';
  const el = h(`<div class="auth">
    <section class="auth-art"><canvas aria-hidden="true"></canvas>
      <a class="brand" href="#" style="position:relative">${ICON.logo}<span><b>Lumora</b><small>DEMO-CASINO</small><small class="by">by Oskar</small></span></a>
      <div class="copy"><span class="pill live">Nur virtuelles Geld</span><h1>Spielen ohne Risiko.</h1>
      <p>Ein Casino nur mit Spielgeld: echte Physik, faire Quoten, keine Einzahlungen, keine Auszahlungen.</p></div>
    </section>
    <section class="auth-form">
      <form novalidate>
        ${notice ? `<div class="gift" style="background:rgba(143,240,255,.08);border-color:rgba(143,240,255,.3)"><div class="note" style="color:var(--ink-2)">${esc(notice)}</div></div>` : ''}
        <div><h2 style="font-size:26px">${login ? 'Willkommen zurück' : 'Konto erstellen'}</h2>
        <p class="muted" style="margin-top:6px">${server ? (login ? 'Melde dich mit Spielername und Passwort an. Dein Konto ist auf jedem Gerät gleich.' : 'Dein Konto wird auf dem Server gespeichert. Du kannst dich auf jedem Gerät mit Name und Passwort anmelden.') : cloud ? 'Dein Konto wird mit deinem Claude-Login verknüpft. Guthaben, Bonus-Timer und Verlauf sind auf allen deinen Geräten gleich.' : login ? 'Melde dich mit deinem lokalen Konto an.' : 'Lokales Konto: Daten bleiben in diesem Browser gespeichert.'}</p></div>
        ${login ? '' : `<div class="gift">${ICON.gift}<div><b>1.000 $ Startguthaben</b><div class="note">plus jede Stunde 1.000 $ Bonus, nur virtuelles Geld</div></div></div>`}
        <div class="field"><label for="a-name">Spielername</label><input class="input" id="a-name" name="name" autocomplete="username" maxlength="20" required></div>
        ${cloud ? '' : `<div class="field"><label for="a-pass">Passwort</label><input class="input" id="a-pass" name="pass" type="password" autocomplete="${login ? 'current-password' : 'new-password'}" required></div>`}
        <div class="err-text" role="alert" data-err></div>
        <button class="btn primary big" type="submit">${login ? 'Anmelden' : 'Konto erstellen & 1.000 $ erhalten'}</button>
        ${cloud ? '' : `<div class="switcher">${login ? 'Noch kein Konto?' : 'Schon ein Konto?'} <button type="button" data-switch>${login ? 'Registrieren' : 'Anmelden'}</button></div>`}
        <p class="note">Mit dem Fortfahren bestätigst du, dass hier ausschließlich mit virtuellem Demo-Geld ohne realen Wert gespielt wird.</p>
      </form>
    </section></div>`);
  root.append(el);
  const stopDecor = decorBoard($('canvas', el), 'high');
  const form = $('form', el);
  const err = $('[data-err]', el);
  $('[data-switch]', el)?.addEventListener('click', () => { stopDecor(); renderAuth((server ? 'server-' : '') + (login ? 'register' : 'login'), notice); });
  $('#a-name', el).focus();
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = form.name.value.trim();
    const pass = form.pass ? form.pass.value : '';
    const btn = $('button[type=submit]', form);
    err.textContent = '';
    if (!login && !NAME_RE.test(name)) { err.textContent = 'Spielername: 3–20 Zeichen (Buchstaben, Ziffern, _ . -).'; return; }
    if (!cloud && pass.length < (login ? 1 : 6)) { err.textContent = login ? 'Bitte Passwort eingeben.' : 'Das Passwort braucht mindestens 6 Zeichen.'; return; }
    btn.disabled = true;
    try {
      if (server) {
        const data = await api(login ? 'login' : 'register', { name, pass });
        stopDecor(); start(data.user, !!data.created);
      } else if (cloud) {
        // Never overwrite an account that already exists (e.g. created on another device meanwhile).
        const existing = await app.store.load();
        const state = existing || newAccountState(name, Date.now());
        if (!existing) {
          try {
            await app.store.save(state);
          } catch (we) {
            // Visitors who may only view this page (e.g. opened through a shared link)
            // cannot save to the Claude account store: keep their game in this browser.
            if (we && ['invalid_argument', 'not_granted', 'revoked', 'capability_disabled', 'capability_removed'].includes(we.code) && LocalStore.available()) {
              app.store = new LocalStore();
              stopDecor();
              renderAuth('register', GUEST_NOTE);
              return;
            }
            throw we;
          }
        }
        stopDecor(); start(state, !existing);
      } else if (login) {
        const raw = app.store.getRaw(name);
        const ok = raw && raw.auth && (await hashPassword(pass, raw.auth.salt)).hash === raw.auth.hash;
        if (!ok) { err.textContent = 'Spielername oder Passwort ist falsch.'; btn.disabled = false; return; }
        app.store.use(name); app.store.setSession(name);
        stopDecor(); start(await app.store.load());
      } else {
        if (app.store.exists(name)) { err.textContent = 'Dieser Spielername ist in diesem Browser schon vergeben.'; btn.disabled = false; return; }
        const state = newAccountState(name, Date.now());
        state.auth = await hashPassword(pass);
        app.store.use(name);
        await app.store.save(state);
        app.store.setSession(name);
        stopDecor(); start(state, true);
      }
    } catch (ex) {
      err.textContent = ex instanceof GameError ? ex.message : 'Das hat nicht geklappt: ' + (ex.message || ex.code || ex);
      btn.disabled = false;
    }
  });
}

// ---------------------------------------------------------------- shell
function start(state, isNew = false) {
  const acc = app.store.mode === 'server' ? new RemoteAccount(state) : new Account(app.store, state);
  app.account = acc;
  setSoundEnabled(acc.state.settings.sound);
  document.documentElement.classList.toggle('reduce-motion', !!acc.state.settings.reduceMotion);
  root.innerHTML = '';
  const nav = Object.entries(ROUTES).map(([id, r]) => `<a href="#${id}" data-route="${id}">${ICON[r.icon]}<span>${r.title}</span>${id === 'missions' ? '<span class="tag ms-badge" data-msbadge hidden></span>' : ''}${['plinko', 'mines', 'freefall', 'blackjack', 'crash', 'wheel', 'roulette', 'dice', 'limbo', 'slots', 'keno', 'scratch', 'chicken'].includes(id) ? '<span class="tag">Live</span>' : ''}</a>`);
  const shell = h(`<div class="shell">
    <aside class="side"><a class="brand" href="#lobby">${ICON.logo}<span><b>Lumora</b><small>DEMO-CASINO</small><small class="by">by Oskar</small></span></a>
      <nav class="nav" aria-label="Hauptnavigation">${nav.slice(0, 14).join('')}<div class="sep"></div>${nav.slice(14).join('')}</nav>
      <div class="side-foot"><strong>Nur Spielgeld</strong>Keine Einzahlungen, keine Auszahlungen, kein echtes Geld.</div></aside>
    <div class="main">
      <header class="top">
        <a class="brand" href="#lobby">${ICON.logo}<b>Lumora</b></a>
        <span class="top-title" data-title></span><span class="top-spacer"></span>
        <div class="wallet" aria-live="polite"><span class="sr">Kontostand</span>${ICON.coin}<span class="amt money" data-amt></span><span class="demo">DEMO</span></div>
        <button class="bonus-btn" type="button" data-bonus aria-label="Stündlicher Bonus">
          <svg class="ring" viewBox="0 0 32 32"><circle class="bg" cx="16" cy="16" r="13"/><circle class="fg" cx="16" cy="16" r="13" stroke-dasharray="81.7" stroke-dashoffset="0"/></svg>
          <span class="t"><small>Bonus</small><span data-bonus-t></span></span></button>
        <a class="avatar" href="#profile" data-av aria-label="Profil"></a>
      </header>
      <main class="page" id="page"></main>
    </div>
    <nav class="tabbar" aria-label="Navigation">${Object.entries(ROUTES).filter(([, r]) => !r.noTab).map(([id, r]) => `<a href="#${id}" data-route="${id}">${ICON[r.icon]}<span>${r.short || r.title}</span></a>`).join('')}</nav>
  </div>`);
  root.append(shell);
  app.page = $('#page', shell);

  // wallet
  const amt = $('[data-amt]', shell), wallet = $('.wallet', shell);
  let shown = acc.shownBalance, stopTween = null, flashT;
  amt.textContent = fmtMoney(shown);
  const syncWallet = () => {
    const target = acc.shownBalance;
    if (target === shown) return;
    const diff = target - shown;
    stopTween && stopTween();
    const from = shown; shown = target;
    stopTween = tweenNumber(from, target, 650, (v) => { amt.textContent = fmtMoney(v); });
    wallet.classList.remove('up', 'down');
    wallet.classList.add(diff > 0 ? 'up' : 'down');
    clearTimeout(flashT);
    flashT = setTimeout(() => wallet.classList.remove('up', 'down'), 900);
    if (diff > 0) {
      const f = h('<span class="float-delta pos"></span>');
      f.textContent = fmtSigned(diff);
      wallet.append(f);
      setTimeout(() => f.remove(), 1500);
    }
  };
  const avatar = $('[data-av]', shell);
  const syncName = () => { avatar.textContent = initials(acc.state.name); };
  syncName();

  // bonus button + countdown
  const bonusBtn = $('[data-bonus]', shell), bonusT = $('[data-bonus-t]', shell), ring = $('.ring .fg', shell);
  const bonusTick = () => {
    const ready = acc.bonusAvailable();
    const left = acc.bonusReadyAt() - Date.now();
    bonusBtn.classList.toggle('ready', ready);
    bonusT.textContent = ready ? '1.000 $ abholen' : fmtCountdown(left);
    bonusBtn.setAttribute('aria-label', ready ? 'Stündlichen Bonus abholen' : `Nächster Bonus in ${fmtCountdown(left)}`);
    const frac = ready ? 1 : 1 - Math.min(1, Math.max(0, left / BONUS_INTERVAL));
    ring.style.strokeDashoffset = String(81.7 * (1 - frac));
  };
  bonusTick();
  const bonusIv = setInterval(bonusTick, 1000);
  bonusBtn.addEventListener('click', () => app.claimBonus());

  // daily missions: badge with rewards ready to claim, a toast when one is done
  const seenDone = new Set((acc.missions ? acc.missions.list : []).filter((m) => m.done).map((m) => acc.missions.day + m.id));
  const syncMissions = () => {
    const M = acc.missions;
    if (!M) return;
    const ready = M.list.filter((m) => m.done && !m.claimed).length + (M.bonus.ready && !M.bonus.claimed ? 1 : 0);
    $$('[data-msbadge]').forEach((b) => { b.hidden = !ready; b.textContent = String(ready); });
    // wait until every result on screen is shown, so the toast spoils nothing
    if (acc.pending && acc.pending.size) return;
    for (const m of M.list) {
      const key = M.day + m.id;
      if (m.done && !seenDone.has(key)) { seenDone.add(key); toast(`Aufgabe geschafft: ${m.text}. Hol dir ${fmtMoney(m.reward)} unter „Aufgaben“ ab!`, 'gold', 6000); sfx.bonus(); }
    }
  };
  acc.on((type, data) => {
    if (type === 'change' || type === 'reveal') syncMissions();
    if (type === 'change') { syncWallet(); syncName(); bonusTick(); }
    if (type === 'gift') { toast(data.from === 'Lostopf' ? `🎉 Dein Los wurde gezogen! Du hast den Lostopf gewonnen: +${fmtMoney(data.amount)}` : `${data.from} hat dir ${fmtMoney(data.amount)} geschickt!`, 'gold', data.from === 'Lostopf' ? 12000 : 6000); sfx.bonus(); }
    if (type === 'saveerror') toast('Speichern fehlgeschlagen – wird erneut versucht.', 'bad', 4500);
    if (type === 'saved') toast('Gespeichert.', 'good', 1800);
  });

  syncMissions();

  // single active window
  app.store.claimSession(TAB).catch(() => {});
  const unwatch = app.store.watchSession((tab) => { if (tab && tab !== TAB && !acc.locked) lock(); });
  app.cleanup.push(() => { clearInterval(bonusIv); unwatch && unwatch(); });

  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('pagehide', () => { acc.flush().catch(() => {}); });
  route();
  // money other players sent while you were away
  for (const g of app.inbox || []) acc.emit('gift', g);
  app.inbox = null;
  // server mode: look for new money and changes from other devices now and then
  // The server holds this request up to 20 s and answers at once when a party
  // invitation (or money from a player) arrives; a full refresh at least once a minute.
  if (app.store.mode === 'server') {
    let live = true, since = 0, sinceGame = 0, lastRefresh = Date.now();
    const pause = (ms) => new Promise((r) => setTimeout(r, ms));
    app.cleanup.push(() => { live = false; });
    (async () => {
      while (live) {
        if (document.visibilityState !== 'visible' || acc.locked) { await pause(2000); continue; }
        let d;
        try { d = await api(`party/wait?since=${since}&sinceGame=${sinceGame}`); } catch { await pause(8000); continue; }
        if (!live) break;
        for (const inv of d.invites || []) { since = Math.max(since, inv.id); showInvite(app, inv, d.now); }
        // a party game starts: on the party page it shows there, elsewhere as a call at the top right
        for (const g of d.games || []) { sinceGame = Math.max(sinceGame, g.id); if (location.hash !== '#party') showGameCall(app, g, d.now); else window.dispatchEvent(new Event('party-game')); }
        if (d.gifts || Date.now() - lastRefresh > 60000) { lastRefresh = Date.now(); await acc.refresh().catch(() => {}); }
        if (d.gifts) await pause(3000); // gifts not yet picked up (e.g. a ball still falling): don't ask again at once
      }
    })();
  }
  if (isNew) toast('Willkommen! 1.000 $ Startguthaben wurden gutgeschrieben.', 'gold', 4500);
}

function onVisible() {
  if (document.visibilityState === 'hidden') app.account?.flush().catch(() => {});
  // Server mode: pick up changes made on another device meanwhile.
  else if (app.store?.mode === 'server') app.account?.refresh().catch(() => {});
}

function lock() {
  const acc = app.account;
  acc.locked = true;
  acc.emit('locked');
  acc.flush().catch(() => {});
  const o = h(`<div class="lockbar"><div class="dialog"><h2>In einem anderen Fenster geöffnet</h2>
    <p>Dein Konto wird gerade in einem anderen Tab oder auf einem anderen Gerät benutzt. Damit dein Guthaben stimmt, ist immer nur ein Fenster aktiv.</p>
    <div class="row"><button class="btn primary">Hier weiterspielen</button></div></div></div>`);
  document.body.append(o);
  $('button', o).addEventListener('click', async () => {
    $('button', o).disabled = true;
    try {
      await app.store.claimSession(TAB);
      await new Promise((r) => setTimeout(r, 1200)); // let the other window flush its last write
      const fresh = await app.store.load();
      if (fresh) { acc.revealAll(); acc.state = normalizeState(fresh); }
      acc.locked = false;
      acc.emit('change');
      o.remove();
      route(true);
    } catch {
      $('button', o).disabled = false;
      toast('Konnte nicht übernehmen. Bitte erneut versuchen.', 'bad');
    }
  });
}

app.claimBonus = async () => {
  const acc = app.account;
  if (!acc.bonusAvailable()) { toast(`Nächster Bonus in ${fmtCountdown(acc.bonusReadyAt() - Date.now())}.`); return; }
  $$('[data-bonus],[data-claim]').forEach((b) => { b.disabled = true; });
  try {
    await acc.claimBonus();
    sfx.bonus();
    toast(`${fmtMoney(1000_00)} Bonus gutgeschrieben!`, 'gold');
  } catch (e) {
    toast(e instanceof GameError ? e.message : 'Bonus konnte nicht gespeichert werden. Bitte erneut versuchen.', 'bad');
  } finally {
    $$('[data-bonus]').forEach((b) => { b.disabled = false; });
    acc.emit('change');
  }
};

app.logout = async () => {
  await app.account.flush().catch(() => {});
  if (app.store.mode === 'server') await api('logout', {}).catch(() => {});
  app.store.setSession(null);
  location.hash = '';
  location.reload();
};
app.deleteLocalAccount = async () => {
  await app.store.remove();
  app.store.setSession(null);
  location.hash = '';
  location.reload();
};

// ---------------------------------------------------------------- router
function route(force) {
  let id = (location.hash || '').replace('#', '');
  if (!ROUTES[id]) id = 'lobby';
  if (app.current === id && force !== true) return;
  app.current = id;
  const r = ROUTES[id];
  document.title = `${r.title} · Lumora Demo-Casino`;
  $('[data-title]').textContent = r.title;
  $$('[data-route]').forEach((a) => { if (a.dataset.route === id) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (app.view) { app.view.destroy(); app.view.el.remove(); app.view = null; }
  if (id === 'plinko') {
    if (!app.plinko) { app.plinko = createPlinkoView(app); app.page.append(app.plinko.el); }
    app.plinko.el.classList.remove('page-enter'); void app.plinko.el.offsetWidth; app.plinko.el.classList.add('page-enter');
    app.plinko.show();
  } else {
    app.plinko && app.plinko.hide();
    app.view = r.render(app);
    app.view.el.classList.add('page-enter');
    app.page.append(app.view.el);
  }
  window.scrollTo(0, 0);
}

boot();
