// Run: node --test tests/games3.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { KENO_PAY, kenoRTP, kenoChance, validPicks, kenoHits } from '../js/keno-engine.js';
import { scratchRTP, scratchPrize, scratchCard, scratchResult, SCRATCH_PRIZES, SCRATCH_WEIGHT_TOTAL } from '../js/scratch-engine.js';

test('keno payback 96,5–97 % for every pick count', () => {
  for (let k = 1; k <= 10; k++) {
    const r = kenoRTP(k);
    assert.ok(r > 0.965 && r <= 0.97 + 1e-9, `${k}: ${r}`);
    let p = 0; for (let h = 0; h <= k; h++) p += kenoChance(k, h);
    assert.ok(Math.abs(p - 1) < 1e-9);
    assert.equal(KENO_PAY[k].length, k + 1);
  }
  assert.ok(validPicks([1, 40, 7]));
  assert.ok(!validPicks([1, 1]) && !validPicks([]) && !validPicks([41]) && !validPicks([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]));
  assert.equal(kenoHits([1, 2, 3], [3, 9, 1]), 2);
});
test('scratch: payback 96 %, cards match the prize', () => {
  assert.ok(Math.abs(scratchRTP() - 0.96) < 1e-9, String(scratchRTP()));
  assert.equal(scratchPrize(0), 0);
  assert.equal(scratchPrize(SCRATCH_WEIGHT_TOTAL - 1), -1);
  const rnd = (n) => Math.floor(Math.random() * n);
  for (let i = 0; i < 3000; i++) {
    const prize = (i % (SCRATCH_PRIZES.length + 1)) - 1;
    const cells = scratchCard(prize, rnd);
    assert.equal(cells.length, 9);
    assert.equal(scratchResult(cells), prize);
  }
});
