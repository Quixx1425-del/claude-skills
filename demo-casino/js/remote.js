// Server mode: the account lives on the Lumora server (Cloudflare Worker + D1).
// The server owns balance, bonus timer and the Plinko physics; this class
// mirrors the local Account interface so the views work unchanged.
import { RISKS, buildBoard } from './plinko-engine.js';
import { BONUS_INTERVAL, MIN_BET, MAX_BET, NAME_RE, GameError } from './account.js';

const SETTINGS_GAP = 900;

export async function api(path, body) {
  let res;
  try {
    res = await fetch('/api/' + path, body === undefined
      ? { credentials: 'same-origin', cache: 'no-store' }
      : { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new GameError('offline', 'Keine Verbindung zum Server. Bitte Internet prüfen.');
  }
  let data = null;
  try { data = await res.json(); } catch { /* not our API */ }
  if (!data || data.api !== true) throw new GameError('noapi', 'Server nicht erreichbar.');
  if (!data.ok) {
    // Session expired or logged out elsewhere: back to the login screen.
    if (data.code === 'auth' && path !== 'login' && path !== 'register') setTimeout(() => location.reload(), 1500);
    throw new GameError(data.code || 'error', data.message || 'Fehler');
  }
  return data;
}

// Returns {user} when logged in, {user:null} when the API exists but nobody is
// logged in, or null when this page isn't served by the Lumora server.
export async function detectServer() {
  if (!/^https?:$/.test(location.protocol)) return null;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 8000);
    const res = await fetch('/api/me', { credentials: 'same-origin', cache: 'no-store', signal: ctl.signal });
    clearTimeout(t);
    const data = await res.json().catch(() => null);
    if (!data || data.api !== true) return null;
    return { user: data.ok ? data.user : null, inbox: data.inbox || [] };
  } catch {
    return null;
  }
}

export class ServerStore {
  constructor() { this.mode = 'server'; }
  claimSession() { return Promise.resolve(); }
  watchSession() { return () => {}; }
  setSession() {}
}

function decodeSim(s) {
  const bin = atob(s.frames);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const q = new Int16Array(bytes.buffer);
  const frames = new Float32Array(q.length);
  for (let i = 0; i < q.length; i++) frames[i] = q[i] / 1000;
  return { slot: s.slot, rate: s.rate, frames, hits: s.hits, duration: frames.length / 2 / s.rate };
}

export class RemoteAccount {
  constructor(user) {
    this.listeners = new Set();
    this.locked = false;
    this.pending = new Map();   // round id -> amount not yet shown (see shownBalance)
    this.reserved = 0;          // bets sent to the server, not answered yet
    this.queue = Promise.resolve();
    this.boards = {};
    this.apply(user);
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, data) { for (const fn of this.listeners) fn(type, data); }

  apply(u) {
    this.offset = u.now - Date.now(); // server clock decides the bonus
    this.ver = u.ver;
    this.mines = u.mines || null; // running Mines round (without mine positions)
    this.blackjack = u.blackjack || null; // running blackjack round (without the deck / hidden card)
    this.crash = u.crash || null;          // running crash round (without the crash point)
    this.chicken = u.chicken || null;      // running chicken round (without the car lane)
    this.missions = u.missions || null;    // today's missions with progress
    this.state = {
      name: u.name, created: u.created, balance: u.balance, lastBonus: u.lastBonus,
      stats: u.stats, history: u.history, settings: { ...(this.state?.settings || {}), ...u.settings, ...(this._dirtySettings || {}) },
    };
  }

  get balance() { return this.state.balance; }
  // Payouts of balls still falling (and bets of balls not yet launched) are not shown yet.
  get shownBalance() {
    let p = 0;
    for (const v of this.pending.values()) p += v.launched ? v.pay : v.pay - v.bet;
    return this.state.balance - p - this.reserved;
  }

  serverNow() { return Date.now() + this.offset; }
  bonusReadyAt() { return this.state.lastBonus + BONUS_INTERVAL - this.offset; }
  bonusAvailable() { return this.serverNow() >= this.state.lastBonus + BONUS_INTERVAL; }

  // Requests of one window run one after another, so they never race each other.
  serial(fn) {
    const p = this.queue.then(fn, fn);
    this.queue = p.catch(() => {});
    return p;
  }

  async flush() {
    if (this._settingsT) { clearTimeout(this._settingsT); this._settingsT = null; await this.sendSettings(); }
    await this.queue;
  }

  async refresh() {
    if (this.pending.size || this.reserved) return;
    const { user, inbox } = await this.serial(() => api('me'));
    for (const g of inbox || []) this.emit('gift', g);
    if (this.pending.size || this.reserved) return;
    this.apply(user);
    this.emit('change');
  }

  async claimBonus() {
    if (this._claiming) throw new GameError('busy', 'Bonus wird bereits abgeholt.');
    this._claiming = true;
    try {
      const data = await this.serial(() => api('bonus', {}));
      this.apply(data.user);
      this.emit('bonus', { amount: data.amount });
      this.emit('change');
      return data.amount;
    } finally {
      this._claiming = false;
    }
  }

  validateBet(bet) {
    if (!Number.isInteger(bet) || bet < MIN_BET) throw new GameError('min', 'Mindesteinsatz: 0,10 $');
    if (bet > MAX_BET) throw new GameError('max', 'Höchsteinsatz: 1.000.000 $');
    if (bet > this.shownBalance) throw new GameError('funds', 'Nicht genug Guthaben für diesen Einsatz.');
  }

  board(riskId) {
    return this.boards[riskId] || (this.boards[riskId] = buildBoard(RISKS[riskId].rows));
  }

  // Plays `count` rounds on the server (autoplay asks for several at once to
  // save requests). Resolves to [{round, sim, board}], already booked.
  // Rounds stay hidden until launch() and reveal() are called for them.
  async playPlinko(bet, riskId, count = 1, { queued = false } = {}) {
    if (!RISKS[riskId]) throw new GameError('risk', 'Unbekannte Risikostufe');
    this.validateBet(bet);
    const want = Math.max(1, Math.min(count, Math.floor(this.shownBalance / bet)));
    this.reserved += bet * want;
    this.emit('change');
    let data;
    try {
      data = await this.serial(() => api('play', { bet, risk: riskId, count: want }));
    } finally {
      this.reserved -= bet * want;
    }
    const out = data.rounds.map(({ round, sim }) => {
      this.pending.set(round.id, { pay: round.pay, bet: round.bet, launched: !queued });
      return { round, sim: decodeSim(sim), board: this.board(riskId) };
    });
    this.apply(data.user);
    for (const r of out) this.emit('bet', r.round);
    this.emit('change');
    return out;
  }

  // Mines: action is 'start', 'reveal' or 'cashout'. Booked on the server.
  async minesAction(action, body = {}) {
    const data = await this.serial(() => api('mines/' + action, body));
    this.apply(data.user);
    this.emit('change');
    return data;
  }

  // Freifall: one jump, booked at once. The win stays hidden (pending) until
  // the page has shown the landing and calls reveal().
  async playFreefall(bet, mode, cost) {
    this.validateBet(cost);
    this.reserved += cost;
    this.emit('change');
    let data;
    try {
      data = await this.serial(() => api('freefall', { bet, mode }));
    } finally {
      this.reserved -= cost;
    }
    const { round, fall } = data;
    this.pending.set(round.id, { pay: round.pay, bet: round.bet, launched: true });
    this.apply(data.user);
    this.emit('bet', round);
    this.emit('change');
    return { round, fall };
  }

  // Sends money to another player (booked on the server in one step).
  async sendMoney(to, amount) {
    if (!Number.isInteger(amount) || amount < 10) throw new GameError('amount', 'Mindestens 0,10 $ schicken.');
    if (amount > this.shownBalance) throw new GameError('funds', 'Nicht genug Guthaben.');
    const data = await this.serial(() => api('send', { to, amount }));
    this.apply(data.user);
    this.emit('change');
    return data.sent;
  }

  // Blackjack: action is 'start' or one of hit/stand/double/split. When a round
  // ends, its win stays hidden until the page has shown the dealer's cards and
  // calls reveal(round.id).
  async blackjackAction(action, body = {}) {
    const data = await this.serial(() => api('blackjack/' + (action === 'start' ? 'start' : 'action'), action === 'start' ? body : { ...body, action }));
    if (data.round) this.pending.set(data.round.id, { pay: data.round.pay, bet: data.round.bet, launched: true });
    this.apply(data.user);
    this.emit('change');
    return data;
  }

  // Crash: 'start' and 'cashout' are queued like other bookings; 'wait' is a
  // long request that must not block the queue (a cash-out has to get through).
  async crashAction(action, body = {}) {
    const call = () => api('crash/' + action, body);
    const data = action === 'wait' ? await call() : await this.serial(call);
    if (data.now) this.offset = data.now - Date.now();
    if (data.user) { this.apply(data.user); this.emit('change'); }
    return data;
  }

  // Wheel: one spin, booked at once; the win stays hidden until reveal(round.id).
  async spinWheel(bet, risk) {
    this.validateBet(bet);
    this.reserved += bet; this.emit('change');
    let data;
    try { data = await this.serial(() => api('wheel', { bet, risk })); } finally { this.reserved -= bet; }
    this.pending.set(data.round.id, { pay: data.round.pay, bet: data.round.bet, launched: true });
    this.apply(data.user); this.emit('change');
    return data.round;
  }

  // Roulette: one spin with several bets, booked at once; win hidden until reveal().
  async spinRoulette(bets) {
    const total = bets.reduce((a, b) => a + b.amount, 0);
    if (total > this.shownBalance) throw new GameError('funds', 'Nicht genug Guthaben für diese Einsätze.');
    this.reserved += total; this.emit('change');
    let data;
    try { data = await this.serial(() => api('roulette', { bets })); } finally { this.reserved -= total; }
    this.pending.set(data.round.id, { pay: data.round.pay, bet: data.round.bet, launched: true });
    this.apply(data.user); this.emit('change');
    return data.round;
  }

  // Dice: one roll, booked at once; win hidden until reveal().
  async rollDice(bet, target, over) {
    this.validateBet(bet);
    this.reserved += bet; this.emit('change');
    let data;
    try { data = await this.serial(() => api('dice', { bet, target, over })); } finally { this.reserved -= bet; }
    this.pending.set(data.round.id, { pay: data.round.pay, bet: data.round.bet, launched: true });
    this.apply(data.user); this.emit('change');
    return data.round;
  }

  // Slots: one spin, booked at once; win hidden until reveal().
  async spinSlots(bet) {
    this.validateBet(bet);
    this.reserved += bet; this.emit('change');
    let data;
    try { data = await this.serial(() => api('slots', { bet })); } finally { this.reserved -= bet; }
    this.pending.set(data.round.id, { pay: data.round.pay, bet: data.round.bet, launched: true });
    this.apply(data.user); this.emit('change');
    return { round: data.round, grid: data.grid, wins: data.wins };
  }

  // Keno and scratch cards: one round, booked at once; win hidden until reveal().
  async instant(path, bet, body) {
    this.validateBet(bet);
    this.reserved += bet; this.emit('change');
    let data;
    try { data = await this.serial(() => api(path, { bet, ...body })); } finally { this.reserved -= bet; }
    this.pending.set(data.round.id, { pay: data.round.pay, bet: data.round.bet, launched: true });
    this.apply(data.user); this.emit('change');
    return data;
  }
  // Lostopf: today's pot (or tomorrow's after the draw) and buying tickets.
  async lottery() {
    const data = await api('lottery');
    if (data.now) this.offset = data.now - Date.now();
    return data.lottery;
  }
  async buyTickets(count) {
    const data = await this.serial(() => api('lottery/buy', { count }));
    this.apply(data.user);
    this.emit('change');
    return data.bought;
  }

  // Daily missions: claim reward i (0–2, 3 = bonus for all three).
  async claimMission(i) {
    const data = await this.serial(() => api('missions/claim', { i }));
    this.apply(data.user);
    this.emit('change');
    return data.amount;
  }

  // Hühnerlauf: 'start', 'step', 'cashout', or 'auto' (a whole round at once,
  // its win hidden until reveal()).
  async chickenAction(action, body = {}) {
    if (action === 'auto') { this.validateBet(body.bet); this.reserved += body.bet; this.emit('change'); }
    let data;
    try { data = await this.serial(() => api('chicken/' + action, body)); } finally { if (action === 'auto') this.reserved -= body.bet; }
    if (action === 'auto' && data.result) this.pending.set(data.result.round.id, { pay: data.result.round.pay, bet: data.result.round.bet, launched: true });
    this.apply(data.user);
    this.emit('change');
    return data;
  }
  playKeno(bet, picks) { return this.instant('keno', bet, { picks }); }
  buyScratch(bet) { return this.instant('scratch', bet, {}); }

  // Limbo: one round, booked at once; win hidden until reveal().
  async playLimbo(bet, target) {
    this.validateBet(bet);
    this.reserved += bet; this.emit('change');
    let data;
    try { data = await this.serial(() => api('limbo', { bet, target })); } finally { this.reserved -= bet; }
    this.pending.set(data.round.id, { pay: data.round.pay, bet: data.round.bet, launched: true });
    this.apply(data.user); this.emit('change');
    return data.round;
  }

  launch(roundId) {
    const p = this.pending.get(roundId);
    if (p && !p.launched) { p.launched = true; this.emit('change'); }
  }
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
    this._dirtySettings = { ...(this._dirtySettings || {}), [key]: value };
    clearTimeout(this._settingsT);
    this._settingsT = setTimeout(() => { this._settingsT = null; this.sendSettings(); }, SETTINGS_GAP);
    this.emit('settings');
  }
  async sendSettings() {
    const body = this._dirtySettings;
    if (!body) return;
    this._dirtySettings = null;
    try {
      const data = await this.serial(() => api('settings', body));
      if (!this.pending.size && !this.reserved) { this.apply(data.user); this.emit('change'); }
    } catch {
      this._dirtySettings = { ...body, ...(this._dirtySettings || {}) };
    }
  }

  async rename(name) {
    if (!NAME_RE.test(name)) throw new GameError('name', '3–20 Zeichen: Buchstaben, Ziffern, _ . -');
    const data = await this.serial(() => api('rename', { name }));
    this.state.name = data.user.name;
    this.emit('change');
  }
}
