// Lostopf: the daily draw. A glass jar full of tickets with the buyers'
// names; sales 08:00–16:00, the server draws one ticket at 16:00.
import { GameError } from '../account.js';
import { h, $, $$, esc, fmtMoney, toast } from '../ui.js';
import { sfx } from '../sound.js';

const COLORS = ['#ffd23f', '#ff5c8a', '#3df5b2', '#8ff0ff', '#b98cff', '#ff9a3d', '#7c9cff', '#5ff7c4'];
const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const hh = Math.floor(s / 3600), mm = Math.floor((s % 3600) / 60), ss = s % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
};
const dayLabel = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
// stable pseudo-random numbers per ticket, so the pile does not jump around
const rnd = (n, k) => { const x = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

const JAR = `<svg class="lt-glass" viewBox="0 0 300 360" aria-hidden="true"><defs>
  <linearGradient id="lt-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#bfe6ff" stop-opacity=".28"/><stop offset=".18" stop-color="#ffffff" stop-opacity=".12"/><stop offset=".7" stop-color="#bfe6ff" stop-opacity=".06"/><stop offset="1" stop-color="#bfe6ff" stop-opacity=".25"/></linearGradient>
  <linearGradient id="lt-lid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#ffc21a"/><stop offset="1" stop-color="#b8740a"/></linearGradient></defs>
  <path d="M70 52h160v18c0 8 34 26 34 70v170c0 26-20 42-46 42H82c-26 0-46-16-46-42V140c0-44 34-62 34-70z" fill="url(#lt-g)" stroke="#d9f1ff" stroke-opacity=".55" stroke-width="4"/>
  <path d="M58 150c0-26 14-44 28-52M58 190v110" stroke="#fff" stroke-opacity=".5" stroke-width="7" stroke-linecap="round" fill="none"/>
  <rect x="60" y="18" width="180" height="40" rx="12" fill="url(#lt-lid)" stroke="#7a4a00" stroke-width="4"/>
  <path d="M74 30h152" stroke="#fff6c4" stroke-width="5" stroke-linecap="round" opacity=".8"/></svg>`;

export async function fetchLottery(app) {
  try { return await app.account.lottery(); } catch { return null; }
}

// ---------------------------------------------------------------- lobby banner
export function lotteryBanner(app) {
  const el = h(`<a class="lt-banner" href="#lottery" aria-label="Lostopf">
    <div class="lt-b-art" aria-hidden="true"><div class="lt-b-jar">${JAR}<div class="lt-b-slips">${Array.from({ length: 7 }, (_, i) => `<i style="--c:${COLORS[i % COLORS.length]};--r:${(rnd(i, 1) - 0.5) * 70}deg;left:${18 + rnd(i, 2) * 52}%;bottom:${8 + (i % 3) * 13 + rnd(i, 3) * 6}%"></i>`).join('')}</div></div></div>
    <div class="lt-b-text"><span class="lt-b-kicker">🎟️ Täglicher Lostopf</span><b class="lt-b-title">Ziehung um 16:00 Uhr</b><span class="lt-b-sub" data-sub>…</span></div>
    <div class="lt-b-pot"><span>Im Topf</span><b data-pot>—</b></div>
    <span class="btn primary lt-b-btn" data-btn>Lose kaufen</span>
    <div class="lt-b-shine" aria-hidden="true"></div>
  </a>`);
  let L = null, alive = true;
  function paint() {
    if (!L) return;
    const now = app.account.serverNow();
    const sub = $('[data-sub]', el), btn = $('[data-btn]', el);
    $('[data-pot]', el).textContent = fmtMoney(L.pot);
    if (L.phase === 'open') {
      sub.textContent = `Ziehung in ${clock(L.drawAt - now)} · ${L.sold}/${L.max} Lose verkauft`;
      btn.textContent = L.mine ? `Deine Lose: ${L.mine}` : 'Lose kaufen';
    } else {
      const first = !L.last;
      sub.textContent = first ? `Startet ${dayLabel(L.day)} um 8:00 Uhr · bis zu 1.000 $ gratis im Topf` : `Gewonnen hat ${L.last.winner || 'niemand'}${L.last.winner ? ` (${fmtMoney(L.last.prize)})` : ''} · nächster Verkauf ab 8:00 Uhr`;
      $('.lt-b-title', el).textContent = first ? 'Der Lostopf kommt!' : 'Ziehung um 16:00 Uhr';
      btn.textContent = 'Ansehen';
    }
  }
  fetchLottery(app).then((x) => { if (alive) { L = x; paint(); } });
  const iv = setInterval(paint, 1000);
  return { el, destroy() { alive = false; clearInterval(iv); } };
}

// ---------------------------------------------------------------- page
export function renderLottery(app) {
  const acc = app.account;
  const el = h(`<section class="lottery-view" aria-label="Lostopf">
    <div class="lt-hero card">
      <div class="lt-hero-text">
        <span class="lt-kicker">🎟️ Täglicher Lostopf</span>
        <h1>Lostopf</h1>
        <p class="muted" id="lt-when">…</p>
        <div class="lt-count"><span id="lt-count-label">Ziehung in</span><b id="lt-count">--:--:--</b></div>
      </div>
      <div class="lt-stage" id="lt-stage">
        <div class="lt-jar" id="lt-jar">${JAR}<div class="lt-slips" id="lt-slips"></div>
          <div class="lt-label"><span>Im Topf</span><b id="lt-pot">—</b></div></div>
        <div class="lt-sparkles" aria-hidden="true">${'<i></i>'.repeat(10)}</div>
      </div>
    </div>
    <div class="lt-grid">
      <div class="card pad lt-buy">
        <h2>Lose kaufen</h2>
        <div class="lt-stats">
          <div><span>Preis pro Los</span><b id="lt-price">—</b></div>
          <div><span>Grundgewinn heute</span><b id="lt-base">—</b></div>
          <div><span>Deine Lose</span><b id="lt-mine">—</b></div>
        </div>
        <div class="lt-sold"><div class="lt-sold-bar"><i id="lt-sold-bar"></i></div><span id="lt-sold">—</span></div>
        <div class="lt-stepper"><button type="button" class="btn" data-step="-1" aria-label="Weniger">−</button><b id="lt-n">1</b><button type="button" class="btn" data-step="1" aria-label="Mehr">+</button></div>
        <button type="button" class="btn primary big send" id="lt-buy">Los kaufen</button>
        <p class="muted lt-chance" id="lt-chance"></p>
      </div>
      <div class="card pad lt-side">
        <h2>Lose im Topf</h2>
        <div class="lt-names" id="lt-names"></div>
        <div class="lt-last" id="lt-last"></div>
      </div>
    </div>
    <div class="info"><details><summary>So funktioniert der Lostopf</summary><div class="body" id="lt-rules"></div></details></div>
  </section>`);
  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Lostopf</h1><p class="muted" style="margin-top:8px">Den Lostopf gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }
  let L = null, n = 1, busy = false, alive = true, drawing = false, shownSlips = null;

  function slips() {
    const box = $('#lt-slips', el);
    const key = L.tickets.map((t) => t.no + t.name).join('|');
    if (key === shownSlips) return;
    const old = shownSlips ? shownSlips.split('|').length : 0; // tickets shown before (for the drop-in animation)
    shownSlips = key;
    // a pile from the bottom up: rows of 5, a little random tilt and offset
    box.innerHTML = L.tickets.map((t, i) => {
      const row = Math.floor(i / 5), col = i % 5;
      const x = 6 + col * 18 + (rnd(t.no, 1) - 0.5) * 8 + (row % 2) * 7;
      const y = 4 + row * 9.5 + rnd(t.no, 2) * 4;
      return `<div class="lt-slip${t.mine ? ' mine' : ''}${old && i >= old ? ' new' : ''}" style="--c:${COLORS[t.no % COLORS.length]};--r:${(rnd(t.no, 3) - 0.5) * 50}deg;left:${Math.min(70, x)}%;bottom:${y}%;animation-delay:${(i % 7) * -0.4}s"><span>#${t.no}</span>${esc(t.name)}</div>`;
    }).join('');
  }
  function paint() {
    if (!L) return;
    const now = acc.serverNow();
    $('#lt-pot', el).textContent = fmtMoney(L.pot);
    $('#lt-price', el).textContent = fmtMoney(L.price);
    $('#lt-base', el).textContent = fmtMoney(L.base);
    $('#lt-mine', el).textContent = `${L.mine} / ${L.perUser}`;
    $('#lt-sold', el).textContent = `${L.sold} von ${L.max} Losen verkauft`;
    $('#lt-sold-bar', el).style.width = `${(L.sold / L.max) * 100}%`;
    const left = Math.min(L.perUser - L.mine, L.max - L.sold);
    n = Math.max(1, Math.min(n, Math.max(1, left)));
    $('#lt-n', el).textContent = String(n);
    const buy = $('#lt-buy', el);
    const open = L.phase === 'open';
    buy.disabled = !open || left <= 0 || busy || drawing;
    buy.textContent = !open ? (L.phase === 'before' ? 'Verkauf ab 8:00 Uhr' : 'Verkauf beendet') : left <= 0 ? (L.sold >= L.max ? 'Ausverkauft' : 'Maximum erreicht') : `${n} ${n === 1 ? 'Los' : 'Lose'} kaufen · ${fmtMoney(n * L.price)}`;
    $$('[data-step]', el).forEach((b) => { b.disabled = !open || left <= 1 || busy; });
    const myChance = L.sold ? L.mine / L.sold : 0;
    $('#lt-chance', el).textContent = L.mine ? `Deine Gewinnchance gerade: ${(myChance * 100).toFixed(1).replace('.', ',')} % (${L.mine} von ${L.sold} Losen)` : 'Jedes Los hat die gleiche Chance. Wer mehr Lose hat, hat mehr Chancen.';
    // countdown
    const label = $('#lt-count-label', el), cnt = $('#lt-count', el);
    if (drawing) { label.textContent = 'Ziehung läuft …'; cnt.textContent = '🎲'; }
    else if (L.phase === 'before') { label.textContent = 'Verkauf startet in'; cnt.textContent = clock(L.opensAt - now); }
    else { label.textContent = 'Ziehung in'; cnt.textContent = clock(L.drawAt - now); }
    $('#lt-when', el).textContent = `${dayLabel(L.day)} · Lose von 8:00 bis 16:00 Uhr · Ziehung um 16:00 Uhr`;
    // names
    const byName = new Map();
    for (const t of L.tickets) byName.set(t.name, (byName.get(t.name) || 0) + 1);
    $('#lt-names', el).innerHTML = byName.size ? [...byName].sort((a, b) => b[1] - a[1]).map(([nm, c]) => `<span class="lt-name">${esc(nm)}<b>${c}×</b></span>`).join('') : '<p class="muted">Noch keine Lose im Topf. Sei der Erste!</p>';
    $('#lt-last', el).innerHTML = L.last ? (L.last.winner
      ? `<span class="muted">Letzte Ziehung (${dayLabel(L.last.day)})</span><b>🏆 ${esc(L.last.winner)}</b><span>hat mit Los #${L.last.no} <b class="gold">${fmtMoney(L.last.prize)}</b> gewonnen</span>`
      : `<span class="muted">Letzte Ziehung (${dayLabel(L.last.day)})</span><b>Kein Los verkauft, niemand hat gewonnen.</b>`) : '';
    slips();
    // the draw time passed while the page is open: show the draw
    if (!drawing && L.phase === 'open' && now >= L.drawAt) runDraw();
  }
  function rules() {
    $('#lt-rules', el).innerHTML = `<p>Jeden Tag von <b>8:00 bis 16:00 Uhr</b> kannst du Lose für je <b>${fmtMoney(L.price)}</b> kaufen. Jeder darf höchstens <b>${L.perUser} Lose</b> am Tag haben, insgesamt gibt es <b>${L.max} Lose</b> pro Tag. Auf jedem Los steht dein Name.</p>
      <p>Im Topf liegt jeden Tag ein zufälliger <b>Grundgewinn zwischen 100 $ und 1.000 $</b>, der von niemandem kommt, dazu alles Geld aus den verkauften Losen. Um <b>16:00 Uhr</b> zieht der Server mit einem kryptografischen Zufallsgenerator genau ein Los. Wer darauf steht, bekommt den ganzen Topf. Die Ziehung passiert automatisch, auch wenn du gerade nicht online bist.</p>`;
  }
  async function load() { const x = await fetchLottery(app); if (x && alive) { const first = !L; L = x; if (first) rules(); paint(); } return x; }

  async function runDraw() {
    drawing = true;
    const jar = $('#lt-jar', el);
    jar.classList.add('shaking');
    sfx.click();
    const day = L.day;
    let res = null;
    for (let i = 0; i < 20 && alive; i++) {
      await new Promise((r) => setTimeout(r, 1500));
      const x = await fetchLottery(app);
      if (x && x.last && x.last.day === day) { res = x; break; }
    }
    if (!alive) return;
    jar.classList.remove('shaking');
    if (res && res.last.winner) {
      const pop = h(`<div class="lt-winner"><div class="lt-winner-slip"><span>Los #${res.last.no}</span><b>${esc(res.last.winner)}</b><em>${fmtMoney(res.last.prize)}</em></div></div>`);
      $('#lt-stage', el).append(pop);
      confetti();
      sfx.bonus();
      setTimeout(() => pop.classList.add('out'), 7000);
      setTimeout(() => pop.remove(), 7600);
    }
    drawing = false;
    if (res) { L = res; shownSlips = null; paint(); }
  }
  function confetti() {
    const box = h('<div class="lt-confetti" aria-hidden="true"></div>');
    box.innerHTML = Array.from({ length: 60 }, (_, i) => `<i style="left:${rnd(i, 7) * 100}%;--c:${COLORS[i % COLORS.length]};animation-delay:${rnd(i, 8) * 0.6}s;--x:${(rnd(i, 9) - 0.5) * 200}px"></i>`).join('');
    $('#lt-stage', el).append(box);
    setTimeout(() => box.remove(), 3500);
  }

  el.addEventListener('click', async (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled || !L) return;
    if (t.dataset.step) { n += +t.dataset.step; paint(); return; }
    if (t.id === 'lt-buy') {
      busy = true; paint();
      try {
        const got = await acc.buyTickets(n);
        sfx.bonus(); toast(`${got} ${got === 1 ? 'Los' : 'Lose'} im Topf. Viel Glück um 16:00 Uhr!`, 'gold');
        $('#lt-jar', el).classList.remove('bump'); void $('#lt-jar', el).offsetWidth; $('#lt-jar', el).classList.add('bump');
      } catch (err) { toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad'); }
      busy = false; n = 1;
      await load();
    }
  });
  const iv = setInterval(paint, 1000);
  const poll = setInterval(() => { if (!document.hidden && !drawing) load(); }, 15000);
  load();
  return { el, destroy() { alive = false; clearInterval(iv); clearInterval(poll); } };
}
