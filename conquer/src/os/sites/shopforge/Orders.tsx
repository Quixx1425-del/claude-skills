import { FULFILLMENT_FEE, SHIPPING, shipAll, shipOrder, toggleFulfillment } from '@/engine/shop';
import type { Shop } from '@/engine/types';
import { useGame } from '@/store/game';
import { eur, span } from '@/ui/format';

export function Orders({ shop }: { shop: Shop }) {
  const act = useGame.getState().act; const now = useGame((g) => g.game!.time);
  return (
    <section><div className="mb-2 flex items-center justify-between"><h2 className="font-forge text-2xl font-semibold">Bestellungen <span className="tnum">{shop.orders.length || ''}</span></h2>{shop.orders.length > 1 && <button type="button" className="btn bg-[#5c2444] text-[#fff4ea] hover:bg-[#743158]" onClick={() => act((g) => shipAll(g, shop.id), 'cash')}>Alle versenden</button>}</div>
      <div className="scroll max-h-72">{shop.orders.slice(0, 40).map((o) => <div key={o.id} className="flex items-center gap-3 border-b border-[#e7d3c4] py-2"><div className="tnum min-w-0 flex-1"><b className="block truncate">{shop.products.find((p) => p.id === o.productId)?.name}</b><span className={`block text-sm ${now - o.t > 1440 ? 'font-semibold text-[#a53a12]' : 'text-[#6d5261]'}`}>{eur(o.price)}, {o.customer}, {o.city}<br />wartet {span(now - o.t)}</span></div><button type="button" className="btn min-h-9 bg-[#f7e8dc] px-3 hover:bg-[#f0d3bf]" onClick={() => act((g) => shipOrder(g, shop.id, o.id), 'cash')}>Versenden</button></div>)}</div>
      {!shop.orders.length && <p className="text-[#6d5261]">Alles verschickt. Neue Bestellungen erscheinen hier.</p>}
      <label className="mt-3 flex cursor-pointer items-start gap-3 rounded-xl bg-[#f7e8dc] p-3"><input type="checkbox" checked={shop.fulfillment} onChange={() => act((g) => toggleFulfillment(g, shop.id))} className="mt-1 size-4.5 accent-[#5c2444]" /><span><b>Versand automatisieren</b><span className="block text-sm text-[#6d5261]">Ein Dienstleister verschickt sofort. {eur(SHIPPING + FULFILLMENT_FEE)} statt {eur(SHIPPING)} je Paket.</span></span></label>
    </section>
  );
}
