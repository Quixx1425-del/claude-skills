import { GAMES, roundInfo } from '../games.js';
import { RISKS, fmtMult, simulateDrop } from '../plinko-engine.js';
import { BoardRenderer } from '../board.js';
import { BONUS_AMOUNT } from '../account.js';
import { lotteryBanner } from './lottery.js';
import { h, $, esc, fmtMoney, fmtSigned, fmtNum, fmtTime, fmtCountdown, heat, toast } from '../ui.js';

// Decorative board that drops random balls (no money involved).
export function decorBoard(canvas, riskId = 'medium') {
  const r = new BoardRenderer(canvas, { compact: true });
  r.setRisk(RISKS[riskId]);
  const iv = setInterval(() => {
    if (document.hidden || !canvas.isConnected || r.balls.length > 5) return;
    r.addBall(simulateDrop(r.board, (Math.random() * 2 ** 32) >>> 0), { color: Math.random() < 0.5 ? '#ff5c8a' : '#8ff0ff' });
  }, 650);
  return () => { clearInterval(iv); r.destroy(); };
}

export function renderLobby(app) {
  const acc = app.account;
  const s = acc.state.stats;
  const net = s.paid - s.wagered;
  const el = h(`<div class="lobby">
    <section class="card hero">
      <div class="copy">
        <span class="pill live">Jetzt live</span>
        <h1>Plinko mit echter Physik</h1>
        <p>Lass die Kugel durch 8, 12 oder 16 Reihen Pins fallen. Jede Kugel wird physikalisch simuliert, und das Feld, in dem sie landet, bestimmt deinen Multiplikator, bis zu ${esc(fmtMult(Math.max(...RISKS.high.m100)))}.</p>
        <div class="cta"><a class="btn primary" href="#plinko">Plinko spielen</a><a class="btn" href="#profile">Meine Statistiken</a></div>
      </div>
      <div class="stage"><canvas aria-hidden="true"></canvas></div>
    </section>
    <div class="strip">
      <div class="stat"><div class="k">Guthaben</div><div class="v money" data-bal></div></div>
      <div class="stat"><div class="k">Gespielte Runden</div><div class="v">${fmtNum(s.rounds)}</div></div>
      <div class="stat"><div class="k">Netto-Ergebnis</div><div class="v money ${net > 0 ? 'pos' : net < 0 ? 'neg' : ''}">${fmtSigned(net)}</div></div>
      <div class="stat"><div class="k">Höchster Multiplikator</div><div class="v">${s.bestMult ? esc(fmtMult(s.bestMult)) : '—'}</div></div>
    </div>
    ${acc.missions ? (() => { const M = acc.missions, done = M.list.filter((m) => m.done).length, ready = M.list.filter((m) => m.done && !m.claimed).length + (M.bonus.ready && !M.bonus.claimed ? 1 : 0);
      return `<a class="card ms-lobby" href="#missions"><span class="ms-lobby-ico">🎯</span><span><b>Tägliche Aufgaben</b><small>${done} von 3 geschafft${ready ? ` · ${ready} Belohnung${ready > 1 ? 'en' : ''} bereit!` : ''}</small></span><span class="ms-lobby-dots">${M.list.map((m) => `<i class="${m.claimed ? 'c' : m.done ? 'd' : ''}"></i>`).join('')}</span><span class="btn ${ready ? 'primary' : ''}">${ready ? 'Abholen' : 'Ansehen'}</span></a>`; })() : ''}
    <div class="section-head"><h2>Spiele</h2><span class="muted">${GAMES.filter((g) => g.live && (!g.serverOnly || app.store.mode === 'server')).length} live · ${GAMES.filter((g) => !(g.live && (!g.serverOnly || app.store.mode === 'server'))).length} in Vorbereitung</span></div>
    <div class="games">${GAMES.map((g0) => ({ ...g0, live: g0.live && (!g0.serverOnly || app.store.mode === 'server') })).sort((a, b) => Number(!!b.live) - Number(!!a.live)).map((g) => `
      <${g.live ? `a href="#${g.id}"` : 'button type="button" data-soon="' + g.id + '"'} class="game ${g.live ? '' : 'soon'}" style="--art:${g.bg};--glow:${g.glow}" aria-label="${esc(g.name)}${g.live ? '' : ' – bald verfügbar'}">
        <div class="art">${g.img ? `<img src="${g.img}" alt="" loading="lazy" decoding="async">` : g.art}</div>
        <div class="meta"><div><h3>${esc(g.name)}</h3><p>${esc(g.tag)}</p></div>${g.live ? '<span class="pill live">Live</span>' : '<span class="pill soon">Bald</span>'}</div>
      </${g.live ? 'a' : 'button'}>`).join('')}
    </div>
    <div class="two">
      <section class="card pad"><div class="section-head"><h2>Letzte Runden</h2><a class="muted" href="#profile">Alle ansehen</a></div><div class="list" data-recent></div></section>
      <section class="card pad bonus-card"><h2>Stündlicher Bonus</h2>
        <div class="big">${esc(fmtMoney(BONUS_AMOUNT))}</div>
        <p class="muted">Alle 60 Minuten gratis abholen, nur Demo-Geld.</p>
        <div class="count" data-count></div>
        <button class="btn primary" style="width:100%" data-claim>Bonus abholen</button></section>
    </div>
  </div>`);

  const stop = decorBoard($('canvas', el), 'medium');
  // the daily Lostopf banner on top (server only)
  const banner = app.store.mode === 'server' ? lotteryBanner(app) : null;
  if (banner) el.prepend(banner.el);

  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-soon]');
    if (b) toast(`${b.getAttribute('aria-label').split(' –')[0]} ist bald verfügbar.`, '');
    if (e.target.closest('[data-claim]')) app.claimBonus();
  });

  function update() {
    $('[data-bal]', el).textContent = fmtMoney(acc.shownBalance);
    const rows = acc.state.history.filter((r) => acc.isRevealed(r.id)).slice(0, 6);
    $('[data-recent]', el).innerHTML = rows.length
      ? `<div class="row head"><span>Spiel</span><span>Einsatz</span><span>Multiplikator</span><span>Ergebnis</span></div>` +
        rows.map((r) => { const I = roundInfo(r); return `<div class="row"><span>${I.game} <span class="muted">· ${esc(I.detail)} · ${esc(fmtTime(r.t))}</span></span><span class="money">${fmtMoney(r.bet)}</span><span><span class="chip-m" style="background:${I.color}">${esc(fmtMult(r.m))}</span></span><span class="money ${r.pay > r.bet ? 'pos' : r.pay < r.bet ? 'neg' : ''}">${fmtSigned(r.pay - r.bet)}</span></div>`; }).join('')
      : `<div class="empty">Noch keine Runden. Starte mit <a href="#plinko">Plinko</a>.</div>`;
    tick();
  }
  function tick() {
    const left = acc.bonusReadyAt() - Date.now();
    const ready = acc.bonusAvailable();
    $('[data-count]', el).textContent = ready ? 'Jetzt verfügbar' : `Nächster Bonus in ${fmtCountdown(left)}`;
    $('[data-claim]', el).disabled = !ready;
  }
  update();
  const off = acc.on((t) => { if (t === 'change' || t === 'reveal') update(); });
  const iv = setInterval(tick, 1000);
  return { el, destroy() { stop(); off(); clearInterval(iv); if (banner) banner.destroy(); } };
}
