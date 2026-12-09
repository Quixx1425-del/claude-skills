// Tower: climb 9 floors. Each floor is a row of doors, some hide a trap.
// Pick a safe door to go up one floor; the multiplier grows with every floor.
// Cash out any time; step on a trap and the bet is lost.
//   multiplier(k floors) = (0.97 / chance per floor)^k   (3 % house edge per floor,
//   so the multiplier grows more slowly the higher you climb)
// The server places the traps and keeps them secret until the round ends.
export const TOWER_FLOORS = 9;
export const TOWER_EDGE = 0.97; // per floor
export const TOWER_MAX_M100 = 100000000; // capped at 1.000.000×
export const TOWER_DIFFS = {
  easy: { label: 'Leicht', cols: 4, traps: 1 },
  medium: { label: 'Mittel', cols: 3, traps: 1 },
  hard: { label: 'Schwer', cols: 2, traps: 1 },
  expert: { label: 'Experte', cols: 3, traps: 2 },
  master: { label: 'Meister', cols: 4, traps: 3 },
};
export const towerChance = (diff) => {
  const d = TOWER_DIFFS[diff];
  return (d.cols - d.traps) / d.cols;
};
// Multiplier in hundredths after `floors` safe picks.
export function towerM100(diff, floors) {
  if (floors <= 0) return 100;
  const d = TOWER_DIFFS[diff];
  let f = 1;
  for (let i = 0; i < floors; i++) f *= (TOWER_EDGE * d.cols) / (d.cols - d.traps);
  return Math.min(TOWER_MAX_M100, Math.floor(f * 100 + 1e-9));
}
export const validDiff = (diff) => typeof diff === 'string' && Object.hasOwn(TOWER_DIFFS, diff);
