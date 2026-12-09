// Crash: a multiplier grows from 1.00× and crashes at a random point.
// Cash out before the crash and win bet × multiplier.
// All multipliers are in hundredths (m100: 100 = 1.00×).
//
// Growth: m(t) = e^(K·t) (t in ms) → 2× after ~11.6 s, 10× after ~38 s.
// Crash point: X = max(1.00, ⌊99 / (1 − u)⌋ / 100) with u uniform in [0, 1)
//   → P(X ≥ x) = 0.99 / x for every x ≥ 1, so whatever moment you cash out,
//   you get back 99 % of your bets on average (about 2 % of rounds crash at 1.00×).

export const CRASH_K = 0.00006;
export const CRASH_MAX = 1000000;      // 10.000× at most (~153 s)
export const CRASH_EDGE = 0.99;

// multiplier (m100) after ms milliseconds
export function multAt(ms) {
  if (ms <= 0) return 100;
  return Math.min(CRASH_MAX, Math.max(100, Math.floor(100 * Math.exp(CRASH_K * ms) + 1e-9)));
}
// first moment (ms) at which the multiplier reaches m100
export function timeFor(m100) {
  if (m100 <= 100) return 0;
  return Math.ceil(Math.log(m100 / 100) / CRASH_K);
}
// crash point (m100) from a uniform random number u in [0, 1)
export function crashPoint(u) {
  return Math.min(CRASH_MAX, Math.max(100, Math.floor(99 / (1 - u))));
}
// chance that the multiplier reaches m100
export const reachChance = (m100) => (m100 <= 100 ? 1 : Math.min(1, (CRASH_EDGE * 100) / m100));

export const fmtX = (m100) => (m100 / 100).toFixed(2).replace('.', ',') + '×';
