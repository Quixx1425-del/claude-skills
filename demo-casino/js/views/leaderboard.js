// Rangliste: all accounts on the server ranked by balance. Refreshes on its
// own every few seconds while the page is open and visible.
import { api } from '../remote.js';
import { h, $, esc, fmtMoney, initials, tweenNumber } from '../ui.js';
import { openPlayer, GAME_NAME } from './player.js';

const REFRESH_MS = 10000;
const MEDAL = ['#ffd23f', '#c9d2e3', '#e0a066'];
const PLAYING_MS = 2 * 60e3;   // a round in the last 2 minutes: playing right now
const ONLINE_MS = 3 * 60e3;    // page open (seen in the last 3 minutes): online
function ago(ms) {
  const m = Math.floor(ms / 60e3);
  if (m < 60) return `vor ${Math.max(1, m)} Min.`;
  const h = Math.floor(m / 60);
  if (h < 24) return `vor ${h} Std.`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'gestern' : `vor ${d} Tagen`;
}
// status of a row: playing / online / offline, with a short text
function status(r, now) {
  if (r.playT && now - r.playT < PLAYING_MS) return { k: 'play', t: `spielt ${GAME_NAME[r.playG] || ''}`.trim() };
  if (r.seen && now - r.seen < ONLINE_MS) return { k: 'on', t: 'online' };
  return { k: 'off', t: r.seen ? `zuletzt ${ago(now - r.seen)}` : 'offline' };
}

export function renderLeaderboard(app) {
  const el = h(`<div class="lb">
    <section class="card pad lb-head">
      <div><h1>Rangliste</h1><p class="muted">Alle Spieler nach Guthaben. Tippe auf einen Spieler für seine Statistiken oder um ihm Geld zu schicken.</p></div>
      <div class="lb-meta"><span class="lb-live"><i></i><span data-upd>lädt …</span></span><span class="muted" data-total></span><span class="lb-online" data-online></span></div>
    </section>
    <form class="lb-search" novalidate><input class="input" name="q" placeholder="Spieler suchen …" autocomplete="off" maxlength="20" aria-label="Spieler suchen"><button class="btn" type="submit">Öffnen</button></form>
    <section class="lb-me card pad" data-me data-player="" hidden></section>
    <section class="lb-podium" data-podium></section>
    <section class="card lb-list"><div data-list></div></section>
  </div>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Rangliste</h1><p class="muted" style="margin-top:8px">Die Rangliste gibt es in der Online-Version von Lumora, weil dort alle Konten auf dem Server liegen.</p></section>`;
    return { el, destroy() {} };
  }

  const myName = () => app.account.state.name;
  let prevRank = new Map();   // name -> rank on the last update, for the arrows
  let shownBal = new Map();   // name -> balance shown, for the counting animation
  let lastOk = 0, timer = 0, tick = 0, stops = [];
  let alive = true;

  function moveBadge(name, rank) {
    const before = prevRank.get(name);
    if (before === undefined || before === rank) return '';
    return before > rank ? `<span class="lb-move up" title="${before - rank} Plätze hoch">▲ ${before - rank}</span>` : `<span class="lb-move down" title="${rank - before} Plätze runter">▼ ${rank - before}</span>`;
  }
  function animateMoney(node, name, value) {
    const from = shownBal.get(name);
    shownBal.set(name, value);
    if (from === undefined || from === value) { node.textContent = fmtMoney(value); return; }
    node.classList.add(value > from ? 'up' : 'down');
    stops.push(tweenNumber(from, value, 900, (v) => { node.textContent = fmtMoney(v); }));
    setTimeout(() => node.classList.remove('up', 'down'), 1200);
  }

  function render(d) {
    const me = myName();
    $('[data-total]', el).textContent = `${d.total} ${d.total === 1 ? 'Spieler' : 'Spieler'}`;
    const now = d.now || Date.now();
    const st = new Map(d.top.map((r) => [r.name, status(r, now)]));
    const nPlay = [...st.values()].filter((x) => x.k === 'play').length, nOn = [...st.values()].filter((x) => x.k === 'on').length;
    $('[data-online]', el).innerHTML = `<span class="lb-st play"><i></i>${nPlay} ${nPlay === 1 ? 'spielt' : 'spielen'}</span><span class="lb-st on"><i></i>${nOn} online</span>`;
    const dot = (name) => `<span class="lb-dot ${st.get(name).k}" title="${esc(st.get(name).t)}"></span>`;
    const stText = (name) => `<span class="lb-sttext ${st.get(name).k}">${esc(st.get(name).t)}</span>`;
    // own place
    const meBox = $('[data-me]', el);
    if (d.me) {
      meBox.hidden = false; meBox.dataset.player = d.me.name;
      meBox.innerHTML = `<div class="lb-rank big">#${d.me.rank}</div><div><div class="muted">Dein Platz</div><b>${esc(d.me.name)}</b></div><div class="lb-bal money" data-mebal></div>`;
      animateMoney($('[data-mebal]', meBox), '§me', d.me.balance);
    } else meBox.hidden = true;
    // podium (places 1–3)
    const top3 = d.top.slice(0, 3);
    const order = top3.length === 3 ? [1, 0, 2] : top3.map((_, i) => i);
    $('[data-podium]', el).innerHTML = order.map((i) => {
      const r = top3[i];
      return `<div class="lb-step p${i + 1} ${r.name === me ? 'is-me' : ''}" data-player="${esc(r.name)}" role="button" tabindex="0">
        <div class="lb-av" style="--m:${MEDAL[i]}">${esc(initials(r.name))}<span class="lb-medal">${r.rank}</span>${dot(r.name)}</div>
        <div class="lb-name">${esc(r.name)}${r.name === me ? ' <span class="lb-you">Du</span>' : ''}</div>${stText(r.name)}
        <div class="lb-bal money" data-bal="${esc(r.name)}"></div>${moveBadge(r.name, r.rank)}
        <div class="lb-block"><span>${r.rank}</span></div></div>`;
    }).join('');
    // the rest
    const rest = d.top.slice(3);
    $('[data-list]', el).innerHTML = rest.length ? rest.map((r) => `<div class="lb-row ${r.name === me ? 'is-me' : ''}" data-player="${esc(r.name)}" role="button" tabindex="0">
        <div class="lb-rank">${r.rank}</div>
        <div class="lb-av sm">${esc(initials(r.name))}${dot(r.name)}</div>
        <div class="lb-name">${esc(r.name)}${r.name === me ? ' <span class="lb-you">Du</span>' : ''}${moveBadge(r.name, r.rank)}${stText(r.name)}</div>
        <div class="lb-bal money" data-bal="${esc(r.name)}"></div></div>`).join('')
      : `<p class="muted pad">Noch keine weiteren Spieler.</p>`;
    for (const r of d.top) {
      const node = el.querySelector(`[data-bal="${CSS.escape(r.name)}"]`);
      if (node) animateMoney(node, r.name, r.balance);
    }
    prevRank = new Map(d.top.map((r) => [r.name, r.rank]));
  }

  async function load() {
    if (!alive) return;
    try {
      const d = await api('leaderboard');
      if (!alive) return;
      render(d);
      lastOk = Date.now();
    } catch {
      $('[data-upd]', el).textContent = 'Keine Verbindung – neuer Versuch gleich';
    }
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(async () => { if (document.visibilityState === 'visible') await load(); schedule(); }, REFRESH_MS);
  }
  const onVisible = () => { if (document.visibilityState === 'visible') { load(); schedule(); } };
  document.addEventListener('visibilitychange', onVisible);
  tick = setInterval(() => {
    if (!lastOk) return;
    const s = Math.round((Date.now() - lastOk) / 1000);
    $('[data-upd]', el).textContent = s < 2 ? 'gerade aktualisiert' : `vor ${s} s aktualisiert`;
  }, 1000);
  const open = (name) => openPlayer(app, name, { onSent: load });
  el.addEventListener('click', (e) => { const t = e.target.closest('[data-player]'); if (t && t.dataset.player) open(t.dataset.player); });
  el.addEventListener('keydown', (e) => {
    const t = e.target.closest('[data-player]');
    if (t && t.dataset.player && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(t.dataset.player); }
  });
  $('.lb-search', el).addEventListener('submit', (e) => { e.preventDefault(); const q = e.target.q.value.trim(); if (q) open(q); });
  load(); schedule();

  return {
    el,
    destroy() {
      alive = false;
      clearTimeout(timer); clearInterval(tick);
      document.removeEventListener('visibilitychange', onVisible);
      stops.forEach((s) => s());
    },
  };
}
