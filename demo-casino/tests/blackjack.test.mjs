// Run: node --test tests/blackjack.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { newShoe, startRound, act, handTotal, isBlackjack, cardValue, canDouble, canSplit, totalBet, totalPay, publicState } from '../js/blackjack-engine.js';

// small seeded random for repeatable shoes
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const randIntFrom = (r) => (n) => Math.floor(r() * n);
// a shoe that deals the given cards first (pop() takes from the end)
const rigged = (...cards) => [...Array(40).fill(4), ...cards.reverse()];
const C = { A: 0, 2: 1, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, T: 9, K: 12 };

test('hand totals and soft aces', () => {
  assert.deepEqual(handTotal([C.A, C[6]]), { total: 17, soft: true });
  assert.deepEqual(handTotal([C.A, C[6], C.T]), { total: 17, soft: false });
  assert.equal(handTotal([C.A, C.A, C.A]).total, 13);
  assert.ok(isBlackjack([C.A, C.K]));
  assert.ok(!isBlackjack([C[5], C[6], C.T]));
});

test('blackjack pays 3:2, dealer blackjack wins at once', () => {
  // player A,K vs dealer 9,7 → blackjack
  let s = startRound(rigged(C.A, C[9], C.K, C[7]), 100);
  assert.ok(s.over); assert.equal(s.hands[0].result, 'blackjack'); assert.equal(totalPay(s), 250);
  // player T,9 vs dealer A,K → dealer peeks, round over, lost
  s = startRound(rigged(C.T, C.A, C[9], C.K), 100);
  assert.ok(s.over); assert.equal(s.hands[0].result, 'lose'); assert.equal(totalPay(s), 0);
  // both blackjack → push
  s = startRound(rigged(C.A, C.A, C.K, C.K), 100);
  assert.equal(s.hands[0].result, 'push'); assert.equal(totalPay(s), 100);
});

test('dealer stands on soft 17, bust loses, double and split', () => {
  // player T,8 stands; dealer A,6 = soft 17 stands → player 18 wins
  let s = startRound(rigged(C.T, C.A, C[8], C[6]), 100);
  s = act(s, 'stand');
  assert.equal(handTotal(s.dealer).total, 17); assert.equal(s.dealer.length, 2); assert.equal(s.hands[0].result, 'win');
  // player T,6 hits a K → bust
  s = startRound(rigged(C.T, C[9], C[6], C[8], C.K), 100);
  s = act(s, 'hit');
  assert.equal(s.hands[0].result, 'bust'); assert.equal(totalPay(s), 0);
  // double on 5,6 gets one card (T) = 21
  s = startRound(rigged(C[5], C[9], C[6], C[8], C.T), 100);
  assert.ok(canDouble(s));
  s = act(s, 'double');
  assert.ok(s.over); assert.equal(totalBet(s), 200); assert.equal(s.hands[0].result, 'win'); assert.equal(totalPay(s), 400);
  // split 8,8
  s = startRound(rigged(C[8], C[9], C[8], C[7], C.T, C[9]), 100);
  assert.ok(canSplit(s));
  s = act(s, 'split');
  assert.equal(s.hands.length, 2); assert.equal(totalBet(s), 200);
  assert.ok(!canSplit(s), 'split only once');
});

test('hidden information is not shown while the round runs', () => {
  const s = startRound(rigged(C.T, C[9], C[6], C[8]), 100);
  const p = publicState(s);
  assert.equal(p.dealer[1], null);
  assert.ok(!('deck' in p));
});

// Basic strategy for 6 decks, dealer stands on soft 17, double after split.
function basic(s) {
  const h = s.hands[s.active], up = cardValue(s.dealer[0]);
  const { total, soft } = handTotal(h.cards);
  const two = h.cards.length === 2;
  if (canSplit(s)) {
    const v = cardValue(h.cards[0]);
    const split = v === 11 || v === 8 || (v === 9 && ![7, 10, 11].includes(up)) || ((v === 7 || v === 3 || v === 2) && up <= 7)
      || (v === 6 && up <= 6) || (v === 4 && (up === 5 || up === 6));
    if (split) return 'split';
  }
  if (soft) {
    if (two && total >= 13 && total <= 18) {
      const dbl = (total <= 14 && up >= 5 && up <= 6) || (total <= 16 && up >= 4 && up <= 6) || (total === 17 && up >= 3 && up <= 6) || (total === 18 && up >= 3 && up <= 6);
      if (dbl) return 'double';
    }
    if (total >= 19) return 'stand';
    if (total === 18) return up <= 8 ? 'stand' : 'hit';
    return 'hit';
  }
  if (two && total === 11) return 'double';
  if (two && total === 10 && up <= 9) return 'double';
  if (two && total === 9 && up >= 3 && up <= 6) return 'double';
  if (total >= 17) return 'stand';
  if (total >= 13) return up <= 6 ? 'stand' : 'hit';
  if (total === 12) return up >= 4 && up <= 6 ? 'stand' : 'hit';
  return 'hit';
}

test('payout rate with basic strategy is about 99.5 %', () => {
  const r = rng(424242), ri = randIntFrom(r);
  let bet = 0, pay = 0;
  const N = 300000;
  for (let i = 0; i < N; i++) {
    let s = startRound(newShoe(ri), 100);
    while (!s.over) s = act(s, basic(s));
    bet += totalBet(s); pay += totalPay(s);
  }
  const rtp = pay / bet;
  console.log('blackjack RTP', (rtp * 100).toFixed(2), '%');
  assert.ok(rtp > 0.985 && rtp < 1.005, `RTP ${rtp}`);
});
