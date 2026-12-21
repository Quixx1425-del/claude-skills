// Account model: virtual balance (integer cents), hourly bonus, rounds,
// statistics and history. Free of DOM code so it can be tested in Node.
import { RISKS, buildBoard, simulateDrop, payoutFor } from './plinko-engine.js';

export const START_BALANCE = 100000;      // $1,000.00
export const BONUS_AMOUNT = 100000;       // $1,000.00
export const BONUS_INTERVAL = 60 * 60 * 1000;
export const HISTORY_CAP = 300;
export const MIN_BET = 10;                // $0.10
export const MAX_BET = 1e12;              // practically unlimited (balance is the limit)
const SAVE_GAP = 700;                     // ms between persisted writes

export const NAME_RE = /^[A-Za-z0-9_.\-ÄÖÜäöüß]{3,20}$/;

export function newAccountState(name, now) {
  return {
    v: 1,
    name,
    created: now,
    balance: START_BALANCE,
    lastBonus: now, // first hourly bonus unlocks one hour after sign-up
    stats: { rounds: 0, wagered: 0, paid: 0, wins: 0, losses: 0, bestWin: 0, bestMult: 0, bonusCount: 0, bonusTotal: 0 },
    history: [],
    settings: { sound: false, reduceMotion: false, risk: 'medium', bet: 100 },
  };
}

// Repair or migrate a loaded document so that invariants always hold.
export function normalizeState(s) {
  const d = newAccountState(s.name || 'Spieler', s.created || Date.now());
  const out = { ...d, ...s };
  out.stats = { ...d.stats, ...(s.stats || {}) };
  out.settings = { ...d.settings, ...(s.settings || {}) };
  out.history = Array.isArray(s.history) ? s.history.slice(0, HISTORY_CAP) : [];
  out.balance = Number.isFinite(out.balance) ? Math.max(0, Math.round(out.balance)) : START_BALANCE;
  out.lastBonus = Number.isFinite(out.lastBonus) ? out.lastBonus : Date.now();
  return out;
}

export class GameError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export function randomSeed() {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0];
}

export class Account {
  constructor(store, state, opts = {}) {
    this.store = store;
    this.state = normalizeState(state);
    this.now = opts.now || (() => Date.now());
    this.listeners = new Set();
    this.locked = false;          // another window took over
    this.pending = new Map();     // round id -> payout not yet shown (ball still falling)
    this._dirty = false;
    this._writing = null;
    this._lastWrite = 0;
    this._timer = null;
    this.saveError = null;
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, data) { for (const fn of this.listeners) fn(type, data); }

  get balance() { return this.state.balance; }
  // What the player sees: payouts of balls that are still falling are not shown yet.
  get shownBalance() {
    let p = 0;
    for (const v of this.pending.values()) p += v;
    return this.state.balance - p;
  }

  // ---------- persistence: serialised, coalesced writes ----------
  scheduleSave() {
    this._dirty = true;
    if (this._writing || this._timer) return;
    const wait = Math.max(0, SAVE_GAP - (this.now() - this._lastWrite));
    this._timer = setTimeout(() => { this._timer = null; this._write(); }, wait);
  }
  async _write() {
    if (!this._dirty || this._writing) return this._writing;
    this._dirty = false;
    const snapshot = JSON.parse(JSON.stringify(this.state));
    this._writing = (async () => {
      try {
        await this.store.save(snapshot);
        if (this.saveError) { this.saveError = null; this.emit('saved'); }
      } catch (e) {
        this._dirty = true;
        this.saveError = e;
        this.emit('saveerror', e);
      } finally {
        this._lastWrite = this.now();
        this._writing = null;
        if (this._dirty) this.scheduleSave();
      }
    })();
    return this._writing;
  }
  async flush() {
    if (this._timer) { clearTimeout(this._timer); this._timer = null; }
    if (this._writing) await this._writing;
    if (this._dirty) await this._write();
    if (this.saveError) throw this.saveError;
  }

  // ---------- hourly bonus ----------
  bonusReadyAt() { return this.state.lastBonus + BONUS_INTERVAL; }
  bonusAvailable(now = this.now()) {
    // A clock set backwards never unlocks the bonus early.
    return now >= this.bonusReadyAt() && now >= this.state.lastBonus;
  }
  async claimBonus() {
    if (this.locked) throw new GameError('locked', 'Dein Konto ist in einem anderen Fenster aktiv.');
    if (this._claiming) throw new GameError('busy', 'Bonus wird bereits abgeholt.');
    this._claiming = true;
    try {
      // Re-read the stored account first so a stale window can't claim twice.
      await this.flush().catch(() => {});
      const stored = await this.store.load();
      if (stored && Number.isFinite(stored.lastBonus) && stored.lastBonus > this.state.lastBonus) {
        this.state.lastBonus = stored.lastBonus;
      }
      const now = this.now();
      if (!this.bonusAvailable(now)) throw new GameError('notyet', 'Der nächste Bonus ist noch nicht verfügbar.');
      this.state.balance += BONUS_AMOUNT;
      this.state.lastBonus = now;
      this.state.stats.bonusCount += 1;
      this.state.stats.bonusTotal += BONUS_AMOUNT;
      this.scheduleSave();
      await this.flush();
      this.emit('bonus', { amount: BONUS_AMOUNT });
      this.emit('change');
      return BONUS_AMOUNT;
    } finally {
      this._claiming = false;
    }
  }

  // ---------- betting ----------
  validateBet(bet) {
    if (this.locked) throw new GameError('locked', 'Dein Konto ist in einem anderen Fenster aktiv.');
    if (!Number.isInteger(bet) || bet < MIN_BET) throw new GameError('min', 'Mindesteinsatz: 0,10 $');
    if (bet > MAX_BET) throw new GameError('max', 'Höchsteinsatz: 1.000.000 $');
    if (bet > this.state.balance) throw new GameError('funds', 'Nicht genug Guthaben für diesen Einsatz.');
  }

  // Plays one Plinko round. The ball is simulated completely here (fixed-step
  // physics), and its real landing slot decides the multiplier. Bet and
  // payout are booked in one step and saved together, so the round can't be
  // undone by reloading; the UI then replays exactly this trajectory.
  playPlinko(bet, riskId, seed = randomSeed()) {
    const risk = RISKS[riskId];
    if (!risk) throw new GameError('risk', 'Unbekannte Risikostufe');
    this.validateBet(bet);
    const board = buildBoard(risk.rows);
    const sim = simulateDrop(board, seed);
    const m100 = risk.m100[sim.slot];
    const pay = payoutFor(bet, m100);
    const s = this.state;
    s.balance = s.balance - bet + pay;
    if (s.balance < 0) throw new Error('invariant: negative balance'); // unreachable: bet <= balance, pay >= 0
    const st = s.stats;
    st.rounds += 1;
    st.wagered += bet;
    st.paid += pay;
    if (pay > bet) st.wins += 1; else if (pay < bet) st.losses += 1;
    st.bestWin = Math.max(st.bestWin, pay - bet);
    st.bestMult = Math.max(st.bestMult, m100);
    const round = {
      id: `${this.now().toString(36)}${(seed >>> 0).toString(36)}`,
      t: this.now(), g: 'plinko', risk: risk.id, rows: risk.rows,
      bet, m: m100, pay, slot: sim.slot, bal: s.balance, seed,
    };
    s.history.unshift(round);
    if (s.history.length > HISTORY_CAP) s.history.length = HISTORY_CAP;
    this.pending.set(round.id, pay);
    this.scheduleSave();
    this.emit('bet', round);
    this.emit('change');
    return { round, sim, board };
  }

  // Called when the ball's animation reaches its bucket.
  reveal(roundId) {
    if (!this.pending.has(roundId)) return;
    this.pending.delete(roundId);
    this.emit('reveal', this.state.history.find((r) => r.id === roundId));
    this.emit('change');
  }
  revealAll() { for (const id of [...this.pending.keys()]) this.reveal(id); }
  isRevealed(id) { return !this.pending.has(id); }

  setSetting(key, value) {
    this.state.settings[key] = value;
    this.scheduleSave();
    this.emit('settings');
  }
  rename(name) {
    if (!NAME_RE.test(name)) throw new GameError('name', '3–20 Zeichen: Buchstaben, Ziffern, _ . -');
    this.state.name = name;
    this.scheduleSave();
    this.emit('change');
  }
}
