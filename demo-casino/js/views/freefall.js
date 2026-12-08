// Freifall: jump out of the plane, the counter grows while you fall, the
// landing decides the win. The server decides each jump (POST /api/freefall)
// and books it at once; the page replays it and shows the win at landing.
import { FF_MODES, ffEndLabel } from '../freefall-engine.js';
import { createFreefallScene } from '../freefall-scene.js';
import { fmtMult } from '../plinko-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, fmtMoney, fmtSigned, parseMoney, centsToInput, toast, dialog } from '../ui.js';
import { sfx } from '../sound.js';

const AUTO_COUNTS = [0, 10, 25, 50, 100];

export function renderFreefall(app) {
  const acc = app.account;
  const el = h(`<section class="ff-view" aria-label="Freifall">
    <div class="game-layout">
      <aside class="controls">
        <div class="field">
          <div class="label-row"><label for="f-bet">Einsatz</label><span class="muted" id="f-bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="f-bet" inputmode="decimal" autocomplete="off" spellcheck="false"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="quick">
            <button type="button" data-q="100">1 $</button><button type="button" data-q="1000">10 $</button>
            <button type="button" data-q="10000">100 $</button><button type="button" data-q="max">Max</button>
          </div>
          <div class="err-text" id="f-bet-err" aria-live="polite"></div>
        </div>
        <div class="ff-opt">
          <div><b>Ante-Wette</b><small>Kostet 5× Einsatz. Unfall-Chance sinkt auf 0 %.</small></div>
          <label class="switch"><input type="checkbox" id="f-ante" aria-label="Ante-Wette"><span></span></label>
        </div>
        <button type="button" class="btn primary big send" id="f-jump">Springen</button>
        <button type="button" class="btn ff-chaos" id="f-chaos">Chaos-Modus kaufen <b id="f-chaos-cost"></b></button>
        <div class="ff-row">
          <div class="ff-opt slim"><div><b>Turbo</b></div><label class="switch"><input type="checkbox" id="f-turbo" aria-label="Turbo"><span></span></label></div>
          <div class="field"><label for="f-auto" class="sr">Autoplay</label>
            <select class="input" id="f-auto">${AUTO_COUNTS.map((n) => `<option value="${n}">${n ? `Auto: ${n} Sprünge` : 'Autoplay aus'}</option>`).join('')}</select></div>
        </div>
        <div class="auto-status" id="f-status" aria-live="polite"></div>
        <div class="kv"><span>Kosten pro Sprung</span><b class="money" id="f-cost">—</b></div>
        <div class="kv"><span>Unfall-Chance</span><b id="f-risk">—</b></div>
        <div class="kv"><span>Auszahlungsquote</span><b>96 %</b></div>
        <div class="kv"><span>Höchstgewinn</span><b>5.000× Einsatz</b></div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill" id="f-label">Normal</span><span class="pill" style="color:var(--gold)">Demo-Geld</span></div>
        <div class="board-stage ff-stage"><canvas aria-label="Freifall-Spielszene" role="img"></canvas></div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Kosten</div><div class="v" id="fr-cost">—</div></div>
          <div><div class="k">Ende</div><div class="v" id="fr-end">—</div></div>
          <div><div class="k">Gewinn</div><div class="v" id="fr-pay">—</div></div>
          <div><div class="k">Multiplikator</div><div class="v" id="fr-mult">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="fr-net">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln &amp; Auszahlungen</summary><div class="body">
      <p>Wähle deinen Einsatz und drück auf <b>Springen</b>. Der Stuntman steht in der Flugzeugtür. Mit <b>80 % Wahrscheinlichkeit passiert ein Unfall</b> (er wird ins Triebwerk gesaugt oder von einem Vogel geschnappt), dann ist der Einsatz verloren. Sonst springt er, und ein <b>Zähler unter ihm steigt</b>, solange er fällt (+0,03× Einsatz pro 100 m).</p>
      <h3>Im Fall</h3>
      <div class="ptable"><table>
        <tr><th>Goldmünze</th><td>+2× Einsatz</td></tr>
        <tr><th>Ballon</th><td>+0,2× Einsatz</td></tr>
        <tr><th>Salto</th><td>+0,1× Einsatz</td></tr>
        <tr><th>Gewitterwolke</th><td>Zähler wird halbiert</td></tr>
        <tr><th>Schwarzes Loch</th><td>Zähler × 1,00 bis 11,00</td></tr>
        <tr><th>Weiße Wolke</th><td>Er bleibt hängen: der Zähler wird ausgezahlt, die Runde endet</td></tr>
      </table></div>
      <h3>Landung</h3>
      <div class="ptable"><table>
        <tr><th>Wiese</th><td>Zähler × 1</td></tr>
        <tr><th>Lieferwagen (Scheibe kaputt)</th><td>Zähler × 5</td></tr>
        <tr><th>Hochhaus</th><td>Zähler × 50</td></tr>
        <tr><th>Goldenes Trampolin</th><td>Zähler × 100</td></tr>
        <tr><th>Goldene Kuppel</th><td>5.000× Einsatz (Jackpot)</td></tr>
      </table></div>
      <h3>Bonus-Optionen</h3>
      <p><b>Ante-Wette:</b> Jeder Sprung kostet 5× Einsatz, dafür gibt es keinen Unfall mehr. <b>Chaos-Modus:</b> Ein Sprung für 100× Einsatz. Statt Wolken gibt es Satelliten (+0,2×), er landet also immer, und Schwarze Löcher, Münzen und die großen Landezonen kommen viel öfter vor. Der Zähler rechnet immer mit deinem Grundeinsatz.</p>
      <p>Auszahlungsquote in allen Modi 96 %, Höchstgewinn 5.000× Einsatz. Jeder Sprung wird vom Server mit einem kryptografischen Zufallsgenerator entschieden und sofort gebucht. Die Animation zeigt nur das Ergebnis.</p>
    </div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Freifall</h1><p class="muted" style="margin-top:8px">Freifall gibt es in der Online-Version von Lumora, weil der Server jeden Sprung entscheidet und bucht.</p><p style="margin-top:14px"><a class="btn primary" href="#plinko">Plinko spielen</a></p></section>`;
    return { el, destroy() {} };
  }

  const betIn = $('#f-bet', el), anteIn = $('#f-ante', el), turboIn = $('#f-turbo', el), autoIn = $('#f-auto', el);
  const jumpBtn = $('#f-jump', el), chaosBtn = $('#f-chaos', el), status = $('#f-status', el);
  const scene = createFreefallScene($('canvas', el));
  const s = acc.state.settings;
  betIn.value = centsToInput(Math.max(MIN_BET, s.bet || 100));
  anteIn.checked = !!s.ffAnte;
  turboIn.checked = !!s.ffTurbo || !!s.reduceMotion;
  let busy = false;
  let auto = null; // { left, done }
  let alive = true;

  const bet = () => parseMoney(betIn.value);
  const mode = () => (anteIn.checked ? 'ante' : 'base');
  function betError(b, m = mode()) {
    if (!Number.isFinite(b)) return 'Bitte einen gültigen Betrag eingeben.';
    if (b < MIN_BET) return 'Mindesteinsatz: 0,10 $';
    if (b * FF_MODES[m].cost > MAX_BET) return 'Höchsteinsatz: 1.000.000 $ pro Sprung';
    if (b * FF_MODES[m].cost > acc.shownBalance) return 'Nicht genug Guthaben.';
    return '';
  }

  function refresh() {
    const b = bet(), m = mode();
    const ok = Number.isFinite(b) && b > 0;
    const e = busy ? '' : ok ? betError(b) : (betIn.value.trim() ? 'Bitte einen gültigen Betrag eingeben.' : '');
    $('#f-bet-err', el).textContent = e;
    betIn.classList.toggle('err', !!e);
    $('#f-bet-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
    $('#f-cost', el).textContent = ok ? fmtMoney(b * FF_MODES[m].cost) : '—';
    $('#f-risk', el).textContent = m === 'ante' ? '0 %' : '80 %';
    $('#f-chaos-cost', el).textContent = ok ? fmtMoney(b * FF_MODES.chaos.cost) : '100×';
    $('#f-label', el).textContent = m === 'ante' ? 'Ante-Wette aktiv · kein Unfall' : 'Normal · 80 % Unfall-Chance';
    jumpBtn.innerHTML = auto ? 'Autoplay stoppen' : `Springen <small class="ff-cost">${ok ? fmtMoney(b * FF_MODES[m].cost) : ''}</small>`;
    jumpBtn.disabled = busy && !auto;
    jumpBtn.classList.toggle('stop', !!auto);
    chaosBtn.disabled = busy;
    $$('[data-bet], .quick button, #f-bet, #f-ante, #f-auto', el).forEach((i) => { i.disabled = busy; });
  }

  function showResult(round) {
    const net = round.pay - round.bet;
    $('#fr-cost', el).textContent = fmtMoney(round.bet);
    $('#fr-end', el).textContent = ffEndLabel(round) || '—';
    $('#fr-pay', el).textContent = fmtMoney(round.pay);
    $('#fr-mult', el).textContent = fmtMult(round.m);
    const n = $('#fr-net', el);
    n.textContent = fmtSigned(net);
    n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    const bar = $('.result-bar', el);
    bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    if (round.m >= 1000) {
      const o = h(`<div class="big-win"><div class="m"></div><div class="p"></div></div>`);
      o.querySelector('.m').textContent = fmtMult(round.m);
      o.querySelector('.p').textContent = `${fmtSigned(net)} gewonnen`;
      $('.ff-stage', el).append(o);
      setTimeout(() => o.remove(), 2300);
    }
  }

  async function jump(m) {
    const b = bet();
    const e = betError(b, m);
    if (e) { refresh(); toast(e, 'bad'); return false; }
    busy = true;
    refresh();
    let res;
    try {
      res = await acc.playFreefall(b, m, b * FF_MODES[m].cost);
    } catch (err) {
      busy = false; refresh();
      toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad');
      return false;
    }
    if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
    const { round, fall } = res;
    await scene.play(fall, b, { turbo: turboIn.checked });
    acc.reveal(round.id);
    if (!alive) return false;
    showResult(round);
    if (round.pay > round.bet) sfx.land(round.m / 100);
    busy = false;
    refresh();
    return true;
  }

  async function runAuto(n) {
    auto = { left: n };
    refresh();
    while (auto && auto.left > 0 && alive) {
      status.textContent = `Autoplay: noch ${auto.left} ${auto.left === 1 ? 'Sprung' : 'Sprünge'}`;
      const ok = await jump(mode());
      if (!ok) break;
      if (auto) auto.left--;
      if (auto && auto.left > 0) await new Promise((r) => setTimeout(r, 500));
    }
    status.textContent = auto && auto.left === 0 ? 'Autoplay beendet.' : 'Autoplay gestoppt.';
    auto = null;
    refresh();
  }

  async function buyChaos() {
    const b = bet();
    const e = betError(b, 'chaos');
    if (e) { toast(e, 'bad'); return; }
    const ok = await dialog({
      title: 'Chaos-Modus kaufen?',
      body: `Ein Sprung für ${fmtMoney(b * FF_MODES.chaos.cost)} (100× Einsatz). Statt Wolken gibt es Satelliten, er landet also immer. Schwarze Löcher, Münzen und die großen Landezonen kommen viel öfter vor.`,
      ok: 'Ja, kaufen', cancel: 'Nein',
    });
    if (ok && !busy) jump('chaos');
  }

  function setBet(c) {
    c = Math.max(MIN_BET, Math.min(MAX_BET, Math.round(c)));
    betIn.value = centsToInput(c);
    refresh();
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t === jumpBtn) {
      if (auto) { auto = null; status.textContent = 'Autoplay wird nach diesem Sprung gestoppt …'; refresh(); return; }
      const n = +autoIn.value;
      if (n > 0) runAuto(n); else jump(mode());
    } else if (t === chaosBtn) buyChaos();
    else if (t.dataset.bet) {
      const b = bet();
      const base = Number.isFinite(b) ? b : MIN_BET;
      const cost = FF_MODES[mode()].cost;
      setBet(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, Math.floor(acc.shownBalance / cost))));
    } else if (t.dataset.q) setBet(t.dataset.q === 'max' ? Math.max(MIN_BET, Math.floor(acc.shownBalance / FF_MODES[mode()].cost)) : +t.dataset.q);
  });
  anteIn.addEventListener('change', () => { acc.setSetting('ffAnte', anteIn.checked); refresh(); });
  turboIn.addEventListener('change', () => { acc.setSetting('ffTurbo', turboIn.checked); scene.setTurbo(turboIn.checked); });
  betIn.addEventListener('input', refresh);
  betIn.addEventListener('blur', () => { const b = bet(); if (Number.isFinite(b) && b > 0) betIn.value = centsToInput(b); });
  betIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!busy) jump(mode()); } });
  const onKey = (e) => {
    if (e.code !== 'Space' || e.target.closest('input, select, textarea, button') || busy || document.querySelector('.overlay')) return;
    e.preventDefault();
    jump(mode());
  };
  document.addEventListener('keydown', onKey);
  const off = acc.on((type) => { if (type === 'change' && !busy) refresh(); if (type === 'locked') auto = null; });
  refresh();

  return {
    el,
    destroy() {
      alive = false; auto = null;
      off();
      document.removeEventListener('keydown', onKey);
      scene.destroy();
      acc.revealAll();
    },
  };
}
