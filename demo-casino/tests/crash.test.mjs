// Run: node --test tests/crash.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { multAt, timeFor, crashPoint, reachChance, CRASH_MAX } from '../js/crash-engine.js';

test('growth and timing fit together', () => {
  assert.equal(multAt(0), 100);
  assert.ok(Math.abs(timeFor(200) - 11552) < 2);
  for (const m of [101, 150, 200, 234, 1000, 12345, CRASH_MAX]) {
    assert.ok(multAt(timeFor(m)) >= m, `reached ${m}`);
    assert.ok(multAt(timeFor(m) - 1) < m, `not before ${m}`);
  }
});

test('crash points: ~2 % instant, P(X ≥ x) = 0.99 / x', () => {
  assert.equal(crashPoint(0), 100);
  assert.equal(crashPoint(0.005), 100);
  let n = 0, inst = 0, ge2 = 0, ge10 = 0;
  for (let i = 0; i < 1e6; i++) {
    const x = crashPoint(Math.random()); n++;
    if (x === 100) inst++; if (x >= 200) ge2++; if (x >= 1000) ge10++;
  }
  assert.ok(Math.abs(inst / n - 0.0198) < 0.002, `instant ${inst / n}`);
  assert.ok(Math.abs(ge2 / n - 0.495) < 0.004, `≥2× ${ge2 / n}`);
  assert.ok(Math.abs(ge10 / n - 0.099) < 0.003, `≥10× ${ge10 / n}`);
  assert.equal(reachChance(200), 0.495);
});

test('every cash-out target pays back about 99 %', () => {
  for (const target of [101, 150, 200, 500, 1000]) {
    let bet = 0, pay = 0;
    for (let i = 0; i < 1e6; i++) {
      bet += 100;
      if (crashPoint(Math.random()) > target) pay += target; // win at the target when it crashes later
    }
    const rtp = pay / bet;
    assert.ok(Math.abs(rtp - 0.99) < (target >= 1000 ? 0.025 : 0.01), `target ${target}: ${rtp}`);
  }
});
