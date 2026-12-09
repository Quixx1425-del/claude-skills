// Wheel: pick a risk level and spin. The server picks the field; the page
// spins the wheel to it and shows the win when it stops.
import { WHEELS, WHEEL_N, wheelColor } from '../wheel-engine.js';
import { fmtMult } from '../plinko-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, fmtMoney, fmtSigned, parseMoney, centsToInput, toast } from '../ui.js';
import { sfx } from '../sound.js';

const SEG = (Math.PI * 2) / WHEEL_N;
const SPIN_MS = 3600;
const easeOut = (t) => 1 - Math.pow(1 - t, 4);

export function renderWheel(app) {
  const acc = app.account;
  const el = h(`<section class="wheel-view" aria-label="Glücksrad">
    <div class="game-layout">
      <aside class="controls">
        <div class="field">
          <div class="label-row"><label for="w-bet">Einsatz</label><span class="muted" id="w-bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="w-bet" inputmode="decimal" autocomplete="off" spellcheck="false"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="quick"><button type="button" data-q="100">1 $</button><button type="button" data-q="1000">10 $</button><button type="button" data-q="10000">100 $</button><button type="button" data-q="max">Max</button></div>
          <div class="err-text" id="w-bet-err" aria-live="polite"></div>
        </div>
        <div class="field"><span class="label">Risiko</span>
          <div class="seg">${Object.values(WHEELS).map((w) => `<button type="button" class="${w.id}" data-risk="${w.id}">${w.label}<small>bis ${fmtMult(Math.max(...w.m100))}</small></button>`).join('')}</div></div>
        <button type="button" class="btn primary big send" id="w-spin">Drehen</button>
        <div class="kv"><span>Felder</span><b>30</b></div>
        <div class="kv"><span>Auszahlungsquote</span><b>99 %</b></div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill" id="w-label"></span><span class="pill" style="color:var(--gold)">Demo-Geld</span></div>
        <div class="board-stage w-stage"><canvas aria-label="Glücksrad" role="img"></canvas><div class="w-legend" id="w-legend"></div></div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Einsatz</div><div class="v" id="wr-bet">—</div></div>
          <div><div class="k">Multiplikator</div><div class="v" id="wr-m">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="wr-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="wr-net">—</div></div>
          <div><div class="k">Risiko</div><div class="v" id="wr-risk">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln</summary><div class="body">
      <p>Wähle Einsatz und Risiko und drück auf <b>Drehen</b>. Das Rad hat 30 Felder, jedes mit einem Multiplikator. Wo der Zeiger oben stehen bleibt, bestimmt deine Auszahlung: <b>Einsatz × Multiplikator</b>. Graue Felder (0×) bedeuten: Einsatz verloren.</p>
      <p><b>Niedrig:</b> meist 1,20×, selten 1,50×, ein Fünftel der Felder 0×. <b>Mittel:</b> die Hälfte der Felder 0×, dafür 1,50× bis 3,00×. <b>Hoch:</b> ein einziges Feld mit 29,70×, alle anderen 0×.</p>
      <p>Der Server wählt das Feld mit einem kryptografischen Zufallsgenerator und bucht die Runde sofort. Jede Stufe zahlt im Schnitt 99 % zurück.</p>
    </div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Glücksrad</h1><p class="muted" style="margin-top:8px">Das Glücksrad gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }

  const canvas = $('canvas', el), ctx = canvas.getContext('2d');
  const betIn = $('#w-bet', el), spinBtn = $('#w-spin', el);
  let risk = WHEELS[acc.state.settings.wheelRisk] ? acc.state.settings.wheelRisk : 'medium';
  let rot = 0, spin = null, busy = false, alive = true, raf = 0, hit = null;
  betIn.value = centsToInput(Math.max(MIN_BET, acc.state.settings.bet || 100));

  const bet = () => parseMoney(betIn.value);
  function betError(b) {
    if (!Number.isFinite(b)) return 'Bitte einen gültigen Betrag eingeben.';
    if (b < MIN_BET) return 'Mindesteinsatz: 0,10 $';
    if (b > MAX_BET) return 'Höchsteinsatz: 1.000.000 $';
    if (b > acc.shownBalance) return 'Nicht genug Guthaben.';
    return '';
  }
  function refresh() {
    const b = bet();
    const e = Number.isFinite(b) && b > 0 ? betError(b) : (betIn.value.trim() ? 'Bitte einen gültigen Betrag eingeben.' : '');
    $('#w-bet-err', el).textContent = busy ? '' : e;
    $('#w-bet-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
    spinBtn.disabled = busy;
    $$('[data-risk]', el).forEach((x) => { x.setAttribute('aria-pressed', String(x.dataset.risk === risk)); x.disabled = busy; });
    $('#w-label', el).textContent = `Risiko ${WHEELS[risk].label} · 30 Felder`;
    const counts = {};
    for (const m of WHEELS[risk].m100) counts[m] = (counts[m] || 0) + 1;
    $('#w-legend', el).innerHTML = Object.keys(counts).map(Number).sort((a, b) => a - b).map((m) => `<span style="--c:${wheelColor(m)}"><b>${fmtMult(m)}</b><small>${counts[m]} ${counts[m] === 1 ? 'Feld' : 'Felder'}</small></span>`).join('');
  }

  function size() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { W: r.width, H: r.height };
  }
  let dims = size();
  const ro = new ResizeObserver(() => { dims = size(); });
  ro.observe(canvas);

  function draw(now) {
    raf = requestAnimationFrame(draw);
    const { W, H } = dims;
    if (!W) return;
    if (spin) {
      const p = Math.min(1, (now - spin.t0) / SPIN_MS);
      rot = spin.from + (spin.to - spin.from) * easeOut(p);
      const tick = Math.floor((rot + SEG / 2) / SEG);
      if (tick !== spin.tick) { spin.tick = tick; sfx.pin(0.3); }
      if (p >= 1) { const done = spin.done; spin = null; done(); }
    }
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2 - 18, R = Math.min(W, H - 70) * 0.42;
    const ms = WHEELS[risk].m100;
    // glow
    const g = ctx.createRadialGradient(cx, cy, R * 0.3, cx, cy, R * 1.35);
    g.addColorStop(0, 'rgba(124,92,255,.18)'); g.addColorStop(1, 'rgba(124,92,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, R * 1.35, 0, 7); ctx.fill();
    // segments (field i spans [i·SEG, (i+1)·SEG] from the top, turned by rot)
    for (let i = 0; i < WHEEL_N; i++) {
      const a0 = -Math.PI / 2 + i * SEG + rot, a1 = a0 + SEG;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R, a0, a1); ctx.closePath();
      ctx.fillStyle = wheelColor(ms[i]);
      ctx.globalAlpha = hit === i && !spin ? 1 : 0.92; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#0a0918'; ctx.lineWidth = 2; ctx.stroke();
      if (hit === i && !spin) { ctx.save(); ctx.shadowColor = '#fff'; ctx.shadowBlur = 18; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); ctx.restore(); }
    }
    // rim + hub
    ctx.lineWidth = 10; ctx.strokeStyle = '#1c1840'; ctx.beginPath(); ctx.arc(cx, cy, R + 5, 0, 7); ctx.stroke();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.beginPath(); ctx.arc(cx, cy, R + 10, 0, 7); ctx.stroke();
    ctx.fillStyle = '#0f0d22'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.62, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (hit !== null && !spin) {
      ctx.font = `700 ${Math.round(R * 0.26)}px Unbounded, Manrope, sans-serif`; ctx.fillStyle = wheelColor(ms[hit]) === '#2b2754' ? '#ff6b86' : wheelColor(ms[hit]);
      ctx.fillText(fmtMult(ms[hit]), cx, cy);
    } else {
      ctx.font = `700 ${Math.round(R * 0.13)}px Unbounded, Manrope, sans-serif`; ctx.fillStyle = 'rgba(255,255,255,.8)';
      ctx.fillText(spin ? '…' : 'DREHEN', cx, cy);
    }
    // pointer at the top
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#0a0918'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, cy - R + 18); ctx.lineTo(cx - 15, cy - R - 16); ctx.lineTo(cx + 15, cy - R - 16); ctx.closePath(); ctx.fill(); ctx.stroke();
  }

  function showResult(round) {
    const net = round.pay - round.bet;
    $('#wr-bet', el).textContent = fmtMoney(round.bet);
    $('#wr-m', el).textContent = fmtMult(round.m);
    $('#wr-pay', el).textContent = fmtMoney(round.pay);
    const n = $('#wr-net', el); n.textContent = fmtSigned(net); n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    $('#wr-risk', el).textContent = WHEELS[round.risk].label;
    const bar = $('.result-bar', el); bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    if (round.m >= 1000) toast(`${fmtMult(round.m)}! ${fmtSigned(net)}`, 'gold');
  }

  async function go() {
    if (busy) return;
    const b = bet(), e = betError(b);
    if (e) { refresh(); toast(e, 'bad'); return; }
    busy = true; hit = null; refresh();
    let round;
    try { round = await acc.spinWheel(b, risk); } catch (err) {
      busy = false; refresh(); toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad'); return;
    }
    if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
    if (acc.state.settings.wheelRisk !== risk) acc.setSetting('wheelRisk', risk);
    // turn so that the middle of the field stands under the pointer, plus 5 full turns
    const base = rot - (rot % (Math.PI * 2));
    let to = base - (round.idx + 0.5) * SEG + (Math.random() - 0.5) * SEG * 0.7;
    while (to < rot + Math.PI * 2 * 5) to += Math.PI * 2;
    await new Promise((res) => { spin = { from: rot, to, t0: performance.now(), tick: 0, done: res }; });
    if (!alive) return;
    hit = round.idx;
    acc.reveal(round.id);
    showResult(round);
    if (round.pay > round.bet) sfx.land(round.m / 100);
    busy = false; refresh();
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t === spinBtn) go();
    else if (t.dataset.risk) { risk = t.dataset.risk; hit = null; refresh(); }
    else if (t.dataset.bet) {
      const b = bet(), base = Number.isFinite(b) ? b : MIN_BET;
      betIn.value = centsToInput(Math.max(MIN_BET, Math.min(MAX_BET, Math.round(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, acc.shownBalance)))))); refresh();
    } else if (t.dataset.q) { betIn.value = centsToInput(t.dataset.q === 'max' ? Math.max(MIN_BET, acc.shownBalance) : +t.dataset.q); refresh(); }
  });
  canvas.addEventListener('click', go);
  betIn.addEventListener('input', refresh);
  const onKey = (e) => { if (e.code === 'Space' && !e.target.closest('input, select, textarea, button') && !document.querySelector('.overlay')) { e.preventDefault(); go(); } };
  document.addEventListener('keydown', onKey);
  const off = acc.on((type) => { if (type === 'change' && !busy) refresh(); });
  refresh();
  raf = requestAnimationFrame(draw);
  return { el, destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); off(); document.removeEventListener('keydown', onKey); acc.revealAll(); } };
}
