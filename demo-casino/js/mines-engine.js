// Mines: 5×5 field, the player picks how many mines are hidden. Each safe
// tile raises the multiplier. Fair odds minus 1 % house edge:
//   multiplier(k picks) = 0.99 × C(25, k) / C(25 − mines, k)
// The server places the mines and keeps them secret until the round ends.
export const MINES_TILES = 25;
export const MINES_EDGE = 0.99;
export const MINES_MIN = 1;
export const MINES_MAX = 24;
export const MINES_MAX_M100 = 100000000; // capped at 1.000.000×

// Multiplier in hundredths (m100) after `picks` safe tiles.
export function minesM100(mines, picks) {
  if (picks <= 0) return 100;
  let f = 1;
  for (let i = 0; i < picks; i++) f *= (MINES_TILES - i) / (MINES_TILES - mines - i);
  return Math.min(MINES_MAX_M100, Math.floor(f * MINES_EDGE * 100 + 1e-9));
}

export const safeTiles = (mines) => MINES_TILES - mines;

// Probability that the next pick is safe, given `picks` safe tiles so far.
export function minesSafeChance(mines, picks) {
  const left = MINES_TILES - picks;
  return (left - mines) / left;
}
