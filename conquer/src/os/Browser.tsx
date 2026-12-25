import { ArrowLeft, ArrowRight, Lock, Plus, RotateCw, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { play } from '@/audio/sound';
import { useUi } from '@/store/ui';
import { FreelanceHub } from './sites/FreelanceHub';
import { ShopForge } from './sites/ShopForge';
import { StartPage } from './sites/StartPage';
import { TradeX } from './sites/TradeX';
import { Voltkauf } from './sites/Voltkauf';
import { SiteIcon } from './SiteIcon';
import { siteOf, SITES, useOs, type SiteId } from './store';

const PAGES: Record<SiteId, () => ReactNode> = { start: StartPage, freelancehub: FreelanceHub, tradex: TradeX, shopforge: ShopForge, voltkauf: Voltkauf };
/** Findet eine Website über Adresse oder Namen. */
export function lookup(text: string): SiteId | null {
  const q = text.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '').trim();
  if (!q) return null;
  const all = Object.entries(SITES) as [SiteId, (typeof SITES)[SiteId]][];
  return (all.find(([, s]) => s.host === q) ?? all.find(([id, s]) => id.startsWith(q) || s.name.toLowerCase().startsWith(q)))?.[0] ?? null;
}

export function Browser() {
  const os = useOs(); const tab = os.tabs.find((t) => t.id === os.tab)!; const site = siteOf(tab); const Page = PAGES[site];
  const [address, setAddress] = useState(SITES[site].host); const [reload, setReload] = useState(0);
  useEffect(() => setAddress(SITES[site].host), [site, tab.id]);
  const submit = () => { const hit = lookup(address); if (hit) { play('click'); os.go(hit); } else { play('error'); useUi.getState().toast('bad', 'Seite nicht gefunden', `„${address}“ gibt es in diesem Netz nicht.`); } };
  const nav = 'grid size-9 place-items-center rounded-lg text-type-2 transition-colors hover:bg-sheet-2 disabled:opacity-30';
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-end gap-1 bg-rule px-2">
        {os.tabs.map((t) => { const id = siteOf(t); const on = t.id === os.tab; return (
          <div key={t.id} className={`flex h-9 min-w-0 max-w-52 flex-1 items-center rounded-t-lg pl-2.5 text-sm transition-colors ${on ? 'bg-sheet font-semibold' : 'text-type-2 hover:bg-sheet/50'}`}>
            <button type="button" aria-pressed={on} onClick={() => { play('click'); os.selectTab(t.id); }} className="flex h-full min-w-0 flex-1 items-center gap-2"><SiteIcon site={id} size={16} /><span className="truncate">{SITES[id].name}</span></button>
            <button type="button" aria-label={`${SITES[id].name} schließen`} onClick={() => os.closeTab(t.id)} className="mx-1 grid size-6 place-items-center rounded hover:bg-black/8"><X size={13} /></button>
          </div>); })}
        <button type="button" aria-label="Neuer Tab" onClick={() => { play('click'); os.go('start', true); }} className="mb-1 grid size-7 place-items-center rounded-md hover:bg-sheet/60"><Plus size={16} /></button>
      </div>
      <div className="flex shrink-0 items-center gap-1 border-b border-rule bg-sheet px-2 py-1.5">
        <button type="button" aria-label="Zurück" className={nav} disabled={tab.at === 0} onClick={() => os.step(-1)}><ArrowLeft size={17} /></button>
        <button type="button" aria-label="Vor" className={nav} disabled={tab.at === tab.history.length - 1} onClick={() => os.step(1)}><ArrowRight size={17} /></button>
        <button type="button" aria-label="Neu laden" className={nav} onClick={() => { play('click'); setReload((n) => n + 1); }}><RotateCw size={15} /></button>
        <form className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-lg bg-sheet-2 px-3 focus-within:outline-2 focus-within:outline-type" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <Lock size={13} className="shrink-0 text-type-2" /><input aria-label="Adresse" spellCheck={false} value={address} onFocus={(e) => e.target.select()} onChange={(e) => setAddress(e.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
        </form>
      </div>
      <div key={`${tab.id}-${site}-${reload}`} className="rise min-h-0 flex-1"><Page /></div>
    </div>
  );
}
