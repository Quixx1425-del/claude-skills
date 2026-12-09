// Freifall: jump out of the plane, the counter grows while you fall, the
// landing decides the win. The server decides each jump (POST /api/freefall)
// and books it at once; the page replays it and shows the win at landing.
import { FF_MODES, ffEndLabel, ffCost } from '../freefall-engine.js';
import { createFreefallScene } from '../freefall-scene.js';
import { fmtMult } from '../plinko-engine.js';
import { MAX_BET, GameError } from '../account.js';
import { h, $, fmtMoney, fmtSigned, toast, dialog } from '../ui.js';
import { sfx } from '../sound.js';

const AUTO_COUNTS = [10, 25, 50, 100];
// Bet steps for the − / + buttons (cents).
const BETS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];
const clampIdx = (i) => Math.max(0, Math.min(BETS.length - 1, i));
const nearestBet = (c) => BETS.reduce((best, b, i) => (Math.abs(b - c) < Math.abs(BETS[best] - c) ? i : best), 0);

export function renderFreefall(app) {
  const acc = app.account;
  const el = h(`<section class="ff-view" aria-label="Drop the Rich">
    <div class="ff-game">
      <div class="ff-stage">
        <canvas aria-label="Drop the Rich – Spielszene" role="img"></canvas>
        <span class="ff-mode" id="f-label"></span>
        <div class="ff-menu" id="f-bonus-menu" hidden>
          <div class="ff-menu-head"><b>Bonus</b><button type="button" class="ff-x" data-close aria-label="Schließen">×</button></div>
          <div class="ff-card">
            <div><b>Ante-Wette</b><p>Unfall-Chance sinkt auf <b>0 %</b>. Jeder Sprung kostet 1,5× Einsatz (<span id="f-ante-cost"></span>).</p></div>
            <button type="button" class="ff-pill" id="f-ante" aria-pressed="false">Aktivieren</button>
          </div>
          <div class="ff-card chaos">
            <div><b>Chaos-Modus</b><p>Satelliten statt Wolken: Er landet immer. Mehr Schwarze Löcher, Bitcoins und große Landezonen. Ein Sprung für 100× Einsatz.</p></div>
            <button type="button" class="ff-pill buy" id="f-chaos">Kaufen <span id="f-chaos-cost"></span></button>
          </div>
        </div>
        <div class="ff-menu" id="f-auto-menu" hidden>
          <div class="ff-menu-head"><b>Autoplay</b><button type="button" class="ff-x" data-close aria-label="Schließen">×</button></div>
          <p class="muted">So oft springt er automatisch hintereinander. Du kannst jederzeit stoppen.</p>
          <div class="ff-autos">${AUTO_COUNTS.filter(Boolean).map((n) => `<button type="button" class="ff-pill" data-auto="${n}">${n}</button>`).join('')}</div>
        </div>
      </div>
      <div class="ff-bar">
        <div class="ff-bal"><span>Guthaben</span><b class="money" id="f-bal"></b></div>
        <div class="ff-betbox">
          <button type="button" class="ff-round" id="f-minus" aria-label="Einsatz verringern">−</button>
          <div class="ff-betv"><span>Einsatz</span><b class="money" id="f-betv"></b></div>
          <button type="button" class="ff-round" id="f-plus" aria-label="Einsatz erhöhen">+</button>
        </div>
        <button type="button" class="ff-bonus" id="f-bonus">Bonus</button>
        <button type="button" class="ff-ico" id="f-autob" aria-label="Autoplay" aria-pressed="false"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8.5 16.5 12 7l3.5 9.5M9.8 13.2h4.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button type="button" class="ff-ico" id="f-turbo" aria-label="Turbo" aria-pressed="false"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8 8l4 4-4 4M12.5 8l4 4-4 4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button type="button" class="ff-go" id="f-jump">Springen</button>
      </div>
    </div>
    <div class="ff-status" id="f-status" aria-live="polite"></div>
    <div class="result-bar ff-results" aria-live="polite">
      <div><div class="k">Kosten</div><div class="v" id="fr-cost">—</div></div>
      <div><div class="k">Ende</div><div class="v" id="fr-end">—</div></div>
      <div><div class="k">Gewinn</div><div class="v" id="fr-pay">—</div></div>
      <div><div class="k">Multiplikator</div><div class="v" id="fr-mult">—</div></div>
      <div><div class="k">Gewinn / Verlust</div><div class="v" id="fr-net">—</div></div>
    </div>
    <div class="ff-kv">
      <div class="kv"><span>Kosten pro Sprung</span><b class="money" id="f-cost">—</b></div>
      <div class="kv"><span>Unfall-Chance</span><b id="f-risk">—</b></div>
      <div class="kv"><span>Auszahlungsquote</span><b>96 %</b></div>
      <div class="kv"><span>Höchstgewinn</span><b>5.000× Einsatz</b></div>
    </div>
    <div class="info"><details><summary>Spielregeln &amp; Auszahlungen</summary><div class="body">
      <p>Wähle deinen Einsatz und drück auf <b>Springen</b>. Der Stuntman steht in der Flugzeugtür. Mit <b>33 % Wahrscheinlichkeit passiert ein Unfall</b> (er wird ins Triebwerk gesaugt oder von einem Vogel geschnappt), dann ist der Einsatz verloren. Sonst springt er, und ein <b>Zähler unter ihm steigt</b>, solange er fällt (+0,008× Einsatz pro 100 m).</p>
      <h3>Im Fall</h3>
      <div class="ptable"><table>
        <tr><th>Bitcoin</th><td>+0,10× Einsatz (wird eingesammelt)</td></tr>
        <tr><th>Cap / Satellit</th><td>+0,05× Einsatz (er prallt ab)</td></tr>
        <tr><th>Salto</th><td>+0,05× Einsatz</td></tr>
        <tr><th>Gewitterwolke</th><td>Zähler wird halbiert</td></tr>
        <tr><th>Schwarzes Loch</th><td>Zähler × 1,00 bis 11,00</td></tr>
        <tr><th>Weiße Wolke</th><td>Er bleibt hängen: der Zähler wird ausgezahlt, die Runde endet</td></tr>
      </table></div>
      <h3>Landung</h3>
      <div class="ptable"><table>
        <tr><th>Wiese</th><td>Zähler × 1</td></tr>
        <tr><th>Best Friend Award (auf der Wiese)</th><td>Zähler × 7,29</td></tr>
        <tr><th>Pickup (Scheibe kaputt)</th><td>Zähler × 5</td></tr>
        <tr><th>Billionaire Tower</th><td>Zähler × 50</td></tr>
        <tr><th>Geldberg</th><td>Zähler × 100</td></tr>
        <tr><th>Luxus-Villa</th><td>5.000× Einsatz (Jackpot)</td></tr>
      </table></div>
      <h3>Bonus-Optionen</h3>
      <p><b>Ante-Wette:</b> Jeder Sprung kostet 1,5× Einsatz, dafür gibt es keinen Unfall mehr. <b>Chaos-Modus:</b> Ein Sprung für 100× Einsatz. Statt Wolken gibt es Satelliten, er landet also immer, und Schwarze Löcher, Bitcoins und die großen Landezonen kommen viel öfter vor. Der Zähler rechnet immer mit deinem Grundeinsatz.</p>
      <p>Auszahlungsquote in allen Modi 96 %, Höchstgewinn 5.000× Einsatz. Jeder Sprung wird vom Server mit einem kryptografischen Zufallsgenerator entschieden und sofort gebucht. Die Animation zeigt nur das Ergebnis.</p>
    </div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Drop the Rich</h1><p class="muted" style="margin-top:8px">Drop the Rich gibt es in der Online-Version von Lumora, weil der Server jeden Sprung entscheidet und bucht.</p><p style="margin-top:14px"><a class="btn primary" href="#plinko">Plinko spielen</a></p></section>`;
    return { el, destroy() {} };
  }

  const jumpBtn = $('#f-jump', el), status = $('#f-status', el);
  const anteBtn = $('#f-ante', el), turboBtn = $('#f-turbo', el), autoBtn = $('#f-autob', el);
  const bonusMenu = $('#f-bonus-menu', el), autoMenu = $('#f-auto-menu', el);
  const scene = createFreefallScene($('canvas', el));
  const s = acc.state.settings;
  let betIdx = nearestBet(s.bet || 100);
  let ante = !!s.ffAnte;
  let turbo = !!s.ffTurbo || !!s.reduceMotion;
  let busy = false;
  let auto = null; // { left }
  let alive = true;

  const bet = () => BETS[betIdx];
  const mode = () => (ante ? 'ante' : 'base');
  function betError(b, m = mode()) {
    if (ffCost(b, m) > MAX_BET) return 'Höchsteinsatz: 1.000.000 $ pro Sprung';
    if (ffCost(b, m) > acc.shownBalance) return 'Nicht genug Guthaben.';
    return '';
  }
  function menu(which) {
    bonusMenu.hidden = which !== 'bonus';
    autoMenu.hidden = which !== 'auto';
  }

  function refresh() {
    const b = bet(), m = mode();
    $('#f-bal', el).textContent = fmtMoney(acc.shownBalance);
    $('#f-betv', el).textContent = fmtMoney(ffCost(b, m));
    $('#f-cost', el).textContent = fmtMoney(ffCost(b, m));
    $('#f-risk', el).textContent = m === 'ante' ? '0 %' : '33 %';
    $('#f-ante-cost', el).textContent = fmtMoney(ffCost(b, 'ante'));
    $('#f-chaos-cost', el).textContent = fmtMoney(ffCost(b, 'chaos'));
    $('#f-label', el).textContent = m === 'ante' ? 'Ante-Wette aktiv · 0 % Unfall' : '33 % Unfall-Chance';
    anteBtn.textContent = ante ? 'Deaktivieren' : 'Aktivieren';
    anteBtn.setAttribute('aria-pressed', String(ante));
    $('.ff-card', el).classList.toggle('on', ante);
    turboBtn.setAttribute('aria-pressed', String(turbo));
    autoBtn.setAttribute('aria-pressed', String(!!auto));
    jumpBtn.textContent = auto ? 'Stopp' : 'Springen';
    jumpBtn.classList.toggle('stop', !!auto);
    jumpBtn.disabled = busy && !auto;
    for (const id of ['#f-minus', '#f-plus', '#f-bonus', '#f-autob', '#f-ante', '#f-chaos']) $(id, el).disabled = busy || !!auto;
    $('#f-minus', el).disabled ||= betIdx === 0;
    $('#f-plus', el).disabled ||= betIdx === BETS.length - 1;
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
  }

  async function jump(m) {
    const b = bet();
    const e = betError(b, m);
    if (e) { refresh(); toast(e, 'bad'); return false; }
    menu(null);
    busy = true;
    refresh();
    let res;
    try {
      res = await acc.playFreefall(b, m, ffCost(b, m));
    } catch (err) {
      busy = false; refresh();
      toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad');
      return false;
    }
    if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
    const { round, fall } = res;
    await scene.play(fall, b, { turbo });
    acc.reveal(round.id);
    if (!alive) return false;
    showResult(round);
    if (round.pay > round.bet) sfx.land(round.m / 100);
    busy = false;
    refresh();
    return true;
  }

  async function runAuto(n) {
    menu(null);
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
      body: `Ein Sprung für ${fmtMoney(ffCost(b, 'chaos'))} (100× Einsatz). Statt Wolken gibt es Satelliten, er landet also immer.`,
      ok: 'Ja, kaufen', cancel: 'Nein',
    });
    if (ok && !busy) jump('chaos');
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t === jumpBtn) {
      if (auto) { auto = null; status.textContent = 'Autoplay wird nach diesem Sprung gestoppt …'; refresh(); return; }
      jump(mode());
    } else if (t.id === 'f-minus' || t.id === 'f-plus') {
      betIdx = clampIdx(betIdx + (t.id === 'f-plus' ? 1 : -1));
      sfx.click(); refresh();
    } else if (t.id === 'f-bonus') menu(bonusMenu.hidden ? 'bonus' : null);
    else if (t === autoBtn) menu(autoMenu.hidden ? 'auto' : null);
    else if (t === turboBtn) { turbo = !turbo; acc.setSetting('ffTurbo', turbo); scene.setTurbo(turbo); refresh(); }
    else if (t === anteBtn) { ante = !ante; acc.setSetting('ffAnte', ante); refresh(); }
    else if (t.id === 'f-chaos') { menu(null); buyChaos(); }
    else if (t.dataset.auto) runAuto(+t.dataset.auto);
    else if (t.dataset.close !== undefined) menu(null);
  });
  const onKey = (e) => {
    if (e.code !== 'Space' || e.target.closest('input, select, textarea, button') || busy || document.querySelector('.overlay')) return;
    e.preventDefault();
    jump(mode());
  };
  document.addEventListener('keydown', onKey);
  const off = acc.on((type) => {
    if (type === 'change') { if (busy) $('#f-bal', el).textContent = fmtMoney(acc.shownBalance); else refresh(); }
    if (type === 'locked') auto = null;
  });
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
