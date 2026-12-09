// Run: node --test tests/roulette.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { WHEEL_ORDER, RED, betPay, validBet, colorOf } from '../js/roulette-engine.js';
const ALL = [{ type: 'red' }, { type: 'black' }, { type: 'even' }, { type: 'odd' }, { type: 'low' }, { type: 'high' },
  ...[1, 2, 3].flatMap((v) => [{ type: 'dozen', value: v }, { type: 'col', value: v }]), ...Array.from({ length: 37 }, (_, v) => ({ type: 'n', value: v }))];
test('wheel has every number once, 18 red', () => {
  assert.deepEqual([...WHEEL_ORDER].sort((a, b) => a - b), Array.from({ length: 37 }, (_, i) => i));
  assert.equal(RED.size, 18);
  assert.equal(colorOf(0), 'green');
});
test('every bet pays back exactly 36/37', () => {
  for (const b0 of ALL) {
    const b = { ...b0, amount: 100 };
    assert.ok(validBet(b), JSON.stringify(b));
    let pay = 0;
    for (let n = 0; n <= 36; n++) pay += betPay(b, n);
    assert.equal(pay, 3600, JSON.stringify(b));
  }
});
test('invalid bets are refused', () => {
  for (const b of [{ type: 'n', value: 37, amount: 1 }, { type: 'dozen', value: 4, amount: 1 }, { type: 'red', amount: 0 }, { type: 'toString', amount: 1 }, { type: 'n', value: 1.5, amount: 1 }]) assert.ok(!validBet(b));
});
