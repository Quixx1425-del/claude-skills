// Dice: set a target with the slider, roll over or under it. The server rolls;
// the page slides the result marker to the roll and shows the win.
import { DICE_N, DICE_MIN_WIN, DICE_MAX_WIN, winCount, diceM100, diceWins, validTarget, fmtRoll } from '../dice-engine.js';
import { fmtMult } from '../plinko-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, fmtMoney, fmtSigned, parseMoney, centsToInput, toast } from '../ui.js';
import { sfx } from '../sound.js';

const AUTO = [0, 10, 25, 50, 100];
const pct = (x) => (x / 100).toFixed(2).replace('.', ',');

export function renderDice(app) {
  const acc = app.account;
  const el = h(`<section class="dice-view" aria-label="Dice">
    <div class="game-layout">
      <aside class="controls">
        <div class="field">
          <div class="label-row"><label for="d-bet">Einsatz</label><span class="muted" id="d-bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="d-bet" inputmode="decimal" autocomplete="off" spellcheck="false"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="quick"><button type="button" data-q="100">1 $</button><button type="button" data-q="1000">10 $</button><button type="button" data-q="10000">100 $</button><button type="button" data-q="max">Max</button></div>
          <div class="err-text" id="d-bet-err" aria-live="polite"></div>
        </div>
        <div class="seg" role="group" aria-label="Richtung"><button type="button" data-dir="under">Unter</button><button type="button" data-dir="over">Über</button></div>
        <div class="d-three">
          <div class="field"><label for="d-target">Grenze</label><input class="input" id="d-target" inputmode="decimal"></div>
          <div class="field"><label for="d-chance">Chance %</label><input class="input" id="d-chance" inputmode="decimal"></div>
          <div class="field"><label for="d-mult">Multi. ×</label><input class="input" id="d-mult" inputmode="decimal"></div>
        </div>
        <div class="field"><label for="d-auto">Autoplay</label>
          <select class="input" id="d-auto">${AUTO.map((n) => `<option value="${n}">${n ? `${n} Würfe` : 'aus'}</option>`).join('')}</select></div>
        <button type="button" class="btn primary big send" id="d-roll">Würfeln</button>
        <div class="kv"><span>Gewinn bei Treffer</span><b class="money" id="d-win">—</b></div>
        <div class="kv"><span>Auszahlungsquote</span><b>99 %</b></div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill" id="d-label"></span><div class="d-hist" id="d-hist"></div></div>
        <div class="d-stage">
          <div class="d-result" id="d-result">—</div>
          <div class="d-track">
            <div class="d-ticks"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
            <div class="d-bar"><div class="d-lose"></div><div class="d-winz"></div></div>
            <input type="range" id="d-slider" min="2" max="9800" step="1" aria-label="Grenze">
            <div class="d-marker" id="d-marker" hidden><span></span></div>
          </div>
        </div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Gewürfelt</div><div class="v" id="dr-roll">—</div></div>
          <div><div class="k">Ziel</div><div class="v" id="dr-target">—</div></div>
          <div><div class="k">Multiplikator</div><div class="v" id="dr-m">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="dr-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="dr-net">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln</summary><div class="body">
      <p>Der Server würfelt eine Zahl zwischen <b>0,00 und 99,99</b>. Mit dem Schieberegler legst du die Grenze fest und wählst, ob die Zahl <b>unter</b> oder <b>über</b> der Grenze liegen soll. Liegt sie im grünen Bereich, gewinnst du <b>Einsatz × Multiplikator</b>.</p>
      <p>Der Multiplikator ergibt sich aus der Gewinnchance: 99 % ÷ Chance (bei 50 % Chance: 1,98×, bei 10 %: 9,90×). Möglich sind 0,5 % bis 98 % Chance, also 1,01× bis 198×. Du kannst Grenze, Chance oder Multiplikator direkt eintippen, die anderen Werte passen sich an.</p>
      <p>Jeder Wurf wird vom Server mit einem kryptografischen Zufallsgenerator gezogen und sofort gebucht. Auszahlungsquote 99 % bei jeder Einstellung.</p>
    </div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Dice</h1><p class="muted" style="margin-top:8px">Dice gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }

  const s = acc.state.settings;
  const betIn = $('#d-bet', el), slider = $('#d-slider', el), rollBtn = $('#d-roll', el);
  const tIn = $('#d-target', el), cIn = $('#d-chance', el), mIn = $('#d-mult', el), autoIn = $('#d-auto', el);
  let over = typeof s.diceOver === 'boolean' ? s.diceOver : true;
  let target = validTarget(s.diceTarget, over) ? s.diceTarget : 4999;
  let busy = false, alive = true, auto = null;
  betIn.value = centsToInput(Math.max(MIN_BET, s.bet || 100));

  const bet = () => parseMoney(betIn.value);
  const num = (inp) => parseFloat(inp.value.replace(',', '.'));
  function betError(b) {
    if (!Number.isFinite(b)) return 'Bitte einen gültigen Betrag eingeben.';
    if (b < MIN_BET) return 'Mindesteinsatz: 0,10 $';
    if (b > MAX_BET) return 'Höchsteinsatz: 1.000.000 $';
    if (b > acc.shownBalance) return 'Nicht genug Guthaben.';
    return '';
  }
  // keep the target inside the allowed chance range for the direction
  function clampTarget(t) {
    t = Math.round(t);
    if (over) return Math.min(DICE_N - 1 - DICE_MIN_WIN, Math.max(DICE_N - 1 - DICE_MAX_WIN, t));
    return Math.min(DICE_MAX_WIN, Math.max(DICE_MIN_WIN, t));
  }
  function setTarget(t, from) {
    target = clampTarget(t);
    const wc = winCount(target, over), m = diceM100(target, over);
    if (from !== 'slider' || +slider.value !== target) slider.value = String(target);
    if (from !== 'target') tIn.value = pct(target);
    if (from !== 'chance') cIn.value = pct(wc);
    if (from !== 'mult') mIn.value = (m / 100).toFixed(2).replace('.', ',');
    const tp = (target / DICE_N) * 100;
    $('.d-lose', el).style.cssText = over ? `left:0;width:${tp}%` : `left:${tp}%;width:${100 - tp}%`;
    $('.d-winz', el).style.cssText = over ? `left:${tp}%;width:${100 - tp}%` : `left:0;width:${tp}%`;
    $('#d-label', el).textContent = `${over ? 'Über' : 'Unter'} ${pct(target)} · ${pct(wc)} % Chance · ${fmtMult(m)}`;
    refresh();
  }
  function refresh() {
    const b = bet(), e = Number.isFinite(b) && b > 0 ? betError(b) : (betIn.value.trim() ? 'Bitte einen gültigen Betrag eingeben.' : '');
    $('#d-bet-err', el).textContent = auto ? '' : e;
    $('#d-bet-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
    $('#d-win', el).textContent = Number.isFinite(b) ? fmtMoney(Math.floor((b * diceM100(target, over)) / 100)) : '—';
    $$('[data-dir]', el).forEach((x) => x.setAttribute('aria-pressed', String((x.dataset.dir === 'over') === over)));
    $$('[data-bet], .quick button, #d-bet, [data-dir], #d-target, #d-chance, #d-mult, #d-slider, #d-auto', el).forEach((i) => { i.disabled = !!auto || busy; });
    rollBtn.disabled = busy && !auto;
    rollBtn.textContent = auto ? 'Autoplay stoppen' : 'Würfeln';
    rollBtn.classList.toggle('stop', !!auto);
  }
  function history() {
    const list = acc.state.history.filter((r) => r.g === 'dice').slice(0, 10);
    $('#d-hist', el).innerHTML = list.map((r) => `<span class="c-chip ${r.m ? 'good' : 'bad'}">${fmtRoll(r.roll)}</span>`).join('');
  }

  async function roll() {
    const b = bet(), e = betError(b);
    if (e) { refresh(); toast(e, 'bad'); return false; }
    busy = true; refresh();
    let round;
    try { round = await acc.rollDice(b, target, over); } catch (err) {
      busy = false; refresh(); toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad'); return false;
    }
    if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
    if (acc.state.settings.diceTarget !== target) acc.setSetting('diceTarget', target);
    if (acc.state.settings.diceOver !== over) acc.setSetting('diceOver', over);
    // the marker slides to the roll
    const mk = $('#d-marker', el);
    mk.hidden = false;
    mk.classList.remove('win', 'lose'); void mk.offsetWidth;
    mk.style.left = `${(round.roll / (DICE_N - 1)) * 100}%`;
    $('span', mk).textContent = fmtRoll(round.roll);
    sfx.click();
    await new Promise((r) => setTimeout(r, auto ? 260 : 420));
    if (!alive) return false;
    const win = diceWins(round.roll, round.target, round.over);
    mk.classList.add(win ? 'win' : 'lose');
    const res = $('#d-result', el);
    res.textContent = fmtRoll(round.roll); res.className = 'd-result ' + (win ? 'win' : 'lose');
    acc.reveal(round.id);
    const net = round.pay - round.bet;
    $('#dr-roll', el).textContent = fmtRoll(round.roll);
    $('#dr-target', el).textContent = `${round.over ? 'über' : 'unter'} ${pct(round.target)}`;
    $('#dr-m', el).textContent = win ? fmtMult(round.m) : '0×';
    $('#dr-pay', el).textContent = fmtMoney(round.pay);
    const n = $('#dr-net', el); n.textContent = fmtSigned(net); n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    if (win) sfx.land(round.m / 100);
    history();
    busy = false; refresh();
    return true;
  }
  async function runAuto(n) {
    auto = { left: n }; refresh();
    while (auto && auto.left > 0 && alive) {
      if (!(await roll())) break;
      if (auto) auto.left--;
      await new Promise((r) => setTimeout(r, 250));
    }
    auto = null; refresh();
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t === rollBtn) { if (auto) { auto = null; refresh(); } else if (+autoIn.value) runAuto(+autoIn.value); else roll(); }
    else if (t.dataset.dir) {
      const was = over; over = t.dataset.dir === 'over';
      // keep the same chance when switching sides
      if (was !== over) setTarget(over ? DICE_N - 1 - target : DICE_N - 1 - target); else refresh();
    } else if (t.dataset.bet) {
      const b = bet(), base = Number.isFinite(b) ? b : MIN_BET;
      betIn.value = centsToInput(Math.max(MIN_BET, Math.min(MAX_BET, Math.round(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, acc.shownBalance)))))); refresh();
    } else if (t.dataset.q) { betIn.value = centsToInput(t.dataset.q === 'max' ? Math.max(MIN_BET, acc.shownBalance) : +t.dataset.q); refresh(); }
  });
  slider.addEventListener('input', () => setTarget(+slider.value, 'slider'));
  tIn.addEventListener('change', () => { const v = num(tIn); if (Number.isFinite(v)) setTarget(v * 100, 'target'); setTarget(target); });
  cIn.addEventListener('change', () => { const v = num(cIn); if (Number.isFinite(v)) { const wc = Math.round(v * 100); setTarget(over ? DICE_N - 1 - wc : wc, 'chance'); } setTarget(target); });
  mIn.addEventListener('change', () => { const v = num(mIn); if (Number.isFinite(v) && v > 1) { const wc = Math.round((99 * DICE_N) / (v * 100)); setTarget(over ? DICE_N - 1 - wc : wc, 'mult'); } setTarget(target); });
  betIn.addEventListener('input', refresh);
  const onKey = (e) => { if (e.code === 'Space' && !e.target.closest('input, select, textarea, button') && !document.querySelector('.overlay') && !busy && !auto) { e.preventDefault(); roll(); } };
  document.addEventListener('keydown', onKey);
  const off = acc.on((type) => { if (type === 'change' && !busy) refresh(); if (type === 'locked') auto = null; });
  slider.min = '0'; slider.max = String(DICE_N - 1);
  setTarget(target); history();
  return { el, destroy() { alive = false; auto = null; off(); document.removeEventListener('keydown', onKey); acc.revealAll(); } };
}
