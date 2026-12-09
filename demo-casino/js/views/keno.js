// Keno: pick up to 10 of 40 numbers, the server draws 10. The page reveals
// the drawn numbers one by one, then shows the win.
import { KENO_N, KENO_MAX_PICKS, KENO_PAY, kenoChance } from '../keno-engine.js';
import { fmtMult } from '../plinko-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, fmtMoney, fmtSigned, parseMoney, centsToInput, toast } from '../ui.js';
import { sfx } from '../sound.js';

const AUTO = [0, 10, 25, 50, 100];
const pct = (x) => `${(x * 100).toFixed(x < 0.01 ? 3 : 1).replace('.', ',')} %`;

export function renderKeno(app) {
  const acc = app.account;
  const el = h(`<section class="keno-view" aria-label="Keno">
    <div class="game-layout">
      <aside class="controls">
        <div class="field">
          <div class="label-row"><label for="k-bet">Einsatz</label><span class="muted" id="k-bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="k-bet" inputmode="decimal" autocomplete="off" spellcheck="false"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="quick"><button type="button" data-q="100">1 $</button><button type="button" data-q="1000">10 $</button><button type="button" data-q="10000">100 $</button><button type="button" data-q="max">Max</button></div>
          <div class="err-text" id="k-bet-err" aria-live="polite"></div>
        </div>
        <div class="k-pickbtns"><button type="button" class="btn" id="k-rand">Zufällig wählen</button><button type="button" class="btn" id="k-clear">Leeren</button></div>
        <div class="field"><label for="k-auto">Autoplay</label>
          <select class="input" id="k-auto">${AUTO.map((n) => `<option value="${n}">${n ? `${n} Runden` : 'aus'}</option>`).join('')}</select></div>
        <button type="button" class="btn primary big send" id="k-play">Ziehen</button>
        <div class="kv"><span>Gewählte Zahlen</span><b id="k-count">0 / 10</b></div>
        <div class="kv"><span>Höchstgewinn</span><b id="k-max">—</b></div>
        <div class="kv"><span>Auszahlungsquote</span><b>≈ 97 %</b></div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill" id="k-label">Wähle 1 bis 10 Zahlen</span><div class="d-hist" id="k-hist"></div></div>
        <div class="k-stage">
          <div class="k-grid" id="k-grid">${Array.from({ length: KENO_N }, (_, i) => `<button type="button" class="k-num" data-n="${i + 1}"><span>${i + 1}</span></button>`).join('')}</div>
          <div class="k-pays" id="k-pays"></div>
        </div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Einsatz</div><div class="v" id="kr-bet">—</div></div>
          <div><div class="k">Treffer</div><div class="v" id="kr-hits">—</div></div>
          <div><div class="k">Multiplikator</div><div class="v" id="kr-m">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="kr-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="kr-net">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln &amp; Gewinntabelle</summary><div class="body">
      <p>Wähle <b>1 bis 10 Zahlen</b> von 1 bis 40 (oder lass sie zufällig wählen). Der Server zieht dann <b>10 Zahlen</b>. Je mehr deiner Zahlen gezogen werden, desto höher der Multiplikator. Wie viel ein Treffer wert ist, hängt davon ab, wie viele Zahlen du gewählt hast: Die Tabelle unter dem Spielfeld zeigt es für deine aktuelle Auswahl.</p>
      <p>Die Ziehung kommt aus einem kryptografischen Zufallsgenerator auf dem Server und wird sofort gebucht. Auszahlungsquote rund 97 % bei jeder Anzahl, höchstens ${fmtMult(KENO_PAY[10][10])} (10 von 10).</p>
    </div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Keno</h1><p class="muted" style="margin-top:8px">Keno gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }

  const s = acc.state.settings;
  const betIn = $('#k-bet', el), playBtn = $('#k-play', el), autoIn = $('#k-auto', el);
  const nums = $$('.k-num', el);
  let picks = Array.isArray(s.kenoPicks) ? s.kenoPicks.filter((n) => Number.isInteger(n) && n >= 1 && n <= KENO_N).slice(0, KENO_MAX_PICKS) : [];
  let drawn = [], busy = false, alive = true, auto = null, lastHits = -1;
  betIn.value = centsToInput(Math.max(MIN_BET, s.bet || 100));

  const bet = () => parseMoney(betIn.value);
  function betError(b) {
    if (!Number.isFinite(b)) return 'Bitte einen gültigen Betrag eingeben.';
    if (b < MIN_BET) return 'Mindesteinsatz: 0,10 $';
    if (b > MAX_BET) return 'Höchsteinsatz: 1.000.000 $';
    if (b > acc.shownBalance) return 'Nicht genug Guthaben.';
    return '';
  }
  function paint() {
    nums.forEach((b) => {
      const n = +b.dataset.n, p = picks.includes(n), d = drawn.includes(n);
      b.className = 'k-num' + (p ? ' pick' : '') + (d ? (p ? ' hit' : ' drawn') : '');
      b.disabled = busy || !!auto;
    });
  }
  function paysRow() {
    const k = picks.length;
    if (!k) { $('#k-pays', el).innerHTML = '<p class="muted">Wähle Zahlen, um die Gewinne zu sehen.</p>'; return; }
    $('#k-pays', el).innerHTML = KENO_PAY[k].map((m, hits) => `<div class="k-pay${m ? '' : ' zero'}${hits === lastHits ? ' on' : ''}" title="Chance ${pct(kenoChance(k, hits))}"><b>${m ? fmtMult(m) : '0×'}</b><span>${hits} ${hits === 1 ? 'Treffer' : 'Treffer'}</span></div>`).join('');
  }
  function refresh() {
    const b = bet(), e = Number.isFinite(b) && b > 0 ? betError(b) : (betIn.value.trim() ? 'Bitte einen gültigen Betrag eingeben.' : '');
    $('#k-bet-err', el).textContent = auto ? '' : e;
    $('#k-bet-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
    $('#k-count', el).textContent = `${picks.length} / ${KENO_MAX_PICKS}`;
    $('#k-max', el).textContent = picks.length ? fmtMult(KENO_PAY[picks.length][picks.length]) : '—';
    $('#k-label', el).textContent = picks.length ? `${picks.length} ${picks.length === 1 ? 'Zahl' : 'Zahlen'} gewählt · 10 werden gezogen` : 'Wähle 1 bis 10 Zahlen';
    $$('[data-bet], .quick button, #k-bet, #k-auto, #k-rand, #k-clear', el).forEach((i) => { i.disabled = !!auto || busy; });
    playBtn.disabled = (busy && !auto) || (!picks.length && !auto);
    playBtn.textContent = auto ? `Autoplay stoppen (${auto.left})` : 'Ziehen';
    playBtn.classList.toggle('stop', !!auto);
    paint();
  }
  function history() {
    const list = acc.state.history.filter((r) => r.g === 'keno').slice(0, 8);
    $('#k-hist', el).innerHTML = list.map((r) => `<span class="c-chip ${r.pay > r.bet ? 'good' : r.pay ? '' : 'bad'}">${r.m ? fmtMult(r.m) : '0×'}</span>`).join('');
  }
  function savePicks() { acc.setSetting('kenoPicks', [...picks]); }
  function toggle(n) {
    drawn = []; lastHits = -1;
    if (picks.includes(n)) picks = picks.filter((x) => x !== n);
    else if (picks.length < KENO_MAX_PICKS) picks.push(n);
    else { toast('Höchstens 10 Zahlen.', 'bad'); return; }
    sfx.click(); savePicks(); paysRow(); refresh();
  }
  function randomPick() {
    const k = picks.length || 10;
    const pool = Array.from({ length: KENO_N }, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    picks = pool.slice(0, k); drawn = []; lastHits = -1;
    savePicks(); paysRow(); refresh();
  }

  async function play() {
    if (!picks.length) { toast('Wähle zuerst mindestens eine Zahl.', 'bad'); return false; }
    const b = bet(), e = betError(b);
    if (e) { refresh(); toast(e, 'bad'); return false; }
    busy = true; drawn = []; lastHits = -1; paysRow(); refresh();
    let data;
    try { data = await acc.playKeno(b, [...picks]); } catch (err) {
      busy = false; refresh(); toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad'); return false;
    }
    if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
    const fast = !!auto;
    for (const n of data.drawn) {
      if (!alive) return false;
      drawn.push(n); paint();
      const btn = nums[n - 1];
      btn.classList.add('flash');
      if (picks.includes(n)) sfx.pin(0.5 + drawn.filter((x) => picks.includes(x)).length * 0.08);
      await new Promise((r) => setTimeout(r, fast ? 55 : 120));
    }
    const { round } = data;
    acc.reveal(round.id);
    lastHits = round.hits; paysRow();
    const net = round.pay - round.bet;
    $('#kr-bet', el).textContent = fmtMoney(round.bet);
    $('#kr-hits', el).textContent = `${round.hits} von ${round.picks}`;
    $('#kr-m', el).textContent = round.m ? fmtMult(round.m) : '0×';
    $('#kr-pay', el).textContent = fmtMoney(round.pay);
    const n = $('#kr-net', el); n.textContent = fmtSigned(net); n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    const bar = $('.result-bar', el); bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    if (round.pay) sfx.land(round.m / 100);
    if (round.m >= 1000) {
      const o = h(`<div class="big-win"><div class="m"></div><div class="p"></div></div>`);
      o.querySelector('.m').textContent = fmtMult(round.m);
      o.querySelector('.p').textContent = `${fmtSigned(net)} gewonnen`;
      $('.k-stage', el).append(o);
      setTimeout(() => o.remove(), 2300);
    }
    history();
    busy = false; refresh();
    return true;
  }
  async function runAuto(n) {
    auto = { left: n }; refresh();
    while (auto && auto.left > 0 && alive) {
      if (!(await play())) break;
      if (auto) { auto.left--; refresh(); }
      await new Promise((r) => setTimeout(r, 500));
    }
    auto = null; refresh();
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.n) toggle(+t.dataset.n);
    else if (t === playBtn) { if (auto) { auto = null; refresh(); } else if (+autoIn.value) runAuto(+autoIn.value); else play(); }
    else if (t.id === 'k-rand') randomPick();
    else if (t.id === 'k-clear') { picks = []; drawn = []; lastHits = -1; savePicks(); paysRow(); refresh(); }
    else if (t.dataset.bet) {
      const b = bet(), base = Number.isFinite(b) ? b : MIN_BET;
      betIn.value = centsToInput(Math.max(MIN_BET, Math.min(MAX_BET, Math.round(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, acc.shownBalance)))))); refresh();
    } else if (t.dataset.q) { betIn.value = centsToInput(t.dataset.q === 'max' ? Math.max(MIN_BET, acc.shownBalance) : +t.dataset.q); refresh(); }
  });
  betIn.addEventListener('input', refresh);
  betIn.addEventListener('blur', () => { const b = bet(); if (Number.isFinite(b) && b > 0) betIn.value = centsToInput(b); });
  const onKey = (e) => { if (e.code === 'Space' && !e.target.closest('input, select, textarea, button') && !document.querySelector('.overlay') && !busy && !auto) { e.preventDefault(); play(); } };
  document.addEventListener('keydown', onKey);
  const off = acc.on((type) => { if (type === 'change' && !busy) refresh(); if (type === 'locked') auto = null; });
  paysRow(); refresh(); history();
  return { el, destroy() { alive = false; auto = null; off(); document.removeEventListener('keydown', onKey); acc.revealAll(); } };
}
