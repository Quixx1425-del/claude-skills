// Run: node --test tests/chicken.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHICKEN_DIFFS, chickenM100, carLane } from '../js/chicken-engine.js';

test('payback 98 % (minus rounding) for every lane and difficulty', () => {
  for (const [d, D] of Object.entries(CHICKEN_DIFFS)) for (let n = 1; n <= D.lanes; n++) {
    const rtp = D.p ** n * (chickenM100(d, n) / 100);
    assert.ok(rtp <= 0.98 + 1e-9 && rtp > 0.97, `${d} ${n}: ${rtp}`);
  }
  assert.equal(chickenM100('expert', 1), 196);
  assert.equal(chickenM100('easy', 0), 100);
});
test('car lane follows the per-lane chance', () => {
  let n = 0, survived2 = 0;
  for (let i = 0; i < 200000; i++) { n++; if (carLane('medium', Math.random) > 2) survived2++; }
  assert.ok(Math.abs(survived2 / n - 0.64) < 0.01, String(survived2 / n));
  assert.equal(carLane('easy', () => 0), 21);
  assert.equal(carLane('easy', () => 0.95), 1);
});
