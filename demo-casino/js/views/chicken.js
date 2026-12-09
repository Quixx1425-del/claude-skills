// Hühnerlauf: the chicken crosses the road lane by lane. "Los" takes one
// step; every lane crossed raises the multiplier; cash out any time. In the
// auto tab a whole round is played in one request with a fixed number of lanes.
import { CHICKEN_DIFFS, chickenM100, validChickenDiff } from '../chicken-engine.js';
import { fmtMult, payoutFor } from '../plinko-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, fmtMoney, fmtSigned, parseMoney, centsToInput, toast } from '../ui.js';
import { sfx } from '../sound.js';

// the player's own artwork: img/chicken.webp and ten cars side by side in img/cars.webp
const CHICK = '<img src="/img/chicken.webp" alt="" draggable="false">';
const CAR_COUNT = 10;
const car = (i) => `<i style="background-position:${(i * 100) / (CAR_COUNT - 1)}% 0"></i>`;
const AUTO_N = [10, 25, 50, 100];

export function renderChicken(app) {
  const acc = app.account;
  const el = h(`<section class="chicken-view" aria-label="Hühnerlauf">
    <div class="game-layout">
      <aside class="controls ch-controls">
        <div class="seg ch-tabs" role="tablist"><button type="button" data-tab="manual" aria-pressed="true">Manuell</button><button type="button" data-tab="auto" aria-pressed="false">Auto</button></div>
        <div class="field">
          <div class="label-row"><label for="c-bet">Einsatz</label><span class="muted" id="c-bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="c-bet" inputmode="decimal" autocomplete="off" spellcheck="false"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="err-text" id="c-bet-err" aria-live="polite"></div>
        </div>
        <div class="field"><label for="c-diff">Schwierigkeit</label>
          <select class="input" id="c-diff">${Object.entries(CHICKEN_DIFFS).map(([k, d]) => `<option value="${k}">${d.label}</option>`).join('')}</select></div>
        <div class="ch-manual">
          <button type="button" class="btn primary big send" id="c-play">Spielen</button>
          <button type="button" class="btn big ch-go" id="c-go" disabled>Los</button>
          <div class="field"><label>Gesamtgewinn <span id="c-netm">(1,00×)</span></label><div class="input ch-net" id="c-net">0,00 $</div></div>
        </div>
        <div class="ch-auto" hidden>
          <div class="field"><label for="c-steps">Spuren pro Runde</label><input class="input" id="c-steps" type="number" min="1" step="1" inputmode="numeric"></div>
          <div class="field"><label for="c-count">Anzahl Runden</label><select class="input" id="c-count">${AUTO_N.map((n) => `<option value="${n}">${n} Runden</option>`).join('')}</select></div>
          <div class="kv"><span>Auszahlung pro Gewinn</span><b id="c-autom">—</b></div>
          <button type="button" class="btn primary big send" id="c-autobtn">Autoplay starten</button>
        </div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill" id="c-label"></span><div class="d-hist" id="c-hist"></div></div>
        <div class="ch-road" id="c-road"><div class="ch-track" id="c-track"></div></div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Einsatz</div><div class="v" id="cr-bet">—</div></div>
          <div><div class="k">Spuren</div><div class="v" id="cr-lanes">—</div></div>
          <div><div class="k">Multiplikator</div><div class="v" id="cr-m">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="cr-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="cr-net">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln &amp; Multiplikatoren</summary><div class="body" id="c-info"></div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Hühnerlauf</h1><p class="muted" style="margin-top:8px">Hühnerlauf gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }

  const s = acc.state.settings;
  const betIn = $('#c-bet', el), diffIn = $('#c-diff', el), playBtn = $('#c-play', el), goBtn = $('#c-go', el);
  const stepsIn = $('#c-steps', el), countIn = $('#c-count', el), autoBtn = $('#c-autobtn', el);
  const road = $('#c-road', el), track = $('#c-track', el);
  let tab = 'manual', busy = false, alive = true, auto = null, shownEnd = null, view = null;
  betIn.value = centsToInput(Math.max(MIN_BET, s.bet || 100));
  diffIn.value = validChickenDiff(s.chickenDiff) ? s.chickenDiff : 'medium';
  stepsIn.value = '3';

  const game = () => acc.chicken;
  const bet = () => parseMoney(betIn.value);
  const diff = () => (game() ? game().diff : diffIn.value);
  function betError(b) {
    if (!Number.isFinite(b)) return 'Bitte einen gültigen Betrag eingeben.';
    if (b < MIN_BET) return 'Mindesteinsatz: 0,10 $';
    if (b > MAX_BET) return 'Höchsteinsatz: 1.000.000 $';
    if (b > acc.shownBalance) return 'Nicht genug Guthaben.';
    return '';
  }

  // ---------- the road ----------
  const laneW = () => (road.clientWidth < 520 ? 84 : 108);
  const START_W = () => (road.clientWidth < 520 ? 92 : 128);
  const laneX = (i) => (i === 0 ? START_W() / 2 : START_W() + (i - 0.5) * laneW()); // centre of lane i (0 = pavement)
  function buildRoad(dk) {
    const d = CHICKEN_DIFFS[dk];
    view = { diff: dk, lane: 0, cars: new Set() };
    $$('.ch-missed', road).forEach((x) => x.remove());
    track.innerHTML = `<div class="ch-side start"><div class="ch-curb"></div></div>
      ${Array.from({ length: d.lanes }, (_, i) => `<div class="ch-lane" data-lane="${i + 1}"><div class="ch-gate"></div><div class="ch-hole"><span></span></div><div class="ch-mult">${fmtMult(chickenM100(dk, i + 1))}</div></div>`).join('')}
      <div class="ch-side finish"><div class="ch-egg"><svg viewBox="0 0 60 76" aria-hidden="true"><ellipse cx="30" cy="42" rx="24" ry="31" fill="#ffd23f" stroke="#8a4b00" stroke-width="3"/><ellipse cx="21" cy="30" rx="6" ry="10" fill="#fff6c4" opacity=".8"/></svg></div></div>
      <div class="ch-chick" id="c-chick">${CHICK}</div>`;
    track.style.setProperty('--lw', laneW() + 'px'); track.style.setProperty('--sw', START_W() + 'px');
    placeChick(0, false);
  }
  function placeChick(lane, hop) {
    const ch = $('#c-chick', track);
    if (!ch) return;
    ch.style.left = laneX(lane) + 'px';
    if (hop) { ch.classList.remove('hop'); void ch.offsetWidth; ch.classList.add('hop'); }
    // keep the chicken about a quarter into the view
    const max = Math.max(0, START_W() + CHICKEN_DIFFS[view.diff].lanes * laneW() + START_W() - road.clientWidth);
    const x = Math.min(max, Math.max(0, laneX(lane) - road.clientWidth * 0.3));
    track.style.transform = `translateX(${-x}px)`;
    view.offset = x;
  }
  function markLanes(upTo, lostAt) {
    $$('.ch-lane', track).forEach((ln) => {
      const i = +ln.dataset.lane;
      ln.classList.toggle('done', i <= upTo);
      ln.classList.toggle('next', !lostAt && i === upTo + 1 && !!game());
      ln.classList.toggle('lost', i === lostAt);
    });
  }
  // after cashing out: how far the chicken could have gone (the server sends the car lane)
  function showMissed(res) {
    if (!res || res.lost || !res.car || !view) return;
    const dk = res.round.diff, D = CHICKEN_DIFFS[dk], made = res.round.lanes;
    const reach = Math.min(D.lanes, res.car - 1);
    $$('.ch-lane', track).forEach((ln) => {
      const i = +ln.dataset.lane;
      ln.classList.toggle('could', i > made && i <= reach);
      ln.classList.toggle('carlane', i === res.car);
      if (i > made && i <= res.car) view.cars.add(i);
    });
    // pan along the road so the lanes it could have made (and the car) come into view
    const endLane = Math.min(D.lanes, res.car);
    const max = Math.max(0, START_W() + D.lanes * laneW() + START_W() - road.clientWidth);
    const x = Math.min(max, Math.max(view.offset || 0, laneX(endLane) - road.clientWidth * 0.75));
    if (x > (view.offset || 0) + 4) setTimeout(() => { if (view && view.diff === dk && !game()) { track.style.transition = 'transform 1.2s var(--ease)'; track.style.transform = `translateX(${-x}px)`; view.offset = x; setTimeout(() => { track.style.transition = ''; }, 1300); } }, 700);
    if (res.car <= D.lanes) setTimeout(() => { if (view && view.diff === dk && !game()) driveCar(res.car, { hit: true }); }, x > (view.offset || 0) + 4 ? 1700 : 350);
    let text;
    if (res.car > D.lanes) text = `Du hättest alle ${D.lanes} Spuren geschafft (${fmtMult(chickenM100(dk, D.lanes))})!`;
    else if (reach > made) text = `Du hättest bis Spur ${reach} kommen können (${fmtMult(chickenM100(dk, reach))}). In Spur ${res.car} kam das Auto.`;
    else text = `Perfekt ausgestiegen! In Spur ${res.car} wäre das Auto gekommen.`;
    const b = h(`<div class="ch-missed ${reach > made ? '' : 'good'}"></div>`);
    b.textContent = text;
    road.append(b);
  }
  function driveCar(lane, { hit = false } = {}) {
    const ln = $(`.ch-lane[data-lane="${lane}"]`, track);
    if (!ln) return null;
    const c = h(`<div class="ch-car${hit ? ' hit' : ''}">${car(Math.floor(Math.random() * CAR_COUNT))}</div>`);
    c.style.animationDuration = hit ? '0.55s' : `${0.9 + Math.random() * 0.7}s`;
    ln.append(c);
    if (!hit) c.addEventListener('animationend', () => c.remove());
    return c;
  }
  // cars keep passing in the lanes ahead (decoration; the server decides)
  const traffic = setInterval(() => {
    if (!view || document.hidden || !alive) return;
    const d = CHICKEN_DIFFS[view.diff];
    // only lanes in view
    const from = view.lane + 1, lanes = [], x0 = view.offset || 0, x1 = x0 + road.clientWidth;
    for (let i = from; i <= d.lanes; i++) if (!view.cars.has(i) && laneX(i) > x0 && laneX(i) < x1) lanes.push(i);
    if (!lanes.length) return;
    // the lane right in front gets fewer cars so the step does not look like a crash
    let pick = lanes[Math.floor(Math.random() * lanes.length)];
    if (pick === from && Math.random() < 0.7 && lanes.length > 1) pick = lanes[1 + Math.floor(Math.random() * (lanes.length - 1))];
    driveCar(pick);
  }, 420);

  // ---------- panel ----------
  function refresh() {
    const g = game(), b = bet();
    const e = g || auto ? '' : Number.isFinite(b) && b > 0 ? betError(b) : (betIn.value.trim() ? 'Bitte einen gültigen Betrag eingeben.' : '');
    $('#c-bet-err', el).textContent = e;
    $('#c-bet-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
    const dk = diff(), D = CHICKEN_DIFFS[dk];
    $('#c-label', el).textContent = `${D.label} · ${D.lanes} Spuren · ${Math.round((1 - D.p) * 100)} % Unfallrisiko je Spur`;
    const lanes = g ? g.lane : 0;
    const m = g ? g.m : 100, net = g && lanes ? payoutFor(g.bet, m) - g.bet : 0;
    $('#c-netm', el).textContent = `(${fmtMult(m)})`;
    const ne = $('#c-net', el); ne.textContent = fmtSigned(net); ne.className = 'input ch-net ' + (net > 0 ? 'pos' : '');
    $$('[data-bet], #c-bet, #c-diff, [data-tab]', el).forEach((x) => { x.disabled = !!g || busy || !!auto; });
    if (g) {
      playBtn.textContent = lanes ? `Auszahlen ${fmtMoney(payoutFor(g.bet, g.m))}` : 'Auszahlen';
      playBtn.disabled = busy || !lanes;
      playBtn.classList.add('cashout');
    } else { playBtn.textContent = 'Spielen'; playBtn.disabled = busy || !!auto; playBtn.classList.remove('cashout'); }
    goBtn.disabled = !g || busy;
    goBtn.textContent = g && lanes < D.lanes ? `Los · ${fmtMult(chickenM100(dk, lanes + 1))}` : 'Los';
    stepsIn.max = String(D.lanes);
    const st = Math.max(1, Math.min(D.lanes, Math.round(+stepsIn.value || 1)));
    $('#c-autom', el).textContent = fmtMult(chickenM100(dk, st));
    stepsIn.disabled = countIn.disabled = !!auto || busy;
    autoBtn.textContent = auto ? `Autoplay stoppen (${auto.left})` : 'Autoplay starten';
    autoBtn.classList.toggle('stop', !!auto);
    autoBtn.disabled = !!g || (busy && !auto);
  }
  function history() {
    const list = acc.state.history.filter((r) => r.g === 'chicken').slice(0, 8);
    $('#c-hist', el).innerHTML = list.map((r) => `<span class="c-chip ${r.pay > r.bet ? 'good' : r.pay ? '' : 'bad'}">${r.m ? fmtMult(r.m) : '0×'}</span>`).join('');
  }
  function renderInfo() {
    const dk = diff(), D = CHICKEN_DIFFS[dk], ls = Array.from({ length: D.lanes }, (_, i) => i + 1);
    $('#c-info', el).innerHTML = `
      <p>Wähle Einsatz und Schwierigkeit und tippe auf <b>Spielen</b>. Mit <b>Los</b> läuft das Huhn eine Spur weiter. Jede geschaffte Spur erhöht den Multiplikator. Du kannst jederzeit <b>auszahlen</b>: Einsatz × aktueller Multiplikator. Kommt in einer Spur ein Auto, ist der Einsatz verloren. Schafft das Huhn alle Spuren, wird automatisch ausgezahlt.</p>
      <p>Schwierigkeiten: ${Object.values(CHICKEN_DIFFS).map((x) => `<b>${x.label}</b> ${x.lanes} Spuren, ${Math.round((1 - x.p) * 100)} % Risiko je Spur`).join(' · ')}. Im <b>Auto</b>-Modus legst du fest, nach wie vielen Spuren ausgezahlt wird, und spielst mehrere Runden hintereinander. In welcher Spur ein Auto kommt, legt der Server beim Start mit einem kryptografischen Zufallsgenerator fest. Auszahlungsquote 98 %.</p>
      <h3>${D.label}: Multiplikator nach Spuren</h3>
      <div class="ptable"><table><tr><th>Spur</th>${ls.map((k) => `<td>${k}</td>`).join('')}</tr><tr><th>Multiplikator</th>${ls.map((k) => `<td>${fmtMult(chickenM100(dk, k))}</td>`).join('')}</tr></table></div>`;
  }
  function showResult(res) {
    const r = res.round, net = r.pay - r.bet;
    $('#cr-bet', el).textContent = fmtMoney(r.bet);
    $('#cr-lanes', el).textContent = res.lost ? `Unfall in Spur ${r.lanes}` : `${r.lanes} geschafft`;
    $('#cr-m', el).textContent = r.m ? fmtMult(r.m) : '0×';
    $('#cr-pay', el).textContent = fmtMoney(r.pay);
    const n = $('#cr-net', el); n.textContent = fmtSigned(net); n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    const bar = $('.result-bar', el); bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    if (!res.lost && r.m >= 1000) {
      const o = h(`<div class="big-win"><div class="m"></div><div class="p"></div></div>`);
      o.querySelector('.m').textContent = fmtMult(r.m);
      o.querySelector('.p').textContent = `${fmtSigned(net)} gewonnen`;
      road.append(o); setTimeout(() => o.remove(), 2300);
    }
    history();
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  // the chicken steps into `lane`; if `crash`, a car comes and gets it
  async function animateStep(lane, crash, fast) {
    view.lane = lane;
    placeChick(lane, true);
    markLanes(crash ? lane - 1 : lane, 0);
    sfx.click();
    if (crash) {
      await wait(fast ? 90 : 160);
      driveCar(lane, { hit: true });
      await wait(fast ? 260 : 330);
      $('#c-chick', track)?.classList.add('splat');
      markLanes(lane - 1, lane);
      road.classList.remove('shake'); void road.offsetWidth; road.classList.add('shake');
      sfx.land(0);
    } else {
      view.cars.add(lane);
      sfx.pin(0.5 + lane * 0.03);
      await wait(fast ? 110 : 280);
    }
  }
  function celebrate() { const ch = $('#c-chick', track); if (ch) { ch.classList.remove('win'); void ch.offsetWidth; ch.classList.add('win'); } }

  async function call(action, body) {
    if (busy) return null;
    busy = true; refresh();
    try { return await acc.chickenAction(action, body); } catch (err) {
      toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad');
      if (err.code === 'nogame' || err.code === 'active') await acc.refresh().catch(() => {});
      return null;
    } finally { busy = false; refresh(); }
  }
  async function start() {
    const b = bet(), e = betError(b);
    if (e) { refresh(); toast(e, 'bad'); betIn.focus(); return; }
    shownEnd = null; buildRoad(diffIn.value);
    const data = await call('start', { bet: b, diff: diffIn.value });
    if (!data) return;
    sfx.click();
    if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
    if (acc.state.settings.chickenDiff !== diffIn.value) acc.setSetting('chickenDiff', diffIn.value);
    markLanes(0, 0); renderInfo();
  }
  async function step() {
    const g = game();
    if (!g) return;
    const lane = g.lane + 1;
    busy = true; refresh();
    let data;
    try { data = await acc.chickenAction('step', { id: g.id }); } catch (err) {
      busy = false; refresh(); toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad'); return;
    }
    const res = data.result;
    await animateStep(lane, !!(res && res.lost), false);
    if (res) { shownEnd = res; if (!res.lost) { celebrate(); sfx.land(res.round.m / 100); toast(`Alle Spuren geschafft: ${fmtSigned(res.round.pay - res.round.bet)}`, 'gold'); } showResult(res); }
    busy = false; refresh();
  }
  async function cashout() {
    const g = game();
    if (!g) return;
    const data = await call('cashout', { id: g.id });
    if (data && data.result) { shownEnd = data.result; celebrate(); markLanes(data.result.round.lanes, 0); showResult(data.result); showMissed(data.result); sfx.land(data.result.round.m / 100); }
  }

  // ---------- auto ----------
  async function autoRound() {
    const b = bet(), e = betError(b);
    if (e) { toast(e, 'bad'); return false; }
    const dk = diffIn.value, D = CHICKEN_DIFFS[dk];
    const steps = Math.max(1, Math.min(D.lanes, Math.round(+stepsIn.value || 1)));
    stepsIn.value = String(steps);
    let data;
    try { data = await acc.chickenAction('auto', { bet: b, diff: dk, steps }); } catch (err) {
      toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad'); return false;
    }
    if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
    const res = data.result;
    buildRoad(dk); markLanes(0, 0);
    await wait(60);
    for (let i = 1; i <= res.round.lanes && alive; i++) await animateStep(i, res.lost && i === res.round.lanes, true);
    acc.reveal(res.round.id);
    if (!res.lost) { celebrate(); sfx.land(res.round.m / 100); showMissed(res); }
    showResult(res);
    return true;
  }
  async function runAuto(n) {
    auto = { left: n }; refresh();
    while (auto && auto.left > 0 && alive) {
      if (!(await autoRound())) break;
      if (auto) { auto.left--; refresh(); }
      await wait(600);
    }
    auto = null; refresh();
  }

  // ---------- events ----------
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.tab) {
      tab = t.dataset.tab;
      $$('[data-tab]', el).forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.tab === tab)));
      $('.ch-manual', el).hidden = tab !== 'manual'; $('.ch-auto', el).hidden = tab !== 'auto';
      refresh();
    } else if (t === playBtn) (game() ? cashout() : start());
    else if (t === goBtn) step();
    else if (t === autoBtn) { if (auto) { auto = null; refresh(); } else runAuto(+countIn.value); }
    else if (t.dataset.bet) {
      const b = bet(), base = Number.isFinite(b) ? b : MIN_BET;
      betIn.value = centsToInput(Math.max(MIN_BET, Math.min(MAX_BET, Math.round(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, acc.shownBalance)))))); refresh();
    }
  });
  diffIn.addEventListener('change', () => { shownEnd = null; buildRoad(diffIn.value); renderInfo(); refresh(); });
  stepsIn.addEventListener('input', refresh);
  betIn.addEventListener('input', refresh);
  betIn.addEventListener('blur', () => { const b = bet(); if (Number.isFinite(b) && b > 0) betIn.value = centsToInput(b); });
  const onKey = (e) => {
    if (e.target.closest('input, select, textarea, button') || document.querySelector('.overlay') || busy || auto) return;
    if (e.code === 'Space') { e.preventDefault(); if (game()) step(); else if (tab === 'manual') start(); }
  };
  document.addEventListener('keydown', onKey);
  const onResize = () => { if (view) { track.style.setProperty('--lw', laneW() + 'px'); track.style.setProperty('--sw', START_W() + 'px'); placeChick(view.lane, false); } };
  window.addEventListener('resize', onResize);
  const off = acc.on((type) => { if (type === 'change' && !busy) refresh(); if (type === 'locked') auto = null; });

  // a round still running (e.g. after closing the page) continues here
  const g0 = game();
  requestAnimationFrame(() => {
    if (!alive) return;
    if (g0) { betIn.value = centsToInput(g0.bet); diffIn.value = g0.diff; buildRoad(g0.diff); view.lane = g0.lane; for (let i = 1; i <= g0.lane; i++) view.cars.add(i); placeChick(g0.lane, false); markLanes(g0.lane, 0); }
    else buildRoad(diffIn.value);
    refresh(); renderInfo(); history();
  });
  refresh();
  return { el, destroy() { alive = false; auto = null; clearInterval(traffic); off(); document.removeEventListener('keydown', onKey); window.removeEventListener('resize', onResize); acc.revealAll(); } };
}
