// Slots ("Spielautomat"): 5 reels × 3 rows, 10 fixed paylines, wins from the
// left reel to the right (3, 4 or 5 in a row). The star is wild: it stands in
// for any symbol and only appears on the middle reels 2–4.
// Every cell is drawn on its own from its reel's weights, so every line has the
// same chance of paying and the payback is exactly 10 × E[pay of one line] / 10.
export const SLOT_REELS = 5;
export const SLOT_ROWS = 3;
export const SYMBOLS = ['cherry', 'lemon', 'grape', 'bell', 'bar', 'seven', 'diamond', 'wild'];
export const SYMBOL_NAME = { cherry: 'Smaragd', lemon: 'Hufeisen', grape: 'Geldsack', bell: 'Glocke', bar: 'Goldbarren', seven: 'Sieben', diamond: 'Diamant', wild: 'Wild' };
// pay in line bets for 3 / 4 / 5 in a row (line bet = total bet ÷ 10)
export const PAYS = {
  cherry: [4, 12, 40],
  lemon: [6, 20, 60],
  grape: [10, 30, 100],
  bell: [15, 50, 200],
  bar: [25, 100, 400],
  seven: [50, 250, 1000],
  diamond: [100, 500, 5000],
};
// payback 96,2 % (exactRTP), about 40 % of spins pay something
// symbol weights per reel (wild only on reels 2–4)
export const WEIGHTS = [
  { cherry: 30, lemon: 26, grape: 22, bell: 16, bar: 11, seven: 7, diamond: 4, wild: 0 },
  { cherry: 30, lemon: 26, grape: 22, bell: 16, bar: 11, seven: 7, diamond: 4, wild: 8 },
  { cherry: 30, lemon: 26, grape: 22, bell: 16, bar: 11, seven: 7, diamond: 4, wild: 8 },
  { cherry: 30, lemon: 26, grape: 22, bell: 16, bar: 11, seven: 7, diamond: 4, wild: 8 },
  { cherry: 30, lemon: 26, grape: 22, bell: 16, bar: 11, seven: 7, diamond: 4, wild: 0 },
];
// row (0 top, 1 middle, 2 bottom) on each reel
export const LINES = [
  [1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0],
  [2, 2, 2, 2, 2],
  [0, 1, 2, 1, 0],
  [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2],
  [2, 2, 1, 0, 0],
  [1, 0, 0, 0, 1],
  [1, 2, 2, 2, 1],
  [1, 0, 1, 2, 1],
];
export const reelTotal = (r) => SYMBOLS.reduce((a, s) => a + WEIGHTS[r][s], 0);

// Turns a random integer in [0, reelTotal(r)) into a symbol of reel r.
export function pickSymbol(r, x) {
  for (const s of SYMBOLS) { x -= WEIGHTS[r][s]; if (x < 0) return s; }
  throw new Error('out of range');
}

// Pay (in line bets) and length of one line of 5 symbols.
export function linePay(syms) {
  const first = syms[0]; // reel 1 never holds a wild
  let n = 1;
  while (n < SLOT_REELS && (syms[n] === first || syms[n] === 'wild')) n++;
  return n >= 3 ? { pay: PAYS[first][n - 3], n, sym: first } : { pay: 0, n: 0, sym: null };
}

// grid[reel][row] → wins [{line, n, sym, pay}] and total pay in line bets
export function evaluate(grid) {
  const wins = [];
  let total = 0;
  LINES.forEach((rows, line) => {
    const w = linePay(rows.map((row, r) => grid[r][row]));
    if (w.pay) { wins.push({ line, n: w.n, sym: w.sym, pay: w.pay }); total += w.pay; }
  });
  return { wins, total };
}

// total in line bets → multiplier of the whole bet in hundredths (10 lines)
export const slotM100 = (totalLineBets) => totalLineBets * 10;
export const slotPay = (bet, totalLineBets) => Math.floor((bet * totalLineBets) / LINES.length);

// Exact payback: E[pay of one line] in line bets (all lines have the same odds).
export function exactRTP() {
  const p = WEIGHTS.map((w, r) => Object.fromEntries(SYMBOLS.map((s) => [s, w[s] / reelTotal(r)])));
  let ev = 0;
  for (const s of SYMBOLS) {
    if (s === 'wild') continue;
    const m = (r) => p[r][s] + p[r].wild; // reel r continues the line
    const run3 = p[0][s] * m(1) * m(2);
    const run4 = run3 * m(3);
    const run5 = run4 * m(4);
    ev += (run3 - run4) * PAYS[s][0] + (run4 - run5) * PAYS[s][1] + run5 * PAYS[s][2];
  }
  return ev; // pays per line bet = share of the total bet paid back
}
