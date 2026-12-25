import type { Category, GameState, MessageKind } from './types';

export const MIN_PER_DAY = 1440;
export const TICK = 10;
export const WORK_START = 8;
export const WORK_END = 20;

export const dayOf = (t: number) => Math.floor(t / MIN_PER_DAY) + 1;
export const minuteOfDay = (t: number) => t % MIN_PER_DAY;
export const hourOf = (t: number) => Math.floor(minuteOfDay(t) / 60);
export const isWorkTime = (t: number) => hourOf(t) >= WORK_START && hourOf(t) < WORK_END;
export const isNight = (t: number) => hourOf(t) >= 23 || hourOf(t) < 7;

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const cents = (v: number) => Math.round(v * 100) / 100;

/** Mulberry32 – der Zustand liegt im Spielstand, damit Läufe reproduzierbar sind. */
export function rand(s: { rng: number }): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const between = (s: { rng: number }, lo: number, hi: number) => lo + rand(s) * (hi - lo);
export const pick = <T,>(s: { rng: number }, list: readonly T[]): T => list[Math.floor(rand(s) * list.length)];
export const gauss = (s: { rng: number }) =>
  Math.sqrt(-2 * Math.log(1 - rand(s))) * Math.cos(2 * Math.PI * rand(s));
export function poisson(s: { rng: number }, mean: number): number {
  const limit = Math.exp(-mean);
  let k = 0;
  for (let p = rand(s); p > limit && k < 200; p *= rand(s)) k++;
  return k;
}
export const newId = (s: GameState) => s.nextId++;

const NEUTRAL: ReadonlySet<Category> = new Set(['capital', 'investment', 'loan']);
const NOT_DEDUCTIBLE: ReadonlySet<Category> = new Set(['tax', 'living']);
export const isNeutral = (cat: Category) => NEUTRAL.has(cat);

export const CATEGORY_LABEL: Record<Category, string> = {
  freelance: 'Freelancing', shop: 'Shop-Verkäufe', trading: 'Kursgewinne', goods: 'Wareneinkauf',
  shipping: 'Versand', platform: 'Plattformgebühren', development: 'Produktentwicklung', equipment: 'Ausstattung',
  living: 'Miete & Leben', fees: 'Ordergebühren', interest: 'Zinsen', tax: 'Steuern',
  capital: 'Startkapital', investment: 'Wertpapiere', loan: 'Kredit',
};

/** Einziger Weg, auf dem sich der Kontostand ändert. */
export function book(s: GameState, cat: Category, amount: number, label: string) {
  const value = cents(amount);
  if (value === 0) return;
  s.cash = cents(s.cash + value);
  s.today[cat] = cents((s.today[cat] ?? 0) + value);
  if (!NEUTRAL.has(cat) && !NOT_DEDUCTIBLE.has(cat)) s.taxable = cents(s.taxable + value);
  s.ledger.unshift({ id: newId(s), t: s.time, cat, amount: value, label });
  if (s.ledger.length > 250) s.ledger.length = 250;
}

/** Zerlegt Kategorien in Umsatz und Ausgaben; neutrale Umbuchungen zählen nicht mit. */
export function profitAndLoss(byCat: Partial<Record<Category, number>>) {
  let revenue = 0;
  let expenses = 0;
  for (const [cat, value] of Object.entries(byCat) as [Category, number][]) {
    if (NEUTRAL.has(cat)) continue;
    if (value > 0) revenue += value;
    else expenses -= value;
  }
  return { revenue: cents(revenue), expenses: cents(expenses), profit: cents(revenue - expenses) };
}

export function notify(s: GameState, kind: MessageKind, title: string, body: string) {
  s.messages.unshift({ id: newId(s), t: s.time, kind, title, body, read: false });
  if (s.messages.length > 40) s.messages.length = 40;
}

export function addReputation(s: GameState, delta: number) {
  s.reputation = clamp(Math.round((s.reputation + delta) * 10) / 10, 0, 100);
}
