// Rubbellos: 9 fields. Three equal symbols win that symbol's prize.
// The server draws the prize first (weights below), then lays out the card:
// the prize symbol three times, every other symbol at most twice.
// Payback 96 %, about 31 % of the tickets win something.
export const SCRATCH_FIELDS = 9;
export const SCRATCH_WEIGHT_TOTAL = 100000;
// symbol, multiplier (hundredths), weight out of 100000
export const SCRATCH_PRIZES = [
  { sym: 'cherry', m: 100, w: 13000 },
  { sym: 'lemon', m: 200, w: 8000 },
  { sym: 'grape', m: 300, w: 5000 },
  { sym: 'bell', m: 500, w: 3000 },
  { sym: 'bar', m: 1000, w: 1200 },
  { sym: 'seven', m: 2500, w: 400 },
  { sym: 'diamond', m: 10000, w: 100 },
  { sym: 'wild', m: 100000, w: 5 },
];
export const SCRATCH_SYMBOLS = SCRATCH_PRIZES.map((p) => p.sym);
export const scratchRTP = () => SCRATCH_PRIZES.reduce((a, p) => a + (p.w / SCRATCH_WEIGHT_TOTAL) * (p.m / 100), 0);

// x in [0, 100000) → prize index or -1 (no win)
export function scratchPrize(x) {
  for (let i = 0; i < SCRATCH_PRIZES.length; i++) { x -= SCRATCH_PRIZES[i].w; if (x < 0) return i; }
  return -1;
}
// Lays out the 9 fields for a prize index; rnd(n) → integer in [0, n).
export function scratchCard(prize, rnd) {
  const count = Object.fromEntries(SCRATCH_SYMBOLS.map((s) => [s, 0]));
  const cells = [];
  if (prize >= 0) { const s = SCRATCH_SYMBOLS[prize]; cells.push(s, s, s); count[s] = 3; }
  while (cells.length < SCRATCH_FIELDS) {
    const free = SCRATCH_SYMBOLS.filter((s) => count[s] < 2);
    const s = free[rnd(free.length)];
    count[s]++; cells.push(s);
  }
  for (let i = cells.length - 1; i > 0; i--) { const j = rnd(i + 1); [cells[i], cells[j]] = [cells[j], cells[i]]; }
  return cells;
}
// prize the card shows (index or -1)
export function scratchResult(cells) {
  const count = {};
  for (const s of cells) count[s] = (count[s] || 0) + 1;
  const i = SCRATCH_SYMBOLS.findIndex((s) => count[s] >= 3);
  return i;
}
