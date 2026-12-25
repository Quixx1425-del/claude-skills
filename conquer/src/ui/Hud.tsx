import { Bed, Monitor, Package, Pause, Library, House, Menu, Play } from 'lucide-react';
import { play } from '@/audio/sound';
import { dayOf, isWorkTime } from '@/engine/core';
import { netWorth } from '@/engine/finance';
import { currentGoal, GOALS } from '@/engine/goals';
import { workSpeed } from '@/engine/hardware';
import { resolve } from '@/engine/work';
import { useGame, type Speed } from '@/store/game';
import { useUi, type CameraView } from '@/store/ui';
import { clock, eur, eur0, num, pct } from './format';
import { Meter, Segmented } from './primitives';

export const SPEEDS: { value: Speed; label: React.ReactNode; title: string }[] = [
  { value: 0, label: <Pause size={15} fill="currentColor" />, title: 'Zeit anhalten' }, { value: 1, label: <Play size={14} fill="currentColor" />, title: 'Normales Tempo' },
  { value: 2, label: '2×', title: 'Doppeltes Tempo' }, { value: 4, label: '4×', title: 'Vierfaches Tempo' },
];
const VIEWS: { view: CameraView; label: string; icon: typeof House }[] = [
  { view: 'raum', label: 'Raum', icon: House }, { view: 'schreibtisch', label: 'Schreibtisch', icon: Monitor }, { view: 'bett', label: 'Bett', icon: Bed }, { view: 'regal', label: 'Regal', icon: Library },
];

export function Hud() {
  const s = useGame((g) => g.game)!; const speed = useGame((g) => g.speed); const ui = useUi();
  const goal = currentGoal(s); const task = resolve(s, s.focus);
  const [now, target] = goal ? goal.progress(s) : [1, 1];
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 sm:p-5 [&>*>*]:pointer-events-auto">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <section aria-label="Finanzen" className="hud rise flex items-stretch gap-5 px-5 py-3">
          <div><div className="text-sm text-ash">Kontostand</div><div className={`tnum wide text-2xl leading-tight font-bold sm:text-3xl ${s.cash < 0 ? 'text-loss' : ''}`}>{eur(s.cash)}</div></div>
          <dl className="tnum m-0 hidden grid-cols-[auto_auto] content-center gap-x-3 border-l border-line pl-5 text-sm sm:grid"><dt className="text-ash">Unternehmenswert</dt><dd className="m-0 text-right font-semibold">{eur0(netWorth(s).total)}</dd><dt className="text-ash">Reputation</dt><dd className="m-0 text-right font-semibold">{num(s.reputation)}</dd></dl>
        </section>
        <section aria-label="Zeit" className="hud rise flex items-center gap-3 py-2 pr-2 pl-4">
          <div className="tnum leading-tight"><div className="font-bold">{clock(s.time)}</div><div className="text-sm text-ash">Tag {dayOf(s.time)}</div></div>
          <Segmented label="Spieltempo" options={SPEEDS} value={speed} onChange={(v) => { play('click'); useGame.getState().setSpeed(v); }} />
          <button type="button" aria-label="Menü" className="btn btn-quiet w-10 px-0" onClick={() => { play('open'); ui.setPanel('pause'); }}><Menu size={20} /></button>
        </section>
      </div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <section aria-label="Ziel" className="hud rise w-full max-w-sm px-5 py-4 max-sm:py-3">
          {goal ? <>
            <div className="tnum flex justify-between text-sm text-ash"><span>Ziel {s.goals.length + 1} von {GOALS.length}</span>{target > 1 && <span>{num(now)} von {num(target)}</span>}</div>
            <h2 className="mt-0.5 mb-1 text-lg leading-snug font-bold">{goal.title}</h2>
            <p className="mb-3 text-sm text-ash max-sm:hidden">{goal.hint}</p>
            <Meter label="Fortschritt des Ziels" value={now} max={target} />
          </> : <p>Alle Ziele erreicht. Dein Schlafzimmer ist jetzt eine Firmenzentrale.</p>}
          <div className="mt-3 border-t border-line pt-3 text-sm">
            {task ? <><div className="mb-1.5 flex justify-between gap-3"><span className="truncate">{task.title}</span><span className="tnum shrink-0 text-ash">{num(Math.min(1, task.done / task.total) * 100)} %</span></div><Meter label="Fortschritt der Aufgabe" value={task.done} max={task.total} color="var(--color-gain)" /></>
              : <span className="text-ash">Keine Aufgabe aktiv. Arbeitstempo {pct(workSpeed(s), 0)}.</span>}
            {task && !isWorkTime(s.time) && <div className="mt-1.5 text-ash">Feierabend. Weiter geht es um 8 Uhr.</div>}
          </div>
        </section>
        <nav aria-label="Ansichten" className="hud rise flex items-center gap-1 p-1.5 max-sm:w-full max-sm:justify-between">
          {VIEWS.map(({ view, label, icon: Icon }) => (
            <button key={view} type="button" title={label} aria-label={`Ansicht ${label}`} aria-pressed={ui.view === view} onClick={() => { play('click'); ui.goTo(view); }}
              className={`btn w-10 px-0 ${ui.view === view ? 'bg-ink-3' : 'btn-quiet text-ash'}`}><Icon size={18} /></button>
          ))}
          <button type="button" className="btn btn-quiet px-3" onClick={() => { play('open'); ui.setPanel('inventar'); }}><Package size={18} /><span className="max-sm:hidden">Inventar</span></button>
          <button type="button" className="btn btn-flag" onClick={() => { play('open'); ui.openComputer(); }}><Monitor size={18} />Computer</button>
        </nav>
      </div>
    </div>
  );
}
