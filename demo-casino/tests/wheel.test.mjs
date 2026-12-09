// Run: node --test tests/wheel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { WHEELS, WHEEL_N } from '../js/wheel-engine.js';
test('every wheel has 30 fields and pays back 99 %', () => {
  for (const w of Object.values(WHEELS)) {
    assert.equal(w.m100.length, WHEEL_N);
    assert.equal(w.m100.reduce((a, b) => a + b, 0) / WHEEL_N / 100, 0.99, w.id);
  }
});
