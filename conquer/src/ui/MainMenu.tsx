import gsap from 'gsap';
import { Trash2 } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { play } from '@/audio/sound';
import { useGame } from '@/store/game';
import { deleteSave, listSaves, type SaveMeta } from '@/store/saves';
import { useSettings } from '@/store/settings';
import { useUi } from '@/store/ui';
import { eur0 } from './format';
import { Dialog, Logo } from './primitives';
import { SettingsForm } from './SettingsForm';

type Sheet = 'slots' | 'new' | 'settings' | null;

export function MainMenu() {
  const [sheet, setSheet] = useState<Sheet>(null);
  const [saves, setSaves] = useState(listSaves);
  const [slot, setSlot] = useState(1);
  const root = useRef<HTMLDivElement>(null);
  const reduced = useSettings((s) => s.reducedMotion);
  const latest = saves.reduce<SaveMeta | null>((a, b) => (b && (!a || b.savedAt > a.savedAt) ? b : a), null);

  useLayoutEffect(() => {
    if (reduced) return;
    const ctx = gsap.context(() => { gsap.from('[data-in]', { x: -28, opacity: 0, duration: 0.7, stagger: 0.07, ease: 'power3.out', delay: 0.15 }); }, root);
    return () => ctx.revert();
  }, [reduced]);

  const load = (n: number) => { play('boot'); if (!useGame.getState().load(n)) useUi.getState().toast('bad', 'Dieser Spielstand lässt sich nicht lesen.'); };
  const openNew = (n: number) => { play('click'); setSlot(n); setSheet('new'); };
  const newGame = () => { const free = saves.findIndex((s) => !s); if (free >= 0) openNew(free + 1); else { play('click'); setSheet('slots'); } };
  const item = 'wide group flex w-fit items-center gap-3 rounded-lg py-1.5 text-left text-2xl font-semibold text-bone/80 transition-[color,transform] hover:translate-x-1.5 hover:text-bone';

  return (
    <div ref={root} className="absolute inset-0">
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(12_15_13/.88),rgb(12_15_13/.55)_34%,transparent_62%)] max-md:bg-[linear-gradient(0deg,rgb(12_15_13/.94),rgb(12_15_13/.5)_60%,transparent)]" />
      <div className="absolute inset-y-0 left-0 flex w-full max-w-xl flex-col justify-end p-7 sm:justify-center sm:p-14">
        <div data-in className="flex items-center gap-2">
          <Logo className="h-11 w-10 shrink-0 sm:h-15 sm:w-14" />
          <div>
            <h1 className="text-[clamp(2.5rem,8vw,4rem)] leading-[0.9] font-extrabold tracking-[-0.03em]" style={{ fontStretch: '125%' }}>CONQUER</h1>
          </div>
        </div>
        <p data-in className="mt-4 max-w-sm text-lg leading-snug text-bone/80">The Online Empire. Ein Zimmer, ein alter Laptop, 500 €. Der Rest liegt an dir.</p>
        <nav aria-label="Hauptmenü" className="mt-9 flex flex-col gap-0.5">
          {latest && (
            <button data-in type="button" onClick={() => load(latest.slot)} className="btn btn-flag mb-4 h-auto w-fit flex-col !items-start gap-0 px-5 py-3 text-left">
              <span className="wide text-xl font-bold">Weiterspielen</span>
              <span className="text-sm font-medium">{latest.founder}, Tag {latest.day}, {eur0(latest.netWorth)}</span>
            </button>
          )}
          <button data-in type="button" onClick={newGame} className={latest ? item : 'btn btn-flag wide mb-4 h-14 w-fit px-7 text-xl font-bold'}>Neues Spiel</button>
          <button data-in type="button" onClick={() => { play('click'); setSheet('slots'); }} className={item}>Spielstände</button>
          <button data-in type="button" onClick={() => { play('click'); setSheet('settings'); }} className={item}>Einstellungen</button>
        </nav>
      </div>
      {sheet === 'settings' && <Dialog title="Einstellungen" onClose={() => setSheet(null)}><SettingsForm /></Dialog>}
      {sheet === 'new' && <NewGame slot={slot} onClose={() => setSheet(null)} />}
      {sheet === 'slots' && <SaveSlots saves={saves} onClose={() => setSheet(null)} onLoad={load} onNew={openNew} onDelete={(n) => { deleteSave(n); setSaves(listSaves()); }} />}
    </div>
  );
}

function NewGame({ slot, onClose }: { slot: number; onClose: () => void }) {
  const [name, setName] = useState('');
  const valid = name.trim().length >= 2;
  return (
    <Dialog title="Neues Spiel" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); if (valid) { play('boot'); useGame.getState().start(slot, name.trim()); } }}>
        <label className="block text-sm font-semibold text-ash" htmlFor="founder">Wie heißt du?</label>
        <input id="founder" autoFocus autoComplete="off" maxLength={20} value={name} onChange={(e) => { setName(e.target.value); play('key'); }} className="mt-1.5 h-12 w-full rounded-lg border border-line bg-ink-2 px-4 text-lg outline-none focus:border-flag" />
        <dl className="tnum my-6 grid grid-cols-3 gap-4">
          {[['500 €', 'Erspartes'], ['0', 'Reputation'], ['21 €', 'Fixkosten am Tag']].map(([v, l]) => <div key={l}><dd className="wide m-0 text-2xl font-bold">{v}</dd><dt className="text-sm text-ash">{l}</dt></div>)}
        </dl>
        <button type="submit" disabled={!valid} className="btn btn-flag h-12 w-full text-lg">Einziehen</button>
        <p className="mt-3 text-center text-sm text-ash">Wird in Spielstand {slot} gesichert. Alle Märkte sind simuliert.</p>
      </form>
    </Dialog>
  );
}

function SaveSlots({ saves, onClose, onLoad, onNew, onDelete }: { saves: (SaveMeta | null)[]; onClose: () => void; onLoad: (n: number) => void; onNew: (n: number) => void; onDelete: (n: number) => void }) {
  const [confirm, setConfirm] = useState<number | null>(null);
  return (
    <Dialog title="Spielstände" onClose={onClose} width="max-w-lg">
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {saves.map((s, i) => {
          const n = i + 1;
          return (
            <li key={n} className="flex min-h-19 items-center gap-3 rounded-xl bg-ink-2 py-2 pr-2 pl-4">
              {!s ? <><span className="flex-1 text-ash">Platz {n} ist frei</span><button type="button" className="btn btn-dark" onClick={() => onNew(n)}>Neues Spiel</button></>
                : confirm === n ? <><span className="flex-1">Spielstand von {s.founder} endgültig löschen?</span><button type="button" className="btn btn-quiet" onClick={() => setConfirm(null)}>Behalten</button><button type="button" className="btn btn-flag" onClick={() => { onDelete(n); setConfirm(null); play('close'); }}>Löschen</button></>
                : <>
                  <div className="tnum min-w-0 flex-1"><div className="truncate font-bold">{s.founder}</div><div className="text-sm text-ash">Tag {s.day}, Unternehmenswert {eur0(s.netWorth)}</div><div className="text-sm text-ash">{new Date(s.savedAt).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</div></div>
                  <button type="button" aria-label={`Spielstand ${n} löschen`} className="btn btn-quiet w-10 px-0" onClick={() => { play('click'); setConfirm(n); }}><Trash2 size={18} /></button>
                  <button type="button" className="btn btn-dark" onClick={() => onLoad(n)}>Laden</button>
                </>}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
