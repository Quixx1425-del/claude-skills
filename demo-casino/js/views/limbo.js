// Limbo: pick a target multiplier. The server draws a result (P(result ≥ x) =
// 99 % / x); at or above the target you win bet × target. The page counts the
// big number up to the result.
import { reachChance, fmtX, CRASH_MAX } from '../crash-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, fmtMoney, fmtSigned, parseMoney, centsToInput, toast } from '../ui.js';
import { sfx } from '../sound.js';

const QUICK = [150, 200, 500, 1000, 10000];
const AUTO = [0, 10, 25, 50, 100];

export function renderLimbo(app) {
  const acc = app.account;
  const el = h(`<section class="limbo-view" aria-label="Limbo">
    <div class="game-layout">
      <aside class="controls">
        <div class="field">
          <div class="label-row"><label for="l-bet">Einsatz</label><span class="muted" id="l-bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="l-bet" inputmode="decimal" autocomplete="off" spellcheck="false"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="quick"><button type="button" data-q="100">1 $</button><button type="button" data-q="1000">10 $</button><button type="button" data-q="10000">100 $</button><button type="button" data-q="max">Max</button></div>
          <div class="err-text" id="l-bet-err" aria-live="polite"></div>
        </div>
        <div class="field">
          <div class="label-row"><label for="l-target">Ziel-Multiplikator</label><span class="muted" id="l-chance"></span></div>
          <div class="bet-row c-auto-row"><div class="wrap"><input class="input" id="l-target" inputmode="decimal" autocomplete="off"><span class="x">×</span></div><span></span></div>
          <div class="quick l-quick">${QUICK.map((q) => `<button type="button" data-t="${q}">${fmtX(q).replace(',00', '')}</button>`).join('')}</div>
        </div>
        <div class="field"><label for="l-auto">Autoplay</label>
          <select class="input" id="l-auto">${AUTO.map((n) => `<option value="${n}">${n ? `${n} Runden` : 'aus'}</option>`).join('')}</select></div>
        <button type="button" class="btn primary big send" id="l-play">Spielen</button>
        <div class="kv"><span>Gewinn bei Treffer</span><b class="money" id="l-win">—</b></div>
        <div class="kv"><span>Auszahlungsquote</span><b>99 %</b></div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill" id="l-label"></span><div class="d-hist" id="l-hist"></div></div>
        <div class="l-stage">
          <div class="l-big" id="l-big">1,00×</div>
          <div class="l-target" id="l-tline"></div>
        </div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Ergebnis</div><div class="v" id="lr-res">—</div></div>
          <div><div class="k">Ziel</div><div class="v" id="lr-target">—</div></div>
          <div><div class="k">Einsatz</div><div class="v" id="lr-bet">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="lr-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="lr-net">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln</summary><div class="body">
      <p>Wähle deinen <b>Ziel-Multiplikator</b> (1,01× bis 10.000×) und drück auf <b>Spielen</b>. Der Server zieht ein Ergebnis ab 1,00×. Liegt es <b>auf oder über</b> deinem Ziel, gewinnst du <b>Einsatz × Ziel</b>, sonst ist der Einsatz verloren.</p>
      <p>Die Chance, ein Ziel x zu erreichen, ist 99 % ÷ x: 2× klappt in 49,5 % der Runden, 10× in 9,9 %, 100× in 0,99 %. Damit zahlt jedes Ziel im Schnitt 99 % zurück.</p>
      <p>Das Ergebnis wird vom Server mit einem kryptografischen Zufallsgenerator gezogen und sofort gebucht.</p>
    </div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Limbo</h1><p class="muted" style="margin-top:8px">Limbo gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }

  const betIn = $('#l-bet', el), tIn = $('#l-target', el), playBtn = $('#l-play', el), autoIn = $('#l-auto', el), big = $('#l-big', el);
  const s = acc.state.settings;
  betIn.value = centsToInput(Math.max(MIN_BET, s.bet || 100));
  tIn.value = ((Number.isInteger(s.limboTarget) && s.limboTarget >= 101 ? s.limboTarget : 200) / 100).toFixed(2).replace('.', ',');
  let busy = false, alive = true, auto = null, raf = 0;

  const bet = () => parseMoney(betIn.value);
  const target = () => { const v = Math.round(parseFloat(tIn.value.replace(',', '.')) * 100); return Number.isFinite(v) ? v : NaN; };
  function error(b) {
    const t = target();
    if (!(t >= 101 && t <= CRASH_MAX)) return 'Ziel: 1,01× bis 10.000×';
    if (!Number.isFinite(b)) return 'Bitte einen gültigen Betrag eingeben.';
    if (b < MIN_BET) return 'Mindesteinsatz: 0,10 $';
    if (b > MAX_BET) return 'Höchsteinsatz: 1.000.000 $';
    if (b > acc.shownBalance) return 'Nicht genug Guthaben.';
    return '';
  }
  function refresh() {
    const b = bet(), t = target();
    const e = Number.isFinite(b) && b > 0 ? error(b) : (betIn.value.trim() ? 'Bitte einen gültigen Betrag eingeben.' : '');
    $('#l-bet-err', el).textContent = auto ? '' : e;
    $('#l-bet-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
    const okT = t >= 101 && t <= CRASH_MAX;
    $('#l-chance', el).textContent = okT ? `Chance ${(reachChance(t) * 100).toFixed(2).replace('.', ',')} %` : '';
    $('#l-win', el).textContent = okT && Number.isFinite(b) ? fmtMoney(Math.floor((b * t) / 100)) : '—';
    $('#l-label', el).textContent = okT ? `Ziel ${fmtX(t)} · Chance ${(reachChance(t) * 100).toFixed(2).replace('.', ',')} %` : 'Ziel wählen';
    $('#l-tline', el).textContent = okT ? `Ziel ${fmtX(t)}` : '';
    $$('[data-t]', el).forEach((x) => x.setAttribute('aria-pressed', String(+x.dataset.t === t)));
    $$('[data-bet], .quick button, #l-bet, #l-target, #l-auto', el).forEach((i) => { i.disabled = !!auto || busy; });
    playBtn.disabled = busy && !auto;
    playBtn.textContent = auto ? 'Autoplay stoppen' : 'Spielen';
    playBtn.classList.toggle('stop', !!auto);
  }
  function history() {
    const list = acc.state.history.filter((r) => r.g === 'limbo').slice(0, 10);
    $('#l-hist', el).innerHTML = list.map((r) => `<span class="c-chip ${r.m ? 'good' : 'bad'}">${fmtX(r.result)}</span>`).join('');
  }
  // count the big number up from 1,00× to the result (logarithmic, so high results go fast)
  function countUp(to, ms) {
    return new Promise((done) => {
      const t0 = performance.now();
      big.className = 'l-big';
      const step = (now) => {
        const p = Math.min(1, (now - t0) / ms);
        const e = 1 - Math.pow(1 - p, 3);
        const v = Math.round(Math.exp(Math.log(100) + (Math.log(to) - Math.log(100)) * e));
        big.textContent = fmtX(p >= 1 ? to : v);
        if (p < 1 && alive) raf = requestAnimationFrame(step); else done();
      };
      raf = requestAnimationFrame(step);
    });
  }

  async function play() {
    const b = bet(), e = error(b);
    if (e) { refresh(); toast(e, 'bad'); return false; }
    const t = target();
    busy = true; refresh();
    let round;
    try { round = await acc.playLimbo(b, t); } catch (err) {
      busy = false; refresh(); toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad'); return false;
    }
    if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
    if (acc.state.settings.limboTarget !== t) acc.setSetting('limboTarget', t);
    sfx.click();
    await countUp(round.result, auto ? 350 : 650);
    if (!alive) return false;
    const win = round.m > 0;
    big.classList.add(win ? 'win' : 'lose');
    acc.reveal(round.id);
    const net = round.pay - round.bet;
    $('#lr-res', el).textContent = fmtX(round.result);
    $('#lr-target', el).textContent = fmtX(round.target);
    $('#lr-bet', el).textContent = fmtMoney(round.bet);
    $('#lr-pay', el).textContent = fmtMoney(round.pay);
    const n = $('#lr-net', el); n.textContent = fmtSigned(net); n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    const bar = $('.result-bar', el); bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    if (win) sfx.land(round.m / 100);
    history();
    busy = false; refresh();
    return true;
  }
  async function runAuto(n) {
    auto = { left: n }; refresh();
    while (auto && auto.left > 0 && alive) {
      if (!(await play())) break;
      if (auto) auto.left--;
      await new Promise((r) => setTimeout(r, 300));
    }
    auto = null; refresh();
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t === playBtn) { if (auto) { auto = null; refresh(); } else if (+autoIn.value) runAuto(+autoIn.value); else play(); }
    else if (t.dataset.t) { tIn.value = (t.dataset.t / 100).toFixed(2).replace('.', ','); refresh(); }
    else if (t.dataset.bet) {
      const b = bet(), base = Number.isFinite(b) ? b : MIN_BET;
      betIn.value = centsToInput(Math.max(MIN_BET, Math.min(MAX_BET, Math.round(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, acc.shownBalance)))))); refresh();
    } else if (t.dataset.q) { betIn.value = centsToInput(t.dataset.q === 'max' ? Math.max(MIN_BET, acc.shownBalance) : +t.dataset.q); refresh(); }
  });
  betIn.addEventListener('input', refresh); tIn.addEventListener('input', refresh);
  const onKey = (e) => { if (e.code === 'Space' && !e.target.closest('input, select, textarea, button') && !document.querySelector('.overlay') && !busy && !auto) { e.preventDefault(); play(); } };
  document.addEventListener('keydown', onKey);
  const off = acc.on((type) => { if (type === 'change' && !busy) refresh(); if (type === 'locked') auto = null; });
  refresh(); history();
  return { el, destroy() { alive = false; auto = null; cancelAnimationFrame(raf); off(); document.removeEventListener('keydown', onKey); acc.revealAll(); } };
}
