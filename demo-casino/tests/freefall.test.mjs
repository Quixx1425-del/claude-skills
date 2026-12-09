// Run: node --test tests/freefall.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateFall, counterAt, ffPay, ffCost, FF, FF_MODES, FF_EFFECT, ZONE_P, FF_ZONES } from '../js/freefall-engine.js';

const seeds = (n, s = 12345) => Array.from({ length: n }, (_, i) => (Math.imul(i + s, 2654435761) >>> 0));

test('same seed gives the same fall', () => {
  for (const m of Object.keys(FF_MODES)) assert.deepEqual(generateFall(987654, m), generateFall(987654, m));
});

test('base mode: about 33 % accidents, ante and chaos: none', () => {
  let acc = 0;
  for (const s of seeds(20000)) if (generateFall(s, 'base').accident) acc++;
  assert.ok(Math.abs(acc / 20000 - 1 / 3) < 0.015, `accident rate ${acc / 20000}`);
  for (const s of seeds(3000)) {
    assert.equal(generateFall(s, 'ante').accident, null);
    const f = generateFall(s, 'chaos');
    assert.equal(f.accident, null);
    assert.equal(f.end.type, 'ground', 'chaos always lands');
    assert.ok(!f.events.some((e) => e.type === 'cloud'));
  }
});

test('counter replay matches every event and the end', () => {
  for (const s of seeds(3000)) {
    const f = generateFall(s, s % 3 ? 'ante' : 'chaos');
    for (const ev of f.events) assert.equal(counterAt(f, ev.y), ev.c);
    if (f.end.type === 'ground') {
      assert.equal(counterAt(f, f.end.y), f.end.c);
      const Z = FF_ZONES[f.end.zone];
      assert.equal(f.end.mb, Z.flat ? FF.CAP : Math.min(FF.CAP, f.end.c * Z.mult));
    }
    assert.ok(f.end.mb >= 0 && f.end.mb <= FF.CAP);
  }
});

test('event effects', () => {
  for (const s of seeds(2000)) {
    const f = generateFall(s, 'chaos');
    let prevY = FF.PLANE_Y, prevC = 0;
    for (const ev of f.events) {
      const before = Math.min(FF.CAP, prevC + (ev.y - prevY) * FF.GAIN);
      if (ev.type === 'storm') assert.equal(ev.c, Math.floor(before / 2));
      if (FF_EFFECT[ev.type]) assert.equal(ev.c, Math.min(FF.CAP, before + FF_EFFECT[ev.type]));
      if (ev.type === 'hole') { assert.ok(ev.k100 >= 100 && ev.k100 <= 1100); assert.equal(ev.c, Math.min(FF.CAP, Math.floor((before * ev.k100) / 100))); }
      prevY = ev.y; prevC = ev.c;
    }
  }
});

test('cost per jump', () => {
  assert.equal(ffCost(100, 'base'), 100);
  assert.equal(ffCost(100, 'ante'), 150);
  assert.equal(ffCost(100, 'chaos'), 10000);
});

test('payout in cents', () => {
  assert.equal(ffPay(10000, 50000), 50000); // 100 $ × 5 = 500 $
  assert.equal(ffPay(10, 12345), 12);
  assert.equal(ffPay(10000, FF.CAP), 50000000); // 5.000×
});

// Return to player: counters sampled, landing zones taken exactly (less noise).
function rtp(mode, n) {
  const world = mode === 'chaos' ? 'chaos' : 'normal';
  const q = Object.fromEntries(ZONE_P[world]);
  const qg = 1 - q.dome - q.tramp - q.tower - q.truck - q.friend;
  const cap = FF.CAP / 1e4;
  let sum = 0;
  for (const s of seeds(n, 777)) {
    const f = generateFall(s, mode);
    const c = f.end.c / 1e4;
    if (f.end.type === 'cloud') sum += c;
    else if (f.end.type === 'ground') sum += qg * c + q.truck * Math.min(cap, 5 * c) + q.tower * Math.min(cap, 50 * c) + q.tramp * Math.min(cap, 100 * c) + q.friend * Math.min(cap, 7.29 * c) + q.dome * cap;
  }
  return sum / n / FF_MODES[mode].cost;
}
test('every mode pays back about 96 %', () => {
  for (const [mode, n] of [['ante', 400000], ['chaos', 300000]]) {
    const r = rtp(mode, n);
    assert.ok(Math.abs(r - 0.96) < 0.02, `${mode} RTP ${r}`);
  }
});
