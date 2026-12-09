// Run: node --test tests/tower.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { TOWER_DIFFS, TOWER_FLOORS, towerM100, towerChance } from '../js/tower-engine.js';

test('payback 99 % (minus rounding) for every floor and difficulty', () => {
  for (const d of Object.keys(TOWER_DIFFS)) for (let k = 1; k <= TOWER_FLOORS; k++) {
    const rtp = towerChance(d) ** k * (towerM100(d, k) / 100);
    assert.ok(rtp <= 0.99 + 1e-9 && rtp > 0.985, `${d} ${k}: ${rtp}`);
  }
});
test('known values', () => {
  assert.equal(towerM100('hard', 1), 198);
  assert.equal(towerM100('medium', 1), 148);
  assert.equal(towerM100('easy', 0), 100);
});
