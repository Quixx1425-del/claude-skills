// Tower: climb 9 floors by picking a safe door on each floor. Every floor
// raises the multiplier; cash out any time, a trap loses the bet. The server
// places the traps and books every step, the page only shows its answers.
import { TOWER_FLOORS, TOWER_DIFFS, towerM100, towerChance, validDiff } from '../tower-engine.js';
import { fmtMult, payoutFor } from '../plinko-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, fmtMoney, fmtSigned, parseMoney, centsToInput, toast } from '../ui.js';
import { sfx } from '../sound.js';

const GEM = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M14 8h20l9 11-19 22L5 19z" fill="#3df5b2"/><path d="M14 8h20l9 11H5z" fill="#8dffd6"/><path d="M5 19h38L24 41z" fill="#1fcf8f"/><path d="M17 19l7-11 7 11-7 22z" fill="#5ff7c4" opacity=".9"/><path d="M17 19h14l-7 22z" fill="#2ee3a2"/></svg>`;
const TRAP = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 5c-10 0-17 7-17 16 0 6 3 10 7 12v6c0 2 1.5 3 3 3h14c1.5 0 3-1 3-3v-6c4-2 7-6 7-12 0-9-7-16-17-16z" fill="#ffe3ea"/><circle cx="17" cy="22" r="5" fill="#2a0d18"/><circle cx="31" cy="22" r="5" fill="#2a0d18"/><path d="M24 27l-3 5h6z" fill="#2a0d18"/><path d="M19 37v5M24 37v5M29 37v5" stroke="#c9a3ae" stroke-width="2"/></svg>`;
const DIFF_KEYS = Object.keys(TOWER_DIFFS);

export function renderTower(app) {
  const acc = app.account;
  const el = h(`<section class="tower-view" aria-label="Tower">
    <div class="game-layout">
      <aside class="controls">
        <div class="field">
          <div class="label-row"><label for="t-bet">Einsatz</label><span class="muted" id="t-bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="t-bet" inputmode="decimal" autocomplete="off" spellcheck="false"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="quick"><button type="button" data-q="100">1 $</button><button type="button" data-q="1000">10 $</button><button type="button" data-q="10000">100 $</button><button type="button" data-q="max">Max</button></div>
          <div class="err-text" id="t-bet-err" aria-live="polite"></div>
        </div>
        <div class="field"><label>Schwierigkeit</label>
          <div class="tw-diffs" role="group" aria-label="Schwierigkeit">${DIFF_KEYS.map((k) => `<button type="button" data-diff="${k}">${TOWER_DIFFS[k].label}<small>${TOWER_DIFFS[k].cols - TOWER_DIFFS[k].traps} von ${TOWER_DIFFS[k].cols}</small></button>`).join('')}</div></div>
        <button type="button" class="btn primary big send" id="t-main">Spiel starten</button>
        <button type="button" class="btn" id="t-random" hidden>Zufällige Tür wählen</button>
        <div class="kv"><span>Aktueller Multiplikator</span><b id="t-cur">—</b></div>
        <div class="kv"><span>Nächste Etage</span><b id="t-next">—</b></div>
        <div class="kv"><span>Chance je Etage</span><b id="t-chance">—</b></div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill" id="t-label"></span><span class="pill" style="color:var(--gold)">Demo-Geld</span></div>
        <div class="tw-stage"><div class="tw-tower" id="t-tower"></div></div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Einsatz</div><div class="v" id="tr-bet">—</div></div>
          <div><div class="k">Multiplikator</div><div class="v" id="tr-mult">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="tr-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="tr-net">—</div></div>
          <div><div class="k">Etagen</div><div class="v" id="tr-floors">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln &amp; Multiplikatoren</summary><div class="body" id="t-info"></div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Tower</h1><p class="muted" style="margin-top:8px">Tower gibt es in der Online-Version von Lumora, weil der Server die Fallen verdeckt platziert.</p></section>`;
    return { el, destroy() {} };
  }

  const tower = $('#t-tower', el), betIn = $('#t-bet', el), mainBtn = $('#t-main', el), randBtn = $('#t-random', el);
  const s = acc.state.settings;
  let diff = validDiff(s.towerDiff) ? s.towerDiff : 'medium';
  let busy = false, shownEnd = null, pendingCol = null;
  betIn.value = centsToInput(Math.max(MIN_BET, s.bet || 100));

  const game = () => acc.tower;
  const bet = () => parseMoney(betIn.value);
  const curDiff = () => (game() ? game().diff : shownEnd ? shownEnd.round.diff : diff);
  function betError(b) {
    if (!Number.isFinite(b)) return 'Bitte einen gültigen Betrag eingeben.';
    if (b < MIN_BET) return 'Mindesteinsatz: 0,10 $';
    if (b > MAX_BET) return 'Höchsteinsatz: 1.000.000 $';
    if (b > acc.shownBalance) return 'Nicht genug Guthaben.';
    return '';
  }

  // floors are drawn top (9) to bottom (1); floor index f = 0 is the lowest
  function renderTower() {
    const g = game(), end = shownEnd, d = TOWER_DIFFS[curDiff()];
    const picks = g ? g.picks : end ? end.picks : [];
    const level = g ? g.picks.length : -1;
    let html = '';
    for (let f = TOWER_FLOORS - 1; f >= 0; f--) {
      const active = g && f === level && !busy;
      const passed = f < picks.length && !(end && end.lost && f === picks.length - 1);
      let row = `<div class="tw-row${g && f === level ? ' current' : ''}${passed ? ' passed' : ''}"><span class="tw-m">${fmtMult(towerM100(curDiff(), f + 1))}</span><div class="tw-doors" style="--cols:${d.cols}">`;
      for (let c = 0; c < d.cols; c++) {
        let cls = 'tw-door', face = '';
        const picked = picks[f] === c;
        if (end && f < end.traps.length) {
          const trap = end.traps[f].includes(c);
          if (trap) { cls += ' trap open'; face = TRAP; if (picked && end.lost && f === picks.length - 1) cls += ' boom'; else cls += ' dim'; }
          else { cls += ' safe open'; face = GEM; if (!picked) cls += ' dim'; }
        } else if (picked && f < picks.length) { cls += ' safe open'; face = GEM; }
        else if (active) cls += ' live';
        if (pendingCol === c && g && f === level) cls += ' pending';
        row += `<button type="button" class="${cls}" data-col="${c}" data-floor="${f}" ${active ? '' : 'disabled'} aria-label="Etage ${f + 1}, Tür ${c + 1}"><span class="face">${face}</span></button>`;
      }
      html += row + '</div></div>';
    }
    tower.innerHTML = html;
  }

  function renderControls() {
    const g = game(), dk = curDiff(), d = TOWER_DIFFS[dk];
    const floors = g ? g.picks.length : 0;
    $('#t-label', el).textContent = `${d.label} · ${d.cols} Türen, ${d.traps} ${d.traps === 1 ? 'Falle' : 'Fallen'} je Etage`;
    $('#t-cur', el).textContent = g && floors ? fmtMult(g.m) : '—';
    $('#t-next', el).textContent = floors < TOWER_FLOORS ? fmtMult(towerM100(dk, floors + 1)) : '—';
    $('#t-chance', el).textContent = `${(towerChance(dk) * 100).toFixed(1).replace('.', ',')} %`;
    $$('[data-bet], .quick button, #t-bet, [data-diff]', el).forEach((i) => { i.disabled = !!g || busy; });
    $$('[data-diff]', el).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.diff === (g ? g.diff : diff))));
    if (g) {
      mainBtn.textContent = floors ? `Auszahlen ${fmtMoney(payoutFor(g.bet, g.m))}` : 'Wähle eine Tür';
      mainBtn.disabled = busy || !floors;
      mainBtn.classList.add('cashout');
    } else {
      mainBtn.textContent = 'Spiel starten';
      mainBtn.disabled = busy;
      mainBtn.classList.remove('cashout');
    }
    randBtn.hidden = !g; randBtn.disabled = busy;
    refreshBet();
  }
  function refreshBet() {
    const g = game(), b = bet();
    const e = g ? '' : Number.isFinite(b) && b > 0 ? betError(b) : (betIn.value.trim() ? 'Bitte einen gültigen Betrag eingeben.' : '');
    $('#t-bet-err', el).textContent = e;
    betIn.classList.toggle('err', !!e);
    $('#t-bet-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
  }
  function renderInfo() {
    const dk = curDiff(), d = TOWER_DIFFS[dk];
    const fl = Array.from({ length: TOWER_FLOORS }, (_, i) => i + 1);
    $('#t-info', el).innerHTML = `
      <p>Wähle Einsatz und Schwierigkeit und starte das Spiel. Der Turm hat <b>9 Etagen</b>. Auf jeder Etage gibt es mehrere Türen, hinter einigen lauert eine Falle. Wählst du eine sichere Tür, steigst du eine Etage höher und dein Multiplikator wächst. Du kannst jederzeit auszahlen: <b>Auszahlung = Einsatz × aktueller Multiplikator</b>. Erwischst du eine Falle, ist der Einsatz verloren. Oben angekommen wird automatisch ausgezahlt.</p>
      <p>Schwierigkeiten: ${DIFF_KEYS.map((k) => `<b>${TOWER_DIFFS[k].label}</b> ${TOWER_DIFFS[k].cols} Türen / ${TOWER_DIFFS[k].traps} ${TOWER_DIFFS[k].traps === 1 ? 'Falle' : 'Fallen'}`).join(', ')}. Die Fallen legt der Server mit einem kryptografischen Zufallsgenerator fest, bevor du die erste Tür wählst, und zeigt sie erst am Ende. Pro Etage wird die faire Quote um 3 % gekürzt (Auszahlungsquote 97 % nach einer Etage, 76 % ganz oben).</p>
      <h3>${d.label}: Multiplikator nach Etagen</h3>
      <div class="ptable"><table><tr><th>Etage</th>${fl.map((k) => `<td>${k}</td>`).join('')}</tr>
      <tr><th>Multiplikator</th>${fl.map((k) => `<td>${fmtMult(towerM100(dk, k))}</td>`).join('')}</tr></table></div>`;
  }
  function showResult(res) {
    const r = res.round, net = r.pay - r.bet;
    $('#tr-bet', el).textContent = fmtMoney(r.bet);
    $('#tr-mult', el).textContent = r.m ? fmtMult(r.m) : '0×';
    $('#tr-pay', el).textContent = fmtMoney(r.pay);
    const n = $('#tr-net', el); n.textContent = fmtSigned(net); n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    $('#tr-floors', el).textContent = `${r.floors} von ${TOWER_FLOORS}`;
    const bar = $('.result-bar', el); bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    if (!res.lost && r.m >= 1000) {
      const o = h(`<div class="big-win"><div class="m"></div><div class="p"></div></div>`);
      o.querySelector('.m').textContent = fmtMult(r.m);
      o.querySelector('.p').textContent = `${fmtSigned(net)} gewonnen`;
      $('.tw-stage', el).append(o);
      setTimeout(() => o.remove(), 2300);
    }
    if (res.lost) { tower.classList.remove('shake'); void tower.offsetWidth; tower.classList.add('shake'); }
  }
  function renderAll() { renderTower(); renderControls(); }

  async function run(action, body) {
    if (busy) return null;
    busy = true; renderAll();
    try { return await acc.towerAction(action, body); } catch (err) {
      toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad');
      if (err.code === 'nogame' || err.code === 'active') await acc.refresh().catch(() => {});
      return null;
    } finally { busy = false; pendingCol = null; renderAll(); }
  }
  async function start() {
    const b = bet(), e = betError(b);
    if (e) { refreshBet(); toast(e, 'bad'); betIn.focus(); return; }
    shownEnd = null;
    const data = await run('start', { bet: b, diff });
    if (data) {
      sfx.click();
      if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
      if (acc.state.settings.towerDiff !== diff) acc.setSetting('towerDiff', diff);
      renderInfo();
    }
  }
  async function pick(col) {
    const g = game();
    if (!g) return;
    pendingCol = col;
    const data = await run('pick', { id: g.id, col });
    if (!data) return;
    if (data.result) {
      shownEnd = data.result; renderAll(); showResult(data.result);
      if (data.result.lost) sfx.land(0);
      else { sfx.land(data.result.round.m / 100); toast(`Ganz oben angekommen: ${fmtSigned(data.result.round.pay - data.result.round.bet)}`, 'gold'); }
    } else {
      sfx.pin(0.5 + g.picks.length * 0.06);
      const row = $$('.tw-row', tower)[TOWER_FLOORS - acc.tower.picks.length];
      const door = row && $$('.tw-door', row)[col];
      if (door) door.classList.add('pop');
    }
  }
  async function cashout() {
    const g = game();
    if (!g) return;
    const data = await run('cashout', { id: g.id });
    if (data && data.result) { shownEnd = data.result; renderAll(); showResult(data.result); sfx.land(data.result.round.m / 100); }
  }
  function setBet(c) { betIn.value = centsToInput(Math.max(MIN_BET, Math.min(MAX_BET, Math.round(c)))); refreshBet(); }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.col !== undefined) pick(+t.dataset.col);
    else if (t === mainBtn) (game() ? cashout() : start());
    else if (t === randBtn) { const g = game(); if (g) pick(Math.floor(Math.random() * TOWER_DIFFS[g.diff].cols)); }
    else if (t.dataset.diff) { diff = t.dataset.diff; shownEnd = null; renderAll(); renderInfo(); }
    else if (t.dataset.bet) {
      const b = bet(), base = Number.isFinite(b) ? b : MIN_BET;
      setBet(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, acc.shownBalance)));
    } else if (t.dataset.q) setBet(t.dataset.q === 'max' ? Math.max(MIN_BET, acc.shownBalance) : +t.dataset.q);
  });
  betIn.addEventListener('input', refreshBet);
  betIn.addEventListener('blur', () => { const b = bet(); if (Number.isFinite(b) && b > 0) betIn.value = centsToInput(b); });
  betIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!game()) start(); } });
  const off = acc.on((type) => { if (type === 'change' && !busy) renderAll(); });

  // A round still running (e.g. after closing the page) continues here.
  const g0 = game();
  if (g0) { betIn.value = centsToInput(g0.bet); diff = g0.diff; }
  renderAll(); renderInfo();
  return { el, destroy() { off(); } };
}
