// Slots ("Spielautomat"): 5 reels, 3 rows, 10 lines. The server draws the
// symbols and books the spin; the page spins the reels to the result and
// then shows the winning lines.
import { SLOT_REELS, SLOT_ROWS, SYMBOLS, SYMBOL_NAME, PAYS, LINES, reelTotal, pickSymbol } from '../slots-engine.js';
import { SLOT_SVG } from '../slots-art.js';
import { fmtMult } from '../plinko-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, fmtMoney, fmtSigned, parseMoney, centsToInput, toast, tweenNumber } from '../ui.js';
import { sfx } from '../sound.js';

const LINE_COLORS = ['#ffd23f', '#3df5b2', '#ff5c8a', '#8ff0ff', '#ff9a3d', '#b98cff', '#5ff7c4', '#ff6b86', '#7c9cff', '#ffe08a'];
const randSym = (r) => pickSymbol(r, Math.floor(Math.random() * reelTotal(r)));
const cell = (s) => `<div class="sl-cell" data-sym="${s}">${SLOT_SVG[s]}</div>`;
const xBet = (linePays) => fmtMult(linePays * 10); // line bets → multiple of the whole bet

export function renderSlots(app) {
  const acc = app.account;
  const top3 = ['diamond', 'seven', 'bar'];
  const el = h(`<section class="slots-view gold" aria-label="Spielautomat">
    <div class="gs-cabinet">
      <div class="gs-bokeh" aria-hidden="true">${'<i></i>'.repeat(9)}</div>
      <header class="gs-head">
        <button type="button" class="gs-round" id="s-info" aria-label="Gewinntabelle und Regeln"><b>i</b><span>Regeln</span></button>
        <div class="gs-logo"><span>LUMORA</span><b>GOLD</b></div>
        <div class="gs-plaques">${top3.map((k, i) => `<div class="gs-plaque p${i}"><span>5× ${SYMBOL_NAME[k]}</span><b>${xBet(PAYS[k][2])}</b></div>`).join('')}</div>
      </header>
      <div class="gs-frame">
        <div class="gs-meter"><span>WILD AUF WALZE 2–4</span><b id="s-line">—</b><span>JE LINIE</span></div>
        <div class="sl-reels" id="s-reels">${Array.from({ length: SLOT_REELS }, (_, r) => `<div class="sl-reel"><div class="sl-strip">${Array.from({ length: SLOT_ROWS }, () => cell(randSym(r))).join('')}</div></div>`).join('')}
          <svg class="sl-lines" id="s-lines" viewBox="0 0 500 300" preserveAspectRatio="none" aria-hidden="true"></svg>
        </div>
        <div class="gs-lines-badge"><b>10</b><span>LINIEN</span></div>
        <div class="gs-msg" id="s-msg" aria-live="polite">Viel Glück!</div>
      </div>
      <footer class="gs-bar">
        <div class="gs-box gs-bal"><span>Guthaben</span><b class="money" id="s-bal">—</b></div>
        <div class="gs-box gs-bet"><span>Einsatz</span>
          <div class="gs-bet-row"><button type="button" class="gs-step" data-step="-1" aria-label="Weniger">−</button>
            <label class="gs-bet-in"><i>$</i><input id="s-bet" inputmode="decimal" autocomplete="off" spellcheck="false" aria-label="Einsatz"></label>
            <button type="button" class="gs-step" data-step="1" aria-label="Mehr">+</button></div></div>
        <button type="button" class="gs-max" id="s-max">MAX<br>EINSATZ</button>
        <div class="gs-win"><span>GEWINN</span><b class="money" id="s-win">0,00 $</b></div>
        <div class="gs-spinwrap">
          <button type="button" class="gs-side" id="s-auto"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4v4.5h-4.5"/><path d="M10 9l5 3-5 3z" fill="currentColor"/></svg><span>AUTO</span></button>
          <button type="button" class="gs-spin" id="s-spin" aria-label="Drehen"><svg viewBox="0 0 48 48" aria-hidden="true"><path d="M38 20a15 15 0 0 0-27-5" fill="none" stroke="#fff7c9" stroke-width="5" stroke-linecap="round"/><path d="M10 7v9h9" fill="none" stroke="#fff7c9" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 28a15 15 0 0 0 27 5" fill="none" stroke="#fff7c9" stroke-width="5" stroke-linecap="round"/><path d="M38 41v-9h-9" fill="none" stroke="#fff7c9" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg><b>SPIN</b></button>
          <button type="button" class="gs-side" id="s-turbo" aria-pressed="false"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 5l9 7-9 7zM12 5l9 7-9 7z"/></svg><span>TURBO</span></button>
          <div class="gs-autopop" id="s-autopop" hidden>${[10, 25, 50, 100].map((n) => `<button type="button" data-auto="${n}">${n}</button>`).join('')}</div>
        </div>
        <div class="gs-box gs-last"><span>Letzte Drehs</span><div class="gs-chips" id="s-hist"></div></div>
      </footer>
      <div class="err-text gs-err" id="s-bet-err" aria-live="polite"></div>
    </div>
    <div class="info" id="s-rules"><details><summary>Spielregeln &amp; Gewinntabelle</summary><div class="body">
      <p>Der Spielautomat hat <b>5 Walzen mit je 3 Reihen</b> und <b>10 feste Gewinnlinien</b>. Dein Einsatz wird gleichmäßig auf die 10 Linien verteilt. Eine Linie gewinnt, wenn ab der linken Walze <b>3, 4 oder 5 gleiche Symbole</b> nebeneinander liegen. Gewinne mehrerer Linien werden addiert.</p>
      <p>Das <b>WILD-Wappen</b> erscheint nur auf den Walzen 2 bis 4 und ersetzt jedes Symbol. Jeder Dreh wird vom Server mit einem kryptografischen Zufallsgenerator gezogen und sofort gebucht. Auszahlungsquote 96,2 %, Höchstgewinn 5.000× Einsatz.</p>
      <h3>Gewinn je Linie (Vielfaches des Gesamteinsatzes)</h3>
      <div class="sl-pay">${SYMBOLS.filter((x) => x !== 'wild').reverse().map((x) => `<div class="sl-pay-row"><span class="sl-pay-ico">${SLOT_SVG[x]}</span><b>${SYMBOL_NAME[x]}</b><span>3× ${xBet(PAYS[x][0])}</span><span>4× ${xBet(PAYS[x][1])}</span><span>5× ${xBet(PAYS[x][2])}</span></div>`).join('')}
        <div class="sl-pay-row"><span class="sl-pay-ico">${SLOT_SVG.wild}</span><b>Wild</b><span style="grid-column:span 3">ersetzt jedes Symbol (Walzen 2–4)</span></div></div>
      <h3>Die 10 Linien</h3>
      <div class="sl-linemap">${LINES.map((rows, i) => `<div><svg viewBox="0 0 50 30"><g fill="#26214f">${[0, 1, 2, 3, 4].map((r) => [0, 1, 2].map((row) => `<rect x="${r * 10 + 1}" y="${row * 10 + 1}" width="8" height="8" rx="2"/>`).join('')).join('')}</g><polyline points="${rows.map((row, r) => `${r * 10 + 5},${row * 10 + 5}`).join(' ')}" fill="none" stroke="${LINE_COLORS[i]}" stroke-width="2.4" stroke-linejoin="round"/></svg><span>${i + 1}</span></div>`).join('')}</div>
    </div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Spielautomat</h1><p class="muted" style="margin-top:8px">Den Spielautomaten gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }

  const s = acc.state.settings;
  const betIn = $('#s-bet', el), spinBtn = $('#s-spin', el), autoBtn = $('#s-auto', el), turboBtn = $('#s-turbo', el), pop = $('#s-autopop', el);
  const reels = $$('.sl-reel', el), linesSvg = $('#s-lines', el), msg = $('#s-msg', el), winEl = $('#s-win', el);
  let busy = false, alive = true, auto = null, turbo = !!s.slotsTurbo, stopWin = null;
  betIn.value = centsToInput(Math.max(MIN_BET, s.bet || 100));
  // bet ladder for − / +
  const LADDER = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000, 2000000, 5000000, 10000000, 20000000, 50000000, 100000000];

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
    $('#s-bal', el).textContent = fmtMoney(acc.shownBalance);
    $('#s-line', el).textContent = Number.isFinite(b) ? fmtMoney(b / 10) : '—';
    $$('[data-step], #s-bet, #s-max', el).forEach((i) => { i.disabled = !!auto || busy; });
    spinBtn.disabled = busy && !auto;
    spinBtn.classList.toggle('stop', !!auto);
    spinBtn.classList.toggle('busy', busy && !auto);
    $('b', spinBtn).textContent = auto ? `STOP ${auto.left}` : 'SPIN';
    autoBtn.classList.toggle('on', !!auto);
    autoBtn.disabled = busy && !auto;
    turboBtn.classList.toggle('on', turbo);
    turboBtn.setAttribute('aria-pressed', String(turbo));
    el.classList.toggle('spinning', busy);
  }
  function history() {
    const list = acc.state.history.filter((r) => r.g === 'slots').slice(0, 4);
    $('#s-hist', el).innerHTML = list.length ? list.map((r) => `<span class="c-chip ${r.pay > r.bet ? 'good' : r.pay ? '' : 'bad'}">${r.m ? fmtMult(r.m) : '0×'}</span>`).join('') : '<span class="muted">—</span>';
  }
  function clearWins() {
    linesSvg.innerHTML = '';
    $$('.sl-cell', el).forEach((c) => c.classList.remove('hit', 'dim'));
  }
  // the win counts up in the big display
  function showWin(cents) {
    if (stopWin) stopWin();
    winEl.parentElement.classList.toggle('lit', cents > 0);
    if (!cents) { winEl.textContent = fmtMoney(0); return; }
    stopWin = tweenNumber(0, cents, Math.min(1600, 500 + Math.log10(cents + 1) * 220), (v) => { winEl.textContent = fmtMoney(v); });
  }
  // gold coins rain down over the machine on a big win
  function coinRain(n) {
    const box = h('<div class="gs-coins" aria-hidden="true"></div>');
    box.innerHTML = Array.from({ length: n }, (_, i) => `<i style="left:${Math.random() * 100}%;animation-delay:${Math.random() * 0.9}s;--s:${0.7 + Math.random() * 0.7};--x:${(Math.random() - 0.5) * 120}px"></i>`).join('');
    $('.gs-cabinet', el).append(box);
    setTimeout(() => box.remove(), 3200);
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
    busy = true; refresh(); clearWins(); showWin(0);
    msg.className = 'gs-msg'; msg.textContent = 'Walzen drehen …';
    let res;
    try { res = await acc.spinSlots(b); } catch (err) {
      busy = false; refresh(); msg.textContent = 'Viel Glück!'; auto = null; refresh();
      toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad'); return false;
    }
    if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
    sfx.click();
    await spinReels(res.grid, turbo || !!auto);
    if (!alive) return false;
    const { round, wins } = res;
    acc.reveal(round.id);
    showWins(wins);
    const net = round.pay - round.bet;
    showWin(round.pay);
    if (round.pay) {
      const best = wins.reduce((x, w) => (w.pay > x.pay ? w : x), wins[0]);
      msg.className = 'gs-msg win' + (round.m >= 1000 ? ' big' : '');
      msg.textContent = `${fmtMult(round.m)} · ${wins.length === 1 ? `Linie ${best.line + 1}: ${best.n}× ${SYMBOL_NAME[best.sym]}` : `${wins.length} Gewinnlinien`}`;
      sfx.land(round.m / 100);
    } else { msg.className = 'gs-msg'; msg.textContent = 'Kein Gewinn – nochmal!'; }
    if (round.m >= 1000) {
      const mega = round.m >= 5000;
      const o = h(`<div class="gs-bigwin ${mega ? 'mega' : ''}"><b>${mega ? 'MEGA WIN' : 'BIG WIN'}</b><em></em><span></span></div>`);
      o.querySelector('em').textContent = fmtMoney(round.pay);
      o.querySelector('span').textContent = `${fmtMult(round.m)} · ${fmtSigned(net)}`;
      $('.gs-frame', el).append(o);
      coinRain(mega ? 70 : 40);
      setTimeout(() => o.remove(), auto ? 1800 : 2800);
    }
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
  function setBet(c) { betIn.value = centsToInput(Math.max(MIN_BET, Math.min(MAX_BET, Math.round(c)))); refresh(); }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) { if (!e.target.closest('.gs-spinwrap')) pop.hidden = true; return; }
    if (t !== autoBtn && !t.dataset.auto) pop.hidden = true;
    if (t === spinBtn) { if (auto) { auto = null; refresh(); } else spin(); }
    else if (t === autoBtn) { if (auto) { auto = null; refresh(); } else pop.hidden = !pop.hidden; }
    else if (t.dataset.auto) { pop.hidden = true; runAuto(+t.dataset.auto); }
    else if (t === turboBtn) { turbo = !turbo; acc.setSetting('slotsTurbo', turbo); refresh(); }
    else if (t.id === 's-max') setBet(Math.min(MAX_BET, Math.max(MIN_BET, acc.shownBalance)));
    else if (t.id === 's-info') { const d = $('#s-rules details', el); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (t.dataset.step) {
      const b = Number.isFinite(bet()) ? bet() : MIN_BET;
      const next = +t.dataset.step > 0 ? LADDER.find((x) => x > b) : [...LADDER].reverse().find((x) => x < b);
      if (next) setBet(next);
    }
  });
  betIn.addEventListener('input', refresh);
  betIn.addEventListener('blur', () => { const b = bet(); if (Number.isFinite(b) && b > 0) betIn.value = centsToInput(b); });
  const onKey = (e) => { if (e.code === 'Space' && !e.target.closest('input, select, textarea, button') && !document.querySelector('.overlay') && !busy && !auto) { e.preventDefault(); spin(); } };
  document.addEventListener('keydown', onKey);
  const off = acc.on((type) => { if (type === 'change' && !busy) refresh(); if (type === 'locked') auto = null; });
  refresh(); history();
  return { el, destroy() { alive = false; auto = null; if (stopWin) stopWin(); off(); document.removeEventListener('keydown', onKey); acc.revealAll(); } };
}
