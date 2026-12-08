import { h, $, dialog, toast } from '../ui.js';
import { setSoundEnabled } from '../sound.js';
import { GameError } from '../account.js';

export function renderSettings(app) {
  const acc = app.account;
  const s = acc.state.settings;
  const local = app.store.mode === 'local';
  const server = app.store.mode === 'server';
  const el = h(`<div class="settings">
    <h1>Einstellungen</h1>
    <section class="card">
      <div class="setting" style="flex-direction:column;align-items:stretch">
        <div><h3>Spielername</h3><p>3–20 Zeichen: Buchstaben, Ziffern, _ . -</p></div>
        <form class="inline-form" data-rename novalidate>
          <input class="input" name="name" autocomplete="nickname" maxlength="20" aria-label="Spielername">
          <button class="btn" type="submit">Speichern</button>
        </form>
        <div class="err-text" data-rename-err></div>
      </div>
    </section>
    <section class="card">
      <div class="setting"><div><h3>Soundeffekte</h3><p>Standardmäßig aus. Wenn eingeschaltet, wird der Lautlos-Modus des Geräts respektiert, wo der Browser das unterstützt.</p></div>
        <label class="switch"><input type="checkbox" data-set="sound" aria-label="Soundeffekte"><span></span></label></div>
      <div class="setting"><div><h3>Animationen reduzieren</h3><p>Weniger Bewegung in der Oberfläche. Die Kugel selbst fällt weiterhin.</p></div>
        <label class="switch"><input type="checkbox" data-set="reduceMotion" aria-label="Animationen reduzieren"><span></span></label></div>
    </section>
    <section class="card">
      <div class="setting"><div><h3>Konto</h3><p>${server
        ? 'Dein Konto ist auf dem Lumora-Server gespeichert. Melde dich auf jedem Gerät mit Spielername und Passwort an.'
        : local
        ? 'Lokales Konto: Guthaben und Verlauf sind in diesem Browser gespeichert und mit deinem Passwort geschützt.'
        : 'Dein Konto ist mit deinem Claude-Login verknüpft. Guthaben, Bonus-Timer und Verlauf sind auf allen deinen Geräten gleich.'}</p></div>
        ${local || server ? '<button class="btn" data-logout>Abmelden</button>' : ''}</div>
      ${local ? `<div class="setting"><div><h3>Konto löschen</h3><p>Entfernt dieses lokale Konto mit Guthaben und Verlauf aus diesem Browser.</p></div>
        <button class="btn danger" data-delete>Löschen</button></div>` : ''}
    </section>
    <section class="card"><div class="setting"><div><h3>Nur Demo-Geld</h3><p>Lumora ist ein Spiel mit virtuellem Guthaben. Es gibt keine Einzahlungen, keine Auszahlungen und keine Möglichkeit, echtes Geld zu gewinnen oder zu verlieren.</p></div></div></section>
  </div>`);

  const nameIn = $('[name=name]', el);
  nameIn.value = acc.state.name;
  $('[data-set=sound]', el).checked = !!s.sound;
  $('[data-set=reduceMotion]', el).checked = !!s.reduceMotion;

  $('[data-rename]', el).addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await acc.rename(nameIn.value.trim());
      $('[data-rename-err]', el).textContent = '';
      toast('Spielername gespeichert.', 'good');
    } catch (err) {
      $('[data-rename-err]', el).textContent = err instanceof GameError ? err.message : String(err.message);
    }
  });
  el.addEventListener('change', (e) => {
    const k = e.target.dataset.set;
    if (!k) return;
    acc.setSetting(k, e.target.checked);
    if (k === 'sound') setSoundEnabled(e.target.checked);
    if (k === 'reduceMotion') document.documentElement.classList.toggle('reduce-motion', e.target.checked);
  });
  el.addEventListener('click', async (e) => {
    if (e.target.closest('[data-logout]')) app.logout();
    if (e.target.closest('[data-delete]')) {
      const ok = await dialog({ title: 'Konto löschen?', body: `Das lokale Konto „${acc.state.name}“ mit Guthaben und Verlauf wird endgültig aus diesem Browser entfernt.`, ok: 'Endgültig löschen', cancel: 'Abbrechen', danger: true });
      if (ok) app.deleteLocalAccount();
    }
  });
  return { el, destroy() {} };
}
