// A player's profile in a window: stats, favourite game, last rounds, and a
// form to send them money. Opened from the ranking.
import { api } from '../remote.js';
import { roundInfo } from '../games.js';
import { fmtMult } from '../plinko-engine.js';
import { GameError } from '../account.js';
import { h, $, esc, fmtMoney, fmtSigned, fmtNum, fmtTime, fmtDate, initials, parseMoney, toast } from '../ui.js';

export const GAME_NAME = { plinko: 'Plinko', mines: 'Mines', freefall: 'Drop the Rich', blackjack: 'Blackjack', crash: 'Crash', wheel: 'Glücksrad', roulette: 'Roulette', dice: 'Dice', limbo: 'Limbo', slots: 'Spielautomat', tower: 'Tower', keno: 'Keno', hilo: 'Hi-Lo', scratch: 'Rubbellos', chicken: 'Hühnerlauf', pcrash: 'Live-Crash' };
const QUICK = [100, 1000, 10000, 100000]; // 1 $, 10 $, 100 $, 1.000 $

export function openPlayer(app, name, { onSent } = {}) {
  const o = h(`<div class="overlay" role="dialog" aria-modal="true" aria-label="Spielerprofil">
    <div class="dialog pl"><button type="button" class="pl-x" data-close aria-label="Schließen">×</button>
      <div class="pl-body"><div class="spin" style="margin:40px auto"></div></div></div></div>`);
  document.body.append(o);
  const body = $('.pl-body', o);
  const close = () => { o.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  o.addEventListener('click', (e) => { if (e.target === o || e.target.closest('[data-close]')) close(); });

  api('player?name=' + encodeURIComponent(name)).then(({ player: p }) => {
    const st = p.stats, net = st.paid - st.wagered;
    const fav = Object.entries(p.games).sort((a, b) => b[1] - a[1])[0];
    const tiles = [
      ['Runden', fmtNum(st.rounds)],
      ['Gewinn (netto)', fmtSigned(net), net > 0 ? 'pos' : net < 0 ? 'neg' : ''],
      ['Gewinnquote', st.rounds ? `${Math.round((st.wins / st.rounds) * 100)} %` : '—'],
      ['Größter Gewinn', st.bestWin > 0 ? fmtSigned(st.bestWin) : '—', st.bestWin > 0 ? 'pos' : ''],
      ['Höchster Multi.', st.bestMult ? fmtMult(st.bestMult) : '—'],
      ['Gesamteinsatz', fmtMoney(st.wagered)],
      ['Lieblingsspiel', fav ? GAME_NAME[fav[0]] || fav[0] : '—'],
      ['Boni abgeholt', fmtNum(st.bonusCount)],
      ...(p.sent ? [
        ['Verschickt', p.sent.sum ? `${fmtMoney(p.sent.sum)} (${fmtNum(p.sent.n)}×)` : '—', p.sent.sum ? 'neg' : ''],
        ['Geschenkt bekommen', p.got.sum ? `${fmtMoney(p.got.sum)} (${fmtNum(p.got.n)}×)` : '—', p.got.sum ? 'pos' : ''],
      ] : []),
    ];
    body.innerHTML = `
      <div class="pl-head"><div class="lb-av">${esc(initials(p.name))}</div>
        <div><h2>${esc(p.name)}${p.me ? ' <span class="lb-you">Du</span>' : ''}</h2><p class="muted">Platz ${p.rank} · dabei seit ${esc(fmtDate(p.created))}</p></div>
        <div class="pl-bal"><span class="muted">Guthaben</span><b class="money">${fmtMoney(p.balance)}</b></div></div>
      <div class="pl-stats">${tiles.map(([k, v, c = '']) => `<div class="stat"><div class="k">${esc(k)}</div><div class="v money ${c}">${esc(v)}</div></div>`).join('')}</div>
      ${p.me ? '' : `<form class="pl-send" novalidate>
        <h3>Geld schicken</h3>
        <div class="pl-row"><div class="wrap"><span>$</span><input class="input" name="amount" inputmode="decimal" placeholder="0,00" autocomplete="off"></div>
          <button class="btn primary" type="submit">Schicken</button></div>
        <div class="quick">${QUICK.map((c) => `<button type="button" data-amt="${c}">${fmtNum(c / 100)} $</button>`).join('')}</div>
        <div class="muted pl-hint">Dein Guthaben: <b class="money" data-mine></b></div>
        <div class="err-text" data-err aria-live="polite"></div></form>`}
      <h3 style="margin-top:18px">Letzte Runden</h3>
      ${p.recent.length ? `<div class="scroll"><table class="htable"><tbody>${p.recent.map((r) => {
        const I = roundInfo(r), n = r.pay - r.bet;
        return `<tr><td>${esc(fmtTime(r.t))}</td><td>${I.game}</td><td class="hide-s">${esc(I.detail)}</td><td class="r money">${fmtMoney(r.bet)}</td><td class="r money ${n > 0 ? 'pos' : n < 0 ? 'neg' : ''}">${fmtSigned(n)}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<p class="muted">Noch keine Runden gespielt.</p>'}`;

    const form = $('.pl-send', body);
    if (!form) return;
    const input = form.amount, err = $('[data-err]', form), btn = $('button[type=submit]', form);
    const mine = () => { $('[data-mine]', form).textContent = fmtMoney(app.account.shownBalance); };
    mine();
    form.addEventListener('click', (e) => {
      const q = e.target.closest('[data-amt]');
      if (q) { input.value = (+q.dataset.amt / 100).toFixed(2).replace('.', ','); err.textContent = ''; }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const amount = parseMoney(input.value);
      err.textContent = '';
      if (!Number.isFinite(amount) || amount < 10) { err.textContent = 'Bitte mindestens 0,10 $ eingeben.'; return; }
      if (amount > app.account.shownBalance) { err.textContent = 'Nicht genug Guthaben.'; return; }
      // second click confirms: no money leaves by accident
      if (btn.dataset.confirm !== String(amount)) {
        btn.dataset.confirm = String(amount);
        btn.textContent = `${fmtMoney(amount)} wirklich schicken?`;
        return;
      }
      btn.disabled = true;
      try {
        const sent = await app.account.sendMoney(p.name, amount);
        toast(`${fmtMoney(sent.amount)} an ${sent.to} geschickt.`, 'good');
        close();
        onSent && onSent();
      } catch (ex) {
        err.textContent = ex instanceof GameError ? ex.message : 'Das hat nicht geklappt.';
        btn.disabled = false; btn.textContent = 'Schicken'; delete btn.dataset.confirm;
        mine();
      }
    });
    input.addEventListener('input', () => { delete btn.dataset.confirm; btn.textContent = 'Schicken'; err.textContent = ''; });
    input.focus();
  }).catch((ex) => {
    body.innerHTML = `<p class="err-text" style="margin:30px 0">${esc(ex.message || 'Profil konnte nicht geladen werden.')}</p>`;
  });
  return close;
}
