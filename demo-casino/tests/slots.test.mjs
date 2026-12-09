// Run: node --test tests/slots.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { SYMBOLS, WEIGHTS, reelTotal, pickSymbol, evaluate, linePay, exactRTP, slotPay, LINES } from '../js/slots-engine.js';

test('payback between 96 and 97 %', () => {
  const rtp = exactRTP();
  assert.ok(rtp > 0.96 && rtp < 0.97, String(rtp));
});
test('wild never on the first or last reel', () => {
  assert.equal(WEIGHTS[0].wild, 0);
  assert.equal(WEIGHTS[4].wild, 0);
});
test('pickSymbol covers every weight', () => {
  for (let r = 0; r < 5; r++) {
    const seen = {};
    for (let x = 0; x < reelTotal(r); x++) seen[pickSymbol(r, x)] = (seen[pickSymbol(r, x)] || 0) + 1;
    for (const s of SYMBOLS) assert.equal(seen[s] || 0, WEIGHTS[r][s]);
  }
});
test('line evaluation with wilds', () => {
  assert.deepEqual(linePay(['seven', 'wild', 'seven', 'bar', 'seven']), { pay: 50, n: 3, sym: 'seven' });
  assert.deepEqual(linePay(['bell', 'wild', 'wild', 'wild', 'bell']), { pay: 200, n: 5, sym: 'bell' });
  assert.equal(linePay(['bell', 'bar', 'bell', 'bell', 'bell']).pay, 0);
});
test('simulated payback matches the exact value', () => {
  let tot = 0, n = 200000, rnd = (k) => Math.floor(Math.random() * k);
  for (let i = 0; i < n; i++) {
    const g = [0, 1, 2, 3, 4].map((r) => [0, 1, 2].map(() => pickSymbol(r, rnd(reelTotal(r)))));
    tot += evaluate(g).total / LINES.length;
  }
  assert.ok(Math.abs(tot / n - exactRTP()) < 0.03, String(tot / n));
  assert.equal(slotPay(1000, 4), 400);
});
