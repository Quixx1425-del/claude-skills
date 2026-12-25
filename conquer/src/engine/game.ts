import { book, dayOf, MIN_PER_DAY, notify, rand, TICK } from './core';
import { closeDay } from './finance';
import { freelanceHour, seedOffers } from './freelance';
import { checkGoals } from './goals';
import { STARTER } from './hardware';
import { createMarket, marketTick, newsHour } from './market';
import { shopDayEnd, shopHour } from './shop';
import type { GameState } from './types';
import { workTick } from './work';

export const SAVE_VERSION = 1;
export const START_CAPITAL = 500;

export function newGame(founder: string, seed: number): GameState {
  const time = 8 * 60;
  const rngHolder = { rng: seed | 0 };
  const market = createMarket(rngHolder, time);
  const s: GameState = {
    version: SAVE_VERSION, founder, rng: rngHolder.rng, nextId: 1, time, cash: 0, debt: 0, reputation: 0, bankrupt: false,
    taxable: 0, ledger: [], today: {}, days: [], focus: null, skills: { design: 0, text: 0, data: 0, code: 0 },
    offers: [], jobs: [], finished: [], clients: {}, market,
    trends: { wohnen: 1, schreibtisch: 1, outdoor: 1, kueche: 1 }, shops: [], owned: [...STARTER],
    placed: { computer: 'laptop', chair: 'chair-old', desk: 'desk-old' }, goals: [], messages: [],
    stats: { jobsDone: 0, ordersShipped: 0, trades: 0, tradingProfit: 0 },
  };
  for (const n of Object.keys(s.trends) as (keyof typeof s.trends)[]) s.trends[n] = 0.85 + rand(s) * 0.35;
  book(s, 'capital', START_CAPITAL, 'Erspartes');
  seedOffers(s);
  notify(s, 'info', `Willkommen, ${founder}`, '500 €, ein alter Laptop und ein Zimmer. Auf FreelanceHub warten die ersten Aufträge.');
  return s;
}

/** Ein Schritt von zehn Spielminuten. Die Reihenfolge ist fest, damit Läufe reproduzierbar bleiben. */
export function tick(s: GameState) {
  if (s.bankrupt) return;
  const day = dayOf(s.time);
  const nextTime = s.time + TICK;
  if (nextTime % MIN_PER_DAY === 0) {
    shopDayEnd(s, day);
    closeDay(s, day);
  }
  s.time = nextTime;
  marketTick(s);
  workTick(s);
  if (s.time % 60 === 0) {
    newsHour(s);
    freelanceHour(s);
    shopHour(s);
  }
  checkGoals(s);
}
