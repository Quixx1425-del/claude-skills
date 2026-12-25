import { useState } from 'react';
import { ITEM, isRemovable, placeItem, storeItem, workSpeed } from '@/engine/hardware';
import { dayOf } from '@/engine/core';
import { useGame } from '@/store/game';
import { readSave } from '@/store/saves';
import { useUi } from '@/store/ui';
import { eur0, pct } from './format';
import { ItemArt } from './ItemArt';
import { Dialog } from './primitives';
import { SettingsForm } from './SettingsForm';

export function InventoryPanel() {
  const s = useGame((g) => g.game)!; const { act } = useGame.getState(); const close = () => useUi.getState().setPanel(null);
  return (
    <Dialog title="Inventar" onClose={close} width="max-w-2xl">
      <p className="mb-4 text-ash">Dein Arbeitstempo liegt bei <b className="text-bone">{pct(workSpeed(s), 0)}</b>. Nur aufgestellte Gegenstände zählen. Neues gibt es am Computer bei Voltkauf.</p>
      <ul className="m-0 grid list-none grid-cols-1 gap-2 p-0 sm:grid-cols-2">
        {s.owned.map((id) => {
          const item = ITEM[id]; const placed = s.placed[item.slot] === id;
          return (
            <li key={id} className="flex items-center gap-3 rounded-xl bg-ink-2 p-3">
              <div className="grid size-16 shrink-0 place-items-center rounded-lg bg-[#c9c4b6]"><ItemArt id={id} className="h-13" /></div>
              <div className="min-w-0 flex-1"><div className="leading-tight font-bold">{item.name}</div><div className="text-sm text-ash">{item.speed ? `Tempo +${Math.round(item.speed * 100)} %` : 'Kein Bonus'}</div>
                {placed ? (isRemovable(item) ? <button type="button" className="mt-1 text-sm font-semibold text-ash underline underline-offset-2 hover:text-bone" onClick={() => act((g) => storeItem(g, id))}>Einlagern</button> : <span className="mt-1 block text-sm text-gain">In Benutzung</span>)
                  : <button type="button" className="mt-1 text-sm font-semibold text-flag underline underline-offset-2" onClick={() => act((g) => placeItem(g, id), 'buy')}>Aufstellen</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}

export function PausePanel() {
  const [confirm, setConfirm] = useState<'load' | 'reset' | null>(null);
  const store = useGame(); const s = store.game!; const ui = useUi.getState(); const close = () => ui.setPanel(null);
  const saved = store.savedAt ? new Date(store.savedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : null;
  const confirmed = () => { if (confirm === 'load') store.load(store.slot); else store.start(store.slot, s.founder); };
  return (
    <Dialog title="Pause" onClose={close} width="max-w-lg">
      <p className="tnum mb-4 text-ash">{s.founder}, Tag {dayOf(s.time)}. {saved ? `Zuletzt gesichert um ${saved} Uhr.` : 'Seit dem Laden noch nicht gesichert.'}</p>
      {confirm ? (
        <div className="rounded-xl bg-ink-2 p-4">
          <p className="mb-3">{confirm === 'load' ? 'Zum letzten gesicherten Stand zurückkehren? Alles danach geht verloren.' : 'Spielstand zurücksetzen und bei 500 € neu anfangen? Dein Fortschritt geht verloren.'}</p>
          <div className="flex gap-2"><button type="button" className="btn btn-dark" onClick={() => setConfirm(null)}>Abbrechen</button><button type="button" className="btn btn-flag" onClick={confirmed}>{confirm === 'load' ? 'Laden' : 'Zurücksetzen'}</button></div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-flag col-span-2 h-12 text-lg" onClick={close}>Weiterspielen</button>
          <button type="button" className="btn btn-dark" onClick={() => store.save(true)}>Speichern</button>
          <button type="button" className="btn btn-dark" disabled={!readSave(store.slot)} onClick={() => setConfirm('load')}>Stand laden</button>
          <button type="button" className="btn btn-dark" onClick={() => setConfirm('reset')}>Zurücksetzen</button>
          <button type="button" className="btn btn-dark" onClick={() => store.quit()}>Hauptmenü</button>
        </div>
      )}
      <h3 className="mt-6 mb-1 text-lg font-bold">Einstellungen</h3>
      <SettingsForm />
    </Dialog>
  );
}

export function BankruptDialog() {
  const store = useGame(); const s = store.game!;
  return (
    <Dialog title="Insolvenz">
      <p className="mb-3">Dein Konto steht bei {eur0(s.cash)}, die Bank hat den Stecker gezogen. Du hast {dayOf(s.time)} Tage durchgehalten, {s.stats.jobsDone} Aufträge erledigt und {s.stats.ordersShipped} Bestellungen verschickt.</p>
      <p className="mb-5 text-ash">Fixkosten laufen jeden Tag weiter. Sichere dir früh ein regelmäßiges Einkommen.</p>
      <div className="flex gap-2"><button type="button" className="btn btn-flag" onClick={() => store.start(store.slot, s.founder)}>Neu anfangen</button><button type="button" className="btn btn-dark" onClick={() => store.quit()}>Hauptmenü</button></div>
    </Dialog>
  );
}
