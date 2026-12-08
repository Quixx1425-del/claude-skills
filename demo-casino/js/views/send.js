// "Geld schicken": send money to another player and see your transfers.
import { api } from '../remote.js';
import { GameError } from '../account.js';
import { h, $, esc, fmtMoney, fmtNum, fmtTime, parseMoney, toast } from '../ui.js';

const QUICK = [100, 1000, 10000, 100000]; // 1 $, 10 $, 100 $, 1.000 $

export function renderSend(app) {
  const acc = app.account;
  const el = h(`<div class="send-page">
    <section class="card pad">
      <h1>Geld schicken</h1>
      <p class="muted" style="margin-top:6px">Schick anderen Spielern etwas von deinem Guthaben. Das Geld ist sofort bei ihnen, und sie bekommen eine Nachricht.</p>
      <form class="send-form" novalidate>
        <div class="field"><label for="s-to">An wen?</label>
          <input class="input" id="s-to" name="to" list="s-players" placeholder="Spielername" autocomplete="off" maxlength="20">
          <datalist id="s-players"></datalist>
          <div class="send-recent" data-recent></div></div>
        <div class="field"><div class="label-row"><label for="s-amount">Betrag</label><span class="muted">Guthaben <b class="money" data-bal></b></span></div>
          <div class="pl-row"><div class="wrap"><span>$</span><input class="input" id="s-amount" name="amount" inputmode="decimal" placeholder="0,00" autocomplete="off"></div></div>
          <div class="quick">${QUICK.map((c) => `<button type="button" data-amt="${c}">${fmtNum(c / 100)} $</button>`).join('')}</div></div>
        <div class="err-text" data-err aria-live="polite"></div>
        <button class="btn primary big" type="submit" data-go>Schicken</button>
      </form>
    </section>
    <section class="card pad" style="margin-top:16px">
      <div class="section-head"><h2>Deine Überweisungen</h2></div>
      <div data-list><div class="empty">Lädt …</div></div>
    </section>
  </div>`);

  if (app.store.mode !== 'server') {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Geld schicken</h1><p class="muted" style="margin-top:8px">Geld schicken gibt es in der Online-Version von Lumora, weil dort alle Konten auf dem Server liegen.</p></section>`;
    return { el, destroy() {} };
  }

  const form = $('form', el), err = $('[data-err]', el), go = $('[data-go]', el);
  let confirmFor = null; // { to, amount } after the first click
  let alive = true;

  const showBal = () => { $('[data-bal]', el).textContent = fmtMoney(acc.shownBalance); };
  function reset() { confirmFor = null; go.textContent = 'Schicken'; go.disabled = false; }

  async function loadPlayers() {
    try {
      const { top } = await api('leaderboard');
      $('#s-players', el).innerHTML = top.filter((r) => r.name !== acc.state.name).map((r) => `<option value="${esc(r.name)}"></option>`).join('');
    } catch { /* suggestions are optional */ }
  }
  async function loadList() {
    try {
      const { list } = await api('transfers');
      if (!alive) return;
      $('[data-list]', el).innerHTML = list.length ? `<table class="htable"><tbody>${list.map((t) => `<tr>
        <td>${esc(fmtTime(t.t))}</td><td>${t.out ? 'an' : 'von'} <b>${esc(t.name)}</b></td>
        <td class="r money ${t.out ? 'neg' : 'pos'}">${t.out ? '−' : '+'}${fmtMoney(t.amount)}</td></tr>`).join('')}</tbody></table>`
        : '<div class="empty">Noch kein Geld geschickt oder bekommen.</div>';
      // people you sent money to before, as quick picks
      const recent = [...new Set(list.filter((t) => t.out).map((t) => t.name))].slice(0, 6);
      $('[data-recent]', el).innerHTML = recent.map((n) => `<button type="button" class="chip-btn" data-to="${esc(n)}">${esc(n)}</button>`).join('');
    } catch {
      $('[data-list]', el).innerHTML = '<div class="empty">Keine Verbindung.</div>';
    }
  }

  el.addEventListener('click', (e) => {
    const q = e.target.closest('[data-amt]');
    if (q) { form.amount.value = (+q.dataset.amt / 100).toFixed(2).replace('.', ','); err.textContent = ''; reset(); }
    const t = e.target.closest('[data-to]');
    if (t) { form.to.value = t.dataset.to; err.textContent = ''; reset(); form.amount.focus(); }
  });
  form.addEventListener('input', () => { err.textContent = ''; reset(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const to = form.to.value.trim(), amount = parseMoney(form.amount.value);
    err.textContent = '';
    if (!to) { err.textContent = 'Bitte einen Spielernamen eingeben.'; form.to.focus(); return; }
    if (to.toLowerCase() === acc.state.name.toLowerCase()) { err.textContent = 'Du kannst dir nicht selbst Geld schicken.'; return; }
    if (!Number.isFinite(amount) || amount < 10) { err.textContent = 'Bitte mindestens 0,10 $ eingeben.'; form.amount.focus(); return; }
    if (amount > acc.shownBalance) { err.textContent = 'Nicht genug Guthaben.'; return; }
    go.disabled = true;
    try {
      if (!confirmFor || confirmFor.amount !== amount || confirmFor.to.toLowerCase() !== to.toLowerCase()) {
        // first click: check the player exists, then ask once more
        const { player } = await api('player?name=' + encodeURIComponent(to));
        confirmFor = { to: player.name, amount };
        go.textContent = `${fmtMoney(amount)} an ${player.name} wirklich schicken?`;
        go.disabled = false;
        return;
      }
      const sent = await acc.sendMoney(confirmFor.to, amount);
      toast(`${fmtMoney(sent.amount)} an ${sent.to} geschickt.`, 'good');
      form.amount.value = '';
      reset();
      loadList();
    } catch (ex) {
      err.textContent = ex instanceof GameError ? ex.message : 'Das hat nicht geklappt.';
      reset();
    }
  });

  const off = acc.on((type) => { if (type === 'change') showBal(); if (type === 'gift') loadList(); });
  showBal(); loadPlayers(); loadList();
  return { el, destroy() { alive = false; off(); } };
}
