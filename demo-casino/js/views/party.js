// Party: invite 1–4 players; they get a 15-second invitation at the top right.
// The games for the party come later (shown as "Bald" for now).
import { api } from '../remote.js';
import { multAt, timeFor, fmtX } from '../crash-engine.js';
import { GameError } from '../account.js';
import { h, $, $$, esc, initials, toast, fmtMoney } from '../ui.js';
import { sfx } from '../sound.js';

const STAKES = [100, 500, 1000, 5000, 10000, 50000, 100000];
const GAMES = [
  { id: 'crash', name: 'Live-Crash', icon: '🚀', text: 'Alle setzen gleich viel. Wer am spätesten vor dem Crash aussteigt, gewinnt den ganzen Topf.', live: true },
  { id: 'coinflip', name: 'Münzwurf-Duell', icon: '🪙', text: 'Kopf oder Zahl, der Gewinner nimmt alles' },
  { id: 'dice', name: 'Würfel-Duell', icon: '🎲', text: 'Wer höher würfelt, gewinnt den Topf' },
  { id: 'rps', name: 'Schere-Stein-Papier', icon: '✂️', text: 'Verdeckt wählen, gleichzeitig aufdecken' },
  { id: 'pot', name: 'Jackpot-Topf', icon: '💰', text: 'Alle zahlen ein, das Rad wählt einen Gewinner' },
];
const ONLINE_MS = 3 * 60e3;

// ---------------------------------------------------------------- invitation popup (top right)
export function showInvite(app, inv, serverNow) {
  const offset = serverNow - Date.now();
  const left = () => inv.expires - (Date.now() + offset);
  if (left() <= 300) return;
  let box = document.querySelector('.pt-stack');
  if (!box) { box = h('<div class="pt-stack" aria-live="assertive"></div>'); document.body.append(box); }
  const el = h(`<div class="pt-invite" role="alertdialog" aria-label="Party-Einladung">
    <div class="pt-inv-top"><span class="pt-av">${esc(initials(inv.from))}</span><div><b>${esc(inv.from)}</b><span>lädt dich zur Party ein</span></div><span class="pt-sec">15</span></div>
    <div class="pt-bar"><i></i></div>
    <div class="pt-btns"><button type="button" class="btn" data-no>Ablehnen</button><button type="button" class="btn primary" data-yes>Annehmen</button></div>
  </div>`);
  box.append(el);
  sfx.bonus();
  const bar = $('.pt-bar i', el), sec = $('.pt-sec', el);
  bar.style.width = `${Math.min(100, (left() / 15000) * 100)}%`;
  requestAnimationFrame(() => { bar.style.transition = `width ${left()}ms linear`; bar.style.width = '0%'; });
  let done = false;
  const close = (cls) => { if (done) return; done = true; clearInterval(iv); el.classList.add(cls || 'out'); setTimeout(() => el.remove(), 400); };
  const iv = setInterval(() => {
    const l = left();
    sec.textContent = String(Math.max(0, Math.ceil(l / 1000)));
    if (l <= 0) { $('.pt-btns', el).innerHTML = '<span class="muted">Einladung abgelaufen</span>'; setTimeout(() => close(), 1200); clearInterval(iv); }
  }, 200);
  el.addEventListener('click', async (e) => {
    const yes = e.target.closest('[data-yes]'), no = e.target.closest('[data-no]');
    if (!yes && !no) return;
    $$('button', el).forEach((b) => { b.disabled = true; });
    try {
      await api('party/respond', { id: inv.id, accept: !!yes });
      if (yes) { toast(`Du bist jetzt in der Party von ${inv.from}!`, 'gold'); location.hash = '#party'; }
      close(yes ? 'ok' : 'out');
    } catch (err) {
      toast(err instanceof GameError ? err.message : 'Das hat nicht geklappt.', 'bad');
      close();
    }
  });
}

// a party game is starting: join within the time left
export function showGameCall(app, g, serverNow) {
  const offset = serverNow - Date.now();
  const left = () => g.until - (Date.now() + offset);
  if (left() <= 300) return;
  let box = document.querySelector('.pt-stack');
  if (!box) { box = h('<div class="pt-stack" aria-live="assertive"></div>'); document.body.append(box); }
  const el = h(`<div class="pt-invite game" role="alertdialog" aria-label="Party-Spiel">
    <div class="pt-inv-top"><span class="pt-av">🚀</span><div><b>Live-Crash · ${esc(fmtMoney(g.stake))}</b><span>${esc(g.host || 'Der Gastgeber')} startet eine Runde. Mitmachen?</span></div><span class="pt-sec">15</span></div>
    <div class="pt-bar"><i></i></div>
    <div class="pt-btns"><button type="button" class="btn" data-no>Nein</button><button type="button" class="btn primary" data-yes>Mitmachen</button></div>
  </div>`);
  box.append(el);
  sfx.bonus();
  const bar = $('.pt-bar i', el), sec = $('.pt-sec', el);
  bar.style.width = `${Math.min(100, (left() / 15000) * 100)}%`;
  requestAnimationFrame(() => { bar.style.transition = `width ${left()}ms linear`; bar.style.width = '0%'; });
  let done = false;
  const close = () => { if (done) return; done = true; clearInterval(iv); el.classList.add('out'); setTimeout(() => el.remove(), 400); };
  const iv = setInterval(() => { const l = left(); sec.textContent = String(Math.max(0, Math.ceil(l / 1000))); if (l <= 0) close(); }, 200);
  el.addEventListener('click', async (e) => {
    const yes = e.target.closest('[data-yes]'), no = e.target.closest('[data-no]');
    if (!yes && !no) return;
    if (no) { close(); return; }
    $$('button', el).forEach((b) => { b.disabled = true; });
    try {
      const d = await api('party/game/join', { id: g.id });
      if (d.user) { app.account.apply(d.user); app.account.emit('change'); }
      location.hash = '#party';
    } catch (err) { toast(err instanceof GameError ? err.message : 'Das hat nicht geklappt.', 'bad'); }
    close();
  });
}

// ---------------------------------------------------------------- page
export function renderParty(app) {
  const acc = app.account;
  const el = h(`<section class="party-view" aria-label="Party">
    <div class="card pad pt-head">
      <div><h1>Party</h1><p class="muted" id="pt-sub">Lade bis zu 4 Freunde ein und spielt zusammen. Die Einladung erscheint bei ihnen oben rechts und gilt 15 Sekunden.</p></div>
      <button type="button" class="btn" id="pt-leave" hidden>Party verlassen</button>
    </div>
    <div class="card pt-crash" id="pt-crash" hidden>
      <div class="pc-top"><span class="pill">🚀 Live-Crash</span><span class="pc-pot" id="pc-pot"></span></div>
      <div class="pc-stage"><svg class="pc-graph" viewBox="0 0 600 260" preserveAspectRatio="none" aria-hidden="true"><path id="pc-area" fill="url(#pc-g)"/><path id="pc-line" fill="none" stroke="#3df5b2" stroke-width="4" stroke-linecap="round"/><defs><linearGradient id="pc-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3df5b2" stop-opacity=".35"/><stop offset="1" stop-color="#3df5b2" stop-opacity="0"/></linearGradient></defs></svg>
        <div class="pc-mult" id="pc-mult">1,00×</div><div class="pc-sub" id="pc-sub"></div></div>
      <div class="pc-players" id="pc-players"></div>
      <div class="pc-actions"><button type="button" class="btn primary big send" id="pc-btn" hidden></button></div>
    </div>
    <div class="pt-slots" id="pt-slots"></div>
    <div class="pt-log" id="pt-log"></div>
    <div class="card pad pt-invitebox" id="pt-invitebox">
      <div class="pt-ib-head"><h2>Spieler einladen</h2><span class="muted" id="pt-room"></span></div>
      <form class="pt-search" novalidate><input class="input" name="q" placeholder="Spielername eingeben …" autocomplete="off" maxlength="20"><button class="btn" type="submit">Hinzufügen</button></form>
      <div class="pt-chosen" id="pt-chosen"></div>
      <div class="pt-online-head muted">Gerade online</div>
      <div class="pt-online" id="pt-online"><p class="muted">lädt …</p></div>
      <button type="button" class="btn primary big send" id="pt-send" disabled>Einladung schicken</button>
    </div>
    <div class="card pad pt-games">
      <h2>Spiel auswählen</h2>
      <p class="muted">Live-Crash ist schon da, weitere Spiele kommen bald. Nur der Gastgeber startet ein Spiel.</p>
      <div class="pt-game-grid">${GAMES.map((g) => `<button type="button" class="pt-game ${g.live ? 'live' : ''}" ${g.live ? `data-game="${g.id}"` : 'disabled'}><span class="pt-gi">${g.icon}</span><b>${g.name}</b><span>${g.text}</span><em>${g.live ? 'Live' : 'Bald'}</em></button>`).join('')}</div>
      <div class="pt-setup" id="pt-setup" hidden>
        <div class="pt-setup-row"><span class="muted">Einsatz für alle</span><div class="pt-stakes">${STAKES.map((c) => `<button type="button" data-stake="${c}">${fmtMoney(c).replace(',00', '')}</button>`).join('')}</div></div>
        <button type="button" class="btn primary big send" id="pt-start">Live-Crash starten</button>
        <p class="muted pt-setup-note">Alle in der Party bekommen 15 Sekunden Zeit zum Mitmachen. Mindestens 2 Spieler.</p>
      </div>
    </div>
  </section>`);
  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Party</h1><p class="muted" style="margin-top:8px">Partys gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }

  let P = null, offset = 0, chosen = [], online = [], alive = true, busy = false, timer = 0;
  let G = null, gTimer = 0, raf = 0, stake = acc.state.settings.pcStake || 1000, setupOpen = false, lastDone = 0, shownGame = 0;
  const seenLog = new Set();
  const now = () => Date.now() + offset;
  const room = () => (P ? P.max - P.members.length - P.invites.filter((i) => i.status === 'pending').length : 4);
  const canInvite = () => !P || P.host;

  function renderSlots() {
    const slots = [];
    const members = P ? P.members : [{ name: acc.state.name, host: true, me: true }];
    for (const m of members) slots.push(`<div class="pt-slot member ${m.me ? 'me' : ''}"><span class="pt-av big">${esc(initials(m.name))}${m.host ? '<i class="pt-crown">👑</i>' : ''}</span><b>${esc(m.name)}</b><span class="muted">${m.host ? 'Gastgeber' : 'dabei'}${m.me ? ' · Du' : ''}</span></div>`);
    for (const i of P ? P.invites.filter((x) => x.status === 'pending') : []) {
      const s = Math.max(0, Math.ceil((i.expires - now()) / 1000));
      slots.push(`<div class="pt-slot pending"><span class="pt-av big dashed">${esc(initials(i.to))}</span><b>${esc(i.to)}</b><span class="pt-wait">wartet … ${s} s</span></div>`);
    }
    while (slots.length < 5) slots.push('<div class="pt-slot empty"><span class="pt-av big empty">+</span><span class="muted">Freier Platz</span></div>');
    $('#pt-slots', el).innerHTML = slots.join('');
  }
  function renderLog() {
    if (!P) return;
    for (const i of P.invites) {
      const key = i.id + i.status;
      if (seenLog.has(key) || i.status === 'pending' || i.status === 'cancelled') continue;
      seenLog.add(key);
      const text = i.status === 'accepted' ? `${i.to} ist der Party beigetreten 🎉` : i.status === 'declined' ? `${i.to} hat abgelehnt` : `Einladung an ${i.to} ist abgelaufen`;
      const row = h(`<div class="pt-logrow ${i.status}"></div>`); row.textContent = text;
      $('#pt-log', el).prepend(row);
      if (i.status === 'accepted') sfx.bonus();
      setTimeout(() => row.remove(), 8000);
    }
  }
  function renderInvite() {
    const box = $('#pt-invitebox', el);
    box.hidden = !canInvite();
    const r = room();
    $('#pt-room', el).textContent = r > 0 ? `noch ${r} ${r === 1 ? 'Platz' : 'Plätze'} frei` : 'Party ist voll';
    chosen = chosen.slice(0, Math.max(0, r));
    $('#pt-chosen', el).innerHTML = chosen.map((n) => `<span class="pt-chip">${esc(n)}<button type="button" data-unpick="${esc(n)}" aria-label="${esc(n)} entfernen">×</button></span>`).join('');
    const taken = new Set([...(P ? P.members.map((m) => m.name.toLowerCase()) : []), ...(P ? P.invites.filter((i) => i.status === 'pending').map((i) => i.to.toLowerCase()) : []), acc.state.name.toLowerCase()]);
    const list = online.filter((o) => !taken.has(o.name.toLowerCase()));
    $('#pt-online', el).innerHTML = list.length ? list.map((o) => `<button type="button" class="pt-person ${chosen.includes(o.name) ? 'on' : ''}" data-pick="${esc(o.name)}"><span class="lb-dot ${o.k}"></span><span class="pt-av">${esc(initials(o.name))}</span>${esc(o.name)}</button>`).join('') : '<p class="muted">Gerade ist sonst niemand online. Du kannst Spieler oben über den Namen hinzufügen.</p>';
    const send = $('#pt-send', el);
    send.disabled = !chosen.length || busy || r <= 0;
    send.textContent = chosen.length ? `Einladung an ${chosen.length} ${chosen.length === 1 ? 'Spieler' : 'Spieler'} schicken` : 'Spieler auswählen';
  }
  let render = function () {
    $('#pt-leave', el).hidden = !P;
    $('#pt-leave', el).textContent = P && P.host ? 'Party auflösen' : 'Party verlassen';
    $('#pt-sub', el).textContent = P ? (P.host ? `Deine Party · ${P.members.length} von ${P.max}` : `Party von ${P.members.find((m) => m.host)?.name || '…'} · ${P.members.length} von ${P.max}`) : 'Lade bis zu 4 Freunde ein und spielt zusammen. Die Einladung erscheint bei ihnen oben rechts und gilt 15 Sekunden.';
    renderSlots(); renderLog(); renderInvite();
  };
  async function load() {
    try { const d = await api('party'); offset = d.now - Date.now(); P = d.party; render(); } catch { /* next try */ }
  }
  async function loadOnline() {
    try {
      const d = await api('leaderboard');
      const t = d.now || Date.now();
      online = d.top.map((r) => ({ name: r.name, k: r.playT && t - r.playT < 120e3 ? 'play' : 'on', seen: r.seen })).filter((r) => r.seen && t - r.seen < ONLINE_MS);
      renderInvite();
    } catch { /* ignore */ }
  }
  // fast while invitations are open, slow otherwise
  function schedule() {
    clearTimeout(timer);
    const pending = P && P.invites.some((i) => i.status === 'pending');
    timer = setTimeout(async () => { if (!alive) return; if (document.visibilityState === 'visible' && P) await load(); schedule(); }, pending ? 2000 : 8000);
  }
  const tick = setInterval(() => { if (P && P.invites.some((i) => i.status === 'pending')) renderSlots(); }, 500);
  const onlineIv = setInterval(() => { if (document.visibilityState === 'visible' && canInvite()) loadOnline(); }, 20000);

  function pick(name) {
    if (chosen.some((c) => c.toLowerCase() === name.toLowerCase())) chosen = chosen.filter((c) => c.toLowerCase() !== name.toLowerCase());
    else if (chosen.length < room()) chosen.push(name);
    else toast(room() > 0 ? `Höchstens ${room()} ${room() === 1 ? 'Spieler' : 'Spieler'} auf einmal.` : 'Die Party ist voll.', 'bad');
    renderInvite();
  }
  el.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.game) { setupOpen = !setupOpen; renderGame(); }
    else if (t.dataset.stake) { stake = +t.dataset.stake; renderGame(); }
    else if (t.id === 'pt-start') {
      t.disabled = true;
      try {
        const d = await api('party/game/start', { game: 'crash', stake });
        offset = d.now - Date.now(); G = d.game; setupOpen = false;
        if (d.user) { acc.apply(d.user); acc.emit('change'); }
        if (acc.state.settings.pcStake !== stake) acc.setSetting('pcStake', stake);
      } catch (err) { toast(err instanceof GameError ? err.message : 'Das hat nicht geklappt.', 'bad'); }
      t.disabled = false; renderGame(); gSchedule();
    } else if (t.id === 'pc-btn') {
      t.disabled = true;
      try {
        const d = await api(t.dataset.act === 'join' ? 'party/game/join' : 'party/game/cashout', { id: G.id });
        offset = d.now - Date.now(); G = d.game;
        if (d.user) { acc.apply(d.user); acc.emit('change'); }
        if (d.cash) { sfx.land(d.cash / 100); toast(`Ausgestiegen bei ${fmtX(d.cash)}!`, 'good'); }
      } catch (err) { toast(err instanceof GameError ? err.message : 'Das hat nicht geklappt.', 'bad'); loadGame(); }
      renderGame();
    }
    else if (t.dataset.pick) pick(t.dataset.pick);
    else if (t.dataset.unpick) { chosen = chosen.filter((c) => c !== t.dataset.unpick); renderInvite(); }
    else if (t.id === 'pt-send') {
      busy = true; renderInvite();
      try {
        const d = await api('party/invite', { names: chosen });
        offset = d.now - Date.now(); P = d.party; chosen = [];
        if (d.sent.length) toast(`Einladung an ${d.sent.join(', ')} geschickt.`, 'good');
        if (d.skipped.length) toast(`Nicht eingeladen: ${d.skipped.join(', ')}`, 'bad', 5000);
      } catch (err) { toast(err instanceof GameError ? err.message : 'Das hat nicht geklappt.', 'bad'); }
      busy = false; render(); schedule();
    } else if (t.id === 'pt-leave') {
      if (t.dataset.confirm !== '1') { t.dataset.confirm = '1'; t.textContent = 'Wirklich?'; setTimeout(() => { delete t.dataset.confirm; render(); }, 3000); return; }
      try { await api('party/leave', {}); P = null; toast('Party verlassen.', ''); } catch { /* ignore */ }
      render();
    }
  });
  $('.pt-search', el).addEventListener('submit', (e) => {
    e.preventDefault();
    const q = e.target.q.value.trim();
    if (!q) return;
    if (q.toLowerCase() === acc.state.name.toLowerCase()) { toast('Dich selbst kannst du nicht einladen.', 'bad'); return; }
    if (!chosen.some((c) => c.toLowerCase() === q.toLowerCase())) pick(q);
    e.target.q.value = '';
  });
  // ---------------------------------------------------------------- live crash
  const crashAt = () => (G && G.crash ? G.t0 + timeFor(G.crash) : Infinity);
  function renderGame() {
    const host = P && P.host;
    $('#pt-setup', el).hidden = !(setupOpen && host && !(G && (G.status === 'join' || G.status === 'run')));
    $$('[data-stake]', el).forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.stake === stake)));
    $('#pt-start', el).textContent = `Live-Crash starten · ${fmtMoney(stake)} pro Spieler`;
    $$('[data-game]', el).forEach((b) => { b.disabled = !host || (G && (G.status === 'join' || G.status === 'run')); b.title = host ? '' : 'Nur der Gastgeber startet Spiele'; });
    const box = $('#pt-crash', el);
    box.hidden = !G;
    if (!G) return;
    // a new round: bring the curve into view
    if (G.id !== shownGame && (G.status === 'join' || G.status === 'run')) { shownGame = G.id; requestAnimationFrame(() => box.scrollIntoView({ behavior: 'smooth', block: 'start' })); }
    const pot = G.stake * G.players.length;
    $('#pc-pot', el).innerHTML = `Topf <b>${fmtMoney(pot)}</b> · ${G.players.length} × ${fmtMoney(G.stake)}`;
    const me = G.players.find((x) => x.me);
    const best = Math.max(0, ...G.players.map((x) => x.cash || 0));
    const crashed = G.status === 'done' || (G.status === 'run' && now() >= crashAt());
    $('#pc-players', el).innerHTML = G.players.map((x) => {
      const win = G.result && G.result.winners && G.result.winners.includes(x.name);
      const st = x.cash ? `raus bei ${fmtX(x.cash)}` : G.status === 'join' ? 'bereit' : crashed ? 'gecrasht' : 'drin …';
      const cls = win ? 'win' : x.cash ? (x.cash === best ? 'lead' : 'out') : crashed ? 'dead' : G.status === 'run' ? 'in' : '';
      return `<div class="pc-p ${cls} ${x.me ? 'me' : ''}"><span class="pt-av">${esc(initials(x.name))}</span><b>${esc(x.name)}${win ? ' 👑' : ''}</b><span>${st}</span></div>`;
    }).join('');
    const btn = $('#pc-btn', el);
    btn.hidden = true; btn.disabled = false;
    if (G.status === 'join' && !G.joined) { btn.hidden = false; btn.dataset.act = 'join'; btn.textContent = `Mitmachen · ${fmtMoney(G.stake)}`; }
    if (G.status === 'run' && me && !me.cash && !crashed && now() >= G.t0) { btn.hidden = false; btn.dataset.act = 'cash'; btn.textContent = 'Aussteigen!'; btn.classList.add('cashout'); } else btn.classList.remove('cashout');
  }
  function curve(m100, crashed) {
    // x: time, y: multiplier (log scale up to the current value, at least 2×)
    const ms = timeFor(m100), W = 600, Hh = 260, top = Math.max(200, m100);
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const t = (ms * i) / 40, m = Math.exp(0.00006 * t) * 100;
      const x = ms ? (t / Math.max(ms, 8000)) * W : 0, y = Hh - 10 - ((m - 100) / (top - 100)) * (Hh - 40);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    const d = 'M' + pts.join(' L');
    $('#pc-line', el).setAttribute('d', d);
    $('#pc-line', el).setAttribute('stroke', crashed ? '#ff6b86' : '#3df5b2');
    $('#pc-area', el).setAttribute('d', `${d} L${pts[pts.length - 1].split(',')[0]},${Hh} L0,${Hh} Z`);
  }
  function frame() {
    raf = requestAnimationFrame(frame);
    if (!G) return;
    const n = now(), multEl = $('#pc-mult', el), sub = $('#pc-sub', el), stage = $('.pc-stage', el);
    if (G.status === 'join') {
      multEl.textContent = `${Math.max(0, Math.ceil((G.joinUntil - n) / 1000))} s`; multEl.className = 'pc-mult wait';
      sub.textContent = G.joined ? 'Warte auf die anderen …' : 'Mach mit, bevor die Zeit abläuft!'; curve(100, false);
    } else if (G.status === 'run' && n < G.t0) {
      multEl.textContent = `${Math.ceil((G.t0 - n) / 1000)}`; multEl.className = 'pc-mult wait'; sub.textContent = 'Gleich geht es los …'; curve(100, false);
    } else if (G.status === 'run' || G.status === 'done') {
      const end = crashAt(), crashed = G.status === 'done' || n >= end;
      const m = crashed && G.crash ? G.crash : multAt(n - G.t0);
      multEl.textContent = fmtX(m); multEl.className = 'pc-mult ' + (crashed ? 'crashed' : 'live');
      stage.classList.toggle('boom', crashed);
      if (crashed && G.status === 'done' && G.result) {
        const r = G.result;
        sub.innerHTML = r.refund ? `💥 Crash bei ${fmtX(r.crash)} · niemand ist rechtzeitig raus, alle bekommen ihren Einsatz zurück` : `💥 Crash bei ${fmtX(r.crash)} · 🏆 <b>${esc(r.winners.join(' & '))}</b> gewinnt ${fmtMoney(Math.floor(r.pot / r.winners.length))} (raus bei ${fmtX(r.best)})`;
      } else sub.textContent = crashed ? '💥 CRASH!' : 'Wer traut sich am längsten?';
      curve(m, crashed);
      if (crashed && G.status === 'run') loadGame();
    } else if (G.status === 'cancelled') {
      multEl.textContent = '—'; multEl.className = 'pc-mult wait'; sub.textContent = 'Abgebrochen: zu wenige Mitspieler. Einsätze sind zurück.'; curve(100, false);
    }
    // the cash-out button appears as soon as the round runs
    const btn = $('#pc-btn', el);
    if (G.status === 'run' && n >= G.t0 && n < crashAt() && btn.hidden && G.players.some((x) => x.me && !x.cash)) renderGame();
    if (G.status === 'run' && n >= crashAt() && !btn.hidden) renderGame();
  }
  let gLoading = false;
  async function loadGame() {
    if (gLoading) return; gLoading = true;
    try {
      const d = await api('party/game');
      offset = d.now - Date.now();
      const was = G && G.status;
      G = d.game;
      if (G && G.status === 'done' && was !== 'done' && lastDone !== G.id) {
        lastDone = G.id; acc.refresh().catch(() => {});
        const r = G.result, me = G.players.find((x) => x.me);
        if (r && me && r.winners.includes(me.name)) { sfx.bonus(); toast(`🏆 Du gewinnst den Topf: ${fmtMoney(Math.floor(r.pot / r.winners.length))}!`, 'gold', 6000); }
      }
      if (G && G.status === 'cancelled' && was && was !== 'cancelled') acc.refresh().catch(() => {});
      renderGame();
    } catch { /* next try */ }
    gLoading = false;
  }
  // every second while a round is on, otherwise now and then
  function gSchedule() {
    clearTimeout(gTimer);
    const live = G && (G.status === 'join' || G.status === 'run');
    gTimer = setTimeout(async () => { if (!alive) return; if (document.visibilityState === 'visible' && P) await loadGame(); gSchedule(); }, live ? 1000 : 6000);
  }
  const origRender = render;
  render = () => { origRender(); renderGame(); };

  load().then(() => { schedule(); loadGame().then(gSchedule); }); loadOnline();
  raf = requestAnimationFrame(frame);
  const onCall = () => { loadGame().then(gSchedule); };
  window.addEventListener('party-game', onCall);
  return { el, destroy() { window.removeEventListener('party-game', onCall); alive = false; clearTimeout(timer); clearTimeout(gTimer); cancelAnimationFrame(raf); clearInterval(tick); clearInterval(onlineIv); } };
}
