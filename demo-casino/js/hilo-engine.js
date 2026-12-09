// Hi-Lo: a card is shown, guess whether the next one is higher or lower.
// Every right guess multiplies the win by 1 / chance; cash out any time.
// Cards are drawn from an endless shuffled deck (every rank equally likely).
//   multiplier = 0.99 × Π(1 / chance of each guess)   (1 % house edge)
// Ranks 1 (Ass, lowest) … 13 (König). On an Ass "höher" means strictly higher,
// on a König "tiefer" means strictly lower (so no guess is ever certain).
export const HILO_RANKS = 13;
export const HILO_EDGE = 0.99;
export const HILO_MAX_M100 = 100000000; // capped at 1.000.000×
export const HILO_GUESSES = ['hi', 'lo', 'eq'];
export const RANK_LABEL = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'B', 'D', 'K'];
export const SUITS = ['♠', '♥', '♦', '♣'];

export function hiloWins(guess, c, n) {
  if (guess === 'hi') return c === 1 ? n > c : n >= c;
  if (guess === 'lo') return c === HILO_RANKS ? n < c : n <= c;
  if (guess === 'eq') return n === c;
  return false;
}
// winning ranks out of 13 for a guess on card c
export function hiloOdds(guess, c) {
  let w = 0;
  for (let n = 1; n <= HILO_RANKS; n++) if (hiloWins(guess, c, n)) w++;
  return w;
}
// multiplier (hundredths) from the product of 13/odds over all right guesses
export const hiloM100 = (prod) => Math.min(HILO_MAX_M100, Math.floor(prod * HILO_EDGE * 100 + 1e-9));
// multiplier one right guess would add to `prod`
export const hiloNext = (prod, guess, c) => hiloM100((prod * HILO_RANKS) / hiloOdds(guess, c));
export const hiloLabel = (guess, c) => (guess === 'eq' ? 'Gleich' : guess === 'hi' ? (c === 1 ? 'Höher' : 'Höher oder gleich') : (c === HILO_RANKS ? 'Tiefer' : 'Tiefer oder gleich'));
