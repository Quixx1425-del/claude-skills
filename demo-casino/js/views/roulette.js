// European roulette: place chips on the table, spin. The server draws the
// number; the page spins wheel and ball to it, then pays.
import { WHEEL_ORDER, colorOf, BET_MULT, betWins, betKey } from '../roulette-engine.js';
import { fmtMult } from '../plinko-engine.js';
import { MAX_BET, GameError } from '../account.js';
import { h, $, $$, esc, fmtMoney, fmtSigned, fmtNum, toast } from '../ui.js';
import { sfx } from '../sound.js';

const CHIPS = [10, 100, 500, 1000, 5000, 10000];      // 0,10 $ … 100 $
const CHIP_COL = { 10: '#8ff0ff', 100: '#3df5b2', 500: '#7c5cff', 1000: '#ff9a3d', 5000: '#ff3d6e', 10000: '#ffc857' };
const SPIN_MS = 4800;
const POCKET = (Math.PI * 2) / 37;
const COL = { red: '#e0283f', black: '#1b1a24', green: '#12a35a' };
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const chipLabel = (c) => (c >= 100 ? fmtNum(c / 100) : '0,' + String(c).padStart(2, '0'));

function tableHTML() {
  const cell = (type, value, label, cls = '') => `<button type="button" class="r-cell ${cls}" data-type="${type}"${value !== undefined ? ` data-value="${value}"` : ''}><span>${label}</span><i class="r-stack"></i></button>`;
  let nums = '';
  for (let row = 0; row < 3; row++) {
    for (let c = 0; c < 12; c++) {
      const n = c * 3 + (3 - row);
      nums += cell('n', n, n, 'num ' + colorOf(n));
    }
    nums += cell('col', 3 - row, '2:1', 'r-side');
  }
  return `<div class="r-table">
    <div class="r-zero">${cell('n', 0, '0', 'num green')}</div>
    <div class="r-nums">${nums}</div>
    <div class="r-dozens">${cell('dozen', 1, '1. Dutzend')}${cell('dozen', 2, '2. Dutzend')}${cell('dozen', 3, '3. Dutzend')}</div>
    <div class="r-outs">${cell('low', undefined, '1–18')}${cell('even', undefined, 'Gerade')}${cell('red', undefined, '<b class="dia red"></b>', 'redbet')}${cell('black', undefined, '<b class="dia black"></b>', 'blackbet')}${cell('odd', undefined, 'Ungerade')}${cell('high', undefined, '19–36')}</div>
  </div>`;
}

export function renderRoulette(app) {
  const acc = app.account;
  const el = h(`<section class="roulette-view" aria-label="Roulette">
    <div class="game-layout">
      <aside class="controls">
        <div class="field"><div class="label-row"><span class="label">Chip</span><span class="muted" id="r-hint"></span></div>
          <div class="r-chips">${CHIPS.map((c) => `<button type="button" class="r-chip" data-chip="${c}" style="--c:${CHIP_COL[c]}">${chipLabel(c)}</button>`).join('')}</div></div>
        <div class="kv"><span>Gesetzt</span><b class="money" id="r-total">0,00 $</b></div>
        <div class="r-tools">
          <button type="button" class="btn" data-tool="undo">Rückgängig</button>
          <button type="button" class="btn" data-tool="clear">Löschen</button>
          <button type="button" class="btn" data-tool="double">Verdoppeln</button>
          <button type="button" class="btn" data-tool="repeat">Wie zuletzt</button>
        </div>
        <button type="button" class="btn primary big send" id="r-spin">Drehen</button>
        <div class="kv"><span>Zahl</span><b>35 : 1</b></div>
        <div class="kv"><span>Dutzend / Kolonne</span><b>2 : 1</b></div>
        <div class="kv"><span>Rot, Schwarz, Gerade …</span><b>1 : 1</b></div>
        <div class="kv"><span>Auszahlungsquote</span><b>97,3 %</b></div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill">Europäisch · 37 Felder</span><div class="r-last" id="r-last"></div></div>
        <div class="r-stage"><canvas class="r-wheel" aria-label="Roulette-Kessel" role="img"></canvas></div>
        <div class="r-tablewrap">${tableHTML()}</div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Zahl</div><div class="v" id="rr-n">—</div></div>
          <div><div class="k">Einsatz</div><div class="v" id="rr-bet">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="rr-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="rr-net">—</div></div>
          <div><div class="k">Multiplikator</div><div class="v" id="rr-m">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln</summary><div class="body">
      <p>Wähle einen Chip und klicke auf den Tisch, um zu setzen. Du kannst beliebig viele Felder belegen. Ein Rechtsklick (oder langes Drücken) nimmt den Chip vom Feld wieder weg. Dann auf <b>Drehen</b>.</p>
      <p><b>Zahl</b> zahlt 35 : 1, <b>Dutzend</b> (1–12, 13–24, 25–36) und <b>Kolonne</b> (2 : 1 am Ende jeder Reihe) zahlen 2 : 1, <b>Rot/Schwarz</b>, <b>Gerade/Ungerade</b> und <b>1–18/19–36</b> zahlen 1 : 1. Fällt die 0, verlieren alle Einsätze außer denen auf der 0.</p>
      <p>Europäischer Kessel mit einer 0. Der Server zieht die Zahl mit einem kryptografischen Zufallsgenerator und bucht sofort. Jeder Einsatz zahlt im Schnitt 97,3 % zurück (36/37).</p>
    </div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Roulette</h1><p class="muted" style="margin-top:8px">Roulette gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }

  const canvas = $('canvas', el), ctx = canvas.getContext('2d');
  const spinBtn = $('#r-spin', el);
  let chip = CHIPS.includes(acc.state.settings.rChip) ? acc.state.settings.rChip : 100;
  let bets = new Map();      // key -> { type, value, amount }
  let log = [];              // keys in the order chips were placed (for undo)
  let lastBets = null;
  let busy = false, alive = true, raf = 0;
  let wheelRot = 0, ball = null, result = null, spin = null;

  const total = () => [...bets.values()].reduce((a, b) => a + b.amount, 0);
  function cellOf(b) { return el.querySelector(`.r-cell[data-type="${b.type}"]${b.value !== undefined ? `[data-value="${b.value}"]` : ''}`); }
  function renderBets() {
    $$('.r-cell', el).forEach((c) => { const s = $('.r-stack', c); s.textContent = ''; s.hidden = true; c.classList.remove('has'); });
    for (const b of bets.values()) {
      const c = cellOf(b); if (!c) continue;
      const s = $('.r-stack', c); s.hidden = false; s.textContent = b.amount >= 100 ? fmtNum(b.amount / 100) : (b.amount / 100).toFixed(2).replace('.', ',');
      s.style.setProperty('--c', CHIP_COL[[...CHIPS].reverse().find((x) => x <= b.amount) || 10]);
      c.classList.add('has');
    }
    $('#r-total', el).textContent = fmtMoney(total());
    refresh();
  }
  function refresh() {
    $('#r-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
    $$('.r-chip', el).forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.chip === chip)));
    spinBtn.disabled = busy || !bets.size;
    spinBtn.textContent = bets.size ? `Drehen · ${fmtMoney(total())}` : 'Chips setzen';
    $$('[data-tool], .r-cell, .r-chip', el).forEach((b) => { b.disabled = busy; });
    $('[data-tool="repeat"]', el).disabled = busy || !lastBets;
  }
  function place(type, value, sign = 1) {
    const b0 = { type, value };
    const key = betKey(b0);
    const cur = bets.get(key);
    if (sign > 0) {
      const amt = (cur ? cur.amount : 0) + chip;
      if (total() + chip > acc.shownBalance) { toast('Nicht genug Guthaben für diesen Chip.', 'bad'); return; }
      if (total() + chip > MAX_BET) { toast('Höchsteinsatz: 1.000.000 $ pro Dreh', 'bad'); return; }
      bets.set(key, { ...b0, amount: amt }); log.push([key, chip]); sfx.click();
    } else if (cur) {
      bets.delete(key); log = log.filter((x) => x[0] !== key);
    }
    renderBets();
  }

  // ---------- wheel ----------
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
    const { W, H } = dims; if (!W) return;
    let ballA = null, ballR = 1;
    if (spin) {
      const p = Math.min(1, (now - spin.t0) / SPIN_MS), e = easeOut(p);
      wheelRot = spin.w0 + (spin.w1 - spin.w0) * e;
      ballA = spin.b0 + (spin.b1 - spin.b0) * e;
      ballR = p < 0.65 ? 1 : 1 - 0.22 * Math.min(1, (p - 0.65) / 0.3) + (p > 0.65 && p < 0.95 ? Math.abs(Math.sin(p * 60)) * 0.03 * (1 - p) * 4 : 0);
      if (p >= 1) { const done = spin.done; spin = null; ball = { a: ballA }; done(); }
    } else if (ball) { ballA = ball.a + wheelRot - ball.rot0; ballR = 0.78; }
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.46;
    // bowl
    const bowl = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.05);
    bowl.addColorStop(0, '#3b2414'); bowl.addColorStop(1, '#1d1009');
    ctx.fillStyle = bowl; ctx.beginPath(); ctx.arc(cx, cy, R * 1.05, 0, 7); ctx.fill();
    ctx.strokeStyle = '#c38d14'; ctx.lineWidth = R * 0.04; ctx.beginPath(); ctx.arc(cx, cy, R * 1.02, 0, 7); ctx.stroke();
    // pockets (pocket i centered at angle -90° + i·POCKET + rot)
    for (let i = 0; i < 37; i++) {
      const n = WHEEL_ORDER[i];
      const a0 = -Math.PI / 2 + (i - 0.5) * POCKET + wheelRot, a1 = a0 + POCKET;
      ctx.beginPath(); ctx.arc(cx, cy, R * 0.92, a0, a1); ctx.arc(cx, cy, R * 0.66, a1, a0, true); ctx.closePath();
      ctx.fillStyle = COL[colorOf(n)]; ctx.fill(); ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 1.2; ctx.stroke();
      const am = a0 + POCKET / 2;
      ctx.save(); ctx.translate(cx + Math.cos(am) * R * 0.83, cy + Math.sin(am) * R * 0.83); ctx.rotate(am + Math.PI / 2);
      ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.max(9, R * 0.075)}px Manrope, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(n, 0, 0); ctx.restore();
      if (result !== null && n === result && !spin) { ctx.beginPath(); ctx.arc(cx, cy, R * 0.92, a0, a1); ctx.arc(cx, cy, R * 0.66, a1, a0, true); ctx.closePath(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); }
    }
    // cone + turret
    const cone = ctx.createRadialGradient(cx - R * 0.1, cy - R * 0.1, R * 0.05, cx, cy, R * 0.66);
    cone.addColorStop(0, '#7a4a22'); cone.addColorStop(1, '#3b2414');
    ctx.fillStyle = cone; ctx.beginPath(); ctx.arc(cx, cy, R * 0.64, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(wheelRot);
    ctx.strokeStyle = '#ffd77e'; ctx.lineWidth = R * 0.05; ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(R * 0.36, 0); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#ffd77e'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.09, 0, 7); ctx.fill();
    // ball
    if (ballA !== null) {
      const br = R * (0.98 - (1 - ballR) * 0.9);
      const bx = cx + Math.cos(ballA) * br, by = cy + Math.sin(ballA) * br;
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(bx + 2, by + 2, R * 0.045, 0, 7); ctx.fill();
      const g = ctx.createRadialGradient(bx - 2, by - 2, 1, bx, by, R * 0.045); g.addColorStop(0, '#fff'); g.addColorStop(1, '#c9cfe3');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, R * 0.045, 0, 7); ctx.fill();
    }
    // result in the middle
    if (result !== null && !spin) {
      ctx.fillStyle = COL[colorOf(result)]; ctx.beginPath(); ctx.arc(cx, cy, R * 0.26, 0, 7); ctx.fill();
      ctx.strokeStyle = '#ffd77e'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = `800 ${R * 0.24}px Unbounded, Manrope, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(result, cx, cy + 1);
    }
  }
  function spinTo(n) {
    return new Promise((done) => {
      const i = WHEEL_ORDER.indexOf(n);
      // the ball ends at the top-right; the wheel turns so that pocket i stands there
      const end = -Math.PI / 4;
      const w0 = wheelRot % (Math.PI * 2), w1 = w0 + Math.PI * 2 * 3 + (((end + Math.PI / 2 - i * POCKET - w0) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const b0 = end + Math.PI * 2 * 7;
      spin = { t0: performance.now(), w0, w1, b0, b1: end, done };
      ball = null;
      wheelRot = w0;
    }).then(() => { ball.rot0 = wheelRot; });
  }

  // ---------- spin ----------
  function lastNumbers() {
    const list = acc.state.history.filter((r) => r.g === 'roulette').slice(0, 12);
    $('#r-last', el).innerHTML = list.map((r) => `<span class="r-ball ${r.color}">${r.n}</span>`).join('');
  }
  async function go() {
    if (busy || !bets.size) return;
    const list = [...bets.values()];
    busy = true; result = null; refresh();
    $$('.r-cell.win', el).forEach((c) => c.classList.remove('win'));
    let round;
    try { round = await acc.spinRoulette(list); } catch (err) {
      busy = false; refresh(); toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad'); return;
    }
    lastBets = list.map((b) => ({ ...b }));
    if (acc.state.settings.rChip !== chip) acc.setSetting('rChip', chip);
    await spinTo(round.n);
    if (!alive) return;
    result = round.n;
    acc.reveal(round.id);
    // winning fields light up, then the table is cleared for the next spin
    for (const b of list) if (betWins(b, round.n)) cellOf(b)?.classList.add('win');
    el.querySelector(`.r-cell[data-type="n"][data-value="${round.n}"]`)?.classList.add('hit');
    const net = round.pay - round.bet;
    $('#rr-n', el).innerHTML = `<span class="r-ball ${round.color}">${round.n}</span>`;
    $('#rr-bet', el).textContent = fmtMoney(round.bet);
    $('#rr-pay', el).textContent = fmtMoney(round.pay);
    const nEl = $('#rr-net', el); nEl.textContent = fmtSigned(net); nEl.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    $('#rr-m', el).textContent = fmtMult(round.m);
    const bar = $('.result-bar', el); bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    if (net > 0) { sfx.land(round.m / 100); toast(`${round.n} ${{ red: 'Rot', black: 'Schwarz', green: 'Grün' }[round.color]}: ${fmtSigned(net)}`, 'gold'); }
    lastNumbers();
    setTimeout(() => {
      if (!alive) return;
      $$('.r-cell.win, .r-cell.hit', el).forEach((c) => c.classList.remove('win', 'hit'));
      bets = new Map(); log = []; busy = false; renderBets();
    }, 1800);
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t === spinBtn) go();
    else if (t.dataset.chip) { chip = +t.dataset.chip; refresh(); }
    else if (t.classList.contains('r-cell')) place(t.dataset.type, t.dataset.value !== undefined ? +t.dataset.value : undefined);
    else if (t.dataset.tool === 'undo') { const last = log.pop(); if (last) { const b = bets.get(last[0]); b.amount -= last[1]; if (b.amount <= 0) bets.delete(last[0]); } renderBets(); }
    else if (t.dataset.tool === 'clear') { bets = new Map(); log = []; renderBets(); }
    else if (t.dataset.tool === 'double') {
      if (total() * 2 > acc.shownBalance) { toast('Nicht genug Guthaben zum Verdoppeln.', 'bad'); return; }
      for (const [k, b] of bets) { log.push([k, b.amount]); b.amount *= 2; }
      renderBets();
    } else if (t.dataset.tool === 'repeat' && lastBets) {
      const sum = lastBets.reduce((a, b) => a + b.amount, 0);
      if (sum > acc.shownBalance) { toast('Nicht genug Guthaben.', 'bad'); return; }
      bets = new Map(lastBets.map((b) => [betKey(b), { ...b }])); log = lastBets.map((b) => [betKey(b), b.amount]); renderBets();
    }
  });
  el.addEventListener('contextmenu', (e) => {
    const t = e.target.closest('.r-cell');
    if (!t || busy) return;
    e.preventDefault();
    place(t.dataset.type, t.dataset.value !== undefined ? +t.dataset.value : undefined, -1);
  });
  const onKey = (e) => { if (e.code === 'Space' && !e.target.closest('input, select, textarea, button') && !document.querySelector('.overlay')) { e.preventDefault(); go(); } };
  document.addEventListener('keydown', onKey);
  const off = acc.on((type) => { if (type === 'change' && !busy) refresh(); });
  renderBets(); lastNumbers();
  raf = requestAnimationFrame(draw);
  return { el, destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); off(); document.removeEventListener('keydown', onKey); acc.revealAll(); } };
}
