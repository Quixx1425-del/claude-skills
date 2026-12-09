// European roulette: 37 pockets (0–36), one zero. Every bet pays back 36/37 = 97.3 %.
// Bet: { type, value, amount } with type
//   'n' (value 0–36, pays 36×), 'red' | 'black' | 'even' | 'odd' | 'low' | 'high' (2×),
//   'dozen' (value 1–3, 3×), 'col' (value 1–3, 3×; column 1 = 1, 4, 7 …).
export const WHEEL_ORDER = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const colorOf = (n) => (n === 0 ? 'green' : RED.has(n) ? 'red' : 'black');
export const MAX_BETS = 60;

const RULES = {
  n: { mult: 36, values: 37, hit: (n, v) => n === v },
  red: { mult: 2, hit: (n) => RED.has(n) },
  black: { mult: 2, hit: (n) => n !== 0 && !RED.has(n) },
  even: { mult: 2, hit: (n) => n !== 0 && n % 2 === 0 },
  odd: { mult: 2, hit: (n) => n % 2 === 1 },
  low: { mult: 2, hit: (n) => n >= 1 && n <= 18 },
  high: { mult: 2, hit: (n) => n >= 19 },
  dozen: { mult: 3, values: 3, hit: (n, v) => n !== 0 && Math.ceil(n / 12) === v },
  col: { mult: 3, values: 3, hit: (n, v) => n !== 0 && ((n - 1) % 3) + 1 === v },
};
export const BET_MULT = Object.fromEntries(Object.entries(RULES).map(([k, r]) => [k, r.mult]));

export function validBet(b) {
  const r = b && RULES[b.type];
  if (!r || !Object.hasOwn(RULES, b.type)) return false;
  if (r.values === 37 && !(Number.isInteger(b.value) && b.value >= 0 && b.value <= 36)) return false;
  if (r.values === 3 && !(Number.isInteger(b.value) && b.value >= 1 && b.value <= 3)) return false;
  return Number.isInteger(b.amount) && b.amount > 0;
}
export const betWins = (b, n) => RULES[b.type].hit(n, b.value);
export const betPay = (b, n) => (betWins(b, n) ? b.amount * RULES[b.type].mult : 0);
export const betKey = (b) => b.type + (b.value ?? '');
