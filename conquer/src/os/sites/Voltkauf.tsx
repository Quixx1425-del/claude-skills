import { useState } from 'react';
import { buyItem, ITEMS, missingFor, workSpeed, type Item } from '@/engine/hardware';
import { useGame } from '@/store/game';
import { eur0, pct } from '@/ui/format';
import { ItemArt } from '@/ui/ItemArt';

const GROUPS = ['Alles', 'Technik', 'Möbel', 'Wohnen'] as const;
export function Voltkauf() {
  const s = useGame((g) => g.game)!; const act = useGame.getState().act; const [group, setGroup] = useState<(typeof GROUPS)[number]>('Alles'); const items = ITEMS.filter((i) => i.price > 0 && (group === 'Alles' || i.group === group));
  const best = items.filter((i) => !s.owned.includes(i.id) && !missingFor(s, i)).sort((a, b) => b.speed / b.price - a.speed / a.price)[0];
  return (
    <div className="site scroll bg-white text-[#111]">
      <header className="bg-[#ffd21f] px-6 pt-5"><div className="mx-auto max-w-6xl"><div className="flex flex-wrap items-end justify-between gap-3"><div className="text-4xl font-black tracking-tight italic" style={{ fontStretch: '125%' }}>VOLTKAUF</div><p className="font-semibold">Heute bestellt, sofort aufgebaut.</p></div>
        <nav aria-label="Abteilungen" className="mt-4 flex gap-1">{GROUPS.map((g) => <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)} className={`rounded-t-lg px-4 py-2 font-bold transition-colors ${group === g ? 'bg-white' : 'hover:bg-[#ffe066]'}`}>{g}</button>)}</nav></div></header>
      <div className="mx-auto max-w-6xl px-6 py-6">
        <p className="mb-5">Dein Arbeitstempo liegt bei <b>{pct(workSpeed(s), 0)}</b>.{best && <> Am meisten Tempo fürs Geld bringt gerade: <b>{best.name}</b>.</>}</p>
        <div className="grid gap-x-5 gap-y-8 @lg:grid-cols-2 @3xl:grid-cols-3">{items.map((i) => <Card key={i.id} item={i} owned={s.owned.includes(i.id)} missing={missingFor(s, i)} short={i.price - s.cash} onBuy={() => act((g) => buyItem(g, i.id), 'buy')} />)}</div>
      </div>
    </div>
  );
}
function Card({ item, owned, missing, short, onBuy }: { item: Item; owned: boolean; missing: string | null; short: number; onBuy: () => void }) {
  return (
    <article className="group flex flex-col"><div className="grid h-40 place-items-center rounded-xl bg-[#eceae4]"><ItemArt id={item.id} className="h-32 transition-transform duration-300 group-hover:scale-105" /></div>
      <h3 className="mt-3 text-lg leading-tight font-bold">{item.name}</h3><p className="mt-1 flex-1 text-[#555]">{item.blurb}</p><p className="mt-1 font-semibold">Arbeitstempo +{Math.round(item.speed * 100)} %</p>
      <div className="mt-2 flex items-center justify-between gap-3"><span className="tnum text-2xl font-black">{eur0(item.price)}</span>{owned ? <span className="font-bold text-[#1f6b4a]">Gekauft</span> : <button type="button" disabled={!!missing || short > 0} onClick={onBuy} className="btn bg-[#111] text-white hover:bg-[#333] disabled:hover:bg-[#111]">{short > 0 && !missing ? `${eur0(Math.ceil(short))} fehlen` : 'Kaufen'}</button>}</div>
      <p className="mt-1 min-h-5 text-sm text-[#a53a12]">{!owned && missing && `Braucht zuerst: ${missing}`}</p></article>
  );
}
