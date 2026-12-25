import { Search } from 'lucide-react';
import { useState } from 'react';
import { play } from '@/audio/sound';
import { dayChange, LISTING } from '@/engine/market';
import { useGame } from '@/store/game';
import { signedPct, stamp } from '@/ui/format';
import { SiteIcon } from '../SiteIcon';
import { SITES, useOs, type SiteId } from '../store';

export function StartPage() {
  const s = useGame((g) => g.game)!; const go = useOs((o) => o.go); const [q, setQ] = useState('');
  const hits = (Object.keys(SITES) as SiteId[]).filter((id) => id !== 'start' && `${SITES[id].name} ${SITES[id].about} ${SITES[id].host}`.toLowerCase().includes(q.trim().toLowerCase()));
  const visit = (id: SiteId) => { play('click'); go(id); };
  return (
    <div className="site scroll bg-sheet">
      <div className="mx-auto max-w-2xl px-6 pt-14 pb-10">
        <h1 className="wide text-3xl font-bold">Guten Tag, {s.founder}</h1>
        <form className="mt-5 flex h-13 items-center gap-3 rounded-xl border-2 border-type px-4" onSubmit={(e) => { e.preventDefault(); if (hits[0]) visit(hits[0]); }}>
          <Search size={19} /><input aria-label="Im Netz suchen" placeholder="Wonach suchst du?" value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1 bg-transparent text-lg outline-none" />
        </form>
        <ul className="m-0 mt-4 list-none p-0">
          {hits.map((id) => <li key={id}><button type="button" onClick={() => visit(id)} className="flex w-full items-center gap-4 rounded-xl px-3 py-3 text-left transition-colors hover:bg-sheet-2"><SiteIcon site={id} size={38} /><span><b className="block">{SITES[id].name}</b><span className="text-type-2">{SITES[id].about}</span></span></button></li>)}
          {!hits.length && <li className="px-3 py-4 text-type-2">Keine Treffer für „{q}“. Versuch es mit „Shop“ oder „Aktien“.</li>}
        </ul>
        {s.market.news.length > 0 && <section className="mt-8 border-t-2 border-type pt-3"><h2 className="mb-1 text-lg font-bold">Wirtschaft</h2>
          {s.market.news.slice(0, 4).map((n) => <article key={n.id} className="border-b border-rule py-3"><h3 className="font-semibold">{n.headline}</h3><p className="text-sm text-type-2">{n.body} {LISTING[n.assetId].id} steht heute bei {signedPct(dayChange(s.market.assets[n.assetId], s.time))}. {stamp(n.t)}</p></article>)}</section>}
      </div>
    </div>
  );
}
