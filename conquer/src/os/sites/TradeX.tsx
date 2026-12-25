import { useState } from 'react';
import { buyAsset, dayChange, isCrypto, isOpen, LISTING, LISTINGS, orderFee, portfolioCost, portfolioValue, riskReturn, SECTOR_LABEL, sellAsset } from '@/engine/market';
import type { GameState } from '@/engine/types';
import { useGame } from '@/store/game';
import { Chart, Spark } from '@/ui/Chart';
import { eur, num, parseNum, quote, signedEur, signedPct, stamp } from '@/ui/format';
import { Segmented } from '@/ui/primitives';

const UP = '#2fae9f'; const DOWN = '#ee6a4c'; const col = (v: number) => (v >= 0 ? UP : DOWN);
const LINE = 'border-[#202c30]'; const DIM = 'text-[#93a3a7]'; const seg = { className: 'bg-[#172124]', active: 'bg-[#e6eded] text-[#0c1214]' };
type Range = '1T' | '1W' | '1M' | '3M';
const RISK = ['', 'Niedrig', 'Moderat', 'Erhöht', 'Hoch', 'Sehr hoch'];
/** Tendenz steht immer mit Vorzeichen, die Farbe unterstützt nur. */
const Move = ({ v, children }: { v: number; children: string }) => <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="size-0 border-x-4 border-x-transparent" style={v >= 0 ? { borderBottom: `6px solid ${UP}` } : { borderTop: `6px solid ${DOWN}` }} />{children}</span>;

export function TradeX() {
  const s = useGame((g) => g.game)!; const [id, setId] = useState('NVAR'); const [kind, setKind] = useState<'aktien' | 'krypto'>('aktien');
  const list = LISTINGS.filter((l) => (l.sector === 'krypto') === (kind === 'krypto')); const value = portfolioValue(s); const gain = value - portfolioCost(s);
  return (
    <div className="site scroll bg-[#0c1214] text-[#e6eded]">
      <header className={`flex flex-wrap items-center gap-x-7 gap-y-1 border-b px-5 py-3 ${LINE}`}><div className="wide text-xl font-extrabold">Trade<span className="text-[#2fae9f]">X</span></div><span className={DIM}>{isOpen('NVAR', s.time) ? 'Börse geöffnet bis 17:30' : 'Börse geschlossen, öffnet 9:00'}. Krypto handelt rund um die Uhr.</span></header>
      <div className="grid @4xl:h-[calc(100%-3.4rem)] @4xl:min-h-[36rem] @4xl:grid-cols-[17rem_1fr_17rem]">
        <section aria-label="Markt" className={`scroll border-r p-3 @max-4xl:border-b @max-4xl:border-r-0 ${LINE}`}><Segmented label="Markt" {...seg} options={[{ value: 'aktien', label: 'Aktien' }, { value: 'krypto', label: 'Krypto' }]} value={kind} onChange={setKind} />
          <ul className="m-0 mt-2 list-none p-0 @max-4xl:grid @max-4xl:grid-cols-2">{list.map((l) => { const a = s.market.assets[l.id]; const d = dayChange(a, s.time); return <li key={l.id}><button type="button" aria-pressed={l.id === id} onClick={() => setId(l.id)} className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${l.id === id ? 'bg-[#1c292d]' : 'hover:bg-[#141d20]'}`}><span className="min-w-0 flex-1"><b className="block">{l.id}</b><span className={`block truncate text-sm ${DIM}`}>{l.name}</span></span><Spark values={a.intraday.slice(-48).map((p) => p[1])} color={col(d)} width={44} /><span className="text-right font-mono text-[13px]"><span className="block">{quote(a.price)}</span><Move v={d}>{signedPct(d)}</Move></span></button></li>; })}</ul>
        </section>
        <Detail s={s} id={id} />
        <aside className={`scroll border-l p-4 @max-4xl:border-t @max-4xl:border-l-0 ${LINE}`}><Order key={id} s={s} id={id} />
          <h3 className={`mt-6 border-t pt-4 font-bold ${LINE}`}>Portfolio</h3><div className="font-mono text-xl">{eur(value)}</div>{value > 0 && <div className="font-mono text-sm"><Move v={gain}>{`${signedEur(gain)} offen`}</Move></div>}<div className={`text-sm ${DIM}`}>Realisiert <span className="font-mono">{signedEur(s.stats.tradingProfit)}</span></div>
          <ul className="m-0 mt-2 list-none p-0">{Object.entries(s.market.positions).map(([pid, p]) => { const v = p.qty * s.market.assets[pid].price; return <li key={pid}><button type="button" onClick={() => setId(pid)} className="flex w-full justify-between rounded-lg px-2 py-2 text-left hover:bg-[#141d20]"><span><b>{pid}</b><span className={`block text-sm ${DIM}`}>{num(p.qty, p.qty < 10 ? 4 : 2)} Stück</span></span><span className="text-right font-mono text-[13px]"><span className="block">{eur(v)}</span><Move v={v - p.cost}>{signedPct(v / p.cost - 1)}</Move></span></button></li>; })}{!value && <li className={`py-1 text-sm ${DIM}`}>Du hältst noch keine Werte.</li>}</ul>
        </aside>
      </div>
    </div>
  );
}

function Detail({ s, id }: { s: GameState; id: string }) {
  const [range, setRange] = useState<Range>('1W'); const [style, setStyle] = useState<'linie' | 'kerzen'>('linie'); const def = LISTING[id]; const a = s.market.assets[id]; const daily = range === '1M' || range === '3M';
  const intra = a.intraday.filter(([t]) => t > s.time - (range === '1T' ? 1440 : 7 * 1440)); const candles = a.candles.slice(range === '1M' ? -30 : -90).map((c) => ({ ...c, label: c.day > 0 ? `Tag ${c.day}` : `vor ${Math.ceil(s.time / 1440) - c.day} T.` }));
  const points = daily ? candles.map((c) => ({ label: c.label, value: c.c })) : [...intra.map(([t, p]) => ({ label: stamp(t), value: p })), { label: 'Jetzt', value: a.price }];
  const change = a.price / points[0].value - 1; const r = riskReturn(a); const pos = s.market.positions[id]; const news = s.market.news.filter((n) => n.assetId === id).concat(s.market.news.filter((n) => n.assetId !== id)).slice(0, 5);
  return (
    <section aria-label={def.name} className="scroll flex min-w-0 flex-col p-5">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-bold">{def.name} <span className={`font-normal ${DIM}`}>{SECTOR_LABEL[def.sector]}</span></h2><div className="font-mono text-3xl font-semibold">{quote(a.price)} €</div><div className="font-mono text-sm"><Move v={change}>{signedPct(change, 2)}</Move> <span className={DIM}>im Zeitraum</span></div></div>
        <div className="flex flex-wrap gap-2">{daily && <Segmented label="Darstellung" {...seg} options={[{ value: 'linie', label: 'Linie' }, { value: 'kerzen', label: 'Kerzen' }]} value={style} onChange={setStyle} />}<Segmented label="Zeitraum" {...seg} options={(['1T', '1W', '1M', '3M'] as Range[]).map((v) => ({ value: v, label: v }))} value={range} onChange={setRange} /></div></div>
      <div className="mt-4 h-72 shrink-0 font-mono">{daily && style === 'kerzen'
        ? <Chart name={def.name} candles={candles} format={quote} color={UP} down={DOWN} ink="#93a3a7" grid="#1a2529" surface="#0c1214" tip={(i) => <>{candles[i].label}<br />Eröffnung {quote(candles[i].o)}<br />Hoch {quote(candles[i].h)}<br />Tief {quote(candles[i].l)}<br /><b>Schluss {quote(candles[i].c)}</b></>} />
        : <Chart name={def.name} points={points} format={quote} color={col(change)} ink="#93a3a7" grid="#1a2529" surface="#0c1214" tip={(i) => <><b>{quote(points[i].value)} €</b><br />{points[i].label}</>} baseline={pos ? { value: pos.cost / pos.qty, label: 'Dein Einstand' } : undefined} />}</div>
      <dl className={`m-0 mt-4 grid grid-cols-2 gap-4 border-y py-3 @2xl:grid-cols-4 ${LINE}`}>
        <div><dt className={`text-sm ${DIM}`}>Risiko</dt><dd className="m-0 font-semibold">{RISK[r.level]}<span aria-hidden="true" className="mt-1.5 flex gap-1">{[1, 2, 3, 4, 5].map((k) => <i key={k} className={`h-1.5 w-4 rounded-sm ${k <= r.level ? 'bg-[#e6eded]' : 'bg-[#283539]'}`} />)}</span></dd></div>
        <div><dt className={`text-sm ${DIM}`}>Schwankung je Tag</dt><dd className="m-0 font-mono font-semibold">± {num(r.vol * 100, 1)} %</dd></div><div><dt className={`text-sm ${DIM}`}>Rendite 30 Tage</dt><dd className="m-0 font-mono font-semibold"><Move v={r.ret}>{signedPct(r.ret)}</Move></dd></div><div><dt className={`text-sm ${DIM}`}>Profil</dt><dd className="m-0 text-sm">{def.about}</dd></div>
      </dl>
      <h3 className="mt-4 font-bold">Marktnews</h3>{news.map((n) => <article key={n.id} className={`border-b py-2.5 ${LINE}`}><h4 className="m-0 font-semibold">{n.headline}</h4><p className={`text-sm ${DIM}`}>{n.body} {stamp(n.t)}</p></article>)}{!news.length && <p className={`mt-1 text-sm ${DIM}`}>Heute noch keine Meldungen. Nachrichten bewegen den Kurs sofort und über den folgenden Tag. Gerüchte verpuffen oft.</p>}
    </section>
  );
}

function Order({ s, id }: { s: GameState; id: string }) {
  const act = useGame.getState().act; const [side, setSide] = useState<'kauf' | 'verkauf'>('kauf'); const [text, setText] = useState('100'); const [share, setShare] = useState(1);
  const pos = s.market.positions[id]; const price = s.market.assets[id].price; const open = isOpen(id, s.time); const amount = parseNum(text); const valid = Number.isFinite(amount) && amount >= 5; const proceeds = pos ? pos.qty * share * price : 0; const buying = side === 'kauf' || !pos;
  const Row = ({ l, v }: { l: string; v: string }) => <div className="flex justify-between py-1 text-sm"><span className={DIM}>{l}</span><span className="font-mono">{v}</span></div>;
  return (
    <div><h3 className="mb-2 font-bold">{id} handeln</h3>{pos && <Segmented label="Richtung" {...seg} options={[{ value: 'kauf', label: 'Kaufen' }, { value: 'verkauf', label: 'Verkaufen' }]} value={side} onChange={setSide} />}
      {buying ? <form className="mt-2" onSubmit={(e) => { e.preventDefault(); act((g) => buyAsset(g, id, amount), 'buy'); }}>
        <label htmlFor="amount" className={`text-sm ${DIM}`}>Betrag in Euro</label><input id="amount" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-[#33444a] bg-[#111a1d] px-3 font-mono text-lg" />
        <div className="my-2 flex gap-1.5">{[0.25, 0.5, 1].map((f) => <button key={f} type="button" onClick={() => setText(num(Math.max(0, Math.floor(s.cash * f * 100) / 100), 2).replace(/\./g, ''))} className="h-8 flex-1 rounded-md bg-[#172124] text-sm hover:bg-[#223034]">{f * 100} %</button>)}</div>
        <Row l="Stück" v={valid ? num((amount - orderFee(amount)) / price, 4) : '–'} /><Row l="Gebühr" v={valid ? eur(orderFee(amount)) : '–'} /><button type="submit" disabled={!open || !valid || amount > s.cash} className="btn mt-2 w-full bg-[#2fae9f] text-[#04201c] hover:bg-[#45c4b5]">{open ? (valid && amount > s.cash ? 'Guthaben reicht nicht' : 'Kaufen') : 'Öffnet um 9:00'}</button></form>
        : <div className="mt-2"><div className="my-2 flex gap-1.5">{[0.25, 0.5, 1].map((f) => <button key={f} type="button" aria-pressed={share === f} onClick={() => setShare(f)} className={`h-9 flex-1 rounded-md text-sm ${share === f ? 'bg-[#e6eded] text-[#0c1214]' : 'bg-[#172124] hover:bg-[#223034]'}`}>{f * 100} %</button>)}</div><Row l="Erlös" v={eur(proceeds)} /><Row l="Gebühr" v={eur(orderFee(proceeds))} /><Row l="Gewinn" v={signedEur(proceeds - pos.cost * share)} /><button type="button" disabled={!open} onClick={() => act((g) => sellAsset(g, id, share), 'cash')} className="btn mt-2 w-full bg-[#ee6a4c] text-[#2a0d05] hover:bg-[#fb8063]">{open ? 'Verkaufen' : 'Öffnet um 9:00'}</button></div>}
      {isCrypto(id) && <p className={`mt-2 text-sm ${DIM}`}>Kryptowerte schwanken deutlich stärker als Aktien.</p>}</div>
  );
}
