import { book, cents, dayOf, notify, profitAndLoss } from './core';
import { powerCost, resaleValue } from './hardware';
import { portfolioValue, sellAsset } from './market';
import { shopValuation, stockValue } from './shop';
import { fail, OK, type GameState, type Result } from './types';

export const LIVING_COST = 21;
export const TAX_RATE = 0.24;
export const TAX_PERIOD = 7;
export const LOAN_RATE = 0.0025;
export const OVERDRAFT_RATE = 0.006;
export const BANKRUPT_AT = -750;

export function netWorth(s: GameState) {
  const parts = {
    cash: s.cash,
    portfolio: portfolioValue(s),
    stock: stockValue(s),
    shops: cents(s.shops.reduce((a, sh) => a + shopValuation(sh), 0)),
    equipment: resaleValue(s),
    debt: 0 - s.debt,
  };
  return { ...parts, total: cents(Object.values(parts).reduce((a, b) => a + b, 0)) };
}

export const creditLimit = (s: GameState) =>
  Math.floor(Math.max(0, 300 + s.reputation * 45 + Math.max(0, netWorth(s).total) * 0.4) / 50) * 50;

export function takeLoan(s: GameState, amount: number): Result {
  if (!(amount >= 50)) return fail('Der Mindestbetrag liegt bei 50 €.');
  if (s.debt + amount > creditLimit(s)) return fail(`Dein Kreditrahmen liegt bei ${creditLimit(s)} €.`);
  s.debt = cents(s.debt + amount);
  book(s, 'loan', amount, 'Kreditauszahlung');
  return OK;
}
export function repayLoan(s: GameState, amount: number): Result {
  const value = cents(Math.min(amount, s.debt));
  if (!(value > 0)) return fail('Du hast keine offenen Schulden.');
  if (value > s.cash) return fail('Dein Guthaben reicht nicht.');
  s.debt = cents(s.debt - value);
  book(s, 'loan', -value, 'Kredittilgung');
  return OK;
}

export const taxDue = (s: GameState) => cents(Math.max(0, s.taxable) * TAX_RATE);
export const nextTaxDay = (s: GameState) => Math.ceil(dayOf(s.time) / TAX_PERIOD) * TAX_PERIOD;

/** Fixkosten, Zinsen und Steuern kurz vor Mitternacht, danach wird der Tag abgeschlossen. */
export function closeDay(s: GameState, day: number) {
  book(s, 'living', -LIVING_COST, 'Miete, Essen, Internet');
  book(s, 'living', -powerCost(s), 'Strom');
  if (s.debt > 0) book(s, 'interest', -s.debt * LOAN_RATE, 'Kreditzinsen');
  if (s.cash < 0) book(s, 'interest', s.cash * OVERDRAFT_RATE, 'Dispozinsen');
  if (day % TAX_PERIOD === 0) {
    const due = taxDue(s);
    if (due > 0) {
      book(s, 'tax', -due, `Steuer Woche ${day / TAX_PERIOD}`);
      notify(s, 'info', `Steuern abgebucht: ${due.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })}`, `${TAX_RATE * 100} % auf den Gewinn der Woche.`);
      s.taxable = 0;
    }
  }
  if (s.cash < BANKRUPT_AT) {
    for (const id of Object.keys(s.market.positions)) sellAsset(s, id, 1, true);
    if (s.cash < BANKRUPT_AT) s.bankrupt = true;
    else notify(s, 'bad', 'Bank verkauft dein Depot', 'Dein Konto lag zu tief im Minus.');
  } else if (s.cash < 0) {
    notify(s, 'bad', 'Konto im Minus', `Ab ${BANKRUPT_AT} € meldet die Bank Insolvenz an.`);
  }
  const { revenue, expenses } = profitAndLoss(s.today);
  s.days.push({ day, revenue, expenses, cash: s.cash, netWorth: netWorth(s).total, byCat: s.today });
  if (s.days.length > 180) s.days.shift();
  s.today = {};
}
