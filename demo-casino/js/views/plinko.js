import { RISKS, PHYS, fmtMult, payoutFor } from '../plinko-engine.js';
import { STATS } from '../plinko-stats.js';
import { BoardRenderer } from '../board.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, esc, fmtMoney, fmtSigned, parseMoney, centsToInput, heat, toast } from '../ui.js';
import { sfx } from '../sound.js';

const MAX_IN_FLIGHT = 40;
const AUTO_GAP = 320;

export function createPlinkoView(app) {
  const acc = () => app.account;
  const st = acc().state.settings;
  let risk = RISKS[st.risk] ? st.risk : 'medium';
  let mode = 'manual';
  let inFlight = 0;
  let auto = null; // { left, net, stopWin, stopLoss, timer }

  const el = h(`<section class="plinko-view" aria-label="Plinko">
    <div class="game-layout">
      <aside class="controls">
        <div class="mode-tabs" role="group" aria-label="Spielmodus">
          <button type="button" data-mode="manual" aria-pressed="true">Manuell</button>
          <button type="button" data-mode="auto" aria-pressed="false">Auto</button>
        </div>
        <div class="field">
          <div class="label-row"><label for="bet">Einsatz</label><span class="muted" id="bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="bet" inputmode="decimal" autocomplete="off" spellcheck="false" aria-describedby="bet-err"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="quick">
            <button type="button" data-q="100">1 $</button><button type="button" data-q="1000">10 $</button>
            <button type="button" data-q="10000">100 $</button><button type="button" data-q="max">Max</button>
          </div>
          <div class="err-text" id="bet-err" aria-live="polite"></div>
        </div>
        <div class="field">
          <div class="label-row"><span class="label" id="risk-l">Risiko</span><span class="muted" id="risk-hint"></span></div>
          <div class="seg" role="group" aria-labelledby="risk-l">
            ${Object.values(RISKS).map((r) => `<button type="button" class="${r.id}" data-risk="${r.id}">${r.label}<small>${r.rows} Reihen</small></button>`).join('')}
          </div>
        </div>
        <div class="auto-only" hidden>
          <div class="auto-grid">
            <div class="field"><label for="a-count">Anzahl Würfe</label><input class="input" id="a-count" inputmode="numeric" value="25" placeholder="0 = unbegrenzt"></div>
            <div class="field"><label for="a-speed">Tempo</label>
              <select class="input" id="a-speed"><option value="520">Ruhig</option><option value="320" selected>Normal</option><option value="180">Schnell</option></select></div>
            <div class="field"><label for="a-win">Stopp bei Gewinn ($)</label><input class="input" id="a-win" inputmode="decimal" placeholder="—"></div>
            <div class="field"><label for="a-loss">Stopp bei Verlust ($)</label><input class="input" id="a-loss" inputmode="decimal" placeholder="—"></div>
          </div>
        </div>
        <button type="button" class="btn primary big send" id="send">Kugel fallen lassen <kbd>Leertaste</kbd></button>
        <div class="auto-status" id="auto-status" aria-live="polite"></div>
        <div class="kv"><span>Möglicher Höchstgewinn</span><b class="money" id="maxwin"></b></div>
        <div class="kv"><span>Kugeln im Spiel</span><b id="inflight">0</b></div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill" id="board-label"></span><span class="pill" style="color:var(--gold)">Demo-Geld</span></div>
        <div class="board-stage"><canvas aria-label="Plinko-Spielfeld" role="img"></canvas><div class="recent" aria-label="Letzte Ergebnisse"></div></div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Einsatz</div><div class="v" id="r-bet">—</div></div>
          <div><div class="k">Multiplikator</div><div class="v" id="r-mult">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="r-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="r-net">—</div></div>
          <div><div class="k">Feld</div><div class="v" id="r-slot">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln, Multiplikatoren &amp; Wahrscheinlichkeiten</summary><div class="body" id="info-body"></div></details></div>
  </section>`);

  const canvas = $('canvas', el);
  const renderer = new BoardRenderer(canvas);
  const betIn = $('#bet', el);
  const sendBtn = $('#send', el);
  const recent = $('.recent', el);
  betIn.value = centsToInput(Math.max(MIN_BET, st.bet || 100));

  // ---------- helpers ----------
  const bet = () => parseMoney(betIn.value);
  function betError(b) {
    if (!Number.isFinite(b)) return 'Bitte einen gültigen Betrag eingeben.';
    if (b < MIN_BET) return 'Mindesteinsatz: 0,10 $';
    if (b > MAX_BET) return 'Höchsteinsatz: 1.000.000 $';
    if (b > acc().shownBalance) return 'Nicht genug Guthaben.';
    return '';
  }
  function refreshBet() {
    const b = bet();
    const e = Number.isFinite(b) && b > 0 ? betError(b) : (betIn.value.trim() ? 'Bitte einen gültigen Betrag eingeben.' : '');
    $('#bet-err', el).textContent = e;
    betIn.classList.toggle('err', !!e);
    const r = RISKS[risk];
    $('#maxwin', el).textContent = Number.isFinite(b) && b > 0 ? fmtMoney(payoutFor(b, Math.max(...r.m100))) : '—';
    $('#bet-hint', el).textContent = `Guthaben ${fmtMoney(acc().shownBalance)}`;
  }
  let saveBetT;
  function setBet(c) {
    c = Math.max(MIN_BET, Math.min(MAX_BET, Math.round(c)));
    betIn.value = centsToInput(c);
    refreshBet();
    saveBet();
  }
  function saveBet() {
    clearTimeout(saveBetT);
    saveBetT = setTimeout(() => { const b = bet(); if (Number.isFinite(b) && b >= MIN_BET && b !== acc().state.settings.bet) acc().setSetting('bet', b); }, 800);
  }

  function setRisk(id) {
    if ((inFlight > 0 || (auto && (auto.fetching || auto.queue.length))) && id !== risk) { toast('Warte, bis alle Kugeln gelandet sind.', 'bad'); return; }
    risk = id;
    renderer.setRisk(RISKS[id]);
    $$('[data-risk]', el).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.risk === id)));
    const r = RISKS[id];
    $('#board-label', el).textContent = `${r.label} · ${r.rows} Reihen · ${r.m100.length} Felder`;
    $('#risk-hint', el).textContent = `${fmtMult(Math.min(...r.m100))} bis ${fmtMult(Math.max(...r.m100))}`;
    if (acc().state.settings.risk !== id) acc().setSetting('risk', id);
    refreshBet();
    renderInfo();
  }

  function setFlight(n) {
    inFlight = n;
    $('#inflight', el).textContent = String(n);
    $$('[data-risk]', el).forEach((b) => { b.disabled = n > 0 && b.dataset.risk !== risk; });
  }

  // ---------- play ----------
  // Server mode: rounds are played on the server, the reply carries the
  // exact trajectory to animate. Local mode: played in this browser.
  const remote = () => app.store.mode === 'server';

  function launchBall({ round, sim }) {
    setFlight(inFlight + 1);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      setFlight(inFlight - 1);
      acc().reveal(round.id);
      showResult(round);
    };
    renderer.addBall(sim, { onLand: finish, onHit: (s) => sfx.pin(s) });
    // If frames aren't being drawn (hidden tab/view), still settle on time.
    setTimeout(() => { renderer.catchUp(); finish(); }, sim.duration * 1000 + 400);
  }

  function drop() {
    const b = bet();
    const e = betError(b);
    if (e) { refreshBet(); toast(e, 'bad'); betIn.focus(); return false; }
    if (inFlight >= MAX_IN_FLIGHT) { toast('Zu viele Kugeln gleichzeitig – kurz warten.', 'bad'); return false; }
    if (remote()) {
      setFlight(inFlight + 1);
      sfx.click();
      acc().playPlinko(b, risk, 1)
        .then(([res]) => { setFlight(inFlight - 1); launchBall(res); })
        .catch((err) => {
          setFlight(inFlight - 1);
          toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad');
          if (auto) stopAuto('Autoplay gestoppt.');
        })
        .finally(refreshBet);
      refreshBet();
      return true;
    }
    let res;
    try {
      res = acc().playPlinko(b, risk);
    } catch (err) {
      toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad');
      return false;
    }
    sfx.click();
    launchBall(res);
    refreshBet();
    return true;
  }

  function showResult(r) {
    const net = r.pay - r.bet;
    $('#r-bet', el).textContent = fmtMoney(r.bet);
    $('#r-mult', el).textContent = fmtMult(r.m);
    $('#r-pay', el).textContent = fmtMoney(r.pay);
    const n = $('#r-net', el);
    n.textContent = fmtSigned(net);
    n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    $('#r-slot', el).textContent = `${r.slot + 1} von ${RISKS[r.risk].m100.length}`;
    const bar = $('.result-bar', el);
    bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    const chip = h(`<span class="chip-m" title="${esc(fmtMoney(r.bet))} → ${esc(fmtMoney(r.pay))}"></span>`);
    chip.textContent = fmtMult(r.m);
    chip.style.background = heat(r.slot, RISKS[r.risk].m100.length);
    recent.prepend(chip);
    while (recent.children.length > 6) recent.lastChild.remove();
    sfx.land(r.m / 100);
    if (r.m >= 1000 && !el.hidden) {
      const o = h(`<div class="big-win"><div class="m"></div><div class="p"></div></div>`);
      o.querySelector('.m').textContent = fmtMult(r.m);
      o.querySelector('.p').textContent = `${fmtSigned(net)} gewonnen`;
      $('.board-stage', el).append(o);
      setTimeout(() => o.remove(), 2300);
    }
    if (auto) {
      auto.net += net;
      autoCheck();
    }
    refreshBet();
  }

  // ---------- autoplay ----------
  function startAuto() {
    const count = parseInt($('#a-count', el).value || '0', 10);
    const win = parseMoney($('#a-win', el).value), loss = parseMoney($('#a-loss', el).value);
    auto = {
      left: Number.isFinite(count) && count > 0 ? count : Infinity,
      net: 0,
      stopWin: Number.isFinite(win) && win > 0 ? win : null,
      stopLoss: Number.isFinite(loss) && loss > 0 ? loss : null,
      gap: +$('#a-speed', el).value || AUTO_GAP,
      timer: null,
      queue: [],
      fetching: false,
    };
    lockAutoInputs(true);
    autoStep();
    renderSend();
  }
  function autoStep() {
    if (!auto) return;
    if (remote()) return autoStepRemote();
    if (auto.left <= 0) return stopAuto('Alle Würfe gespielt.');
    if (!drop()) return stopAuto('Autoplay gestoppt.');
    auto.left -= 1;
    renderAutoStatus();
    auto.timer = setTimeout(autoStep, auto.gap);
  }
  // Server autoplay: rounds are fetched in small batches (fewer requests),
  // then launched one by one at the chosen pace.
  function autoStepRemote() {
    if (auto.queue.length) {
      const r = auto.queue.shift();
      acc().launch(r.round.id);
      launchBall(r);
    } else if (auto.left <= 0 && !auto.fetching) {
      return stopAuto('Alle Würfe gespielt.');
    }
    autoFetch();
    renderAutoStatus();
    if (auto) auto.timer = setTimeout(autoStep, auto.gap);
  }
  function autoFetch() {
    const a = auto;
    if (!a || a.fetching || a.queue.length > 1 || a.left <= 0) return;
    const b = bet();
    const e = betError(b);
    if (e) { if (!a.queue.length) stopAuto(e); return; }
    const n = Math.max(1, Math.min(a.left, 10, Math.ceil(1500 / a.gap)));
    a.fetching = true;
    acc().playPlinko(b, risk, n, { queued: true })
      .then((list) => {
        a.left -= list.length;
        if (auto === a) a.queue.push(...list);
        else for (const r of list) { acc().launch(r.round.id); launchBall(r); }
      })
      .catch((err) => { if (auto === a) stopAuto(err instanceof GameError ? err.message : 'Autoplay gestoppt.'); })
      .finally(() => { a.fetching = false; refreshBet(); });
  }
  function autoCheck() {
    if (!auto) return;
    if (auto.stopWin !== null && auto.net >= auto.stopWin) stopAuto(`Gewinnziel erreicht (${fmtSigned(auto.net)}).`);
    else if (auto.stopLoss !== null && -auto.net >= auto.stopLoss) stopAuto(`Verlustgrenze erreicht (${fmtSigned(auto.net)}).`);
    else renderAutoStatus();
  }
  function renderAutoStatus() {
    if (!auto) return;
    const left = auto.left + (auto.queue ? auto.queue.length : 0);
    $('#auto-status', el).textContent = `${left === Infinity ? '∞' : left} übrig · Netto ${fmtSigned(auto.net)}`;
  }
  function stopAuto(msg) {
    if (!auto) return;
    clearTimeout(auto.timer);
    const queued = auto.queue || [];
    auto = null;
    // Rounds already played on the server still drop, all at once.
    for (const r of queued) { acc().launch(r.round.id); launchBall(r); }
    lockAutoInputs(false);
    $('#auto-status', el).textContent = msg || '';
    renderSend();
  }
  function lockAutoInputs(on) {
    $$('.auto-only input, .auto-only select, [data-bet], .quick button, #bet, .mode-tabs button', el).forEach((i) => { i.disabled = on; });
  }
  function renderSend() {
    if (mode === 'manual') sendBtn.innerHTML = 'Kugel fallen lassen <kbd>Leertaste</kbd>';
    else sendBtn.textContent = auto ? 'Autoplay stoppen' : 'Autoplay starten';
    sendBtn.classList.toggle('danger', !!auto);
    sendBtn.classList.toggle('primary', !auto);
  }

  // ---------- info ----------
  function renderInfo() {
    const rows = Object.values(RISKS).map((r) => {
      const p = STATS[r.id].p;
      const rtp = r.m100.reduce((s, m, i) => s + (m / 100) * p[i], 0);
      return `<h3>${r.label} · ${r.rows} Reihen · Auszahlungsquote ${(rtp * 100).toFixed(1).replace('.', ',')} %</h3>
        <div class="ptable"><table><tr><th>Feld</th>${r.m100.map((_, i) => `<td>${i + 1}</td>`).join('')}</tr>
        <tr><th>Multiplikator</th>${r.m100.map((m, i) => `<td><span class="chip-m" style="background:${heat(i, r.m100.length)}">${fmtMult(m)}</span></td>`).join('')}</tr>
        <tr><th>Häufigkeit</th>${p.map((q) => `<td>${q < 0.001 ? (q * 100).toFixed(3) : (q * 100).toFixed(1)} %</td>`).join('')}</tr></table></div>`;
    }).join('');
    $('#info-body', el).innerHTML = `
      <p>Wähle deinen Einsatz und eine Risikostufe und lass die Kugel fallen. Sie fällt durch das Pin-Raster, prallt an den Pins ab und landet in einem der Felder. Der Multiplikator dieses Feldes bestimmt deine Auszahlung: <b>Auszahlung = Einsatz × Multiplikator</b>. Höheres Risiko bedeutet mehr Reihen, extremere Randfelder und niedrigere Werte in der Mitte.</p>
      <p>Die Kugel wird vollständig physikalisch simuliert (Schwerkraft, Luftwiderstand, Abprall, Reibung und Kollisionen mit Pins, Seitenschienen und Trennstegen, ${Math.round(1 / PHYS.dt)} Rechenschritte pro Sekunde). Das Ergebnis ist das Feld, in dem die simulierte Kugel tatsächlich landet. Die Animation zeigt genau diese Flugbahn. Einsatz und Ergebnis werden in einem Schritt gespeichert, deshalb lässt sich ein Wurf durch Neuladen nicht rückgängig machen.</p>
      <p class="muted">Häufigkeiten gemessen aus ${STATS.low.drops.toLocaleString('de-DE')} simulierten Würfen pro Stufe. Es wird nur mit virtuellem Demo-Geld gespielt.</p>${rows}`;
  }

  // ---------- events ----------
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.mode) {
      mode = t.dataset.mode;
      $$('[data-mode]', el).forEach((b) => b.setAttribute('aria-pressed', String(b === t)));
      $('.auto-only', el).hidden = mode !== 'auto';
      $('#auto-status', el).textContent = '';
      renderSend();
    } else if (t.dataset.bet) {
      const b = bet();
      const base = Number.isFinite(b) ? b : MIN_BET;
      setBet(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, acc().shownBalance)));
    } else if (t.dataset.q) {
      setBet(t.dataset.q === 'max' ? Math.max(MIN_BET, acc().shownBalance) : +t.dataset.q);
    } else if (t.dataset.risk) {
      setRisk(t.dataset.risk);
    } else if (t === sendBtn) {
      if (mode === 'manual') drop();
      else if (auto) stopAuto('Autoplay gestoppt.');
      else startAuto();
    }
  });
  betIn.addEventListener('input', () => { refreshBet(); saveBet(); });
  betIn.addEventListener('blur', () => { const b = bet(); if (Number.isFinite(b) && b > 0) betIn.value = centsToInput(b); });
  betIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (mode === 'manual') drop(); } });
  const onKey = (e) => {
    if (el.hidden || e.code !== 'Space' || e.repeat) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (['input', 'select', 'textarea', 'button', 'summary', 'a'].includes(tag) || document.querySelector('.overlay')) return;
    e.preventDefault();
    if (mode === 'manual') drop();
  };
  document.addEventListener('keydown', onKey);
  const off = acc().on((type) => { if (type === 'change') refreshBet(); if (type === 'locked') stopAuto('Autoplay gestoppt.'); });

  setRisk(risk);
  refreshBet();
  renderSend();

  return {
    el,
    show() { el.hidden = false; renderer.resize(true); },
    hide() { el.hidden = true; stopAuto(''); },
    destroy() { stopAuto(''); off(); document.removeEventListener('keydown', onKey); renderer.destroy(); },
  };
}
