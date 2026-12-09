// Party: invite 1–4 players; they get a 15-second invitation at the top right.
// The games for the party come later (shown as "Bald" for now).
import { api } from '../remote.js';
import { GameError } from '../account.js';
import { h, $, $$, esc, initials, toast } from '../ui.js';
import { sfx } from '../sound.js';

const GAMES = [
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

// ---------------------------------------------------------------- page
export function renderParty(app) {
  const acc = app.account;
  const el = h(`<section class="party-view" aria-label="Party">
    <div class="card pad pt-head">
      <div><h1>Party</h1><p class="muted" id="pt-sub">Lade bis zu 4 Freunde ein und spielt zusammen. Die Einladung erscheint bei ihnen oben rechts und gilt 15 Sekunden.</p></div>
      <button type="button" class="btn" id="pt-leave" hidden>Party verlassen</button>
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
      <p class="muted">Die Party-Spiele kommen bald.</p>
      <div class="pt-game-grid">${GAMES.map((g) => `<button type="button" class="pt-game" disabled><span class="pt-gi">${g.icon}</span><b>${g.name}</b><span>${g.text}</span><em>Bald</em></button>`).join('')}</div>
    </div>
  </section>`);
  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Party</h1><p class="muted" style="margin-top:8px">Partys gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }

  let P = null, offset = 0, chosen = [], online = [], alive = true, busy = false, timer = 0;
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
  function render() {
    $('#pt-leave', el).hidden = !P;
    $('#pt-leave', el).textContent = P && P.host ? 'Party auflösen' : 'Party verlassen';
    $('#pt-sub', el).textContent = P ? (P.host ? `Deine Party · ${P.members.length} von ${P.max}` : `Party von ${P.members.find((m) => m.host)?.name || '…'} · ${P.members.length} von ${P.max}`) : 'Lade bis zu 4 Freunde ein und spielt zusammen. Die Einladung erscheint bei ihnen oben rechts und gilt 15 Sekunden.';
    renderSlots(); renderLog(); renderInvite();
  }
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
    if (t.dataset.pick) pick(t.dataset.pick);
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
  load().then(schedule); loadOnline();
  return { el, destroy() { alive = false; clearTimeout(timer); clearInterval(tick); clearInterval(onlineIv); } };
}
