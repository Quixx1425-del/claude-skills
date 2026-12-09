// Dice: the server rolls 0.00–99.99 (10.000 equally likely outcomes, in hundredths).
// "Unter T": win if roll < T. "Über T": win if roll > T (roll ≥ T + 1 hundredth… see below).
// Multiplier = 99 % / chance, rounded down to hundredths → 99 % payback for every setting.
export const DICE_N = 10000;              // rolls 0…9999 = 0,00…99,99
export const DICE_MIN_WIN = 50;           // chance at least 0,5 %
export const DICE_MAX_WIN = 9800;         // chance at most 98 %
// number of winning rolls for a target (hundredths) and direction
export const winCount = (target, over) => (over ? DICE_N - 1 - target : target);
export const diceWins = (roll, target, over) => (over ? roll > target : roll < target);
export const diceM100 = (target, over) => Math.floor((99 * DICE_N) / winCount(target, over));
export const validTarget = (target, over) => Number.isInteger(target) && target >= 0 && target < DICE_N
  && winCount(target, over) >= DICE_MIN_WIN && winCount(target, over) <= DICE_MAX_WIN;
export const fmtRoll = (r) => (r / 100).toFixed(2).replace('.', ',');
