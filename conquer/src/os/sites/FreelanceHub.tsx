import { Clock, Star } from 'lucide-react';
import { useState } from 'react';
import { isWorkTime } from '@/engine/core';
import { abandonJob, acceptJob, averageRating, MAX_JOBS, SKILL_LABEL } from '@/engine/freelance';
import { workSpeed } from '@/engine/hardware';
import type { GameState, JobOffer, Skill } from '@/engine/types';
import { setFocus, skillLevel, xpForLevel } from '@/engine/work';
import { useGame } from '@/store/game';
import { eur0, num, pct, span, stamp } from '@/ui/format';
import { Meter } from '@/ui/primitives';

const BLUE = '#2b4bd8'; const TRACK = '#dfe3f3';
type Filter = Skill | 'alle';

export function FreelanceHub() {
  const s = useGame((g) => g.game)!; const act = useGame.getState().act; const [filter, setFilter] = useState<Filter>('alle'); const [tab, setTab] = useState<'offen' | 'fertig'>('offen');
  const offers = s.offers.filter((o) => filter === 'alle' || o.skill === filter).sort((a, b) => b.pay - a.pay); const rating = averageRating(s);
  return (
    <div className="site scroll bg-[#f3f4f9] font-hub text-[#141a33]">
      <header className="bg-[#2b4bd8] text-white"><div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-3 px-6 py-5">
        <div className="flex-1 basis-60"><div className="text-2xl font-extrabold tracking-tight">FreelanceHub</div><p className="text-white/85">Gute Arbeit findet Leute, die sie brauchen.</p></div>
        <dl className="tnum m-0 flex gap-7">{[[rating ? num(rating, 1) : '–', 'Bewertung'], [num(s.stats.jobsDone), 'Aufträge'], [num(s.reputation), 'Reputation']].map(([v, l]) => <div key={l}><dd className="m-0 text-2xl font-bold">{v}</dd><dt className="text-sm text-white/85">{l}</dt></div>)}</dl>
      </div></header>
      <div className="mx-auto grid max-w-6xl gap-6 px-6 py-6 @3xl:grid-cols-[1fr_19rem]">
        <div>
          {s.jobs.length > 0 && <section className="mb-7"><h2 className="mb-3 text-xl font-bold">Deine Aufträge <span className="tnum font-normal text-[#5a6285]">{s.jobs.length} von {MAX_JOBS}</span></h2><div className="flex flex-col gap-3">{s.jobs.map((j) => <Active key={j.id} s={s} id={j.id} />)}</div></section>}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {(['offen', 'fertig'] as const).map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)} className={`mr-3 text-xl font-bold transition-colors ${tab === t ? '' : 'text-[#5a6285] hover:text-[#141a33]'}`}>{t === 'offen' ? 'Offene Aufträge' : 'Erledigt'}</button>)}
            {tab === 'offen' && <div className="flex flex-wrap gap-1.5">{(['alle', 'design', 'text', 'data', 'code'] as Filter[]).map((f) => <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)} className={`min-h-8 rounded-full px-3.5 text-sm font-semibold transition-colors ${filter === f ? 'bg-[#141a33] text-white' : 'bg-white hover:bg-[#e3e7f7]'}`}>{f === 'alle' ? 'Alle' : SKILL_LABEL[f]}</button>)}</div>}
          </div>
          {tab === 'offen' ? <div className="flex flex-col gap-3">{offers.map((o) => <Offer key={o.id} s={s} o={o} onAccept={() => act((g) => acceptJob(g, o.id), 'open')} />)}{!offers.length && <p className="rounded-2xl bg-white p-6 text-[#5a6285]">In diesem Bereich ist gerade nichts offen. Neue Anfragen kommen im Lauf des Tages.</p>}</div>
            : <div className="divide-y divide-[#dfe3f3] rounded-2xl bg-white px-5">{s.finished.map((j) => <div key={j.id} className="tnum flex flex-wrap items-center gap-x-4 py-3"><div className="min-w-0 flex-1 basis-52"><b className="block">{j.title}</b><span className="text-sm text-[#5a6285]">{j.client}, {stamp(j.t)}</span></div><span className="flex items-center gap-1"><Star size={15} fill="#e0a100" stroke="#e0a100" />{num(j.rating, 1)}</span><b className="w-20 text-right">{eur0(j.pay)}</b></div>)}{!s.finished.length && <p className="py-6 text-[#5a6285]">Noch nichts abgeschlossen. Dein erster fertiger Auftrag erscheint hier.</p>}</div>}
        </div>
        <aside className="h-fit rounded-2xl bg-white p-5"><h2 className="text-lg font-bold">Deine Fähigkeiten</h2><p className="mb-4 text-sm text-[#5a6285]">Jede Stufe macht dich 8 % schneller und hebt die Bewertung.</p>
          {(Object.keys(SKILL_LABEL) as Skill[]).map((k) => { const lv = skillLevel(s.skills[k]); const base = xpForLevel(lv); return <div key={k} className="mb-3.5"><div className="tnum mb-1 flex justify-between"><b>{SKILL_LABEL[k]}</b><span className="text-[#5a6285]">Stufe {lv}</span></div><Meter label={`${SKILL_LABEL[k]} Fortschritt`} value={s.skills[k] - base} max={xpForLevel(lv + 1) - base} color={BLUE} track={TRACK} /></div>; })}
          <div className="tnum mt-5 flex justify-between border-t border-[#dfe3f3] pt-3"><span>Arbeitstempo</span><b>{pct(workSpeed(s), 0)}</b></div><p className="text-sm text-[#5a6285]">Bessere Technik und Möbel erhöhen es.</p>
        </aside>
      </div>
    </div>
  );
}

function Offer({ s, o, onAccept }: { s: GameState; o: JobOffer; onAccept: () => void }) {
  const level = skillLevel(s.skills[o.skill]); const locked = s.reputation < o.minReputation; const hours = o.hours / (workSpeed(s) * (1 + (level - 1) * 0.08)); const gap = o.difficulty - level;
  return (
    <article className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl bg-white p-5 transition-shadow hover:shadow-[0_6px_24px_-8px_rgb(43_75_216/.3)]">
      <div className="min-w-0 flex-1 basis-72"><div className="text-sm text-[#5a6285]">{o.client}{(s.clients[o.client] ?? 0) > 0 && <b className="text-[#2b4bd8]">, Stammkunde</b>}</div><h3 className="text-lg font-bold">{o.title}</h3><p>{o.brief}</p>
        <div className="tnum mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[#5a6285]"><span>{SKILL_LABEL[o.skill]}, Niveau {o.difficulty}</span><span>etwa {num(hours, 1)} Std. Arbeit</span><span>Frist {span(o.window)}</span><span>noch {span(o.expires - s.time)} online</span></div>
        {gap > 1 && !locked && <p className="mt-1 text-sm font-semibold text-[#a53a12]">Über deinem Niveau. Rechne mit einer schwächeren Bewertung.</p>}
      </div>
      <div className="flex items-center gap-4 @2xl:flex-col @2xl:items-end @2xl:gap-2"><span className="tnum text-2xl font-extrabold">{eur0(o.pay)}</span><button type="button" disabled={locked || s.jobs.length >= MAX_JOBS} onClick={onAccept} className="btn rounded-full bg-[#2b4bd8] text-white hover:bg-[#1f3bb8] disabled:hover:bg-[#2b4bd8]">{locked ? `Ab ${o.minReputation} Reputation` : s.jobs.length >= MAX_JOBS ? 'Kapazität voll' : 'Annehmen'}</button></div>
    </article>
  );
}

function Active({ s, id }: { s: GameState; id: number }) {
  const act = useGame.getState().act; const [confirm, setConfirm] = useState(false); const j = s.jobs.find((x) => x.id === id)!; const on = s.focus?.kind === 'job' && s.focus.id === id; const left = j.deadline - s.time;
  return (
    <article className={`rounded-2xl bg-white p-5 ${on ? 'outline-2 outline-[#2b4bd8]' : ''}`}>
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-lg font-bold">{j.title}</h3><div className="tnum text-sm text-[#5a6285]">{j.client}, {eur0(j.pay)}, <span className={left < 1440 ? 'font-bold text-[#a53a12]' : ''}><Clock size={13} className="mb-0.5 inline" /> noch {span(left)}</span></div></div>
        <div className="flex gap-2">{confirm ? <><button type="button" className="btn rounded-full bg-[#eceffa]" onClick={() => setConfirm(false)}>Behalten</button><button type="button" className="btn rounded-full bg-[#a53a12] text-white" onClick={() => act((g) => abandonJob(g, id), 'close')}>Abbrechen, −1,5 Ruf</button></> : <><button type="button" className="btn btn-quiet rounded-full" onClick={() => setConfirm(true)}>Absagen</button>{on ? <span className="btn rounded-full bg-[#eceffa] text-[#2b4bd8]">{isWorkTime(s.time) ? 'In Arbeit' : 'Weiter ab 8 Uhr'}</span> : <button type="button" className="btn rounded-full bg-[#141a33] text-white" onClick={() => act((g) => setFocus(g, { kind: 'job', id }))}>Daran arbeiten</button>}</>}</div></div>
      <div className="mt-3"><Meter label={`${j.title} Fortschritt`} value={j.done} max={j.hours} color={BLUE} track={TRACK} /></div>
    </article>
  );
}
