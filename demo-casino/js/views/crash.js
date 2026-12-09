// Crash: the multiplier rises, cash out before the rocket explodes.
// The server draws the crash point at the start and keeps it secret; its clock
// decides cash-outs. The page draws the curve from the start time it got and
// keeps one long request open (/api/crash/wait) that answers when the round ends.
import { multAt, timeFor, reachChance, fmtX, CRASH_MAX } from '../crash-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, fmtMoney, fmtSigned, parseMoney, centsToInput, toast } from '../ui.js';
import { sfx } from '../sound.js';

const QUICK_AUTO = [150, 200, 500, 1000];
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function renderCrash(app) {
  const acc = app.account;
  const el = h(`<section class="crash-view" aria-label="Crash">
    <div class="game-layout">
      <aside class="controls">
        <div class="field">
          <div class="label-row"><label for="c-bet">Einsatz</label><span class="muted" id="c-bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="c-bet" inputmode="decimal" autocomplete="off" spellcheck="false"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="quick">
            <button type="button" data-q="100">1 $</button><button type="button" data-q="1000">10 $</button>
            <button type="button" data-q="10000">100 $</button><button type="button" data-q="max">Max</button>
          </div>
          <div class="err-text" id="c-bet-err" aria-live="polite"></div>
        </div>
        <div class="field">
          <div class="label-row"><label for="c-auto">Auto-Auszahlung</label><span class="muted" id="c-auto-hint">aus</span></div>
          <div class="bet-row c-auto-row"><div class="wrap"><input class="input" id="c-auto" inputmode="decimal" placeholder="aus" autocomplete="off"><span class="x">×</span></div>
            <button type="button" class="btn" data-auto-off>Aus</button></div>
          <div class="quick">${QUICK_AUTO.map((a) => `<button type="button" data-auto="${a}">${fmtX(a)}</button>`).join('')}</div>
        </div>
        <button type="button" class="btn primary big send" id="c-main">Starten</button>
        <div class="kv"><span>Gewinn bei Auszahlung jetzt</span><b class="money" id="c-now">—</b></div>
        <div class="kv"><span>Auszahlungsquote</span><b>99 %</b></div>
        <div class="kv"><span>Höchstwert</span><b>10.000×</b></div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill" id="c-label">Rakete startet auf Knopfdruck</span><div class="c-hist" id="c-hist" aria-label="Letzte Crash-Punkte"></div></div>
        <div class="board-stage c-stage"><canvas aria-label="Crash-Kurve" role="img"></canvas></div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Einsatz</div><div class="v" id="cr-bet">—</div></div>
          <div><div class="k">Ausgezahlt bei</div><div class="v" id="cr-m">—</div></div>
          <div><div class="k">Crash bei</div><div class="v" id="cr-crash">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="cr-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="cr-net">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln</summary><div class="body">
      <p>Drück auf <b>Starten</b>: Dein Einsatz wird gebucht, und die Rakete steigt. Der Multiplikator wächst immer schneller (2× nach etwa 12 Sekunden, 10× nach etwa 38 Sekunden). Irgendwann explodiert die Rakete. Drückst du vorher auf <b>Auszahlen</b>, bekommst du <b>Einsatz × aktuellen Multiplikator</b>. Explodiert sie vorher, ist der Einsatz verloren.</p>
      <p><b>Auto-Auszahlung:</b> Trägst du z. B. 2,00 ein, wird automatisch bei 2,00× ausgezahlt, wenn die Rakete so weit kommt. Die Chance, einen Wert x zu erreichen, liegt bei 99 % ÷ x (2× in 49,5 % der Runden, 10× in 9,9 %). Etwa 2 % der Runden explodieren schon bei 1,00×.</p>
      <p>Der Crash-Punkt wird beim Start vom Server mit einem kryptografischen Zufallsgenerator gezogen und bleibt dort geheim. Ob du rechtzeitig ausgezahlt hast, entscheidet die Uhr des Servers. Die Auszahlungsquote liegt bei 99 %, egal wann du auszahlst. Höchstwert 10.000×.</p>
    </div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Crash</h1><p class="muted" style="margin-top:8px">Crash gibt es in der Online-Version von Lumora, weil der Server den Crash-Punkt geheim hält.</p></section>`;
    return { el, destroy() {} };
  }

  const canvas = $('canvas', el), ctx = canvas.getContext('2d');
  const betIn = $('#c-bet', el), autoIn = $('#c-auto', el), mainBtn = $('#c-main', el);
  const s = acc.state.settings;
  betIn.value = centsToInput(Math.max(MIN_BET, s.bet || 100));
  let busy = false, alive = true, raf = 0;
  // what the screen shows: { t0, bet, auto, cashed: m100|null, crash: m100|null, crashT: ms|null, endT }
  let show = null;
  let parts = [];

  const bet = () => parseMoney(betIn.value);
  function autoVal() {
    const t = autoIn.value.trim();
    if (!t) return null;
    const v = Math.round(parseFloat(t.replace(',', '.')) * 100);
    return Number.isFinite(v) ? v : NaN;
  }
  function betError(b) {
    if (!Number.isFinite(b)) return 'Bitte einen gültigen Betrag eingeben.';
    if (b < MIN_BET) return 'Mindesteinsatz: 0,10 $';
    if (b > MAX_BET) return 'Höchsteinsatz: 1.000.000 $';
    if (b > acc.shownBalance) return 'Nicht genug Guthaben.';
    const a = autoVal();
    if (a !== null && !(a >= 101 && a <= CRASH_MAX)) return 'Auto-Auszahlung: 1,01× bis 10.000×';
    return '';
  }
  const running = () => !!acc.crash;
  const elapsed = () => (show ? acc.serverNow() - show.t0 : 0);

  function refresh() {
    const r = running(), b = bet();
    const e = r ? '' : Number.isFinite(b) && b > 0 ? betError(b) : (betIn.value.trim() ? 'Bitte einen gültigen Betrag eingeben.' : '');
    $('#c-bet-err', el).textContent = e;
    betIn.classList.toggle('err', !!e);
    $('#c-bet-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
    const a = autoVal();
    $('#c-auto-hint', el).textContent = a && a >= 101 ? `Chance ${(reachChance(a) * 100).toFixed(1).replace('.', ',')} %` : 'aus';
    $$('[data-bet], .quick button, #c-bet, #c-auto, [data-auto-off]', el).forEach((i) => { i.disabled = r || busy; });
    $$('[data-auto]', el).forEach((x) => x.setAttribute('aria-pressed', String(+x.dataset.auto === a)));
    if (!r) { mainBtn.textContent = 'Starten'; mainBtn.classList.remove('cashout'); mainBtn.disabled = busy; $('#c-now', el).textContent = '—'; }
  }
  // the cash-out button shows the money you'd get right now
  function tickButton() {
    if (!running() || !show || show.done) return;
    const t = elapsed();
    const m = multAt(t);
    if (t < 0) { mainBtn.textContent = 'Startet …'; mainBtn.disabled = true; mainBtn.classList.add('cashout'); return; }
    mainBtn.classList.add('cashout');
    mainBtn.disabled = busy || show.cashed !== null;
    mainBtn.textContent = `Auszahlen ${fmtMoney(Math.floor((show.bet * m) / 100))}`;
    $('#c-now', el).textContent = fmtMoney(Math.floor((show.bet * m) / 100));
  }

  function renderHistory() {
    const list = acc.state.history.filter((r) => r.g === 'crash').slice(0, 10);
    $('#c-hist', el).innerHTML = list.map((r) => `<span class="c-chip ${r.crash >= 1000 ? 'gold' : r.crash >= 200 ? 'good' : 'bad'}">${fmtX(r.crash)}</span>`).join('');
  }
  function showResult(round) {
    const net = round.pay - round.bet;
    $('#cr-bet', el).textContent = fmtMoney(round.bet);
    $('#cr-m', el).textContent = round.m ? fmtX(round.m) : '—';
    $('#cr-crash', el).textContent = fmtX(round.crash);
    $('#cr-pay', el).textContent = fmtMoney(round.pay);
    const n = $('#cr-net', el); n.textContent = fmtSigned(net); n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    const bar = $('.result-bar', el); bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    renderHistory();
  }

  // ---------- drawing ----------
  function size() {
    const r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { W: r.width, H: r.height };
  }
  let dims = size();
  const ro = new ResizeObserver(() => { dims = size(); });
  ro.observe(canvas);
  const stars = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.4 + 0.3, p: Math.random() * 6 }));

  function draw(now) {
    raf = requestAnimationFrame(draw);
    const { W, H } = dims;
    if (!W) return;
    const t = show ? (show.crashT !== null ? Math.min(elapsed(), show.crashT) : elapsed()) : 0;
    const m = show ? (show.crash !== null && t >= show.crashT ? show.crash : multAt(t)) : 100;
    const crashed = show && show.crash !== null && elapsed() >= show.crashT;
    // background
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#120f2e'); g.addColorStop(1, '#0a0918');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (const s0 of stars) {
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(now / 900 + s0.p));
      ctx.fillStyle = `rgba(255,255,255,${0.25 * tw})`;
      ctx.beginPath(); ctx.arc(((s0.x * W - t * 0.01) % W + W) % W, s0.y * H, s0.r, 0, 7); ctx.fill();
    }
    // plot area
    const L = 56, R = 26, T = 28, B = 40;
    const pw = W - L - R, ph = H - T - B;
    const tMax = Math.max(10000, t * 1.15), mMax = Math.max(200, m * 1.18);
    const X = (ms) => L + (ms / tMax) * pw;
    const Y = (mm) => T + ph - ((mm - 100) / (mMax - 100)) * ph;
    ctx.font = '700 12px Manrope, sans-serif'; ctx.fillStyle = 'rgba(189,182,222,.55)'; ctx.strokeStyle = 'rgba(255,255,255,.06)'; ctx.lineWidth = 1;
    const ystep = niceStep((mMax - 100) / 100 / 4) * 100;
    for (let v = 100; v <= mMax; v += ystep) { ctx.beginPath(); ctx.moveTo(L, Y(v)); ctx.lineTo(W - R, Y(v)); ctx.stroke(); ctx.textAlign = 'right'; ctx.fillText(fmtX(Math.round(v)), L - 8, Y(v) + 4); }
    const xstep = niceStep(tMax / 1000 / 5) * 1000;
    ctx.textAlign = 'center';
    for (let v = 0; v <= tMax; v += xstep) ctx.fillText(`${Math.round(v / 1000)} s`, X(v), H - 14);
    // curve
    if (show && t > 0) {
      const col = crashed ? '#ff6b86' : show.cashed !== null ? '#ffc857' : '#3df5b2';
      ctx.beginPath(); ctx.moveTo(X(0), Y(100));
      const n = 80;
      for (let i = 1; i <= n; i++) { const tt = (t * i) / n; ctx.lineTo(X(tt), Y(Math.min(m, 100 * Math.exp(0.00006 * tt)))); }
      const fill = ctx.createLinearGradient(0, T, 0, T + ph);
      fill.addColorStop(0, col + '55'); fill.addColorStop(1, col + '00');
      ctx.save(); ctx.lineTo(X(t), Y(100)); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.restore();
      ctx.beginPath(); ctx.moveTo(X(0), Y(100));
      for (let i = 1; i <= n; i++) { const tt = (t * i) / n; ctx.lineTo(X(tt), Y(Math.min(m, 100 * Math.exp(0.00006 * tt)))); }
      ctx.strokeStyle = col; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.shadowColor = col; ctx.shadowBlur = 14; ctx.stroke(); ctx.shadowBlur = 0;
      // cash-out mark on the curve
      if (show.cashed !== null) {
        const tc = timeFor(show.cashed);
        if (tc <= t) { ctx.fillStyle = '#ffc857'; ctx.beginPath(); ctx.arc(X(tc), Y(show.cashed), 6, 0, 7); ctx.fill(); ctx.font = '800 12px Manrope, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('ausgezahlt ' + fmtX(show.cashed), X(tc) + 10, Y(show.cashed) - 8); }
      }
      // rocket at the tip
      const x = X(t), y = Y(m);
      const ang = Math.atan2(Y(multAt(Math.max(0, t - 400))) - y, X(Math.max(0, t - 400)) - x) + Math.PI;
      if (!crashed) rocket(x, y, ang, now);
      else if (show.boomAt === undefined) { show.boomAt = now; boom(x, y); sfx.land(0); }
    } else if (show && t <= 0) {
      rocket(X(0), Y(100), -Math.PI / 4, now);
    }
    // particles
    parts = parts.filter((p) => (p.life -= 1 / 60) > 0);
    for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vy += 0.12; ctx.globalAlpha = Math.min(1, p.life * 1.5); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    // big multiplier
    ctx.textAlign = 'center';
    const big = Math.min(W / 7, 84);
    ctx.font = `700 ${big}px Unbounded, Manrope, sans-serif`;
    ctx.fillStyle = crashed ? '#ff6b86' : show && show.cashed !== null ? '#ffc857' : '#ffffff';
    if (!show) { ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillText('1,00×', W / 2, H * 0.42); }
    else if (t < 0) { ctx.fillText((Math.ceil(-t / 100) / 10).toFixed(1).replace('.', ',') + ' s', W / 2, H * 0.42); }
    else ctx.fillText(fmtX(m), W / 2, H * 0.42);
    ctx.font = '800 16px Manrope, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    const sub = !show ? 'Einsatz wählen und starten' : crashed ? 'Explodiert!' : show.cashed !== null ? `Ausgezahlt bei ${fmtX(show.cashed)}` : t < 0 ? 'Startet gleich …' : 'Steigt …';
    ctx.fillText(sub, W / 2, H * 0.42 + 30);
    tickButton();
  }
  function rocket(x, y, ang, now) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    const fl = 10 + Math.sin(now / 40) * 4;
    ctx.fillStyle = '#ff9a3d'; ctx.beginPath(); ctx.moveTo(-14, -5); ctx.lineTo(-14 - fl, 0); ctx.lineTo(-14, 5); ctx.fill();
    ctx.fillStyle = '#ffe14a'; ctx.beginPath(); ctx.moveTo(-14, -3); ctx.lineTo(-14 - fl * 0.6, 0); ctx.lineTo(-14, 3); ctx.fill();
    ctx.fillStyle = '#f4f1ff'; ctx.beginPath(); ctx.moveTo(18, 0); ctx.quadraticCurveTo(8, -9, -14, -7); ctx.lineTo(-14, 7); ctx.quadraticCurveTo(8, 9, 18, 0); ctx.fill();
    ctx.fillStyle = '#ff3d6e'; ctx.beginPath(); ctx.moveTo(-8, -7); ctx.lineTo(-16, -13); ctx.lineTo(-14, -6); ctx.fill(); ctx.beginPath(); ctx.moveTo(-8, 7); ctx.lineTo(-16, 13); ctx.lineTo(-14, 6); ctx.fill();
    ctx.fillStyle = '#3dd5f5'; ctx.beginPath(); ctx.arc(4, 0, 3.4, 0, 7); ctx.fill();
    ctx.restore();
  }
  function boom(x, y) {
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 5;
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, r: 1.5 + Math.random() * 3.5, life: 0.6 + Math.random() * 0.8, c: ['#ff3d6e', '#ff9a3d', '#ffe14a', '#ffffff'][i % 4] });
    }
  }
  function niceStep(raw) { const p = Math.pow(10, Math.floor(Math.log10(raw || 1))); const f = raw / p; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p; }

  // ---------- the round ----------
  async function waitLoop(id) {
    while (alive && acc.crash && acc.crash.id === id) {
      let data;
      try { data = await acc.crashAction('wait', { id }); } catch { await new Promise((r) => setTimeout(r, 1500)); continue; }
      if (data.over) { finish(data.round); return; }
    }
  }
  function finish(round) {
    if (!round || !show || show.id !== round.id || show.done) { refresh(); return; }
    show.done = true;
    show.crash = round.crash; show.crashT = timeFor(round.crash);
    if (round.m) show.cashed = round.m;
    showResult(round);
    if (round.m && round.pay > round.bet) { toast(`Ausgezahlt bei ${fmtX(round.m)}: ${fmtSigned(round.pay - round.bet)}`, 'gold'); sfx.land(round.m / 100); }
    refresh();
  }
  function follow(g) {
    show = { id: g.id, t0: g.t0, bet: g.bet, auto: g.auto, cashed: null, crash: null, crashT: null };
    parts = [];
    $('#c-label', el).textContent = g.auto ? `Auto-Auszahlung bei ${fmtX(g.auto)}` : 'Auszahlen, bevor sie explodiert!';
    waitLoop(g.id);
  }
  async function start() {
    const b = bet(), e = betError(b);
    if (e) { refresh(); toast(e, 'bad'); return; }
    busy = true; refresh();
    try {
      await acc.crashAction('start', { bet: b, auto: autoVal() });
      if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
      sfx.click();
      if (acc.crash) follow(acc.crash);
    } catch (err) {
      toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad');
      if (err.code === 'active') await acc.refresh().catch(() => {});
    } finally { busy = false; refresh(); }
  }
  async function cashout() {
    if (!show || !acc.crash) return;
    busy = true; tickButton();
    try {
      const data = await acc.crashAction('cashout', { id: show.id });
      if (data.over) finish(data.round);
    } catch (err) {
      toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad');
    } finally { busy = false; refresh(); }
  }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t === mainBtn) (running() ? cashout() : start());
    else if (t.dataset.auto) { autoIn.value = (t.dataset.auto / 100).toFixed(2).replace('.', ','); refresh(); }
    else if (t.dataset.autoOff !== undefined) { autoIn.value = ''; refresh(); }
    else if (t.dataset.bet) {
      const b = bet(), base = Number.isFinite(b) ? b : MIN_BET;
      betIn.value = centsToInput(Math.max(MIN_BET, Math.min(MAX_BET, Math.round(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, acc.shownBalance))))));
      refresh();
    } else if (t.dataset.q) { betIn.value = centsToInput(t.dataset.q === 'max' ? Math.max(MIN_BET, acc.shownBalance) : +t.dataset.q); refresh(); }
  });
  betIn.addEventListener('input', refresh); autoIn.addEventListener('input', refresh);
  const onKey = (e) => {
    if (e.code !== 'Space' || e.target.closest('input, select, textarea, button') || document.querySelector('.overlay')) return;
    e.preventDefault();
    if (!mainBtn.disabled) mainBtn.click();
  };
  document.addEventListener('keydown', onKey);
  const off = acc.on((type) => { if (type === 'change' && !busy) { refresh(); renderHistory(); } });

  // a round still running (e.g. after reloading) continues here
  if (acc.crash) { betIn.value = centsToInput(acc.crash.bet); follow(acc.crash); }
  renderHistory();
  refresh();
  raf = requestAnimationFrame(draw);
  return { el, destroy() { alive = false; cancelAnimationFrame(raf); ro.disconnect(); off(); document.removeEventListener('keydown', onKey); } };
}
