// Slots ("Spielautomat"): 5 reels, 3 rows, 10 lines. The server draws the
// symbols and books the spin; the page spins the reels to the result and
// then shows the winning lines.
import { SLOT_REELS, SLOT_ROWS, SYMBOLS, SYMBOL_NAME, PAYS, LINES, reelTotal, pickSymbol } from '../slots-engine.js';
import { SLOT_SVG } from '../slots-art.js';
import { fmtMult } from '../plinko-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, fmtMoney, fmtSigned, parseMoney, centsToInput, toast } from '../ui.js';
import { sfx } from '../sound.js';

const AUTO = [0, 10, 25, 50, 100];
const LINE_COLORS = ['#ffd23f', '#3df5b2', '#ff5c8a', '#8ff0ff', '#ff9a3d', '#b98cff', '#5ff7c4', '#ff6b86', '#7c9cff', '#ffe08a'];
const randSym = (r) => pickSymbol(r, Math.floor(Math.random() * reelTotal(r)));
const cell = (s) => `<div class="sl-cell" data-sym="${s}">${SLOT_SVG[s]}</div>`;
const xBet = (linePays) => fmtMult(linePays * 10); // line bets → multiple of the whole bet

export function renderSlots(app) {
  const acc = app.account;
  const el = h(`<section class="slots-view" aria-label="Spielautomat">
    <div class="game-layout">
      <aside class="controls">
        <div class="field">
          <div class="label-row"><label for="s-bet">Einsatz</label><span class="muted" id="s-bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="s-bet" inputmode="decimal" autocomplete="off" spellcheck="false"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="quick"><button type="button" data-q="100">1 $</button><button type="button" data-q="1000">10 $</button><button type="button" data-q="10000">100 $</button><button type="button" data-q="max">Max</button></div>
          <div class="err-text" id="s-bet-err" aria-live="polite"></div>
        </div>
        <div class="field"><label for="s-auto">Autoplay</label>
          <select class="input" id="s-auto">${AUTO.map((n) => `<option value="${n}">${n ? `${n} Drehs` : 'aus'}</option>`).join('')}</select></div>
        <label class="sl-turbo"><input type="checkbox" id="s-turbo"> Turbo (schneller drehen)</label>
        <button type="button" class="btn primary big send" id="s-spin">Drehen</button>
        <div class="kv"><span>Einsatz je Linie</span><b class="money" id="s-line">—</b></div>
        <div class="kv"><span>Höchstgewinn</span><b>5.000×</b></div>
        <div class="kv"><span>Auszahlungsquote</span><b>96,2 %</b></div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill">10 Linien · Stern ist Wild</span><div class="d-hist" id="s-hist"></div></div>
        <div class="sl-stage">
          <div class="sl-machine">
            <div class="sl-lights" aria-hidden="true">${'<i></i>'.repeat(14)}</div>
            <div class="sl-reels" id="s-reels">${Array.from({ length: SLOT_REELS }, (_, r) => `<div class="sl-reel"><div class="sl-strip">${Array.from({ length: SLOT_ROWS }, () => cell(randSym(r))).join('')}</div></div>`).join('')}
              <svg class="sl-lines" id="s-lines" viewBox="0 0 500 300" preserveAspectRatio="none" aria-hidden="true"></svg>
            </div>
            <div class="sl-msg" id="s-msg" aria-live="polite">Viel Glück!</div>
          </div>
        </div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Einsatz</div><div class="v" id="sr-bet">—</div></div>
          <div><div class="k">Gewinnlinien</div><div class="v" id="sr-lines">—</div></div>
          <div><div class="k">Multiplikator</div><div class="v" id="sr-m">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="sr-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="sr-net">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln &amp; Gewinntabelle</summary><div class="body">
      <p>Der Spielautomat hat <b>5 Walzen mit je 3 Reihen</b> und <b>10 feste Gewinnlinien</b>. Dein Einsatz wird gleichmäßig auf die 10 Linien verteilt. Eine Linie gewinnt, wenn ab der linken Walze <b>3, 4 oder 5 gleiche Symbole</b> nebeneinander liegen. Gewinne mehrerer Linien werden addiert.</p>
      <p>Der <b>Stern (Wild)</b> erscheint nur auf den Walzen 2 bis 4 und ersetzt jedes Symbol. Jeder Dreh wird vom Server mit einem kryptografischen Zufallsgenerator gezogen und sofort gebucht. Auszahlungsquote 96,2 %, Höchstgewinn 5.000× Einsatz.</p>
      <h3>Gewinn je Linie (Vielfaches des Gesamteinsatzes)</h3>
      <div class="sl-pay">${SYMBOLS.filter((s) => s !== 'wild').reverse().map((s) => `<div class="sl-pay-row"><span class="sl-pay-ico">${SLOT_SVG[s]}</span><b>${SYMBOL_NAME[s]}</b><span>3× ${xBet(PAYS[s][0])}</span><span>4× ${xBet(PAYS[s][1])}</span><span>5× ${xBet(PAYS[s][2])}</span></div>`).join('')}
        <div class="sl-pay-row"><span class="sl-pay-ico">${SLOT_SVG.wild}</span><b>Stern</b><span style="grid-column:span 3">ersetzt jedes Symbol (Walzen 2–4)</span></div></div>
      <h3>Die 10 Linien</h3>
      <div class="sl-linemap">${LINES.map((rows, i) => `<div><svg viewBox="0 0 50 30"><g fill="#26214f">${[0, 1, 2, 3, 4].map((r) => [0, 1, 2].map((row) => `<rect x="${r * 10 + 1}" y="${row * 10 + 1}" width="8" height="8" rx="2"/>`).join('')).join('')}</g><polyline points="${rows.map((row, r) => `${r * 10 + 5},${row * 10 + 5}`).join(' ')}" fill="none" stroke="${LINE_COLORS[i]}" stroke-width="2.4" stroke-linejoin="round"/></svg><span>${i + 1}</span></div>`).join('')}</div>
    </div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Spielautomat</h1><p class="muted" style="margin-top:8px">Den Spielautomaten gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }

  const s = acc.state.settings;
  const betIn = $('#s-bet', el), spinBtn = $('#s-spin', el), autoIn = $('#s-auto', el), turboIn = $('#s-turbo', el);
  const reels = $$('.sl-reel', el), linesSvg = $('#s-lines', el), msg = $('#s-msg', el);
  let busy = false, alive = true, auto = null;
  betIn.value = centsToInput(Math.max(MIN_BET, s.bet || 100));
  turboIn.checked = !!s.slotsTurbo;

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
    $('#s-bet-err', el).textContent = auto ? '' : e;
    $('#s-bet-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
    $('#s-line', el).textContent = Number.isFinite(b) ? fmtMoney(b / 10) : '—';
    $$('[data-bet], .quick button, #s-bet, #s-auto', el).forEach((i) => { i.disabled = !!auto || busy; });
    spinBtn.disabled = busy && !auto;
    spinBtn.textContent = auto ? `Autoplay stoppen (${auto.left})` : 'Drehen';
    spinBtn.classList.toggle('stop', !!auto);
  }
  function history() {
    const list = acc.state.history.filter((r) => r.g === 'slots').slice(0, 8);
    $('#s-hist', el).innerHTML = list.map((r) => `<span class="c-chip ${r.pay > r.bet ? 'good' : r.pay ? '' : 'bad'}">${r.m ? fmtMult(r.m) : '0×'}</span>`).join('');
  }
  function clearWins() {
    linesSvg.innerHTML = '';
    $$('.sl-cell', el).forEach((c) => c.classList.remove('hit', 'dim'));
  }

  // Spins every reel down to its final 3 symbols; reels stop one after another.
  function spinReels(grid, turbo) {
    const cellH = reels[0].clientHeight / SLOT_ROWS;
    const base = turbo ? 380 : 900, step = turbo ? 110 : 230;
    return Promise.all(reels.map((reel, r) => new Promise((done) => {
      const strip = $('.sl-strip', reel);
      const now = $$('.sl-cell', strip).slice(0, SLOT_ROWS).map((c) => c.dataset.sym);
      const filler = Array.from({ length: (turbo ? 8 : 16) + r * (turbo ? 2 : 4) }, () => randSym(r));
      // top → bottom: final 3, filler, current 3 (the strip slides down)
      const syms = [...grid[r], ...filler, ...now];
      strip.innerHTML = syms.map(cell).join('');
      strip.style.transition = 'none';
      strip.style.transform = `translateY(${-(syms.length - SLOT_ROWS) * cellH}px)`;
      reel.classList.add('spinning');
      void strip.offsetHeight;
      const ms = base + r * step;
      strip.style.transition = `transform ${ms}ms cubic-bezier(.15,.55,.25,1)`;
      strip.style.transform = 'translateY(0)';
      setTimeout(() => {
        reel.classList.remove('spinning');
        strip.innerHTML = grid[r].map(cell).join('');
        strip.style.transition = 'none'; strip.style.transform = 'none';
        reel.classList.remove('land'); void reel.offsetWidth; reel.classList.add('land');
        sfx.pin(0.4 + r * 0.1);
        done();
      }, ms + 20);
    })));
  }

  function showWins(wins) {
    if (!wins.length) return;
    const cells = reels.map((reel) => $$('.sl-cell', reel));
    cells.flat().forEach((c) => c.classList.add('dim'));
    linesSvg.innerHTML = wins.map((w) => {
      const rows = LINES[w.line];
      rows.slice(0, w.n).forEach((row, r) => { cells[r][row].classList.add('hit'); cells[r][row].classList.remove('dim'); });
      const pts = rows.map((row, r) => `${r * 100 + 50},${row * 100 + 50}`).join(' ');
      return `<polyline points="${pts}" fill="none" stroke="${LINE_COLORS[w.line]}" stroke-width="6" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>`;
    }).join('');
  }

  async function spin() {
    const b = bet(), e = betError(b);
    if (e) { refresh(); toast(e, 'bad'); return false; }
    busy = true; refresh(); clearWins();
    msg.className = 'sl-msg'; msg.textContent = 'Walzen drehen …';
    let res;
    try { res = await acc.spinSlots(b); } catch (err) {
      busy = false; refresh(); msg.textContent = 'Viel Glück!';
      toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad'); return false;
    }
    if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
    sfx.click();
    await spinReels(res.grid, turboIn.checked || !!auto);
    if (!alive) return false;
    const { round, wins } = res;
    acc.reveal(round.id);
    showWins(wins);
    const net = round.pay - round.bet;
    if (round.pay) {
      const best = wins.reduce((a, w) => (w.pay > a.pay ? w : a), wins[0]);
      msg.className = 'sl-msg win' + (round.m >= 1000 ? ' big' : '');
      msg.textContent = `Gewinn ${fmtMoney(round.pay)} · ${wins.length === 1 ? `Linie ${best.line + 1}: ${best.n}× ${SYMBOL_NAME[best.sym]}` : `${wins.length} Linien`}`;
      sfx.land(round.m / 100);
    } else { msg.className = 'sl-msg'; msg.textContent = 'Kein Gewinn – nochmal!'; }
    if (round.m >= 1000) {
      const o = h(`<div class="big-win"><div class="m"></div><div class="p"></div></div>`);
      o.querySelector('.m').textContent = round.m >= 5000 ? `MEGA-GEWINN ${fmtMult(round.m)}` : `GROSSER GEWINN ${fmtMult(round.m)}`;
      o.querySelector('.p').textContent = `${fmtSigned(net)} gewonnen`;
      $('.sl-stage', el).append(o);
      setTimeout(() => o.remove(), 2300);
    }
    $('#sr-bet', el).textContent = fmtMoney(round.bet);
    $('#sr-lines', el).textContent = String(wins.length);
    $('#sr-m', el).textContent = round.m ? fmtMult(round.m) : '0×';
    $('#sr-pay', el).textContent = fmtMoney(round.pay);
    const n = $('#sr-net', el); n.textContent = fmtSigned(net); n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    const bar = $('.result-bar', el); bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    history();
    busy = false; refresh();
    return true;
  }
  async function runAuto(n) {
    auto = { left: n }; refresh();
    while (auto && auto.left > 0 && alive) {
      if (!(await spin())) break;
      if (auto) { auto.left--; refresh(); }
      await new Promise((r) => setTimeout(r, 450));
    }
    auto = null; refresh();
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t === spinBtn) { if (auto) { auto = null; refresh(); } else if (+autoIn.value) runAuto(+autoIn.value); else spin(); }
    else if (t.dataset.bet) {
      const b = bet(), base = Number.isFinite(b) ? b : MIN_BET;
      betIn.value = centsToInput(Math.max(MIN_BET, Math.min(MAX_BET, Math.round(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, acc.shownBalance)))))); refresh();
    } else if (t.dataset.q) { betIn.value = centsToInput(t.dataset.q === 'max' ? Math.max(MIN_BET, acc.shownBalance) : +t.dataset.q); refresh(); }
  });
  turboIn.addEventListener('change', () => acc.setSetting('slotsTurbo', turboIn.checked));
  betIn.addEventListener('input', refresh);
  betIn.addEventListener('blur', () => { const b = bet(); if (Number.isFinite(b) && b > 0) betIn.value = centsToInput(b); });
  const onKey = (e) => { if (e.code === 'Space' && !e.target.closest('input, select, textarea, button') && !document.querySelector('.overlay') && !busy && !auto) { e.preventDefault(); spin(); } };
  document.addEventListener('keydown', onKey);
  const off = acc.on((type) => { if (type === 'change' && !busy) refresh(); if (type === 'locked') auto = null; });
  refresh(); history();
  return { el, destroy() { alive = false; auto = null; off(); document.removeEventListener('keydown', onKey); acc.revealAll(); } };
}
