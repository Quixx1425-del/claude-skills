import { useState } from 'react';
import { CATEGORY_LABEL, isNeutral, profitAndLoss } from '@/engine/core';
import { creditLimit, LIVING_COST, LOAN_RATE, netWorth, nextTaxDay, repayLoan, takeLoan, TAX_RATE, taxDue } from '@/engine/finance';
import { powerCost } from '@/engine/hardware';
import type { Category, GameState } from '@/engine/types';
import { useGame } from '@/store/game';
import { Chart } from '@/ui/Chart';
import { eur, eur0, num, parseNum, pct, signedEur, stamp } from '@/ui/format';
import { Segmented } from '@/ui/primitives';

const IN = '#1f8a70'; const OUT = '#d9582f';
type View = 'uebersicht' | 'ergebnis' | 'konto' | 'bank';
const VIEWS: { value: View; label: string }[] = [{ value: 'uebersicht', label: 'Übersicht' }, { value: 'ergebnis', label: 'Gewinn & Verlust' }, { value: 'konto', label: 'Konto' }, { value: 'bank', label: 'Bank & Steuern' }];

export function Finance() {
  const s = useGame((g) => g.game)!; const [view, setView] = useState<View>('uebersicht');
  return (
    <div className="site scroll flex flex-col bg-sheet">
      <div className="px-6 pt-4"><Segmented label="Ansicht" options={VIEWS} value={view} onChange={setView} className="flex-wrap bg-sheet-2" active="bg-type text-sheet" /></div>
      <div className="p-6">{view === 'uebersicht' ? <Overview s={s} /> : view === 'ergebnis' ? <Result s={s} /> : view === 'konto' ? <Ledger s={s} /> : <Bank s={s} />}</div>
    </div>
  );
}

function Overview({ s }: { s: GameState }) {
  const n = netWorth(s); const points = [...s.days.map((d) => ({ label: `Tag ${d.day}`, value: d.netWorth })), { label: 'Heute', value: n.total }];
  const parts: [string, number][] = [['Bankguthaben', n.cash], ['Wertpapiere', n.portfolio], ['Waren und offene Bestellungen', n.stock], ['Shops (Ertragswert)', n.shops], ['Ausstattung (Wiederverkauf)', n.equipment], ['Schulden', n.debt]];
  const month = s.days.slice(-30); const flow = month.length ? (s.cash - (s.days.at(-31)?.cash ?? 500)) / (month.length + 1) : 0;
  return (
    <div className="grid gap-x-10 gap-y-6 @2xl:grid-cols-[1.4fr_1fr]">
      <div>
        <div className="text-type-2">Unternehmenswert</div><div className="tnum wide text-4xl font-bold">{eur(n.total)}</div>
        <div className="mt-3 h-64">{points.length > 1 ? <Chart name="Unternehmenswert" points={points} format={eur0} color={IN} ink="#5b655f" grid="#e6e0d3" surface="#faf8f3" tip={(i) => <><b>{eur(points[i].value)}</b><br />{points[i].label}</>} /> : <p className="grid h-full place-items-center rounded-xl bg-sheet-2 px-8 text-center text-type-2">Der Verlauf beginnt mit dem ersten Tagesabschluss um Mitternacht.</p>}</div>
      </div>
      <div>
        <h3 className="mb-2 text-lg font-bold">Woraus er besteht</h3>
        <dl className="tnum m-0 divide-y divide-rule">{parts.map(([l, v]) => <div key={l} className="flex justify-between gap-4 py-2"><dt className="text-type-2">{l}</dt><dd className="m-0 font-semibold">{eur(v)}</dd></div>)}</dl>
        <dl className="tnum m-0 mt-4 divide-y divide-rule border-t-2 border-type"><div className="flex justify-between py-2"><dt className="text-type-2">Cashflow je Tag (30 Tage)</dt><dd className="m-0 font-semibold">{signedEur(flow)}</dd></div><div className="flex justify-between py-2"><dt className="text-type-2">Fixkosten je Tag</dt><dd className="m-0 font-semibold">{eur(LIVING_COST + powerCost(s))}</dd></div><div className="flex justify-between py-2"><dt className="text-type-2">Reputation</dt><dd className="m-0 font-semibold">{num(s.reputation)} von 100</dd></div></dl>
      </div>
    </div>
  );
}

function Result({ s }: { s: GameState }) {
  const [range, setRange] = useState(7); const cur = profitAndLoss(s.today);
  const days = [...s.days.map((d) => ({ day: d.day, revenue: d.revenue, expenses: d.expenses, byCat: d.byCat })), { day: (s.days.at(-1)?.day ?? 0) + 1, revenue: cur.revenue, expenses: cur.expenses, byCat: s.today }].slice(-range);
  const sums: Partial<Record<Category, number>> = {}; for (const d of days) for (const [c, v] of Object.entries(d.byCat) as [Category, number][]) if (!isNeutral(c)) sums[c] = (sums[c] ?? 0) + v;
  const revenue = days.reduce((a, d) => a + d.revenue, 0); const expenses = days.reduce((a, d) => a + d.expenses, 0); const max = Math.max(1, ...days.flatMap((d) => [d.revenue, d.expenses]));
  const rows = (Object.entries(sums) as [Category, number][]).filter(([, v]) => v).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])); const top = Math.max(1, ...rows.map(([, v]) => Math.abs(v)));
  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <dl className="tnum m-0 flex flex-wrap gap-x-8 gap-y-2">{([['Umsatz', revenue, IN], ['Ausgaben', expenses, OUT], ['Gewinn', revenue - expenses, '']] as const).map(([l, v, c]) => <div key={l}><dt className="flex items-center gap-2 text-type-2">{c && <span className="size-2.5 rounded-sm" style={{ background: c }} />}{l}</dt><dd className="m-0 text-2xl font-bold">{eur(v)}</dd></div>)}</dl>
        <Segmented label="Zeitraum" options={[{ value: 7, label: '7 Tage' }, { value: 30, label: '30 Tage' }]} value={range} onChange={setRange} className="bg-sheet-2" active="bg-type text-sheet" />
      </div>
      <div className="mt-5 flex h-40 items-end gap-1 border-b border-type-2">
        {days.map((d) => <div key={d.day} title={`Tag ${d.day}: Umsatz ${eur(d.revenue)}, Ausgaben ${eur(d.expenses)}`} className="flex h-full max-w-14 flex-1 items-end justify-center gap-0.5 rounded-t hover:bg-sheet-2">
          <div className="w-1/2 max-w-5 rounded-t" style={{ height: `${(d.revenue / max) * 100}%`, background: IN }} /><div className="w-1/2 max-w-5 rounded-t" style={{ height: `${(d.expenses / max) * 100}%`, background: OUT }} /></div>)}
      </div>
      <div className="tnum mt-1 flex justify-between text-sm text-type-2"><span>Tag {days[0].day}</span><span>Höchster Balken {eur0(max)}</span><span>Heute</span></div>
      <h3 className="mt-6 mb-1 text-lg font-bold">Nach Kategorie</h3>
      <div className="divide-y divide-rule">{rows.map(([c, v]) => <div key={c} className="tnum grid grid-cols-[10rem_1fr_6.5rem] items-center gap-3 py-2"><span className="truncate">{CATEGORY_LABEL[c]}</span><div className="h-2.5 rounded-r" style={{ width: `${(Math.abs(v) / top) * 100}%`, background: v > 0 ? IN : OUT }} /><span className="text-right font-semibold">{signedEur(v)}</span></div>)}</div>
      {!rows.length && <p className="text-type-2">In diesem Zeitraum gab es noch keine Einnahmen oder Ausgaben.</p>}
    </div>
  );
}

function Ledger({ s }: { s: GameState }) {
  return (
    <table className="tnum w-full border-collapse text-left"><thead className="text-sm text-type-2"><tr className="border-b border-type-2"><th className="py-2 font-medium">Zeit</th><th className="font-medium">Buchung</th><th className="font-medium @max-xl:hidden">Kategorie</th><th className="text-right font-medium">Betrag</th></tr></thead>
      <tbody>{s.ledger.slice(0, 100).map((t) => <tr key={t.id} className="border-b border-rule"><td className="py-2 pr-4 text-sm whitespace-nowrap text-type-2">{stamp(t.t)}</td><td className="pr-4">{t.label}</td><td className="pr-4 text-type-2 @max-xl:hidden">{CATEGORY_LABEL[t.cat]}</td><td className="text-right font-semibold whitespace-nowrap">{signedEur(t.amount)}</td></tr>)}</tbody></table>
  );
}

function Bank({ s }: { s: GameState }) {
  const act = useGame.getState().act; const [text, setText] = useState('200'); const amount = parseNum(text); const limit = creditLimit(s);
  return (
    <div className="grid gap-10 @2xl:grid-cols-2">
      <section><h3 className="text-lg font-bold">Kredit</h3>
        <dl className="tnum m-0 my-2 divide-y divide-rule">{[['Offene Schulden', eur(s.debt)], ['Kreditrahmen', eur0(limit)], ['Zinsen je Tag', `${pct(LOAN_RATE, 2)}, aktuell ${eur(s.debt * LOAN_RATE)}`]].map(([l, v]) => <div key={l} className="flex justify-between gap-4 py-2"><dt className="text-type-2">{l}</dt><dd className="m-0 text-right font-semibold">{v}</dd></div>)}</dl>
        <label htmlFor="loan" className="text-sm font-semibold">Betrag in Euro</label>
        <div className="mt-1 flex flex-wrap gap-2"><input id="loan" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} className="tnum h-10 w-32 rounded-lg border border-type-2 bg-white px-3" />
          <button type="button" className="btn bg-type text-sheet" onClick={() => act((g) => takeLoan(g, amount), 'cash')}>Aufnehmen</button><button type="button" className="btn bg-sheet-2 hover:bg-rule" disabled={!s.debt} onClick={() => act((g) => repayLoan(g, amount), 'buy')}>Tilgen</button></div>
        <p className="mt-3 text-sm text-type-2">Der Rahmen wächst mit Reputation und Unternehmenswert.</p>
      </section>
      <section><h3 className="text-lg font-bold">Steuern</h3>
        <dl className="tnum m-0 my-2 divide-y divide-rule">{[['Steuerpflichtiger Gewinn', eur(s.taxable)], ['Steuersatz', pct(TAX_RATE, 0)], ['Voraussichtlich fällig', eur(taxDue(s))], ['Nächste Abbuchung', `Ende von Tag ${nextTaxDay(s)}`]].map(([l, v]) => <div key={l} className="flex justify-between gap-4 py-2"><dt className="text-type-2">{l}</dt><dd className="m-0 text-right font-semibold">{v}</dd></div>)}</dl>
        <p className="text-sm text-type-2">Betriebsausgaben senken den Gewinn. Miete und Leben zählen nicht dazu. Verluste werden in die nächste Woche übernommen.</p>
      </section>
    </div>
  );
}
