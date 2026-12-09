// Rubbellos: buy a ticket, scratch the silver layer off (finger or mouse) or
// reveal it at once. Three equal symbols win. The server decides the ticket
// and books it when it is bought; the page only uncovers it.
import { SCRATCH_PRIZES, SCRATCH_FIELDS } from '../scratch-engine.js';
import { SLOT_SVG } from '../slots-art.js';
import { SYMBOL_NAME } from '../slots-engine.js';
import { fmtMult } from '../plinko-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, fmtMoney, fmtSigned, parseMoney, centsToInput, toast } from '../ui.js';
import { sfx } from '../sound.js';

const AUTO = [0, 10, 25, 50, 100];

export function renderScratch(app) {
  const acc = app.account;
  const el = h(`<section class="scratch-view" aria-label="Rubbellos">
    <div class="game-layout">
      <aside class="controls">
        <div class="field">
          <div class="label-row"><label for="x-bet">Lospreis</label><span class="muted" id="x-bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="x-bet" inputmode="decimal" autocomplete="off" spellcheck="false"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="quick"><button type="button" data-q="100">1 $</button><button type="button" data-q="1000">10 $</button><button type="button" data-q="10000">100 $</button><button type="button" data-q="max">Max</button></div>
          <div class="err-text" id="x-bet-err" aria-live="polite"></div>
        </div>
        <div class="field"><label for="x-auto">Autoplay (deckt sofort auf)</label>
          <select class="input" id="x-auto">${AUTO.map((n) => `<option value="${n}">${n ? `${n} Lose` : 'aus'}</option>`).join('')}</select></div>
        <button type="button" class="btn primary big send" id="x-buy">Los kaufen</button>
        <button type="button" class="btn" id="x-reveal" hidden>Alles aufdecken</button>
        <div class="x-prizes">${SCRATCH_PRIZES.slice().reverse().map((p) => `<div class="x-prize" data-sym="${p.sym}"><span class="ico">${SLOT_SVG[p.sym]}</span><span>3× ${SYMBOL_NAME[p.sym].replace(' (Wild)', '')}</span><b>${fmtMult(p.m)}</b></div>`).join('')}</div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill">Rubble 3 gleiche Symbole frei</span><div class="d-hist" id="x-hist"></div></div>
        <div class="x-stage">
          <div class="x-ticket" id="x-ticket">
            <div class="x-head"><b>LUMORA</b><span>RUBBELLOS</span></div>
            <div class="x-area">
              <div class="x-grid" id="x-grid">${Array.from({ length: SCRATCH_FIELDS }, () => '<div class="x-cell"></div>').join('')}</div>
              <canvas class="x-foil" id="x-foil" aria-label="Rubbelfeld"></canvas>
            </div>
            <div class="x-foot" id="x-msg">Kaufe ein Los und rubble los!</div>
          </div>
        </div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Lospreis</div><div class="v" id="xr-bet">—</div></div>
          <div><div class="k">Symbol</div><div class="v" id="xr-sym">—</div></div>
          <div><div class="k">Multiplikator</div><div class="v" id="xr-m">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="xr-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="xr-net">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln</summary><div class="body">
      <p>Kaufe ein Los zum gewählten Preis und rubble die 9 Felder mit dem Finger oder der Maus frei (oder tippe auf „Alles aufdecken“). Findest du <b>3 gleiche Symbole</b>, gewinnst du Lospreis × Multiplikator aus der Tabelle, bis zu 1.000× beim Wild-Wappen.</p>
      <p>Das Los wird beim Kauf vom Server mit einem kryptografischen Zufallsgenerator festgelegt und sofort gebucht, das Rubbeln deckt es nur auf. Etwa jedes dritte Los gewinnt, Auszahlungsquote 96 %.</p>
    </div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Rubbellos</h1><p class="muted" style="margin-top:8px">Rubbellose gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }

  const betIn = $('#x-bet', el), buyBtn = $('#x-buy', el), revBtn = $('#x-reveal', el), autoIn = $('#x-auto', el);
  const foil = $('#x-foil', el), ctx = foil.getContext('2d'), cells = $$('.x-cell', el), msg = $('#x-msg', el);
  let busy = false, alive = true, auto = null, ticket = null; // ticket: {round, cells, open}
  betIn.value = centsToInput(Math.max(MIN_BET, acc.state.settings.bet || 100));

  const bet = () => parseMoney(betIn.value);
  function betError(b) {
    if (!Number.isFinite(b)) return 'Bitte einen gültigen Betrag eingeben.';
    if (b < MIN_BET) return 'Mindesteinsatz: 0,10 $';
    if (b > MAX_BET) return 'Höchsteinsatz: 1.000.000 $';
    if (b > acc.shownBalance) return 'Nicht genug Guthaben.';
    return '';
  }
  function refresh() {
    const b = bet(), e = Number.isFinite(b) && b > 0 ? betError(b) : (betIn.value.trim() ? 'Bitte einen gültigen Betrag eingeben.' : '');
    $('#x-bet-err', el).textContent = auto ? '' : e;
    $('#x-bet-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
    $$('[data-bet], .quick button, #x-bet, #x-auto', el).forEach((i) => { i.disabled = !!auto || busy; });
    const scratching = ticket && !ticket.open;
    buyBtn.disabled = (busy && !auto) || (scratching && !auto);
    buyBtn.textContent = auto ? `Autoplay stoppen (${auto.left})` : scratching ? 'Erst aufdecken …' : 'Los kaufen';
    buyBtn.classList.toggle('stop', !!auto);
    revBtn.hidden = !scratching || !!auto;
  }
  function history() {
    const list = acc.state.history.filter((r) => r.g === 'scratch').slice(0, 8);
    $('#x-hist', el).innerHTML = list.map((r) => `<span class="c-chip ${r.pay > r.bet ? 'good' : r.pay ? '' : 'bad'}">${r.m ? fmtMult(r.m) : '0×'}</span>`).join('');
  }

  // ---- silver layer
  function sizeFoil() {
    const r = foil.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    foil.width = Math.max(1, Math.round(r.width * dpr)); foil.height = Math.max(1, Math.round(r.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return r;
  }
  function paintFoil() {
    const r = sizeFoil();
    ctx.globalCompositeOperation = 'source-over';
    const g = ctx.createLinearGradient(0, 0, r.width, r.height);
    g.addColorStop(0, '#b9bccb'); g.addColorStop(0.35, '#eef0f7'); g.addColorStop(0.6, '#a7abbd'); g.addColorStop(1, '#dfe2ec');
    ctx.fillStyle = g; ctx.fillRect(0, 0, r.width, r.height);
    ctx.fillStyle = 'rgba(80,84,110,.18)';
    for (let i = 0; i < 260; i++) ctx.fillRect(Math.random() * r.width, Math.random() * r.height, 2, 2);
    ctx.fillStyle = 'rgba(60,62,86,.55)'; ctx.font = `800 ${Math.max(14, r.width / 16)}px Manrope, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('HIER RUBBELN', r.width / 2, r.height / 2 + 6);
    foil.style.opacity = '1'; foil.style.pointerEvents = 'auto'; foil.classList.remove('gone');
  }
  let last = null, strokes = 0;
  function scratchAt(x, y) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(26, foil.clientWidth / 11);
    ctx.beginPath();
    if (last) ctx.moveTo(last.x, last.y); else ctx.moveTo(x - 0.1, y);
    ctx.lineTo(x, y); ctx.stroke();
    last = { x, y };
    if (++strokes % 12 === 0) checkCleared();
  }
  function checkCleared() {
    if (!ticket || ticket.open) return;
    const d = ctx.getImageData(0, 0, foil.width, foil.height).data;
    let clear = 0, n = 0;
    for (let i = 3; i < d.length; i += 4 * 37) { n++; if (d[i] < 40) clear++; }
    if (clear / n > 0.55) openTicket();
  }
  const pos = (e) => { const r = foil.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  let down = false;
  foil.addEventListener('pointerdown', (e) => { if (!ticket || ticket.open) return; down = true; last = null; foil.setPointerCapture(e.pointerId); const p = pos(e); scratchAt(p.x, p.y); e.preventDefault(); });
  foil.addEventListener('pointermove', (e) => { if (!down) return; const p = pos(e); scratchAt(p.x, p.y); });
  const up = () => { if (down) { down = false; last = null; checkCleared(); } };
  foil.addEventListener('pointerup', up); foil.addEventListener('pointercancel', up);

  function fillCells(list) {
    cells.forEach((c, i) => { c.className = 'x-cell'; c.innerHTML = list ? SLOT_SVG[list[i]] : ''; });
  }
  function openTicket() {
    if (!ticket || ticket.open) return;
    ticket.open = true;
    foil.classList.add('gone'); foil.style.pointerEvents = 'none';
    const { round } = ticket;
    acc.reveal(round.id);
    const sym = round.sym;
    if (sym) ticket.cells.forEach((s, i) => cells[i].classList.add(s === sym ? 'hit' : 'dim'));
    $$('.x-prize', el).forEach((p) => p.classList.toggle('on', p.dataset.sym === sym));
    const net = round.pay - round.bet;
    msg.className = 'x-foot' + (sym ? ' win' : '');
    msg.textContent = sym ? `3× ${SYMBOL_NAME[sym].replace(' (Wild)', '')} – Gewinn ${fmtMoney(round.pay)}!` : 'Leider kein Gewinn. Nächstes Los?';
    $('#xr-bet', el).textContent = fmtMoney(round.bet);
    $('#xr-sym', el).textContent = sym ? SYMBOL_NAME[sym].replace(' (Wild)', '') : '—';
    $('#xr-m', el).textContent = round.m ? fmtMult(round.m) : '0×';
    $('#xr-pay', el).textContent = fmtMoney(round.pay);
    const n = $('#xr-net', el); n.textContent = fmtSigned(net); n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    const bar = $('.result-bar', el); bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    if (sym) sfx.land(round.m / 100); else sfx.land(0);
    if (round.m >= 1000) {
      const o = h(`<div class="big-win"><div class="m"></div><div class="p"></div></div>`);
      o.querySelector('.m').textContent = fmtMult(round.m);
      o.querySelector('.p').textContent = `${fmtSigned(net)} gewonnen`;
      $('.x-stage', el).append(o);
      setTimeout(() => o.remove(), 2300);
    }
    history(); refresh();
  }

  async function buy() {
    const b = bet(), e = betError(b);
    if (e) { refresh(); toast(e, 'bad'); return false; }
    busy = true; refresh();
    let data;
    try { data = await acc.buyScratch(b); } catch (err) {
      busy = false; refresh(); toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad'); return false;
    }
    if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
    if (!alive) return false;
    ticket = { round: data.round, cells: data.cells, open: false };
    $$('.x-prize', el).forEach((p) => p.classList.remove('on'));
    paintFoil(); fillCells(data.cells); strokes = 0;
    const t = $('#x-ticket', el); t.classList.remove('fresh'); void t.offsetWidth; t.classList.add('fresh');
    msg.className = 'x-foot'; msg.textContent = auto ? 'Wird aufgedeckt …' : 'Rubble die Felder frei!';
    sfx.click();
    busy = false; refresh();
    return true;
  }
  async function runAuto(n) {
    auto = { left: n }; refresh();
    while (auto && auto.left > 0 && alive) {
      if (!(await buy())) break;
      await new Promise((r) => setTimeout(r, 350));
      openTicket();
      if (auto) { auto.left--; refresh(); }
      await new Promise((r) => setTimeout(r, ticket && ticket.round.pay ? 900 : 550));
    }
    auto = null; refresh();
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t === buyBtn) { if (auto) { auto = null; refresh(); } else if (+autoIn.value) { if (ticket && !ticket.open) openTicket(); runAuto(+autoIn.value); } else buy(); }
    else if (t === revBtn) openTicket();
    else if (t.dataset.bet) {
      const b = bet(), base = Number.isFinite(b) ? b : MIN_BET;
      betIn.value = centsToInput(Math.max(MIN_BET, Math.min(MAX_BET, Math.round(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, acc.shownBalance)))))); refresh();
    } else if (t.dataset.q) { betIn.value = centsToInput(t.dataset.q === 'max' ? Math.max(MIN_BET, acc.shownBalance) : +t.dataset.q); refresh(); }
  });
  betIn.addEventListener('input', refresh);
  betIn.addEventListener('blur', () => { const b = bet(); if (Number.isFinite(b) && b > 0) betIn.value = centsToInput(b); });
  const off = acc.on((type) => { if (type === 'change' && !busy) refresh(); if (type === 'locked') auto = null; });
  // an empty ticket under a fresh silver layer until the first purchase
  requestAnimationFrame(() => { if (alive) { paintFoil(); foil.style.pointerEvents = 'none'; } });
  refresh(); history();
  return { el, destroy() { alive = false; auto = null; off(); acc.revealAll(); } };
}
