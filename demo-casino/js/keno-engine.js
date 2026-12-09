// Keno: pick 1–10 of 40 numbers, the server draws 10. The more of your
// numbers are drawn, the higher the multiplier. Payback about 97 % for every
// pick count (KENO_PAY[picks][hits] in hundredths, from a hypergeometric fit).
export const KENO_N = 40;
export const KENO_DRAW = 10;
export const KENO_MAX_PICKS = 10;
export const KENO_PAY = {
  1: [0, 388],
  2: [0, 141, 736],
  3: [0, 0, 375, 3758],
  4: [0, 0, 220, 880, 6603],
  5: [0, 0, 112, 449, 2247, 22478],
  6: [0, 0, 0, 384, 1026, 10263, 64144],
  7: [0, 0, 0, 234, 702, 2808, 18725, 117037],
  8: [0, 0, 0, 125, 502, 1506, 7533, 50226, 251130],
  9: [0, 0, 0, 105, 316, 844, 3165, 16885, 84426, 422130],
  10: [0, 0, 0, 92, 222, 555, 1480, 5550, 37004, 185024, 925122],
};
export const validPicks = (picks) => Array.isArray(picks) && picks.length >= 1 && picks.length <= KENO_MAX_PICKS
  && picks.every((n) => Number.isInteger(n) && n >= 1 && n <= KENO_N) && new Set(picks).size === picks.length;
export const kenoHits = (picks, drawn) => picks.filter((n) => drawn.includes(n)).length;
export const kenoM100 = (picks, hits) => KENO_PAY[picks][hits];
const C = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
// chance of exactly `hits` hits with `picks` numbers
export const kenoChance = (picks, hits) => (C(KENO_DRAW, hits) * C(KENO_N - KENO_DRAW, picks - hits)) / C(KENO_N, picks);
export const kenoRTP = (picks) => KENO_PAY[picks].reduce((a, m, h) => a + kenoChance(picks, h) * (m / 100), 0);
