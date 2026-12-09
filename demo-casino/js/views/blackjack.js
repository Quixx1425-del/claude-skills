// Blackjack against the bank. The server deals and books every step; the page
// animates the cards it gets back: dealing, drawing, the dealer's hidden card
// turning over and his draws one by one.
import { handTotal, rankOf, suitOf, RANKS, SUITS, RESULT_LABEL } from '../blackjack-engine.js';
import { fmtMult } from '../plinko-engine.js';
import { MIN_BET, MAX_BET, GameError } from '../account.js';
import { h, $, $$, esc, fmtMoney, fmtSigned, parseMoney, centsToInput, toast } from '../ui.js';
import { sfx } from '../sound.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cardEl(c, deal = true) {
  const el = h(`<div class="pcard${deal ? ' deal' : ''}${c === null ? ' back' : ''}"><div class="in"><div class="face"></div><div class="bk"></div></div></div>`);
  if (c !== null) setFace(el, c);
  return el;
}
function setFace(el, c) {
  const r = RANKS[rankOf(c)], s = SUITS[suitOf(c)], red = suitOf(c) === 1 || suitOf(c) === 2;
  el.classList.toggle('red', red);
  $('.face', el).innerHTML = `<span class="tl">${r}<i>${s}</i></span><span class="mid">${s}</span><span class="br">${r}<i>${s}</i></span>`;
}
function totalText(cards) {
  const known = cards.filter((c) => c !== null);
  if (!known.length) return '';
  const { total, soft } = handTotal(known);
  return soft && total < 21 && known.length > 1 ? `${total - 10} / ${total}` : String(total);
}

export function renderBlackjack(app) {
  const acc = app.account;
  const el = h(`<section class="bj-view" aria-label="Blackjack">
    <div class="game-layout">
      <aside class="controls">
        <div class="field">
          <div class="label-row"><label for="b-bet">Einsatz</label><span class="muted" id="b-bet-hint"></span></div>
          <div class="bet-row">
            <div class="wrap"><span>$</span><input class="input" id="b-bet" inputmode="decimal" autocomplete="off" spellcheck="false"></div>
            <button type="button" class="btn" data-bet="half" aria-label="Einsatz halbieren">½</button>
            <button type="button" class="btn" data-bet="double" aria-label="Einsatz verdoppeln">2×</button>
          </div>
          <div class="quick">
            <button type="button" data-q="100">1 $</button><button type="button" data-q="1000">10 $</button>
            <button type="button" data-q="10000">100 $</button><button type="button" data-q="max">Max</button>
          </div>
          <div class="err-text" id="b-bet-err" aria-live="polite"></div>
        </div>
        <button type="button" class="btn primary big send" id="b-deal">Karten geben</button>
        <div class="bj-acts">
          <button type="button" class="btn big" data-act="hit">Karte</button>
          <button type="button" class="btn big" data-act="stand">Halten</button>
          <button type="button" class="btn" data-act="double">Verdoppeln</button>
          <button type="button" class="btn" data-act="split">Teilen</button>
        </div>
        <div class="kv"><span>Blackjack zahlt</span><b>3 : 2</b></div>
        <div class="kv"><span>Bank</span><b>zieht bis 16, hält ab 17</b></div>
        <div class="kv"><span>Auszahlungsquote</span><b>bis 99,5 %</b></div>
      </aside>
      <div class="board">
        <div class="board-top"><span class="pill" id="b-label">6 Decks · jede Runde neu gemischt</span><span class="pill" style="color:var(--gold)">Demo-Geld</span></div>
        <div class="bj-table">
          <div class="bj-shoe" aria-hidden="true"></div>
          <div class="bj-side dealer"><div class="bj-name">Bank <b data-dtotal></b></div><div class="bj-cards" data-dealer></div></div>
          <div class="bj-felt-text" aria-hidden="true"><span>BLACKJACK ZAHLT 3 : 2</span><small>Bank zieht bis 16 und hält ab 17</small></div>
          <div class="bj-hands" data-hands></div>
          <div class="bj-banner" data-banner hidden></div>
        </div>
        <div class="result-bar" aria-live="polite">
          <div><div class="k">Einsatz</div><div class="v" id="br-bet">—</div></div>
          <div><div class="k">Ergebnis</div><div class="v" id="br-res">—</div></div>
          <div><div class="k">Auszahlung</div><div class="v" id="br-pay">—</div></div>
          <div><div class="k">Gewinn / Verlust</div><div class="v" id="br-net">—</div></div>
          <div><div class="k">Multiplikator</div><div class="v" id="br-mult">—</div></div>
        </div>
      </div>
    </div>
    <div class="info"><details><summary>Spielregeln</summary><div class="body">
      <p>Ziel: näher an 21 als die Bank, ohne darüber zu kommen. Zahlenkarten zählen ihren Wert, Bube, Dame und König 10, das Ass 1 oder 11.</p>
      <p><b>Karte</b> zieht eine weitere Karte, <b>Halten</b> beendet deine Hand. <b>Verdoppeln</b>: Einsatz verdoppeln, genau eine Karte, dann ist die Hand fertig (auf die ersten zwei Karten, auch nach dem Teilen). <b>Teilen</b>: zwei gleichwertige Karten werden zu zwei Händen mit je einem Einsatz (einmal pro Runde; geteilte Asse bekommen je nur eine Karte).</p>
      <p>Die Bank zieht bis 16 und bleibt ab 17 stehen. Hat sie ein Ass oder eine Zehn offen, schaut sie sofort nach Blackjack. <b>Blackjack</b> (Ass + Zehnerkarte als erste zwei Karten) zahlt <b>3 : 2</b>, ein normaler Sieg 1 : 1, Gleichstand gibt den Einsatz zurück. 21 nach dem Teilen zählt nicht als Blackjack.</p>
      <p>Gespielt wird mit 6 Kartendecks, die der Server für jede Runde neu mischt. Deck und verdeckte Bankkarte bleiben auf dem Server, bis die Runde vorbei ist. Mit der besten Spielweise liegt die Auszahlungsquote bei etwa 99,5 %.</p>
    </div></details></div>
  </section>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Blackjack</h1><p class="muted" style="margin-top:8px">Blackjack gibt es in der Online-Version von Lumora, weil der Server die Karten mischt und verdeckt hält.</p><p style="margin-top:14px"><a class="btn primary" href="#plinko">Plinko spielen</a></p></section>`;
    return { el, destroy() {} };
  }

  const betIn = $('#b-bet', el), dealBtn = $('#b-deal', el);
  const dealerBox = $('[data-dealer]', el), handsBox = $('[data-hands]', el), banner = $('[data-banner]', el);
  let busy = false, alive = true;
  let view = null;   // what the table shows: { dealer: [cards|null], hands: [{ cards: [], ... }] }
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
    const s = acc.blackjack, running = !!s && !s.over;
    const b = bet();
    const e = running ? '' : Number.isFinite(b) && b > 0 ? betError(b) : (betIn.value.trim() ? 'Bitte einen gültigen Betrag eingeben.' : '');
    $('#b-bet-err', el).textContent = e;
    betIn.classList.toggle('err', !!e);
    $('#b-bet-hint', el).textContent = `Guthaben ${fmtMoney(acc.shownBalance)}`;
    dealBtn.hidden = running;
    dealBtn.disabled = busy;
    $('.bj-acts', el).hidden = !running;
    for (const btn of $$('[data-act]', el)) btn.disabled = busy || !running || !s.can[btn.dataset.act];
    $$('[data-bet], .quick button, #b-bet', el).forEach((i) => { i.disabled = running || busy; });
    const cur = running ? s.hands[s.active] : null;
    $('[data-act="double"]', el).innerHTML = 'Verdoppeln' + (cur && s.can.double ? `<small>+${esc(fmtMoney(cur.bet))}</small>` : '');
    $('[data-act="split"]', el).innerHTML = 'Teilen' + (cur && s.can.split ? `<small>+${esc(fmtMoney(cur.bet))}</small>` : '');
  }

  // ---------- table ----------
  function handBox(i) {
    let box = handsBox.children[i];
    if (!box) {
      box = h(`<div class="bj-hand"><div class="bj-cards"></div><div class="bj-name"><b data-total></b><span data-hbet></span></div><div class="bj-res" data-res></div></div>`);
      handsBox.append(box);
    }
    return box;
  }
  function setTotals(s) {
    $('[data-dtotal]', el).textContent = view.dealer.length ? totalText(view.dealer) : '';
    view.hands.forEach((hd, i) => {
      const box = handBox(i);
      $('[data-total]', box).textContent = totalText(hd.cards);
      const hs = s && s.hands[i];
      $('[data-hbet]', box).textContent = hs ? fmtMoney(hs.bet) + (hs.doubled ? ' · verdoppelt' : '') : '';
      box.classList.toggle('active', !!s && !s.over && s.active === i && s.hands.length > 1);
      const t = handTotal(hd.cards.filter((c) => c !== null)).total;
      box.classList.toggle('bust', t > 21);
    });
  }
  function clearTable() {
    dealerBox.innerHTML = ''; handsBox.innerHTML = ''; banner.hidden = true; $('.bj-table', el).classList.remove('ended');
    view = { dealer: [], hands: [] };
  }
  // draw the whole state at once (after a reload)
  function drawStatic(s) {
    clearTable();
    for (const c of s.dealer) { dealerBox.append(cardEl(c, false)); view.dealer.push(c); }
    s.hands.forEach((hs, i) => {
      const box = handBox(i);
      view.hands[i] = { cards: hs.cards.slice() };
      for (const c of hs.cards) $('.bj-cards', box).append(cardEl(c, false));
    });
    setTotals(s);
  }
  async function addCard(target, c, list, wait = 330) {
    target.append(cardEl(c));
    list.push(c);
    sfx.pin(0.5);
    await sleep(wait);
  }
  // animate from what the table shows now to state s
  async function animateTo(s) {
    // a split: the one hand becomes two, each keeps one of its cards
    if (s.hands.length > view.hands.length && view.hands.length === 1) {
      const [a, b] = view.hands[0].cards;
      handsBox.innerHTML = '';
      view.hands = [{ cards: [a] }, { cards: [b] }];
      $('.bj-cards', handBox(0)).append(cardEl(a, false));
      $('.bj-cards', handBox(1)).append(cardEl(b, false));
      setTotals(s);
      await sleep(250);
    }
    // player cards, hand by hand
    for (let i = 0; i < s.hands.length; i++) {
      const box = handBox(i);
      view.hands[i] = view.hands[i] || { cards: [] };
      while (view.hands[i].cards.length < s.hands[i].cards.length) {
        await addCard($('.bj-cards', box), s.hands[i].cards[view.hands[i].cards.length], view.hands[i].cards);
        setTotals(s);
      }
    }
    // the dealer's hidden card turns over, then he draws
    if (view.dealer[1] === null && s.dealer[1] !== null && s.dealer[1] !== undefined) {
      await sleep(250);
      const hole = dealerBox.children[1];
      setFace(hole, s.dealer[1]);
      hole.classList.remove('back');
      view.dealer[1] = s.dealer[1];
      setTotals(s);
      await sleep(550);
    }
    while (view.dealer.length < s.dealer.length) {
      await addCard(dealerBox, s.dealer[view.dealer.length], view.dealer, 600);
      setTotals(s);
    }
    setTotals(s);
  }
  async function dealIn(s) {
    clearTable();
    view.hands[0] = { cards: [] };
    const pBox = $('.bj-cards', handBox(0));
    await addCard(pBox, s.hands[0].cards[0], view.hands[0].cards); setTotals(s);
    await addCard(dealerBox, s.dealer[0], view.dealer); setTotals(s);
    await addCard(pBox, s.hands[0].cards[1], view.hands[0].cards); setTotals(s);
    // second dealer card: face down for now
    await addCard(dealerBox, null, view.dealer); setTotals(s);
    if (s.over) await animateTo(s);
  }

  function showEnd(s, round) {
    s.hands.forEach((hs, i) => {
      const res = $('[data-res]', handBox(i));
      res.textContent = RESULT_LABEL[hs.result] || '';
      res.className = 'bj-res show ' + hs.result;
      handBox(i).classList.remove('active');
    });
    const net = round.pay - round.bet;
    banner.hidden = false; $('.bj-table', el).classList.add('ended');
    banner.className = 'bj-banner ' + (net > 0 ? 'win' : net < 0 ? 'lose' : 'push');
    banner.innerHTML = net > 0 ? `<b>${s.hands.some((x) => x.result === 'blackjack') ? 'Blackjack!' : 'Gewonnen!'}</b><span>${esc(fmtSigned(net))}</span>`
      : net < 0 ? `<b>${s.hands.every((x) => x.result === 'bust') ? 'Überkauft' : 'Bank gewinnt'}</b><span>${esc(fmtSigned(net))}</span>`
        : `<b>Unentschieden</b><span>Einsatz zurück</span>`;
    $('#br-bet', el).textContent = fmtMoney(round.bet);
    $('#br-res', el).textContent = s.hands.map((x) => RESULT_LABEL[x.result]).join(' · ');
    $('#br-pay', el).textContent = fmtMoney(round.pay);
    const n = $('#br-net', el); n.textContent = fmtSigned(net); n.className = 'v ' + (net > 0 ? 'pos' : net < 0 ? 'neg' : '');
    $('#br-mult', el).textContent = fmtMult(round.m);
    const bar = $('.result-bar', el); bar.classList.remove('flash'); void bar.offsetWidth; bar.classList.add('flash');
    if (net > 0) sfx.land(round.m / 100);
    acc.reveal(round.id);
  }

  // ---------- actions ----------
  async function run(action, body, anim) {
    if (busy) return;
    busy = true; refresh();
    try {
      const data = await acc.blackjackAction(action, body);
      if (!alive) return;
      await anim(data.state);
      if (data.round) showEnd(data.state, data.round);
    } catch (err) {
      toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad');
      if (['nogame', 'active', 'notallowed'].includes(err.code)) { await acc.refresh().catch(() => {}); if (acc.blackjack) drawStatic(acc.blackjack); }
    } finally {
      busy = false;
      if (alive) refresh();
    }
  }
  function deal() {
    const b = bet();
    const e = betError(b);
    if (e) { refresh(); toast(e, 'bad'); betIn.focus(); return; }
    if (acc.state.settings.bet !== b) acc.setSetting('bet', b);
    sfx.click();
    run('start', { bet: b }, dealIn);
  }
  function play(action) {
    const s = acc.blackjack;
    if (!s || s.over) return;
    run(action, { id: s.id }, animateTo);
  }
  function setBet(c) { betIn.value = centsToInput(Math.max(MIN_BET, Math.min(MAX_BET, Math.round(c)))); refresh(); }

  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t === dealBtn) deal();
    else if (t.dataset.act) play(t.dataset.act);
    else if (t.dataset.bet) {
      const b = bet(), base = Number.isFinite(b) ? b : MIN_BET;
      setBet(t.dataset.bet === 'half' ? base / 2 : Math.min(base * 2, Math.max(MIN_BET, acc.shownBalance)));
    } else if (t.dataset.q) setBet(t.dataset.q === 'max' ? Math.max(MIN_BET, acc.shownBalance) : +t.dataset.q);
  });
  betIn.addEventListener('input', refresh);
  betIn.addEventListener('blur', () => { const b = bet(); if (Number.isFinite(b) && b > 0) betIn.value = centsToInput(b); });
  betIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!acc.blackjack) deal(); } });
  // keys: H = Karte, S = Halten, D = Verdoppeln, P = Teilen, Leertaste = Karten geben
  const onKey = (e) => {
    if (e.target.closest('input, select, textarea') || document.querySelector('.overlay') || busy) return;
    const k = e.key.toLowerCase();
    const map = { h: 'hit', s: 'stand', d: 'double', p: 'split' };
    if (acc.blackjack && map[k]) { const btn = $(`[data-act="${map[k]}"]`, el); if (!btn.disabled) play(map[k]); }
    else if (!acc.blackjack && e.code === 'Space' && !e.target.closest('button')) { e.preventDefault(); deal(); }
  };
  document.addEventListener('keydown', onKey);
  const off = acc.on((type) => { if (type === 'change' && !busy) refresh(); });

  // a round still running (e.g. after closing the page) continues here
  if (acc.blackjack) drawStatic(acc.blackjack); else clearTable();
  refresh();
  return {
    el,
    destroy() { alive = false; off(); document.removeEventListener('keydown', onKey); acc.revealAll(); },
  };
}
