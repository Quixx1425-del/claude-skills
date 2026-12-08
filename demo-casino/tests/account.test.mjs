// Run: node --test tests/account.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Account, newAccountState, START_BALANCE, BONUS_AMOUNT, BONUS_INTERVAL, MIN_BET, GameError } from '../js/account.js';
import { RISKS, buildBoard, simulateDrop, payoutFor, PHYS } from '../js/plinko-engine.js';

class MemStore {
  constructor(state) { this.data = state ? JSON.parse(JSON.stringify(state)) : null; this.saves = 0; this.mode = 'local'; }
  async load() { return this.data ? JSON.parse(JSON.stringify(this.data)) : null; }
  async save(s) { this.saves++; await new Promise((r) => setTimeout(r, 2)); this.data = JSON.parse(JSON.stringify(s)); }
}
const clock = (t0) => { const c = { t: t0, now: () => c.t }; return c; };

test('registration grants 1,000 $ and the first bonus unlocks after one hour', () => {
  const c = clock(1_000_000);
  const a = new Account(new MemStore(), newAccountState('Tester', c.t), { now: c.now });
  assert.equal(a.balance, START_BALANCE);
  assert.equal(a.balance, 100000);
  assert.equal(a.bonusAvailable(), false);
  c.t += BONUS_INTERVAL - 1000;
  assert.equal(a.bonusAvailable(), false);
  c.t += 1000;
  assert.equal(a.bonusAvailable(), true);
});

test('hourly bonus: credited once, persisted, cannot be claimed twice or via a stale reload', async () => {
  const c = clock(5_000_000);
  const state = newAccountState('Tester', c.t);
  const store = new MemStore(state);
  const a = new Account(store, state, { now: c.now });
  c.t += BONUS_INTERVAL;
  await a.claimBonus();
  assert.equal(a.balance, START_BALANCE + BONUS_AMOUNT);
  assert.equal(store.data.balance, START_BALANCE + BONUS_AMOUNT, 'saved immediately');
  assert.equal(store.data.lastBonus, c.t);
  await assert.rejects(a.claimBonus(), (e) => e instanceof GameError && e.code === 'notyet');
  // "Reload": a new Account built from the stored document.
  const reloaded = new Account(store, await store.load(), { now: c.now });
  assert.equal(reloaded.bonusAvailable(), false);
  await assert.rejects(reloaded.claimBonus());
  // A stale window that still holds the old state re-reads the store before claiming.
  const stale = new Account(store, state, { now: c.now });
  await assert.rejects(stale.claimBonus(), (e) => e.code === 'notyet');
  assert.equal(store.data.balance, START_BALANCE + BONUS_AMOUNT);
  // Exactly one hour later it works again.
  c.t += BONUS_INTERVAL;
  await reloaded.claimBonus();
  assert.equal(store.data.balance, START_BALANCE + 2 * BONUS_AMOUNT);
});

test('a clock set backwards never unlocks the bonus', () => {
  const c = clock(10_000_000);
  const a = new Account(new MemStore(), newAccountState('T', c.t), { now: c.now });
  c.t -= 5 * BONUS_INTERVAL;
  assert.equal(a.bonusAvailable(), false);
});

test('bet validation: too high, too low, invalid; balance stays untouched', () => {
  const a = new Account(new MemStore(), newAccountState('T', 0));
  for (const [bet, code] of [[START_BALANCE + 1, 'funds'], [MIN_BET - 1, 'min'], [12.5, 'min'], [NaN, 'min'], [-100, 'min']]) {
    assert.throws(() => a.playPlinko(bet, 'low'), (e) => e instanceof GameError && e.code === code, `bet ${bet}`);
  }
  assert.throws(() => a.playPlinko(100, 'nope'), (e) => e.code === 'risk');
  assert.equal(a.balance, START_BALANCE);
  assert.equal(a.state.history.length, 0);
});

test('payout = bet × multiplier of the slot the simulated ball landed in', () => {
  const a = new Account(new MemStore(), newAccountState('T', 0));
  for (const risk of Object.keys(RISKS)) {
    for (let i = 0; i < 200; i++) {
      const before = a.balance;
      const bet = 100 + (i % 7) * 37;
      const { round, sim, board } = a.playPlinko(bet, risk, 1000 + i);
      // landing slot = where the ball physically ended up
      const fx = sim.frames[sim.frames.length - 2];
      assert.equal(round.slot, sim.slot);
      assert.equal(Math.min(board.slots - 1, Math.max(0, Math.floor(fx - board.x0))), sim.slot);
      assert.equal(round.m, RISKS[risk].m100[sim.slot]);
      assert.equal(round.pay, payoutFor(bet, round.m));
      assert.equal(round.pay, Math.round(bet * RISKS[risk].m100[sim.slot] / 100));
      assert.equal(a.balance, before - bet + round.pay);
      assert.equal(round.bal, a.balance);
      a.reveal(round.id);
    }
  }
});

test('ledger: final balance = start + Σ(payout − bet) + bonuses; never negative; stats add up', async () => {
  const c = clock(0);
  const store = new MemStore();
  const a = new Account(store, newAccountState('T', 0), { now: c.now });
  let ledger = START_BALANCE, rounds = 0, wagered = 0, paid = 0, seed = 1;
  // play high risk with big bets until broke
  for (;;) {
    const bet = Math.max(MIN_BET, Math.min(a.balance, 5000));
    if (a.balance < MIN_BET) {
      assert.throws(() => a.playPlinko(MIN_BET, 'high'), (e) => e.code === 'funds');
      break;
    }
    const { round } = a.playPlinko(bet, 'high', seed++);
    ledger += round.pay - bet; rounds++; wagered += bet; paid += round.pay;
    assert.ok(a.balance >= 0);
    assert.equal(a.balance, ledger);
    if (rounds > 20000) break;
  }
  c.t += BONUS_INTERVAL;
  await a.claimBonus();
  ledger += BONUS_AMOUNT;
  assert.equal(a.balance, ledger);
  assert.equal(a.state.stats.rounds, rounds);
  assert.equal(a.state.stats.wagered, wagered);
  assert.equal(a.state.stats.paid, paid);
  await a.flush();
  assert.equal(store.data.balance, ledger, 'persisted');
  assert.ok(store.saves < rounds / 5 + 5, `writes are coalesced (${store.saves} saves for ${rounds} rounds)`);
});

test('reload mid-flight: bet and payout were stored together, nothing is lost or duplicated', async () => {
  const store = new MemStore();
  const a = new Account(store, newAccountState('T', 0));
  const { round } = a.playPlinko(5000, 'medium', 42);
  assert.equal(a.shownBalance, START_BALANCE - 5000, 'payout not shown before the ball lands');
  await a.flush();
  const b = new Account(store, await store.load());
  assert.equal(b.balance, START_BALANCE - 5000 + round.pay);
  assert.equal(b.state.history.length, 1);
  a.reveal(round.id); a.reveal(round.id);
  assert.equal(a.shownBalance, a.balance, 'reveal is idempotent');
});

test('physics is deterministic for a seed', () => {
  const b = buildBoard(12);
  const x = simulateDrop(b, 123456), y = simulateDrop(b, 123456);
  assert.equal(x.slot, y.slot);
  assert.deepEqual([...x.frames], [...y.frames]);
});

test('ball stays on the board, never sinks into pins and ends inside its bucket', () => {
  for (const rows of [8, 12, 16]) {
    const b = buildBoard(rows);
    const minD = PHYS.ballR + PHYS.pinR;
    for (let s = 0; s < 1500; s++) {
      const r = simulateDrop(b, s * 7919);
      const f = r.frames;
      for (let k = 0; k < f.length; k += 2) {
        const x = f[k], y = f[k + 1];
        // inside the rails
        const railX = 1 + b.railOff + Math.max(y, b.topY) * (-b.x0 - 1) / b.lastY;
        assert.ok(Math.abs(x) <= railX + 1e-6, `rows ${rows} seed ${s}: x ${x} outside rail ${railX}`);
        for (const p of b.pins) {
          if (Math.abs(p.y - y) > minD || Math.abs(p.x - x) > minD) continue;
          assert.ok(Math.hypot(p.x - x, p.y - y) > minD - 0.02, `rows ${rows} seed ${s}: ball inside pin`);
        }
      }
      const fx = f[f.length - 2], fy = f[f.length - 1];
      assert.ok(fy >= b.bucketY);
      assert.ok(fx > b.x0 + r.slot && fx < b.x0 + r.slot + 1, `rows ${rows} seed ${s}: ends at x ${fx}, slot ${r.slot}`);
      assert.ok(r.duration < 10);
    }
  }
});
