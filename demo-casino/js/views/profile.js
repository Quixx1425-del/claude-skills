import { fmtMult } from '../plinko-engine.js';
import { roundInfo } from '../games.js';
import { HISTORY_CAP, BONUS_AMOUNT } from '../account.js';
import { h, $, $$, esc, fmtMoney, fmtSigned, fmtNum, fmtTime, fmtDate, heat, initials } from '../ui.js';
import { api } from '../remote.js';

const PER_PAGE = 15;

export function renderProfile(app) {
  const acc = app.account;
  let filter = 'all', page = 0;
  const el = h(`<div class="profile">
    <section class="card pad profile-head">
      <div class="avatar lg" data-av></div>
      <div><h1 data-name></h1><p class="muted" data-since></p></div>
      <div class="bal"><div class="muted">Virtueller Kontostand</div><div class="v money" data-bal></div>
        <div class="profile-links"><a class="btn" href="#party">Party</a><a class="btn" href="#missions">Aufgaben</a><a class="btn" href="#leaderboard">Rangliste</a><a class="btn" href="#send">Geld schicken</a><a class="btn" href="#settings">Einstellungen</a></div></div>
    </section>
    <div class="stats" data-stats></div>
    <section class="card pad">
      <div class="section-head"><h2>Kontostand-Verlauf</h2><span class="muted" data-chart-note></span></div>
      <div class="chart" data-chart></div>
    </section>
    <section class="card pad" style="margin-top:16px">
      <div class="section-head"><h2>Spielhistorie</h2>
        <div class="filters" role="group" aria-label="Filter">
          <button type="button" data-f="all" aria-pressed="true">Alle</button>
          <button type="button" data-f="win" aria-pressed="false">Gewinne</button>
          <button type="button" data-f="loss" aria-pressed="false">Verluste</button>
        </div></div>
      <div class="scroll" data-table></div>
      <div class="pager" data-pager></div>
    </section>
    <section class="card pad" style="margin-top:16px" data-transfers hidden>
      <div class="section-head"><h2>Überweisungen</h2><a class="muted" href="#send">Geld schicken</a></div>
      <div data-tlist></div>
    </section>
  </div>`);

  function rowsFiltered() {
    return acc.state.history.filter((r) => acc.isRevealed(r.id) &&
      (filter === 'all' || (filter === 'win' ? r.pay > r.bet : r.pay < r.bet)));
  }

  function renderHead() {
    const s = acc.state;
    $('[data-av]', el).textContent = initials(s.name);
    $('[data-name]', el).textContent = s.name;
    $('[data-since]', el).textContent = `Mitglied seit ${fmtDate(s.created)} · ${app.store.mode === 'server' ? 'auf dem Server gespeichert' : app.store.mode === 'cloud' ? 'mit deinem Claude-Login verknüpft' : 'lokales Konto in diesem Browser'}`;
    $('[data-bal]', el).textContent = fmtMoney(acc.shownBalance);
    const st = s.stats, net = st.paid - st.wagered;
    const tiles = [
      ['Gespielte Runden', fmtNum(st.rounds)],
      ['Gesamteinsatz', fmtMoney(st.wagered)],
      ['Gesamtauszahlung', fmtMoney(st.paid)],
      ['Gesamtgewinn (netto)', fmtSigned(net), net > 0 ? 'pos' : net < 0 ? 'neg' : ''],
      ['Gewinnquote', st.rounds ? `${Math.round((st.wins / st.rounds) * 100)} %` : '—', '', st.rounds ? `${fmtNum(st.wins)} von ${fmtNum(st.rounds)}` : ''],
      ['Größter Gewinn', st.bestWin > 0 ? fmtSigned(st.bestWin) : '—', st.bestWin > 0 ? 'pos' : ''],
      ['Höchster Multiplikator', st.bestMult ? fmtMult(st.bestMult) : '—'],
      ['Boni abgeholt', fmtNum(st.bonusCount), '', st.bonusCount ? fmtMoney(st.bonusTotal) : `je ${fmtMoney(BONUS_AMOUNT)}`],
    ];
    $('[data-stats]', el).innerHTML = tiles.map(([k, v, c = '', sub = '']) =>
      `<div class="stat"><div class="k">${esc(k)}</div><div class="v money ${c}">${esc(v)}${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`).join('');
  }

  // Balance after each round, oldest -> newest.
  const chartBox = $('[data-chart]', el);
  function drawChart() {
    const pts = acc.state.history.filter((r) => acc.isRevealed(r.id)).slice().reverse().map((r) => r.bal);
    const W = chartBox.clientWidth, H = chartBox.clientHeight;
    $('[data-chart-note]', el).textContent = pts.length ? `letzte ${fmtNum(pts.length)} Runden` : '';
    if (!W) return;
    if (pts.length < 2) { chartBox.innerHTML = `<div class="empty">Spiele ein paar Runden, dann erscheint hier dein Verlauf.</div>`; return; }
    const min = Math.min(...pts), max = Math.max(...pts), pad = 8, lx = W < 520 ? 0 : 74;
    const X = (i) => lx + (i / (pts.length - 1)) * (W - lx - pad);
    const Y = (v) => pad + (1 - (v - min) / (max - min || 1)) * (H - pad * 2 - 18);
    const d = pts.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
    const up = pts[pts.length - 1] >= pts[0];
    const col = up ? '#3df5b2' : '#ff6b86';
    const ticks = W < 520 ? '' : [max, (max + min) / 2, min].map((v) => `<text x="${lx - 10}" y="${Y(v) + 4}" text-anchor="end" fill="#8a83b2" font-size="12" font-weight="650">${esc(fmtMoney(Math.round(v)))}</text><line x1="${lx}" x2="${W - pad}" y1="${Y(v)}" y2="${Y(v)}" stroke="rgba(255,255,255,.06)"/>`).join('');
    chartBox.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Kontostand nach jeder Runde"><defs><linearGradient id="cf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".28"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
      ${ticks}<path d="${d}L${X(pts.length - 1)} ${H - 18}L${X(0)} ${H - 18}Z" fill="url(#cf)"/><path d="${d}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="${X(pts.length - 1)}" cy="${Y(pts[pts.length - 1])}" r="4.5" fill="${col}"/>
      <text x="${lx}" y="${H - 2}" fill="#8a83b2" font-size="12">älter</text><text x="${W - pad}" y="${H - 2}" fill="#8a83b2" font-size="12" text-anchor="end">neueste Runde</text></svg>`;
  }
  const ro = new ResizeObserver(drawChart);
  ro.observe(chartBox);

  function renderTable() {
    const rows = rowsFiltered();
    const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
    page = Math.min(page, pages - 1);
    const slice = rows.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE);
    $('[data-table]', el).innerHTML = slice.length ? `<table class="htable"><thead><tr>
        <th>Zeit</th><th class="hide-s">Spiel</th><th class="hide-s">Details</th><th class="r">Einsatz</th><th class="r">Multi.</th><th class="r hide-s">Auszahlung</th><th class="r">Ergebnis</th></tr></thead><tbody>
      ${slice.map((r) => { const n = r.pay - r.bet; const I = roundInfo(r); return `<tr>
        <td>${esc(fmtTime(r.t))}</td><td class="hide-s">${I.game}</td><td class="hide-s">${esc(I.detail)}</td>
        <td class="r money">${fmtMoney(r.bet)}</td>
        <td class="r"><span class="chip-m" style="background:${I.color}">${esc(fmtMult(r.m))}</span></td>
        <td class="r money hide-s">${fmtMoney(r.pay)}</td>
        <td class="r money ${n > 0 ? 'pos' : n < 0 ? 'neg' : ''}">${fmtSigned(n)}</td></tr>`; }).join('')}</tbody></table>`
      : `<div class="empty">${filter === 'all' ? 'Noch keine Runden gespielt.' : 'Keine passenden Runden.'}</div>`;
    $('[data-pager]', el).innerHTML = `<span>${fmtNum(rows.length)} Runden · gespeichert werden die letzten ${HISTORY_CAP}</span>
      <span><button class="btn" data-p="-1" ${page === 0 ? 'disabled' : ''} aria-label="Vorherige Seite">‹</button>
      <span style="padding:0 10px">${page + 1} / ${pages}</span>
      <button class="btn" data-p="1" ${page >= pages - 1 ? 'disabled' : ''} aria-label="Nächste Seite">›</button></span>`;
  }

  el.addEventListener('click', (e) => {
    const f = e.target.closest('[data-f]');
    if (f) { filter = f.dataset.f; page = 0; $$('[data-f]', el).forEach((b) => b.setAttribute('aria-pressed', String(b === f))); renderTable(); }
    const p = e.target.closest('[data-p]');
    if (p && !p.disabled) { page += +p.dataset.p; renderTable(); }
  });

  async function loadTransfers() {
    if (app.store.mode !== 'server') return;
    try {
      const { list } = await api('transfers');
      const box = $('[data-transfers]', el); box.hidden = false;
      $('[data-tlist]', el).innerHTML = list.length ? `<table class="htable"><tbody>${list.map((t) => `<tr>
        <td>${esc(fmtTime(t.t))}</td><td>${t.out ? 'an' : 'von'} <b>${esc(t.name)}</b></td>
        <td class="r money ${t.out ? 'neg' : 'pos'}">${t.out ? '−' : '+'}${fmtMoney(t.amount)}</td></tr>`).join('')}</tbody></table>`
        : '<div class="empty">Noch kein Geld geschickt oder bekommen.</div>';
    } catch { /* offline: the section stays hidden */ }
  }
  loadTransfers();

  function all() { renderHead(); drawChart(); renderTable(); }
  all();
  const off = acc.on((t) => { if (t === 'change' || t === 'reveal') all(); });
  return { el, destroy() { off(); ro.disconnect(); } };
}
