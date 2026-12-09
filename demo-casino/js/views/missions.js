// Daily missions: three a day, progress counted by the server, rewards
// claimed here. New missions at midnight German time.
import { msToNextDay } from '../missions.js';
import { GameError } from '../account.js';
import { h, $, $$, esc, fmtMoney, toast } from '../ui.js';
import { sfx } from '../sound.js';

const ICONS = ['⭐', '🎮', '🏆'];
const fmtLeft = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 3600)} Std. ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')} Min.`; };

export function renderMissions(app) {
  const acc = app.account;
  const el = h(`<section class="missions-view" aria-label="Tägliche Aufgaben">
    <div class="ms-head card pad">
      <div><h1>Tägliche Aufgaben</h1><p class="muted">Jeden Tag drei neue Aufgaben, für alle gleich. Schaff sie, hol dir die Belohnung ab und kassiere für alle drei noch einen Bonus obendrauf.</p></div>
      <div class="ms-reset"><span class="muted">Neue Aufgaben in</span><b id="ms-left">—</b></div>
    </div>
    <div class="ms-list" id="ms-list"></div>
    <div class="ms-bonus card pad" id="ms-bonus"></div>
  </section>`);
  if (app.store.mode !== 'server' || !acc.missions) {
    el.innerHTML = `<section class="card pad" style="max-width:640px"><h1>Tägliche Aufgaben</h1><p class="muted" style="margin-top:8px">Tägliche Aufgaben gibt es in der Online-Version von Lumora.</p></section>`;
    return { el, destroy() {} };
  }
  let busy = false;
  const amount = (m, v) => (m.money ? fmtMoney(v) : String(v));
  function render() {
    const M = acc.missions;
    $('#ms-list', el).innerHTML = M.list.map((m, i) => {
      const pct = Math.min(100, (m.prog / m.target) * 100);
      const state = m.claimed ? 'claimed' : m.done ? 'done' : 'open';
      return `<article class="ms-card card ${state}">
        <div class="ms-ico">${ICONS[i]}</div>
        <div class="ms-body">
          <div class="ms-kind">${esc(m.kind)}</div>
          <h3>${esc(m.text)}</h3>
          <div class="ms-bar"><i style="width:${pct}%"></i></div>
          <div class="ms-prog"><span>${amount(m, Math.min(m.prog, m.target))} / ${amount(m, m.target)}</span><b>+${fmtMoney(m.reward)}</b></div>
        </div>
        <button type="button" class="btn ${m.done && !m.claimed ? 'primary' : ''} ms-claim" data-claim="${i}" ${m.done && !m.claimed && !busy ? '' : 'disabled'}>${m.claimed ? 'Abgeholt ✓' : m.done ? 'Abholen' : 'Läuft …'}</button>
      </article>`;
    }).join('');
    const b = M.bonus;
    $('#ms-bonus', el).className = `ms-bonus card pad ${b.claimed ? 'claimed' : b.ready ? 'done' : ''}`;
    $('#ms-bonus', el).innerHTML = `<div><h3>Bonus für alle drei Aufgaben</h3><p class="muted">${b.claimed ? 'Heute schon abgeholt. Morgen gibt es neue Aufgaben!' : b.ready ? 'Alle drei geschafft, hol dir den Bonus!' : `${M.list.filter((m) => m.claimed).length} von 3 abgeholt`}</p></div>
      <button type="button" class="btn ${b.ready && !b.claimed ? 'primary' : ''}" data-claim="3" ${b.ready && !b.claimed && !busy ? '' : 'disabled'}>${b.claimed ? 'Abgeholt ✓' : `+${fmtMoney(b.reward)}`}</button>`;
  }
  function tick() { $('#ms-left', el).textContent = fmtLeft(msToNextDay(acc.serverNow())); }
  el.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-claim]');
    if (!t || t.disabled || busy) return;
    busy = true; render();
    try {
      const amt = await acc.claimMission(+t.dataset.claim);
      sfx.bonus(); toast(`+${fmtMoney(amt)} abgeholt!`, 'gold');
    } catch (err) { toast(err instanceof GameError ? err.message : 'Fehler: ' + err.message, 'bad'); }
    busy = false; render();
  });
  const off = acc.on((type) => { if (type === 'change' && !busy) render(); });
  const iv = setInterval(() => {
    tick();
    // a new day: fetch the new missions
    if (acc.missions && acc.missions.day !== new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date(acc.serverNow()))) acc.refresh().catch(() => {});
  }, 15000);
  render(); tick();
  return { el, destroy() { off(); clearInterval(iv); } };
}
