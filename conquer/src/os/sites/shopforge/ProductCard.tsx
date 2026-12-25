import { useEffect, useState } from 'react';
import { BATCHES, batchCost, conversion, devCost, devHours, expectedSales, MAX_LEVEL, orderStock, perceivedValue, setPrice, SHIPPING, startDevelopment, toggleListing } from '@/engine/shop';
import type { GameState, Product, Shop } from '@/engine/types';
import { setFocus } from '@/engine/work';
import { useGame } from '@/store/game';
import { eur, num, parseNum, pct, span } from '@/ui/format';
import { Meter } from '@/ui/primitives';
import { ProductArt } from './ProductArt';

const quiet = 'btn min-h-9 bg-[#f7e8dc] px-3 hover:bg-[#f0d3bf]';
export function ProductCard({ s, shop, p }: { s: GameState; shop: Shop; p: Product }) {
  const act = useGame.getState().act; const [text, setText] = useState(num(p.price, 2)); const [qty, setQty] = useState(5); useEffect(() => setText(num(p.price, 2)), [p.price]);
  const draft = parseNum(text); const valid = draft >= 1 && draft <= 999; const preview = valid ? { ...p, price: draft } : p; const ratio = preview.price / perceivedValue(p); const unit = batchCost(p, qty) / qty; const coming = shop.deliveries.filter((d) => d.productId === p.id); const cost = batchCost(p, qty); const focused = s.focus?.kind === 'product' && s.focus.id === p.id;
  return (
    <article className="rounded-2xl bg-white p-5 shadow-[0_1px_0_#e7d3c4,0_10px_26px_-20px_rgb(92_36_68/.6)]">
      <div className="flex items-start gap-4"><div className="grid size-20 shrink-0 place-items-center rounded-xl bg-[#f7e8dc]"><ProductArt id={p.templateId} className="h-15" /></div>
        <div className="min-w-0 flex-1"><h3 className="font-forge text-xl font-semibold">{p.name}{p.level > 1 && ` ${p.level}`}</h3><div className="tnum text-[#6d5261]">{num(p.sold)} verkauft, {eur(p.revenue)} Umsatz, {eur(p.cost)} Wareneinsatz</div><div className="tnum mt-1.5 flex items-center gap-3"><span className="w-28 shrink-0 text-sm">Qualität {p.quality}</span><Meter label="Qualität" value={p.quality} max={100} color="#8a2f63" track="#f3dccb" /></div></div>
        <button type="button" className={quiet} onClick={() => act((g) => toggleListing(g, shop.id, p.id))}>{p.listed ? 'Verbergen' : 'Anbieten'}</button></div>
      <div className="mt-4 grid gap-5 border-t border-[#f0dfd2] pt-4 @2xl:grid-cols-3">
        <form onSubmit={(e) => { e.preventDefault(); act((g) => setPrice(g, shop.id, p.id, draft)); }}><label htmlFor={`price${p.id}`} className="font-semibold">Verkaufspreis</label><div className="mt-1 flex gap-2"><input id={`price${p.id}`} inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} className="tnum h-9 w-24 rounded-lg border border-[#b48b76] px-2.5" /><button type="submit" disabled={!valid || draft === p.price} className={quiet}>Ändern</button></div>
          <p className="tnum mt-1.5 text-sm text-[#6d5261]">{ratio > 1.15 ? 'Wirkt teuer.' : ratio < 0.8 ? 'Sehr günstig.' : 'Wirkt fair.'} {pct(conversion(shop, preview))} der Besucher kaufen, etwa {num(expectedSales(s, shop, preview), 1)} am Tag. Marge {eur(preview.price - unit - SHIPPING)}.</p></form>
        <div><label htmlFor={`qty${p.id}`} className="font-semibold">Lager: <span className={`tnum ${p.stock ? '' : 'text-[#a53a12]'}`}>{p.stock ? `${p.stock} Stück` : 'leer'}</span></label><div className="mt-1 flex gap-2"><select id={`qty${p.id}`} value={qty} onChange={(e) => setQty(+e.target.value)} className="tnum h-9 rounded-lg border border-[#b48b76] bg-white px-2">{BATCHES.map((b) => <option key={b.qty} value={b.qty}>{b.qty} Stück{b.discount ? `, −${b.discount * 100} %` : ''}</option>)}</select></div>
          <button type="button" disabled={s.cash < cost} className={`${quiet} tnum mt-2`} onClick={() => act((g) => orderStock(g, shop.id, p.id, qty), 'buy')}>Für {eur(cost)} bestellen</button>{coming.map((d) => <p key={d.id} className="tnum mt-1 text-sm text-[#6d5261]">{d.qty} Stück kommen in {span(d.arrives - s.time)}</p>)}</div>
        <div><span className="font-semibold">Entwicklung</span>{p.dev !== null ? <div className="mt-2"><Meter label="Entwicklung" value={p.dev} max={devHours(p)} color="#8a2f63" track="#f3dccb" /><p className="tnum mt-1.5 text-sm text-[#6d5261]">{num(p.dev, 1)} von {devHours(p)} Arbeitsstunden</p>{focused ? <p className="text-sm font-semibold">Du arbeitest gerade daran.</p> : <button type="button" className={`${quiet} mt-1`} onClick={() => act((g) => setFocus(g, { kind: 'product', shopId: shop.id, id: p.id }))}>Daran arbeiten</button>}</div>
          : p.level >= MAX_LEVEL ? <p className="mt-1 text-sm text-[#6d5261]">Ausentwickelt. Besser geht es nicht.</p> : <><p className="mt-1 text-sm text-[#6d5261]">Version {p.level + 1} bringt +11 Qualität und braucht {devHours(p)} Stunden.</p><button type="button" disabled={s.cash < devCost(p)} className={`${quiet} mt-2`} onClick={() => act((g) => startDevelopment(g, shop.id, p.id), 'open')}>Für {devCost(p)} € starten</button></>}</div>
      </div>
    </article>
  );
}
