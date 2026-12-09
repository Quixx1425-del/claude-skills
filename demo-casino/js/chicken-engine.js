// Hühnerlauf: the chicken crosses a road lane by lane. Every lane it gets
// across raises the multiplier; a car in a lane ends the round. Cash out any
// time. Same rules for every lane of a difficulty (chance `p` to get across):
//   multiplier(n lanes) = 0.98 / p^n   (2 % house edge, payback 98 %)
// The server decides in which lane the car comes and keeps it secret.
export const CHICKEN_EDGE = 0.98;
export const CHICKEN_MAX_M100 = 100000000; // capped at 1.000.000×
export const CHICKEN_DIFFS = {
  easy: { label: 'Leicht', lanes: 20, p: 0.9 },
  medium: { label: 'Mittel', lanes: 18, p: 0.8 },
  hard: { label: 'Schwer', lanes: 15, p: 0.7 },
  expert: { label: 'Experte', lanes: 10, p: 0.5 },
};
export const validChickenDiff = (d) => typeof d === 'string' && Object.hasOwn(CHICKEN_DIFFS, d);
export function chickenM100(diff, lanes) {
  if (lanes <= 0) return 100;
  const { p } = CHICKEN_DIFFS[diff];
  return Math.min(CHICKEN_MAX_M100, Math.floor((CHICKEN_EDGE / p ** lanes) * 100 + 1e-9));
}
// First lane (1-based) with a car, from uniform numbers u() in [0, 1);
// lanes + 1 means the chicken gets all the way across.
export function carLane(diff, u) {
  const { lanes, p } = CHICKEN_DIFFS[diff];
  for (let i = 1; i <= lanes; i++) if (u() >= p) return i;
  return lanes + 1;
}
