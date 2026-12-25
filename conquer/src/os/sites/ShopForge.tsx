import { Star } from 'lucide-react';
import { useState } from 'react';
import { addProduct, createShop, dailyVisitors, LISTING_FEE, NICHE_LABEL, SHOP_DAILY, SHOP_SETUP, shopRating, shopValuation, TEMPLATES } from '@/engine/shop';
import type { GameState, Niche, Shop } from '@/engine/types';
import { useGame } from '@/store/game';
import { eur, eur0, num, pct, stamp } from '@/ui/format';
import { Orders } from './shopforge/Orders';
import { ProductArt } from './shopforge/ProductArt';
import { ProductCard } from './shopforge/ProductCard';

export function ShopForge() {
  const s = useGame((g) => g.game)!; const [id, setId] = useState<number | 'neu'>(s.shops[0]?.id ?? 'neu'); const shop = s.shops.find((x) => x.id === id);
  return (
    <div className="site scroll bg-[#fffaf5] text-[#2c1322]">
      <header className="bg-[#5c2444] text-[#fff4ea]"><div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-4"><div className="flex-1 font-forge text-2xl font-semibold">ShopForge</div>
        <nav aria-label="Deine Shops" className="flex flex-wrap gap-1.5">{s.shops.map((x) => <button key={x.id} type="button" aria-pressed={x.id === id} onClick={() => setId(x.id)} className={`min-h-9 rounded-md px-3.5 font-semibold transition-colors ${x.id === id ? 'bg-[#f6b48a] text-[#2c1322]' : 'hover:bg-white/12'}`}>{x.name}</button>)}{s.shops.length > 0 && s.shops.length < 3 && <button type="button" aria-pressed={id === 'neu'} onClick={() => setId('neu')} className={`min-h-9 rounded-md px-3.5 font-semibold transition-colors ${id === 'neu' ? 'bg-[#f6b48a] text-[#2c1322]' : 'hover:bg-white/12'}`}>Shop gründen</button>}</nav></div></header>
      {shop ? <Dashboard key={shop.id} s={s} shop={shop} /> : <Found s={s} onDone={setId} />}
    </div>
  );
}

const trendWord = (t: number) => (t > 1.12 ? 'gefragt' : t < 0.88 ? 'schwach' : 'stabil');
function Found({ s, onDone }: { s: GameState; onDone: (id: number) => void }) {
  const [name, setName] = useState(''); const [niche, setNiche] = useState<Niche>('schreibtisch');
  const submit = () => { if (useGame.getState().act((g) => createShop(g, name, niche), 'buy')) onDone(useGame.getState().game!.shops.at(-1)!.id); };
  return (
    <form className="mx-auto max-w-4xl px-6 py-10" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <h1 className="font-forge text-4xl leading-tight font-semibold text-balance">Was willst du verkaufen?</h1><p className="mt-2 max-w-xl text-lg text-[#6d5261]">Such dir eine Nische. Die Nachfrage verändert sich täglich und gilt für alle Shops des Bereichs.</p>
      <fieldset className="m-0 mt-6 grid grid-cols-1 gap-3 border-0 p-0 @md:grid-cols-2 @3xl:grid-cols-4"><legend className="sr-only">Nische</legend>{(Object.keys(NICHE_LABEL) as Niche[]).map((n) => <button key={n} type="button" aria-pressed={niche === n} onClick={() => setNiche(n)} className={`rounded-xl p-4 text-left transition-colors ${niche === n ? 'bg-[#5c2444] text-[#fff4ea]' : 'bg-[#f7e8dc] hover:bg-[#f3dccb]'}`}><span className="flex justify-between rounded-lg bg-[#fffaf5] px-2">{TEMPLATES.filter((t) => t.niche === n).map((t) => <ProductArt key={t.id} id={t.id} className="h-14 w-[30%]" />)}</span><b className="mt-3 block font-forge text-xl">{NICHE_LABEL[n]}</b><span className="tnum">Nachfrage {trendWord(s.trends[n])}, {pct(s.trends[n], 0)}</span></button>)}</fieldset>
      <label htmlFor="shopname" className="mt-6 block font-semibold">Name deines Shops</label><div className="mt-1.5 flex flex-wrap gap-3"><input id="shopname" autoComplete="off" maxLength={24} value={name} onChange={(e) => setName(e.target.value)} className="h-12 min-w-0 flex-1 basis-60 rounded-lg border-2 border-[#5c2444] bg-white px-4 text-lg" /><button type="submit" disabled={name.trim().length < 2 || s.cash < SHOP_SETUP} className="btn h-12 bg-[#5c2444] px-6 text-lg text-[#fff4ea] hover:bg-[#743158]">Für {SHOP_SETUP} € gründen</button></div>
      <p className="mt-3 text-[#6d5261]">Danach {eur(SHOP_DAILY)} Grundgebühr am Tag. Ware kaufst du selbst ein.</p>
    </form>
  );
}

function Dashboard({ s, shop }: { s: GameState; shop: Shop }) {
  const act = useGame.getState().act; const rating = shopRating(shop); const week = shop.history.slice(-7); const sum = (k: 'revenue' | 'profit' | 'orders' | 'visitors') => week.reduce((a, d) => a + d[k], 0) + (k === 'visitors' ? shop.visitorsToday : shop.today[k]); const visitors = sum('visitors');
  const missing = TEMPLATES.filter((t) => t.niche === shop.niche && !shop.products.some((p) => p.templateId === t.id));
  const stats: [string, string, string][] = [[eur0(sum('revenue')), 'Umsatz', 'letzte 7 Tage und heute'], [eur0(sum('profit')), 'Ergebnis', 'nach Ware, Versand, Gebühren'], [num(visitors), 'Besucher', `heute etwa ${num(dailyVisitors(s, shop))} erwartet`], [visitors ? pct(sum('orders') / visitors) : '–', 'Conversion', `${num(sum('orders'))} versendete Bestellungen`], [rating ? num(rating, 1) : '–', 'Bewertung', `${shop.reviews.length} Rezensionen`], [num(shop.awareness), 'Bekanntheit', `Shopwert ${eur0(shopValuation(shop))}`]];
  return (
    <div className="mx-auto max-w-6xl px-6 py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h1 className="font-forge text-3xl font-semibold">{shop.name}</h1><span className="tnum text-[#6d5261]">{NICHE_LABEL[shop.niche]}, Nachfrage {trendWord(s.trends[shop.niche])} ({pct(s.trends[shop.niche], 0)})</span></div>
      <dl className="tnum m-0 mt-4 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-[#e7d3c4] py-4 @xl:grid-cols-3 @4xl:grid-cols-6">{stats.map(([v, l, n]) => <div key={l}><dt className="font-semibold">{l}</dt><dd className="m-0"><span className="font-forge text-2xl font-semibold">{v}</span><span className="block text-sm text-[#6d5261]">{n}</span></dd></div>)}</dl>
      <div className="mt-6 grid gap-8 @4xl:grid-cols-[1fr_20rem]">
        <div><h2 className="mb-3 font-forge text-2xl font-semibold">Sortiment</h2><div className="flex flex-col gap-4">{shop.products.map((p) => <ProductCard key={p.id} s={s} shop={shop} p={p} />)}</div>
          {missing.length > 0 && <><h3 className="mt-6 mb-2 font-semibold">{shop.products.length ? 'Sortiment erweitern' : 'Leg dein erstes Produkt an'}</h3><div className="grid gap-3 @xl:grid-cols-3">{missing.map((t) => <button key={t.id} type="button" onClick={() => act((g) => addProduct(g, shop.id, t.id), 'buy')} className="rounded-xl border-2 border-dashed border-[#d9b9a4] p-4 text-left transition-colors hover:border-[#5c2444] hover:bg-[#f7e8dc]"><ProductArt id={t.id} className="h-16" /><b className="mt-2 block">{t.name}</b><span className="block text-sm text-[#6d5261]">{t.blurb}</span><span className="tnum mt-1 block text-sm">Einkauf {eur(t.cost)}, üblich {eur0(t.worth)}</span><span className="mt-2 block font-semibold text-[#8a2f63]">Für {LISTING_FEE} € anlegen</span></button>)}</div></>}
        </div>
        <aside className="flex flex-col gap-8"><Orders shop={shop} />
          <section><h2 className="mb-2 font-forge text-2xl font-semibold">Rezensionen</h2>{shop.reviews.slice(0, 6).map((r) => <article key={r.id} className="border-b border-[#e7d3c4] py-2.5"><div className="flex items-center gap-2"><span role="img" aria-label={`${r.stars} von 5 Sternen`} className="flex">{[1, 2, 3, 4, 5].map((k) => <Star key={k} size={14} fill={k <= r.stars ? '#c9741f' : 'none'} stroke="#c9741f" />)}</span><b className="text-sm">{r.author}</b></div><p>{r.text}</p><span className="text-sm text-[#6d5261]">{shop.products.find((p) => p.id === r.productId)?.name}, {stamp(r.t)}</span></article>)}{!shop.reviews.length && <p className="text-[#6d5261]">Noch keine. Kunden bewerten Qualität, Preis und wie schnell du versendest.</p>}</section></aside>
      </div>
    </div>
  );
}
