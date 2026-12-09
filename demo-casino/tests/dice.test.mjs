// Run: node --test tests/dice.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DICE_N, winCount, diceWins, diceM100, validTarget } from '../js/dice-engine.js';
test('win count matches the rule, payback 99 % (minus rounding)', () => {
  for (const over of [false, true]) for (const t of [50, 1000, 2500, 4950, 5000, 7777, 9800, 9949]) {
    if (!validTarget(t, over)) continue;
    let wins = 0;
    for (let r = 0; r < DICE_N; r++) if (diceWins(r, t, over)) wins++;
    assert.equal(wins, winCount(t, over), `${t} ${over}`);
    const rtp = (wins / DICE_N) * (diceM100(t, over) / 100);
    assert.ok(rtp <= 0.99 + 1e-9 && rtp > 0.985, `${t} ${over}: ${rtp}`);
  }
  assert.equal(diceM100(5000, false), 198);
});
test('limits', () => {
  assert.ok(!validTarget(10, false));       // 0,1 % chance: too small
  assert.ok(!validTarget(9900, false));     // 99 %: too big
  assert.ok(!validTarget(1.5, false));
  assert.ok(validTarget(4949, true));
});
