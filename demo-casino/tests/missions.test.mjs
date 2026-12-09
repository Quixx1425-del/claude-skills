// Run: node --test tests/missions.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyMissions, dailyState, countRounds, missionList, dayKey, msToNextDay, MISSION_POOLS } from '../js/missions.js';

test('three missions a day, same for everyone, one from each pool', () => {
  const d = dailyMissions('2026-12-09');
  assert.equal(d.length, 3);
  assert.ok(MISSION_POOLS.easy.includes(d[0]) && MISSION_POOLS.game.includes(d[1]) && MISSION_POOLS.challenge.includes(d[2]));
  assert.deepEqual(dailyMissions('2026-12-09').map((m) => m.id), d.map((m) => m.id));
  const ids = new Set(Array.from({ length: 30 }, (_, i) => dailyMissions(`2027-01-${String(i + 1).padStart(2, '0')}`)[1].id));
  assert.ok(ids.size > 5, 'the game of the day changes');
});
test('progress counts, caps and resets with the day', () => {
  const st = dailyState({}, '2026-12-09');
  const [easy] = dailyMissions('2026-12-09');
  const r = { g: 'dice', bet: 100000, pay: 300000, m: 300, target: 1000 };
  for (let i = 0; i < 60; i++) countRounds(st, [r]);
  assert.equal(st.p[0], easy.target);
  const v = missionList(st);
  assert.ok(v.list[0].done && !v.list[0].claimed && !v.bonus.ready);
  assert.deepEqual(dailyState({ daily: st }, '2026-12-10').p, [0, 0, 0]);
  assert.deepEqual(dailyState({ daily: st }, '2026-12-09').p, st.p);
});
test('day key and reset time in German time', () => {
  assert.equal(dayKey(Date.UTC(2026, 11, 9, 22, 59)), '2026-12-09');
  assert.equal(dayKey(Date.UTC(2026, 11, 9, 23, 1)), '2026-12-10');
  const left = msToNextDay(Date.UTC(2026, 11, 9, 22, 0));
  assert.ok(Math.abs(left - 3600e3) < 2000, String(left));
});
