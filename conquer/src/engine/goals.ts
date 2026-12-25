import { addReputation, notify } from './core';
import { netWorth } from './finance';
import type { GameState } from './types';

export interface Goal {
  id: string;
  title: string;
  hint: string;
  rep: number;
  /** Fortschritt als [aktuell, Ziel] – kommt immer aus dem echten Spielstand. */
  progress: (s: GameState) => [number, number];
}
const flag = (v: boolean): [number, number] => [v ? 1 : 0, 1];

export const GOALS: readonly Goal[] = [
  { id: 'accept', title: 'Nimm deinen ersten Auftrag an', hint: 'Setz dich an den Computer und öffne FreelanceHub.', rep: 1, progress: (s) => flag(s.jobs.length > 0 || s.stats.jobsDone > 0) },
  { id: 'job1', title: 'Schließ einen Auftrag ab', hint: 'Du arbeitest täglich von 8 bis 20 Uhr. Stell die Zeit schneller.', rep: 2, progress: (s) => [Math.min(1, s.stats.jobsDone), 1] },
  { id: 'trade', title: 'Mach deinen ersten Trade', hint: 'Kauf auf TradeX für einen kleinen Betrag. Krypto handelt rund um die Uhr.', rep: 1, progress: (s) => flag(s.stats.trades > 0) },
  { id: 'monitor', title: 'Stell einen richtigen Monitor auf', hint: 'Bei Voltkauf für 149 €. Du arbeitest danach schneller.', rep: 1, progress: (s) => flag(s.owned.includes('monitor1')) },
  { id: 'shop', title: 'Gründe einen Onlineshop', hint: 'ShopForge: Nische wählen, Produkt anlegen, Ware bestellen.', rep: 2, progress: (s) => flag(s.shops.length > 0) },
  { id: 'orders10', title: 'Versende 10 Bestellungen', hint: 'Fairer Preis, volles Lager, schneller Versand.', rep: 3, progress: (s) => [Math.min(10, s.stats.ordersShipped), 10] },
  { id: 'pc', title: 'Ersetze den alten Laptop', hint: 'Ein Tower beschleunigt jede Arbeit um 35 %.', rep: 2, progress: (s) => flag(s.owned.some((i) => i === 'pc' || i === 'workstation')) },
  { id: 'worth2500', title: 'Erreiche 2.500 € Unternehmenswert', hint: 'Shops werden nach ihrem laufenden Ertrag bewertet.', rep: 3, progress: (s) => [Math.max(0, Math.min(2500, netWorth(s).total)), 2500] },
  { id: 'develop', title: 'Bring ein Produkt auf Version 3', hint: 'Entwicklung kostet Arbeitszeit, hebt aber Qualität und Preis.', rep: 3, progress: (s) => [Math.min(3, Math.max(1, ...s.shops.flatMap((x) => x.products.map((p) => p.level)))), 3] },
  { id: 'dual', title: 'Richte einen Arbeitsplatz mit zwei Monitoren ein', hint: 'Tower und Zweitmonitor gibt es bei Voltkauf.', rep: 2, progress: (s) => flag(!!s.placed.monitor1 && !!s.placed.monitor2) },
  { id: 'worth10k', title: 'Erreiche 10.000 € Unternehmenswert', hint: 'Mehrere Einnahmequellen machen dich krisenfest.', rep: 5, progress: (s) => [Math.max(0, Math.min(10000, netWorth(s).total)), 10000] },
  { id: 'worth50k', title: 'Erreiche 50.000 € Unternehmenswert', hint: 'Aus dem Schlafzimmer heraus. Das glaubt dir keiner.', rep: 10, progress: (s) => [Math.max(0, Math.min(50000, netWorth(s).total)), 50000] },
];

export const currentGoal = (s: GameState) => GOALS.find((g) => !s.goals.includes(g.id)) ?? null;

export function checkGoals(s: GameState) {
  for (const g of GOALS) {
    if (s.goals.includes(g.id)) continue;
    const [now, target] = g.progress(s);
    if (now < target) continue;
    s.goals.push(g.id);
    addReputation(s, g.rep);
    notify(s, 'good', 'Ziel erreicht', `${g.title}. +${g.rep} Reputation.`);
  }
}
