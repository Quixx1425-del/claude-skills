// Run: node --test tests/limbo.test.mjs   (Limbo uses the crash point distribution)
import test from 'node:test';
import assert from 'node:assert/strict';
import { crashPoint, reachChance } from '../js/crash-engine.js';
test('P(result ≥ target) = 99 % / target → 99 % payback', () => {
  for (const target of [101, 200, 1000, 10000]) {
    // exact over a fine grid of u
    const N = 2e6; let hits = 0;
    for (let i = 0; i < N; i++) if (crashPoint((i + 0.5) / N) >= target) hits++;
    assert.ok(Math.abs(hits / N - reachChance(target)) < 2e-5, `${target}: ${hits / N}`);
    assert.ok(Math.abs((hits / N) * (target / 100) - 0.99) < 0.002);
  }
});
