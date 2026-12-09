// Hi-Lo: guess whether the next card is higher or lower. Every right guess
// raises the multiplier; cash out any time. The server draws the cards and
// books every step.
import { HILO_RANKS, RANK_LABEL, SUITS, hiloOdds, hiloNext, hiloLabel } from '../hilo-engine.js';
import { fmtMult, payoutFor } from '../plinko-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, fmtMoney, fmtSigned, parseMoney, centsToInput, toast } from '../ui.js';
import { sfx } from '../sound.js';

const red = (s) => s === 1 || s === 2;
const cardHtml = (c, cls = '') => `<div class="hl-card ${red(c.s) ? 'red' : ''} ${cls}"><span class="tl">${RANK_LABEL[c.r]}<i>${SUITS[c.s]}</i></span><span class="mid">${SUITS[c.s]}</span><span class="br">${RANK_LABEL[c.r]}<i>${SUITS[c.s]}</i></span></div>`;
const pct = (w) => `${((w / HILO_RANKS) * 100).toFixed(1).replace('.', ',')} %`;

export function renderHilo(app) {
  const acc = app.account;
  const el = h(`<section class="hilo-view" aria-label="Hi-Lo">
    <div class="game-layout">
      <aside class="controls">
        <div class="field">
          <div class="label-row"><label for="h-bet">Einsatz</label><span class="muted" id="h-bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="h-bet" inputmode="decimal" autocomplete="off" spellcheck="false"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="quick"><button type="button" data-q="100">1 $</button><button type="button" data-q="1000">10 $</button><button type="button" data-q="10000">100 $</button><button type="button" data-q="max">Max</button></div>
          <div class="err-text" id="h-bet-err" aria-live="polite"></div>
        </div>
        <button type="button" class="btn primary big send" id="h-main">Spiel starten</button>
        <div class="kv"><span>Aktueller Multiplikator</span><b id="h-cur">—</b></div>
        <div class="kv"><span>Richtige Tipps</span><b id="h-steps">—</b></div>
        <div class="kv"><span>Auszahlungsquote</span><b>99 %</b></div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill">Ass ist die niedrigste Karte, König die höchste</span><div class="d-hist" id="h-hist"></div></div>
        <div class="hl-stage">
          <div class="hl-table">
            <button type="button" class="hl-guess hi" data-g="hi"><b>▲ <span class="lbl"></span></b><small></small></button>
            <div class="hl-center"><div class="hl-deck" aria-hidden="true"></div><div class="hl-slot" id="h-card"></div></div>
            <button type="button" class="hl-guess lo" data-g="lo"><b>▼ <span class="lbl"></span></b><small></small></button>
          </div>
          <div class="hl-row2"><button type="button" class="btn" data-g="eq" id="h-eq">Gleich</button><button type="button" class="btn" data-g="skip" id="h-skip">Karte überspringen</button></div>
          <div class="hl-trail" id="h-trail"></div>
        </div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Einsatz</div><div class="v" id="hr-bet">—</div></div>
          <div><div class="k">Tipps</div><div class="v" id="hr-steps">—</div></div>
          <div><div class="k">Multiplikator</div><div class="v" id="hr-m">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="hr-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="hr-net">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln</summary><div class="body">
      <p>Starte das Spiel, dann liegt eine Karte offen. Tippe, ob die nächste Karte <b>höher oder gleich</b> oder <b>tiefer oder gleich</b> ist (beim Ass „höher“, beim König „tiefer“). Liegst du richtig, wächst dein Multiplikator, je unwahrscheinlicher der Tipp, desto mehr. Du kannst jederzeit <b>auszahlen</b>, eine Karte kostenlos <b>überspringen</b> oder auf <b>Gleich</b> setzen (12,87×). Ein falscher Tipp verliert den Einsatz.</p>
      <p>Die Karten zieht der Server aus einem endlos gemischten Stapel (jeder Wert gleich wahrscheinlich). Multiplikator = 99 % × Produkt aus 1 ÷ Chance aller richtigen Tipps, höchstens 1.000.000×. Eine laufende Runde bleibt gespeichert.</p>
    </div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Hi-Lo</h1><p class="muted" style="margin-top:8px">Hi-Lo gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }

  const betIn = $('#h-bet', el), mainBtn = $('#h-main', el);
  let busy = false, shownEnd = null, lastCard = null;
  betIn.value = centsToInput(Math.max(MIN_BET, acc.state.settings.bet || 100));
  const game = () => acc.hilo;
  const bet = () => parseMoney(betIn.value);
  function betError(b) {
    if (!Number.isFinite(b)) return 'Bitte einen gültigen Betrag eingeben.';
    if (b < MIN_BET) return 'Mindesteinsatz: 0,10 $';
    if (b > MAX_BET) return 'Höchsteinsatz: 1.000.000 $';
    if (b > acc.shownBalance) return 'Nicht genug Guthaben.';
    return '';
  }

  function showCard(c, anim) {
    const slot = $('#h-card', el);
    const key = c ? `${c.r}.${c.s}` : '';
    if (!anim && slot.dataset.key === key) return;
    slot.dataset.key = key;
    slot.innerHTML = c ? cardHtml(c, anim ? 'flip' : '') : '<div class="hl-card back"></div>';
  }
  function render() {
    const g = game(), end = shownEnd;
    const card = g ? g.card : end ? end.card : lastCard;
    showCard(card, false);
    const trail = g ? g.trail : end ? end.trail : [];
    $('#h-trail', el).innerHTML = trail.slice(-12).map((c) => `<div class="hl-mini ${red(c.s) ? 'red' : ''}"><b>${RANK_LABEL[c.r]}${SUITS[c.s]}</b><i>${c.guess === 'hi' ? '▲' : c.guess === 'lo' ? '▼' : c.guess === 'eq' ? '=' : '↷'}</i></div>`).join('') + (end && end.lost ? '<div class="hl-mini bad"><b>✕</b></div>' : '');
    for (const gk of ['hi', 'lo']) {
      const btn = $(`[data-g="${gk}"]`, el);
      if (g) {
        const w = hiloOdds(gk, g.card.r);
        $('.lbl', btn).textContent = hiloLabel(gk, g.card.r);
        $('small', btn).textContent = `${pct(w)} · ${fmtMult(hiloNext(g.prod, gk, g.card.r))}`;
      } else { $('.lbl', btn).textContent = gk === 'hi' ? 'Höher' : 'Tiefer'; $('small', btn).textContent = '—'; }
      btn.disabled = !g || busy;
    }
    const eq = $('#h-eq', el);
    eq.textContent = g ? `Gleich · ${fmtMult(hiloNext(g.prod, 'eq', g.card.r))}` : 'Gleich';
    eq.disabled = !g || busy;
    $('#h-skip', el).disabled = !g || busy;
    $('#h-cur', el).textContent = g && g.steps ? fmtMult(g.m) : '—';
    $('#h-steps', el).textContent = g ? String(g.steps) : '—';
    $$('[data-bet], .quick button, #h-bet', el).forEach((i) => { i.disabled = !!g || busy; });
    if (g) {
      mainBtn.textContent = g.steps ? `Auszahlen ${fmtMoney(payoutFor(g.bet, g.m))}` : 'Tippe höher oder tiefer';
      mainBtn.disabled = busy || !g.steps;
      mainBtn.classList.add('cashout');
    } else { mainBtn.textContent = 'Spiel starten'; mainBtn.disabled = busy; mainBtn.classList.remove('cashout'); }
    const b = bet(), e = g ? '' : Number.isFinite(b) && b > 0 ? betError(b) : (betIn.value.trim() ? 'Bitte einen gültigen Betrag eingeben.' : '');
    $('#h-bet-err', el).textContent = e;
    $('#h-bet-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
  }
  function history() {
    const list = acc.state.history.filter((r) => r.g === 'hilo').slice(0, 8);
    $('#h-hist', el).innerHTML = list.map((r) => `<span class="c-chip ${r.pay ? 'good' : 'bad'}">${r.m ? fmtMult(r.m) : '0×'}</span>`).join('');
  }
  function showResult(res) {
    const r = res.round, net = r.pay - r.bet;
    $('#hr-bet', el).textContent = fmtMoney(r.bet);
    $('#hr-steps', el).textContent = String(r.steps);
    $('#hr-m', el).textContent = r.m ? fmtMult(r.m) : '0×';
    $('#hr-pay', el).textContent = fmtMoney(r.pay);
    const n = $('#hr-net', el); n.textContent = fmtSigned(net); n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    const bar = $('.result-bar', el); bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    if (res.lost) { const t = $('.hl-table', el); t.classList.remove('shake'); void t.offsetWidth; t.classList.add('shake'); }
    else if (r.m >= 1000) {
      const o = h(`<div class="big-win"><div class="m"></div><div class="p"></div></div>`);
      o.querySelector('.m').textContent = fmtMult(r.m);
      o.querySelector('.p').textContent = `${fmtSigned(net)} gewonnen`;
      $('.hl-stage', el).append(o);
      setTimeout(() => o.remove(), 2300);
    }
    history();
  }

  async function run(action, body) {
    if (busy) return null;
    busy = true; render();
    try { return await acc.hiloAction(action, body); } catch (err) {
      toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad');
      if (err.code === 'nogame' || err.code === 'active') await acc.refresh().catch(() => {});
      return null;
    } finally { busy = false; render(); }
  }
  async function start() {
    const b = bet(), e = betError(b);
    if (e) { render(); toast(e, 'bad'); betIn.focus(); return; }
    shownEnd = null;
    const data = await run('start', { bet: b });
    if (data) { sfx.click(); if (acc.state.settings.bet !== b) acc.setSetting('bet', b); showCard(acc.hilo.card, true); }
  }
  async function guess(gk) {
    const g = game();
    if (!g) return;
    const data = await run(gk, { id: g.id });
    if (!data) return;
    if (data.result) {
      shownEnd = data.result; lastCard = data.result.card; render(); showCard(data.result.card, true);
      if (data.result.lost) { sfx.land(0); $('#h-card .hl-card', el)?.classList.add('lost'); }
      else sfx.land(data.result.round.m / 100);
      showResult(data.result);
    } else {
      showCard(acc.hilo.card, true);
      if (gk !== 'skip') { sfx.pin(0.5 + Math.min(acc.hilo.steps, 10) * 0.05); $('#h-card .hl-card', el)?.classList.add('won'); } else sfx.click();
    }
  }
  async function cashout() {
    const g = game();
    if (!g) return;
    const data = await run('cashout', { id: g.id });
    if (data && data.result) { shownEnd = data.result; lastCard = data.result.card; render(); showResult(data.result); sfx.land(data.result.round.m / 100); }
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.g) guess(t.dataset.g);
    else if (t === mainBtn) (game() ? cashout() : start());
    else if (t.dataset.bet) {
      const b = bet(), base = Number.isFinite(b) ? b : MIN_BET;
      betIn.value = centsToInput(Math.max(MIN_BET, Math.min(MAX_BET, Math.round(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, acc.shownBalance)))))); render();
    } else if (t.dataset.q) { betIn.value = centsToInput(t.dataset.q === 'max' ? Math.max(MIN_BET, acc.shownBalance) : +t.dataset.q); render(); }
  });
  betIn.addEventListener('input', render);
  betIn.addEventListener('blur', () => { const b = bet(); if (Number.isFinite(b) && b > 0) betIn.value = centsToInput(b); });
  const off = acc.on((type) => { if (type === 'change' && !busy) render(); });
  const g0 = game();
  if (g0) betIn.value = centsToInput(g0.bet);
  render(); history();
  return { el, destroy() { off(); } };
}
