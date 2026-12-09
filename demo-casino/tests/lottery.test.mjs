// Run: node --test tests/lottery.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { berlinMs, berlinHour, lotPhase, nextDay, dayKey } from '../js/lottery.js';

test('16:00 German time in winter and summer', () => {
  assert.equal(berlinMs('2026-12-10', 16), Date.UTC(2026, 11, 10, 15));
  assert.equal(berlinMs('2027-07-01', 16), Date.UTC(2027, 6, 1, 14));
  assert.equal(berlinHour(Date.UTC(2026, 11, 10, 7, 30)), 8.5);
  assert.equal(nextDay('2026-12-31'), '2027-01-01');
  assert.equal(dayKey(berlinMs('2026-12-10', 0)), '2026-12-10');
});
test('sales window', () => {
  assert.equal(lotPhase('2026-12-09', Date.UTC(2026, 11, 9, 10)), 'before'); // before the first day
  assert.equal(lotPhase('2026-12-10', Date.UTC(2026, 11, 10, 6, 59)), 'before');
  assert.equal(lotPhase('2026-12-10', Date.UTC(2026, 11, 10, 7, 0)), 'open');
  assert.equal(lotPhase('2026-12-10', Date.UTC(2026, 11, 10, 14, 59)), 'open');
  assert.equal(lotPhase('2026-12-10', Date.UTC(2026, 11, 10, 15, 0)), 'closed');
});
