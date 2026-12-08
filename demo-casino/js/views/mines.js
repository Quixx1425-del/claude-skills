// Mines: 5×5 field with hidden mines. Every safe tile raises the multiplier;
// cash out any time, hit a mine and the bet is lost. The server places the
// mines and books every step, the page only shows what the server answers.
import { MINES_TILES, MINES_MIN, MINES_MAX, minesM100, safeTiles, minesSafeChance } from '../mines-engine.js';
import { fmtMult, payoutFor } from '../plinko-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, esc, fmtMoney, fmtSigned, parseMoney, centsToInput, toast } from '../ui.js';
import { sfx } from '../sound.js';

const GEM = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 8h20l9 11-19 22L5 19z" fill="#3df5b2"/><path d="M14 8h20l9 11H5z" fill="#8dffd6"/><path d="M5 19h38L24 41z" fill="#1fcf8f"/><path d="M17 19l7-11 7 11-7 22z" fill="#5ff7c4" opacity=".9"/><path d="M17 19h14l-7 22z" fill="#2ee3a2"/></svg>`;
const MINE = `<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke="#ff8aa3" stroke-width="3.4" stroke-linecap="round"><path d="M24 5v7M24 36v7M5 24h7M36 24h7M10.6 10.6l5 5M32.4 32.4l5 5M37.4 10.6l-5 5M15.6 32.4l-5 5"/></g><circle cx="24" cy="24" r="12.5" fill="#ff3d6e"/><circle cx="19.5" cy="19.5" r="3.6" fill="#ffd0db"/></svg>`;
const QUICK_MINES = [1, 3, 5, 10, 24];

export function renderMines(app) {
  const acc = app.account;
  const el = h(`<section class="mines-view" aria-label="Mines">
    <div class="game-layout">
      <aside class="controls">
        <div class="field">
          <div class="label-row"><label for="m-bet">Einsatz</label><span class="muted" id="m-bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="m-bet" inputmode="decimal" autocomplete="off" spellcheck="false"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="quick">
            <button type="button" data-q="100">1 $</button><button type="button" data-q="1000">10 $</button>
            <button type="button" data-q="10000">100 $</button><button type="button" data-q="max">Max</button>
          </div>
          <div class="err-text" id="m-bet-err" aria-live="polite"></div>
        </div>
        <div class="field">
          <div class="label-row"><label for="m-count">Minen</label><span class="muted" id="m-gems"></span></div>
          <select class="input" id="m-count">${Array.from({ length: MINES_MAX }, (_, i) => `<option value="${i + 1}">${i + 1} ${i ? 'Minen' : 'Mine'}</option>`).join('')}</select>
          <div class="quick mines-quick">${QUICK_MINES.map((n) => `<button type="button" data-mines="${n}">${n}</button>`).join('')}</div>
        </div>
        <button type="button" class="btn primary big send" id="m-main">Spiel starten</button>
        <button type="button" class="btn" id="m-random" hidden>Zufälliges Feld aufdecken</button>
        <div class="kv"><span>Aktueller Multiplikator</span><b id="m-cur">—</b></div>
        <div class="kv"><span>Nächstes Juwel</span><b id="m-next">—</b></div>
        <div class="kv"><span>Chance aufs nächste Juwel</span><b id="m-chance">—</b></div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill" id="m-label"></span><span class="pill" style="color:var(--gold)">Demo-Geld</span></div>
        <div class="mines-stage"><div class="mines-grid" role="grid" aria-label="Spielfeld 5 mal 5"></div></div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Einsatz</div><div class="v" id="mr-bet">—</div></div>
          <div><div class="k">Multiplikator</div><div class="v" id="mr-mult">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="mr-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="mr-net">—</div></div>
          <div><div class="k">Juwelen</div><div class="v" id="mr-picks">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln &amp; Multiplikatoren</summary><div class="body" id="m-info"></div></details></div>
  </section>`);

  const grid = $('.mines-grid', el);
  const betIn = $('#m-bet', el);
  const countIn = $('#m-count', el);
  const mainBtn = $('#m-main', el);
  const randBtn = $('#m-random', el);
  let busy = false;
  let shownEnd = null; // last finished round, kept on the board until the next start

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Mines</h1><p class="muted" style="margin-top:8px">Mines gibt es in der Online-Version von Lumora, weil der Server die Minen verdeckt platziert. So kann niemand im Browser nachsehen, wo sie liegen.</p><p style="margin-top:14px"><a class="btn primary" href="#plinko">Plinko spielen</a></p></section>`;
    return { el, destroy() {} };
  }

  for (let i = 0; i < MINES_TILES; i++) {
    grid.append(h(`<button type="button" class="tile" data-tile="${i}" role="gridcell" aria-label="Feld ${i + 1}"><span class="face"></span></button>`));
  }
  const tiles = $$('.tile', grid);

  const s = acc.state.settings;
  betIn.value = centsToInput(Math.max(MIN_BET, s.bet || 100));
  countIn.value = String(Number.isInteger(s.mines) ? s.mines : 3);

  const game = () => acc.mines;
  const bet = () => parseMoney(betIn.value);
  const mines = () => +countIn.value;

  function betError(b) {
    if (!Number.isFinite(b)) return 'Bitte einen gültigen Betrag eingeben.';
    if (b < MIN_BET) return 'Mindesteinsatz: 0,10 $';
    if (b > MAX_BET) return 'Höchsteinsatz: 1.000.000 $';
    if (b > acc.shownBalance) return 'Nicht genug Guthaben.';
    return '';
  }

  // ---------- rendering ----------
  function renderBoard() {
    const g = game();
    const end = shownEnd;
    tiles.forEach((t, i) => {
      const face = t.firstChild;
      let cls = 'tile';
      let html = '';
      if (g) {
        if (g.picks.includes(i)) { cls += ' gem open'; html = GEM; } else cls += ' live';
      } else if (end) {
        const picked = end.picks.includes(i), mine = end.mineTiles.includes(i);
        if (mine) { cls += ' mine open'; html = MINE; if (end.tile === i) cls += ' boom'; else cls += ' dim'; }
        else { cls += ' gem open'; html = GEM; if (!picked) cls += ' dim'; }
      }
      if (t.className !== cls) t.className = cls;
      if (face.innerHTML !== html) face.innerHTML = html;
      t.disabled = !g || g.picks.includes(i) || busy;
    });
  }

  function renderControls() {
    const g = game();
    const m = g ? g.mines : mines();
    const picks = g ? g.picks.length : 0;
    $('#m-label', el).textContent = `${m} ${m === 1 ? 'Mine' : 'Minen'} · ${safeTiles(m)} Juwelen`;
    $('#m-gems', el).textContent = g ? `${safeTiles(m) - picks} Juwelen übrig` : `${safeTiles(m)} Juwelen`;
    $('#m-cur', el).textContent = g && picks ? fmtMult(g.m) : '—';
    const next = picks < safeTiles(m) ? minesM100(m, picks + 1) : null;
    $('#m-next', el).textContent = next ? fmtMult(next) : '—';
    $('#m-chance', el).textContent = next ? `${(minesSafeChance(m, picks) * 100).toFixed(1).replace('.', ',')} %` : '—';
    $$('[data-bet], .quick button, #m-bet, #m-count', el).forEach((i) => { i.disabled = !!g || busy; });
    $$('[data-mines]', el).forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.mines === m)));
    if (g) {
      mainBtn.textContent = picks ? `Auszahlen ${fmtMoney(payoutFor(g.bet, g.m))}` : 'Wähle ein Feld';
      mainBtn.disabled = busy || !picks;
      mainBtn.classList.add('cashout');
    } else {
      mainBtn.textContent = 'Spiel starten';
      mainBtn.disabled = busy;
      mainBtn.classList.remove('cashout');
    }
    randBtn.hidden = !g;
    randBtn.disabled = busy;
    refreshBet();
  }

  function refreshBet() {
    const g = game();
    const b = bet();
    const e = g ? '' : Number.isFinite(b) && b > 0 ? betError(b) : (betIn.value.trim() ? 'Bitte einen gültigen Betrag eingeben.' : '');
    $('#m-bet-err', el).textContent = e;
    betIn.classList.toggle('err', !!e);
    $('#m-bet-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
  }

  function renderInfo() {
    const m = game() ? game().mines : mines();
    const n = safeTiles(m);
    const cells = Array.from({ length: n }, (_, k) => k + 1);
    $('#m-info', el).innerHTML = `
      <p>Wähle Einsatz und Anzahl der Minen und starte das Spiel. Unter den 25 Feldern liegen die Minen verdeckt, alle anderen Felder sind Juwelen. Jedes aufgedeckte Juwel erhöht deinen Multiplikator. Du kannst jederzeit auszahlen: <b>Auszahlung = Einsatz × aktueller Multiplikator</b>. Deckst du eine Mine auf, ist der Einsatz verloren. Findest du alle Juwelen, wird automatisch ausgezahlt.</p>
      <p>Die Minen legt der Server mit einem kryptografischen Zufallsgenerator fest, bevor du das erste Feld aufdeckst. Ihre Lage wird erst am Ende der Runde gezeigt. Der Multiplikator entspricht den fairen Quoten abzüglich 1 % (Auszahlungsquote rund 99 %, auf zwei Nachkommastellen abgerundet), höchstens 1.000.000×. Eine laufende Runde bleibt gespeichert, auch wenn du die Seite schließt.</p>
      <h3>${m} ${m === 1 ? 'Mine' : 'Minen'}: Multiplikator nach Anzahl Juwelen</h3>
      <div class="ptable"><table><tr><th>Juwelen</th>${cells.map((k) => `<td>${k}</td>`).join('')}</tr>
      <tr><th>Multiplikator</th>${cells.map((k) => `<td>${fmtMult(minesM100(m, k))}</td>`).join('')}</tr></table></div>`;
  }

  function showResult(res) {
    const r = res.round;
    const net = r.pay - r.bet;
    $('#mr-bet', el).textContent = fmtMoney(r.bet);
    $('#mr-mult', el).textContent = fmtMult(r.m);
    $('#mr-pay', el).textContent = fmtMoney(r.pay);
    const n = $('#mr-net', el);
    n.textContent = fmtSigned(net);
    n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    $('#mr-picks', el).textContent = `${r.picks} von ${safeTiles(r.mines)}`;
    const bar = $('.result-bar', el);
    bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    if (!res.lost && r.m >= 1000) {
      const o = h(`<div class="big-win"><div class="m"></div><div class="p"></div></div>`);
      o.querySelector('.m').textContent = fmtMult(r.m);
      o.querySelector('.p').textContent = `${fmtSigned(net)} gewonnen`;
      $('.mines-stage', el).append(o);
      setTimeout(() => o.remove(), 2300);
    }
    if (res.lost) { grid.classList.remove('shake'); void grid.offsetWidth; grid.classList.add('shake'); }
  }

  function renderAll() { renderBoard(); renderControls(); }

  // ---------- actions ----------
  async function run(action, body) {
    if (busy) return null;
    busy = true;
    renderAll();
    try {
      return await acc.minesAction(action, body);
    } catch (err) {
      toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad');
      if (err.code === 'nogame' || err.code === 'active' || err.code === 'picked') await acc.refresh().catch(() => {});
      return null;
    } finally {
      busy = false;
      renderAll();
    }
  }

  async function start() {
    const b = bet();
    const e = betError(b);
    if (e) { refreshBet(); toast(e, 'bad'); betIn.focus(); return; }
    shownEnd = null;
    const data = await run('start', { bet: b, mines: mines() });
    if (data) {
      sfx.click();
      for (const k of ['bet', 'mines']) {
        const v = k === 'bet' ? b : mines();
        if (acc.state.settings[k] !== v) acc.setSetting(k, v);
      }
      renderInfo();
    }
  }

  async function reveal(tile) {
    const g = game();
    if (!g || g.picks.includes(tile)) return;
    tiles[tile].classList.add('pending');
    const data = await run('reveal', { id: g.id, tile });
    tiles[tile].classList.remove('pending');
    if (!data) return;
    if (data.result) {
      shownEnd = data.result;
      renderAll();
      showResult(data.result);
      if (data.result.lost) sfx.land(0); else { sfx.land(data.result.round.m / 100); toast(`Alle Juwelen gefunden: ${fmtSigned(data.result.round.pay - data.result.round.bet)}`, 'gold'); }
    } else {
      sfx.pin(0.6);
      tiles[tile].classList.add('pop');
    }
  }

  async function cashout() {
    const g = game();
    if (!g) return;
    const data = await run('cashout', { id: g.id });
    if (data && data.result) {
      shownEnd = data.result;
      renderAll();
      showResult(data.result);
      sfx.land(data.result.round.m / 100);
    }
  }

  function randomTile() {
    const g = game();
    if (!g) return;
    const free = tiles.map((_, i) => i).filter((i) => !g.picks.includes(i));
    reveal(free[Math.floor(Math.random() * free.length)]);
  }

  function setBet(c) {
    c = Math.max(MIN_BET, Math.min(MAX_BET, Math.round(c)));
    betIn.value = centsToInput(c);
    refreshBet();
  }

  // ---------- events ----------
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.tile !== undefined) reveal(+t.dataset.tile);
    else if (t === mainBtn) (game() ? cashout() : start());
    else if (t === randBtn) randomTile();
    else if (t.dataset.mines) { countIn.value = t.dataset.mines; shownEnd = null; renderAll(); renderInfo(); }
    else if (t.dataset.bet) {
      const b = bet();
      const base = Number.isFinite(b) ? b : MIN_BET;
      setBet(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, acc.shownBalance)));
    } else if (t.dataset.q) setBet(t.dataset.q === 'max' ? Math.max(MIN_BET, acc.shownBalance) : +t.dataset.q);
  });
  countIn.addEventListener('change', () => { shownEnd = null; renderAll(); renderInfo(); });
  betIn.addEventListener('input', refreshBet);
  betIn.addEventListener('blur', () => { const b = bet(); if (Number.isFinite(b) && b > 0) betIn.value = centsToInput(b); });
  betIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!game()) start(); } });

  const off = acc.on((type) => { if (type === 'change' && !busy) renderAll(); });

  // A round still running (e.g. after closing the page) continues here.
  const g0 = game();
  if (g0) { betIn.value = centsToInput(g0.bet); countIn.value = String(g0.mines); }
  renderAll();
  renderInfo();
  return { el, destroy() { off(); } };
}
