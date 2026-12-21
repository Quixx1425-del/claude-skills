// Lumora API on Cloudflare Workers + D1.
// The server is authoritative: it hashes passwords, keeps sessions, runs the
// Plinko physics, books bets and payouts and grants the hourly bonus using
// its own clock. Static files (the web app) are served from ./public.
import { STATIC } from './static.gen.js';
import { RISKS, buildBoard, simulateDrop, payoutFor } from '../../js/plinko-engine.js';
import { MINES_TILES, MINES_MIN, MINES_MAX, minesM100, safeTiles } from '../../js/mines-engine.js';
import { FF_MODES, generateFall, ffPay, ffCost } from '../../js/freefall-engine.js';
import { multAt, timeFor, crashPoint, CRASH_MAX } from '../../js/crash-engine.js';
import { WHEELS, WHEEL_N } from '../../js/wheel-engine.js';
import { SLOT_REELS, SLOT_ROWS, pickSymbol, reelTotal, evaluate as slotEval, slotM100, slotPay } from '../../js/slots-engine.js';
import { KENO_N, KENO_DRAW, KENO_PAY, validPicks, kenoHits } from '../../js/keno-engine.js';
import { SCRATCH_PRIZES, SCRATCH_WEIGHT_TOTAL, scratchPrize, scratchCard } from '../../js/scratch-engine.js';
import { CHICKEN_DIFFS, chickenM100, carLane, validChickenDiff } from '../../js/chicken-engine.js';
import { dayKey, dailyState, countRounds, missionList, MISSION_REWARDS } from '../../js/missions.js';
import { LOT_PRICE, LOT_MAX, LOT_PER_USER, LOT_OPEN_H, LOT_DRAW_H, LOT_FIRST_DAY, LOT_BASE_MIN, LOT_BASE_MAX, berlinMs, lotPhase, nextDay } from '../../js/lottery.js';
import { DICE_N, diceWins, diceM100, validTarget as diceValid } from '../../js/dice-engine.js';
import { validBet as rValid, betPay as rPay, betKey as rKey, MAX_BETS as R_MAX_BETS, colorOf as rColor } from '../../js/roulette-engine.js';
import { newShoe, startRound, act as bjAct, extraCost, totalBet, totalPay, publicState as publicBJ, handTotal } from '../../js/blackjack-engine.js';
import {
  START_BALANCE, BONUS_AMOUNT, BONUS_INTERVAL, HISTORY_CAP, MIN_BET, MAX_BET, NAME_RE, newAccountState,
} from '../../js/account.js';

const COOKIE = 'lum_s';
const SESSION_DAYS = 30;
const PBKDF2_ITER = 10000;
const MAX_BATCH = 10;
// Names nobody may register or rename to (compared in lower case).
const BLOCKED_NAMES = new Set(['luis']);
// also catches variants with digits or symbols in between ("Luis_1", "L.u.i.s")
const nameBlocked = (n) => { const k = String(n).trim().toLowerCase(); return BLOCKED_NAMES.has(k) || BLOCKED_NAMES.has(k.replace(/[^a-zäöüß]/g, '')); };
// The visitor's IP address as Cloudflare reports it.
const clientIp = (req) => req.headers.get('cf-connecting-ip') || '';
async function ipBlocked(env, req) {
  const ip = clientIp(req);
  return !!(ip && await env.DB.prepare('SELECT 1 AS x FROM blocked_ips WHERE ip = ?').bind(ip).first());
}
// Someone shows up under a blocked name: block the connection and remove the account.
async function banHere(env, req, user, why) {
  const ip = clientIp(req);
  const batch = [];
  if (ip) batch.push(env.DB.prepare('INSERT OR IGNORE INTO blocked_ips (ip, note, t) VALUES (?, ?, ?)').bind(ip, why, Date.now()));
  if (user) batch.push(env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id));
  if (batch.length) await env.DB.batch(batch);
}
const blockedFail = () => fail(403, 'blocked', 'Der Zugang von diesem Anschluss ist gesperrt.');
// Remembers the IP an account was last used from (written only when it changed).
async function noteIp(env, req, u) {
  const ip = clientIp(req);
  if (ip && u.last_ip !== ip) await env.DB.prepare('UPDATE users SET last_ip = ? WHERE id = ?').bind(ip, u.id).run();
}
const SETTINGS_KEYS = { sound: 'boolean', reduceMotion: 'boolean', risk: 'string', bet: 'number', mines: 'number', ffAnte: 'boolean', ffTurbo: 'boolean', wheelRisk: 'string', rChip: 'number', diceTarget: 'number', diceOver: 'boolean', limboTarget: 'number', slotsTurbo: 'boolean', kenoPicks: 'object', chickenDiff: 'string', pcStake: 'number' };

const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}
const fail = (status, code, message) => json({ api: true, ok: false, code, message }, status);

// ---------------------------------------------------------------- crypto
async function hashPassword(pass, saltB64) {
  const salt = saltB64 ? unb64(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITER }, key, 256);
  return { salt: b64(salt), hash: b64(bits) };
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function hmac(env, data) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) throw new Error('SESSION_SECRET missing');
  const key = await crypto.subtle.importKey('raw', enc.encode(env.SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64(await crypto.subtle.sign('HMAC', key, enc.encode(data))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
}
async function sessionCookie(env, req, user) {
  const exp = Date.now() + SESSION_DAYS * 864e5;
  const body = `${user.id}.${exp}.${user.sess}`;
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${body}.${await hmac(env, body)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`;
}
const clearCookie = `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
async function sessionUser(env, req) {
  const raw = (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(COOKIE + '='));
  if (!raw) return null;
  const parts = raw.slice(COOKIE.length + 1).split('.');
  if (parts.length !== 4) return null;
  const [id, exp, sess, sig] = parts;
  if (!safeEqual(sig, await hmac(env, `${id}.${exp}.${sess}`)) || +exp < Date.now()) return null;
  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(+id).first();
  if (!user || String(user.sess) !== sess) return null;
  return user;
}

// ---------------------------------------------------------------- users
function publicUser(u) {
  return {
    name: u.name, created: u.created, balance: u.balance, lastBonus: u.last_bonus, ver: u.ver,
    stats: JSON.parse(u.stats), history: JSON.parse(u.history), settings: JSON.parse(u.settings), now: Date.now(),
    mines: publicMines(u.game ? JSON.parse(u.game) : null),
    blackjack: publicBJ(u.bj ? JSON.parse(u.bj) : null),
    crash: publicCrash(u.crash ? JSON.parse(u.crash) : null),
    chicken: publicChicken(u.chicken ? JSON.parse(u.chicken) : null),
    missions: missionList(dailyState(JSON.parse(u.stats), dayKey(Date.now()))),
  };
}
// What the player may see of a running Mines round: never the mine positions.
function publicMines(g) {
  if (!g) return null;
  const n = g.picks.length;
  return { id: g.id, t: g.t, bet: g.bet, mines: g.mines, picks: g.picks, m: minesM100(g.mines, n), next: n < safeTiles(g.mines) ? minesM100(g.mines, n + 1) : null };
}
async function save(env, u, fields) {
  // Optimistic concurrency: only writes if nobody changed the row since we read it.
  const r = await env.DB.prepare(
    'UPDATE users SET balance = ?, last_bonus = ?, stats = ?, history = ?, settings = ?, name = ?, name_key = ?, game = ?, bj = ?, crash = ?, tower = ?, hilo = ?, chicken = ?, last_seen = ?, ver = ver + 1 WHERE id = ? AND ver = ?',
  ).bind(fields.balance, fields.lastBonus, JSON.stringify(fields.stats), JSON.stringify(fields.history), JSON.stringify(fields.settings),
    fields.name, fields.name.toLowerCase(), fields.game ? JSON.stringify(fields.game) : null, fields.bj ? JSON.stringify(fields.bj) : null, fields.crash ? JSON.stringify(fields.crash) : null, fields.tower ? JSON.stringify(fields.tower) : null, fields.hilo ? JSON.stringify(fields.hilo) : null, fields.chicken ? JSON.stringify(fields.chicken) : null, Date.now(), u.id, u.ver).run();
  return r.meta.changes === 1;
}
function fieldsOf(u) {
  return { balance: u.balance, lastBonus: u.last_bonus, stats: JSON.parse(u.stats), history: JSON.parse(u.history), settings: JSON.parse(u.settings), name: u.name, game: u.game ? JSON.parse(u.game) : null, bj: u.bj ? JSON.parse(u.bj) : null, crash: u.crash ? JSON.parse(u.crash) : null, tower: u.tower ? JSON.parse(u.tower) : null, hilo: u.hilo ? JSON.parse(u.hilo) : null, chicken: u.chicken ? JSON.parse(u.chicken) : null };
}
// Read-modify-write with retries when another request won the race.
const PAY_BOOST = { 30: 1.1 };

async function mutate(env, id, fn) {
  for (let attempt = 0; attempt < 8; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 5 + Math.random() * 20 * attempt));
    const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
    if (!u) return { error: fail(401, 'auth', 'Bitte melde dich erneut an.') };
    const f = fieldsOf(u);
    const top = f.history.length ? f.history[0].id : null;
    const out = fn(f, u);
    if (out && out.error) return out;
    // rounds finished in this request count towards the daily missions
    const fresh = [];
    for (const r of f.history) { if (r.id === top) break; fresh.push(r); }
    if (fresh.length && PAY_BOOST[id]) {
      for (const r of fresh) {
        if (!(r.pay > 0)) continue;
        const extra = Math.floor(r.pay * (PAY_BOOST[id] - 1));
        r.pay += extra; f.balance += extra; if (typeof r.bal === 'number') r.bal += extra;
        if (r.bet > 0) r.m = Math.floor((r.pay * 100) / r.bet);
      }
    }
    if (fresh.length) {
      const st = dailyState(f.stats, dayKey(Date.now()));
      if (countRounds(st, fresh.reverse()) || !f.stats.daily || f.stats.daily.day !== st.day) f.stats.daily = st;
    }
    if (await save(env, u, f)) {
      const fresh = { ...u, balance: f.balance, last_bonus: f.lastBonus, stats: JSON.stringify(f.stats), history: JSON.stringify(f.history), settings: JSON.stringify(f.settings), name: f.name, game: f.game ? JSON.stringify(f.game) : null, bj: f.bj ? JSON.stringify(f.bj) : null, crash: f.crash ? JSON.stringify(f.crash) : null, tower: f.tower ? JSON.stringify(f.tower) : null, hilo: f.hilo ? JSON.stringify(f.hilo) : null, chicken: f.chicken ? JSON.stringify(f.chicken) : null, ver: u.ver + 1 };
      return { user: fresh, out };
    }
  }
  return { error: fail(409, 'busy', 'Zu viele gleichzeitige Anfragen – bitte erneut versuchen.') };
}

// ---------------------------------------------------------------- handlers
async function readJson(req) {
  try { return await req.json(); } catch { return {}; }
}

async function register(env, req) {
  const { name = '', pass = '' } = await readJson(req);
  const n = String(name).trim();
  if (!NAME_RE.test(n)) return fail(400, 'name', 'Spielername: 3–20 Zeichen (Buchstaben, Ziffern, _ . -).');
  if (nameBlocked(n)) { await banHere(env, req, null, `Registrierung als ${n}`); return blockedFail(); }
  if (await ipBlocked(env, req)) return blockedFail();
  // at most 2 new accounts per connection and day (against farming the start money)
  const ip = clientIp(req);
  if (ip) {
    const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE last_ip = ? AND created > ?').bind(ip, Date.now() - 864e5).first();
    if (recent.n >= 2) return fail(429, 'toomany', 'Von diesem Anschluss wurden heute schon 2 Konten erstellt. Bitte morgen wieder versuchen.');
  }
  if (String(pass).length < 6 || String(pass).length > 200) return fail(400, 'pass', 'Das Passwort braucht mindestens 6 Zeichen.');
  const exists = await env.DB.prepare('SELECT id FROM users WHERE name_key = ?').bind(n.toLowerCase()).first();
  if (exists) return fail(409, 'taken', 'Dieser Spielername ist schon vergeben.');
  const now = Date.now();
  const s = newAccountState(n, now);
  const h = await hashPassword(String(pass));
  let res;
  try {
    res = await env.DB.prepare(
      'INSERT INTO users (name, name_key, pass_hash, salt, created, balance, last_bonus, stats, history, settings, ver, sess, last_ip, last_seen) VALUES (?,?,?,?,?,?,?,?,?,?,0,1,?,?) RETURNING *',
    ).bind(n, n.toLowerCase(), h.hash, h.salt, now, START_BALANCE, s.lastBonus, JSON.stringify(s.stats), '[]', JSON.stringify(s.settings), clientIp(req) || null, now).first();
  } catch (e) {
    if (/UNIQUE/i.test(String(e.message))) return fail(409, 'taken', 'Dieser Spielername ist schon vergeben.');
    throw e;
  }
  return json({ api: true, ok: true, created: true, user: publicUser(res) }, 200, { 'set-cookie': await sessionCookie(env, req, res) });
}

async function login(env, req) {
  const { name = '', pass = '' } = await readJson(req);
  const u = await env.DB.prepare('SELECT * FROM users WHERE name_key = ?').bind(String(name).trim().toLowerCase()).first();
  // Hash even when the user doesn't exist, so timing reveals nothing.
  const h = await hashPassword(String(pass), u ? u.salt : 'AAAAAAAAAAAAAAAAAAAAAA==');
  if (!u || !safeEqual(h.hash, u.pass_hash)) return fail(401, 'login', 'Spielername oder Passwort ist falsch.');
  if (nameBlocked(u.name)) { await banHere(env, req, u, `Anmeldung als ${u.name}`); return blockedFail(); }
  if (await ipBlocked(env, req)) return blockedFail();
  await noteIp(env, req, u);
  await env.DB.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(Date.now(), u.id).run();
  return json({ api: true, ok: true, user: publicUser(u) }, 200, { 'set-cookie': await sessionCookie(env, req, u) });
}

function encodeFrames(frames) {
  const q = new Int16Array(frames.length);
  for (let i = 0; i < frames.length; i++) q[i] = Math.round(frames[i] * 1000);
  return b64(q.buffer);
}

async function play(env, req, me) {
  const body = await readJson(req);
  const bet = body.bet, risk = RISKS[body.risk];
  const count = Math.max(1, Math.min(MAX_BATCH, Math.floor(+body.count || 1)));
  if (!risk) return fail(400, 'risk', 'Unbekannte Risikostufe');
  if (!Number.isInteger(bet) || bet < MIN_BET) return fail(400, 'min', 'Mindesteinsatz: 0,10 $');
  if (bet > MAX_BET) return fail(400, 'max', 'Höchsteinsatz: 1.000.000 $');
  const board = buildBoard(risk.rows);
  // Simulate outside the retry loop: one physics run per ball.
  const sims = [];
  const r = await mutate(env, me.id, (f) => {
    const rounds = [];
    for (let i = 0; i < count; i++) {
      if (bet > f.balance) break;
      if (!sims[i]) {
        const seed = crypto.getRandomValues(new Uint32Array(1))[0];
        sims[i] = { seed, sim: simulateDrop(board, seed) };
      }
      const { seed, sim } = sims[i];
      const m = risk.m100[sim.slot];
      const pay = payoutFor(bet, m);
      f.balance = f.balance - bet + pay;
      const st = f.stats;
      st.rounds += 1; st.wagered += bet; st.paid += pay;
      if (pay > bet) st.wins += 1; else if (pay < bet) st.losses += 1;
      st.bestWin = Math.max(st.bestWin, pay - bet);
      st.bestMult = Math.max(st.bestMult, m);
      const t = Date.now();
      const round = { id: `${t.toString(36)}${seed.toString(36)}${i}`, t, g: 'plinko', risk: risk.id, rows: risk.rows, bet, m, pay, slot: sim.slot, bal: f.balance, seed };
      f.history.unshift(round);
      rounds.push(round);
    }
    if (!rounds.length) return { error: fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.') };
    if (f.history.length > HISTORY_CAP) f.history.length = HISTORY_CAP;
    return rounds;
  });
  if (r.error) return r.error;
  const rounds = r.out.map((round, i) => ({
    round,
    sim: { slot: sims[i].sim.slot, rate: sims[i].sim.rate, frames: encodeFrames(sims[i].sim.frames), hits: sims[i].sim.hits.map((v) => Math.round(v * 100) / 100) },
  }));
  return json({ api: true, ok: true, rounds, user: publicUser(r.user) });
}

// ---------------------------------------------------------------- mines
function randomInt(n) {
  // Unbiased integer in [0, n) from the crypto RNG.
  const lim = Math.floor(0x100000000 / n) * n;
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
}
function placeMines(count) {
  const tiles = Array.from({ length: MINES_TILES }, (_, i) => i);
  for (let i = tiles.length - 1; i > 0; i--) { const j = randomInt(i + 1); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
  return tiles.slice(0, count).sort((a, b) => a - b);
}
// Ends the round in `f`: books payout, stats and history. Returns the result.
function endMines(f, lostTile) {
  const g = f.game;
  const lost = lostTile !== undefined;
  const m = lost ? 0 : minesM100(g.mines, g.picks.length);
  const pay = lost ? 0 : payoutFor(g.bet, m);
  f.balance += pay;
  const st = f.stats;
  st.rounds += 1; st.paid += pay;
  if (pay > g.bet) st.wins += 1; else if (pay < g.bet) st.losses += 1;
  st.bestWin = Math.max(st.bestWin, pay - g.bet);
  st.bestMult = Math.max(st.bestMult, m);
  const round = { id: g.id, t: Date.now(), g: 'mines', mines: g.mines, picks: g.picks.length, bet: g.bet, m, pay, bal: f.balance };
  f.history.unshift(round);
  if (f.history.length > HISTORY_CAP) f.history.length = HISTORY_CAP;
  f.game = null;
  return { round, lost, tile: lost ? lostTile : null, mineTiles: g.board, picks: g.picks };
}

async function minesStart(env, req, me) {
  const { bet, mines } = await readJson(req);
  if (!Number.isInteger(mines) || mines < MINES_MIN || mines > MINES_MAX) return fail(400, 'mines', 'Minen: 1 bis 24');
  if (!Number.isInteger(bet) || bet < MIN_BET) return fail(400, 'min', 'Mindesteinsatz: 0,10 $');
  if (bet > MAX_BET) return fail(400, 'max', 'Höchsteinsatz: 1.000.000 $');
  const board = placeMines(mines);
  const r = await mutate(env, me.id, (f) => {
    if (f.game) return { error: fail(409, 'active', 'Es läuft bereits eine Runde.') };
    if (bet > f.balance) return { error: fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.') };
    f.balance -= bet;
    f.stats.wagered += bet;
    const t = Date.now();
    f.game = { id: `m${t.toString(36)}${randomInt(1e9).toString(36)}`, t, bet, mines, board, picks: [] };
    return true;
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, user: publicUser(r.user) });
}

async function minesReveal(env, req, me) {
  const { tile, id } = await readJson(req);
  if (!Number.isInteger(tile) || tile < 0 || tile >= MINES_TILES) return fail(400, 'tile', 'Ungültiges Feld');
  const r = await mutate(env, me.id, (f) => {
    const g = f.game;
    if (!g || (id && id !== g.id)) return { error: fail(409, 'nogame', 'Keine laufende Runde.') };
    if (g.picks.includes(tile)) return { error: fail(409, 'picked', 'Dieses Feld ist schon aufgedeckt.') };
    if (g.board.includes(tile)) return endMines(f, tile);
    g.picks.push(tile);
    // All safe tiles found: cash out automatically.
    if (g.picks.length === safeTiles(g.mines)) return endMines(f);
    return { safe: true };
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, result: r.out.round ? r.out : null, user: publicUser(r.user) });
}

async function minesCashout(env, req, me) {
  const { id } = await readJson(req);
  const r = await mutate(env, me.id, (f) => {
    const g = f.game;
    if (!g || (id && id !== g.id)) return { error: fail(409, 'nogame', 'Keine laufende Runde.') };
    if (!g.picks.length) return { error: fail(400, 'nopick', 'Decke zuerst mindestens ein Feld auf.') };
    return endMines(f);
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, result: r.out, user: publicUser(r.user) });
}

// ---------------------------------------------------------------- freefall
// One jump: the server rolls the seed, decides the whole fall and books cost
// and win at once. The page gets the fall to animate it.
async function freefall(env, req, me) {
  const { bet, mode } = await readJson(req);
  const M = FF_MODES[mode];
  if (!M || !Object.hasOwn(FF_MODES, mode)) return fail(400, 'mode', 'Unbekannter Modus');
  if (!Number.isInteger(bet) || bet < MIN_BET) return fail(400, 'min', 'Mindesteinsatz: 0,10 $');
  const cost = ffCost(bet, mode);
  if (cost > MAX_BET) return fail(400, 'max', 'Höchsteinsatz: 1.000.000 $');
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const fall = generateFall(seed, mode);
  const pay = ffPay(bet, fall.end.mb);
  const m = Math.floor((pay * 100) / cost); // multiplier on the cost, in hundredths
  const r = await mutate(env, me.id, (f) => {
    if (cost > f.balance) return { error: fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.') };
    f.balance = f.balance - cost + pay;
    const st = f.stats;
    st.rounds += 1; st.wagered += cost; st.paid += pay;
    if (pay > cost) st.wins += 1; else if (pay < cost) st.losses += 1;
    st.bestWin = Math.max(st.bestWin, pay - cost);
    st.bestMult = Math.max(st.bestMult, m);
    const t = Date.now();
    const round = { id: `f${t.toString(36)}${seed.toString(36)}`, t, g: 'freefall', mode, base: bet, bet: cost, m, pay, bal: f.balance, end: fall.end.type, zone: fall.end.zone || fall.accident, hole: fall.events.some((e) => e.type === 'hole') || undefined };
    f.history.unshift(round);
    if (f.history.length > HISTORY_CAP) f.history.length = HISTORY_CAP;
    return round;
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, round: r.out, fall, user: publicUser(r.user) });
}

async function bonus(env, req, me) {
  const r = await mutate(env, me.id, (f) => {
    const now = Date.now();
    if (now < f.lastBonus + BONUS_INTERVAL) return { error: fail(400, 'notyet', 'Der nächste Bonus ist noch nicht verfügbar.') };
    f.balance += BONUS_AMOUNT;
    f.lastBonus = now;
    f.stats.bonusCount += 1;
    f.stats.bonusTotal += BONUS_AMOUNT;
    return true;
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, amount: BONUS_AMOUNT, user: publicUser(r.user) });
}

async function settings(env, req, me) {
  const body = await readJson(req);
  const r = await mutate(env, me.id, (f) => {
    for (const [k, type] of Object.entries(SETTINGS_KEYS)) {
      if (typeof body[k] !== type) continue;
      if (k === 'risk' && !RISKS[body[k]]) continue;
      if (k === 'wheelRisk' && !Object.hasOwn(WHEELS, body[k])) continue;
      if (k === 'kenoPicks' && !validPicks(body[k])) continue;
      if (k === 'chickenDiff' && !validChickenDiff(body[k])) continue;
      if (k === 'bet' && !(Number.isInteger(body[k]) && body[k] >= MIN_BET && body[k] <= MAX_BET)) continue;
      if (k === 'mines' && !(Number.isInteger(body[k]) && body[k] >= MINES_MIN && body[k] <= MINES_MAX)) continue;
      f.settings[k] = body[k];
    }
    return true;
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, user: publicUser(r.user) });
}

async function rename(env, req, me) {
  const { name = '' } = await readJson(req);
  const n = String(name).trim();
  if (!NAME_RE.test(n)) return fail(400, 'name', '3–20 Zeichen: Buchstaben, Ziffern, _ . -');
  if (nameBlocked(n)) return fail(400, 'name', 'Dieser Spielername ist nicht erlaubt.');
  if (n.toLowerCase() !== me.name_key) {
    const taken = await env.DB.prepare('SELECT id FROM users WHERE name_key = ?').bind(n.toLowerCase()).first();
    if (taken) return fail(409, 'taken', 'Dieser Spielername ist schon vergeben.');
  }
  let r;
  try { r = await mutate(env, me.id, (f) => { f.name = n; return true; }); } catch (e) {
    if (/UNIQUE/i.test(String(e.message))) return fail(409, 'taken', 'Dieser Spielername ist schon vergeben.');
    throw e;
  }
  if (r.error) return r.error;
  return json({ api: true, ok: true, user: publicUser(r.user) });
}

// Ranking of all accounts by balance (top 100) plus the caller's own place.
const LEADERBOARD_SIZE = 100;
async function leaderboard(env, req) {
  const me = await sessionUser(env, req);
  const [top, count, ahead] = await env.DB.batch([
    env.DB.prepare("SELECT name, balance, last_seen, json_extract(history, '$[0].t') AS play_t, json_extract(history, '$[0].g') AS play_g FROM users ORDER BY balance DESC, created ASC LIMIT ?").bind(LEADERBOARD_SIZE),
    env.DB.prepare('SELECT COUNT(*) AS n FROM users'),
    env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE balance > ?').bind(me ? me.balance : -1),
  ]);
  return json({
    api: true, ok: true, now: Date.now(), total: count.results[0].n,
    // equal balance, equal place
    top: top.results.map((r, i, a) => ({ rank: a.findIndex((x) => x.balance === r.balance) + 1, name: r.name, balance: r.balance, seen: Math.max(r.last_seen || 0, r.play_t || 0) || null, playT: r.play_t || null, playG: r.play_g || null })),
    me: me ? { rank: ahead.results[0].n + 1, name: me.name, balance: me.balance } : null,
  });
}

// ---------------------------------------------------------------- blackjack
// The server deals from a freshly shuffled 6-deck shoe and keeps the deck and
// the dealer's hidden card; every step is booked at once.
function endBJ(f) {
  const s = f.bj;
  const bet = totalBet(s), pay = totalPay(s);
  f.balance += pay;
  const st = f.stats;
  st.rounds += 1; st.paid += pay;
  if (pay > bet) st.wins += 1; else if (pay < bet) st.losses += 1;
  const m = Math.floor((pay * 100) / bet);
  st.bestWin = Math.max(st.bestWin, pay - bet);
  st.bestMult = Math.max(st.bestMult, m);
  const round = {
    id: s.id, t: Date.now(), g: 'blackjack', bet, pay, m, bal: f.balance,
    hands: s.hands.map((h) => ({ total: handTotal(h.cards).total, result: h.result, bet: h.bet })),
    dealer: handTotal(s.dealer).total,
  };
  f.history.unshift(round);
  if (f.history.length > HISTORY_CAP) f.history.length = HISTORY_CAP;
  const shown = publicBJ(s);
  f.bj = null;
  return { round, state: shown };
}

async function bjStart(env, req, me) {
  const { bet } = await readJson(req);
  if (!Number.isInteger(bet) || bet < MIN_BET) return fail(400, 'min', 'Mindesteinsatz: 0,10 $');
  if (bet > MAX_BET) return fail(400, 'max', 'Höchsteinsatz: 1.000.000 $');
  const shoe = newShoe(randomInt);
  const r = await mutate(env, me.id, (f) => {
    if (f.bj) return { error: fail(409, 'active', 'Es läuft bereits eine Runde.') };
    if (bet > f.balance) return { error: fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.') };
    f.balance -= bet;
    f.stats.wagered += bet;
    const t = Date.now();
    f.bj = { ...startRound(shoe, bet), id: `b${t.toString(36)}${randomInt(1e9).toString(36)}`, t };
    if (f.bj.over) return endBJ(f);
    return { state: publicBJ(f.bj) };
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, state: r.out.state, round: r.out.round || null, user: publicUser(r.user) });
}

const BJ_ACTIONS = new Set(['hit', 'stand', 'double', 'split']);
async function bjAction(env, req, me) {
  const { id, action } = await readJson(req);
  if (!BJ_ACTIONS.has(action)) return fail(400, 'action', 'Unbekannte Aktion');
  const r = await mutate(env, me.id, (f) => {
    const s = f.bj;
    if (!s || (id && id !== s.id)) return { error: fail(409, 'nogame', 'Keine laufende Runde.') };
    const pub = publicBJ(s);
    if (!pub.can[action]) return { error: fail(400, 'notallowed', 'Das geht gerade nicht.') };
    const extra = extraCost(s, action);
    if (extra > f.balance) return { error: fail(400, 'funds', 'Nicht genug Guthaben zum ' + (action === 'split' ? 'Teilen.' : 'Verdoppeln.')) };
    f.balance -= extra;
    f.stats.wagered += extra;
    bjAct(s, action);
    if (s.over) return endBJ(f);
    return { state: publicBJ(s) };
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, state: r.out.state, round: r.out.round || null, user: publicUser(r.user) });
}

// ---------------------------------------------------------------- crash
// The crash point is drawn at the start and stays on the server; the server's
// clock decides whether a cash-out came in time. The page waits for the crash
// with one long request (/api/crash/wait), so a round needs only a few requests.
const publicCrash = (g) => (g ? { id: g.id, t0: g.t0, bet: g.bet, auto: g.auto } : null);
// Ends the round if it is over at `now` (or the player cashes out). Returns null while it runs.
function crashSettle(f, now, cashout) {
  const g = f.crash;
  const crashAt = g.t0 + timeFor(g.c100);
  const autoAt = g.auto && g.auto < g.c100 ? g.t0 + timeFor(g.auto) : Infinity;
  let m = 0;
  if (autoAt <= now) m = g.auto;                         // auto cash-out came first
  else if (now >= crashAt) m = 0;                         // crashed
  else if (cashout) m = multAt(now - g.t0);               // cashed out in time
  else return null;
  const pay = m ? Math.floor((g.bet * m) / 100) : 0;
  f.balance += pay;
  const st = f.stats;
  st.rounds += 1; st.paid += pay;
  if (pay > g.bet) st.wins += 1; else if (pay < g.bet) st.losses += 1;
  st.bestWin = Math.max(st.bestWin, pay - g.bet);
  st.bestMult = Math.max(st.bestMult, m);
  const round = { id: g.id, t: now, g: 'crash', bet: g.bet, pay, m, crash: g.c100, auto: g.auto || null, bal: f.balance };
  f.history.unshift(round);
  if (f.history.length > HISTORY_CAP) f.history.length = HISTORY_CAP;
  f.crash = null;
  return { round };
}
async function crashStart(env, req, me) {
  const { bet, auto } = await readJson(req);
  if (!Number.isInteger(bet) || bet < MIN_BET) return fail(400, 'min', 'Mindesteinsatz: 0,10 $');
  if (bet > MAX_BET) return fail(400, 'max', 'Höchsteinsatz: 1.000.000 $');
  if (auto != null && !(Number.isInteger(auto) && auto >= 101 && auto <= CRASH_MAX)) return fail(400, 'auto', 'Auto-Auszahlung: 1,01× bis 10.000×');
  const c100 = crashPoint(crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296);
  const r = await mutate(env, me.id, (f) => {
    if (f.crash) return { error: fail(409, 'active', 'Es läuft bereits eine Runde.') };
    if (bet > f.balance) return { error: fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.') };
    f.balance -= bet;
    f.stats.wagered += bet;
    const t0 = Date.now() + 600;   // a short countdown before the rocket starts
    f.crash = { id: `c${t0.toString(36)}${randomInt(1e9).toString(36)}`, t0, bet, auto: auto || null, c100 };
    return true;
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, now: Date.now(), user: publicUser(r.user) });
}
async function crashEnd(env, me, id, cashout) {
  const r = await mutate(env, me.id, (f) => {
    if (!f.crash || f.crash.id !== id) return { gone: true };
    return crashSettle(f, Date.now(), cashout) || { running: true };
  });
  if (r.error) return r.error;
  if (r.out.gone) {
    // already over (e.g. cashed out in another request): send how it ended
    const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(me.id).first();
    const round = JSON.parse(u.history).find((x) => x.id === id) || null;
    return json({ api: true, ok: true, over: true, round, now: Date.now(), user: publicUser(u) });
  }
  if (r.out.running) return json({ api: true, ok: true, over: false, now: Date.now() });
  return json({ api: true, ok: true, over: true, round: r.out.round, now: Date.now(), user: publicUser(r.user) });
}
async function crashCashout(env, req, me) {
  const { id } = await readJson(req);
  return crashEnd(env, me, String(id || ''), true);
}
// Long request: answers when the round ends (crash or auto cash-out), at the latest after 20 s.
async function crashWait(env, req, me) {
  const { id } = await readJson(req);
  const u = await env.DB.prepare('SELECT crash FROM users WHERE id = ?').bind(me.id).first();
  const g = u && u.crash ? JSON.parse(u.crash) : null;
  if (g && g.id === id) {
    const crashAt = g.t0 + timeFor(g.c100);
    const autoAt = g.auto && g.auto < g.c100 ? g.t0 + timeFor(g.auto) : Infinity;
    const wait = Math.min(Math.min(crashAt, autoAt) - Date.now(), 20000);
    if (wait > 0) await new Promise((res) => setTimeout(res, wait + 20));
  }
  return crashEnd(env, me, String(id || ''), false);
}

// ---------------------------------------------------------------- wheel
async function wheel(env, req, me) {
  const { bet, risk } = await readJson(req);
  const W = Object.hasOwn(WHEELS, risk) ? WHEELS[risk] : null;
  if (!W) return fail(400, 'risk', 'Unbekannte Risikostufe');
  if (!Number.isInteger(bet) || bet < MIN_BET) return fail(400, 'min', 'Mindesteinsatz: 0,10 $');
  if (bet > MAX_BET) return fail(400, 'max', 'Höchsteinsatz: 1.000.000 $');
  // admin boost (boosts table, game 'wheel'): max100 = spins left that never land on 0
  const wb = await env.DB.prepare("UPDATE boosts SET max100 = max100 - 1 WHERE user_id = ? AND game = 'wheel' AND max100 > 0 RETURNING max100").bind(me.id).first();
  if (wb && wb.max100 <= 0) await env.DB.prepare("DELETE FROM boosts WHERE user_id = ? AND game = 'wheel'").bind(me.id).run();
  const nonZero = W.m100.map((x, i) => (x > 0 ? i : -1)).filter((i) => i >= 0);
  const idx = wb ? nonZero[randomInt(nonZero.length)] : randomInt(WHEEL_N), m = W.m100[idx], pay = Math.floor((bet * m) / 100);
  const r = await mutate(env, me.id, (f) => {
    if (bet > f.balance) return { error: fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.') };
    f.balance = f.balance - bet + pay;
    const st = f.stats;
    st.rounds += 1; st.wagered += bet; st.paid += pay;
    if (pay > bet) st.wins += 1; else if (pay < bet) st.losses += 1;
    st.bestWin = Math.max(st.bestWin, pay - bet); st.bestMult = Math.max(st.bestMult, m);
    const t = Date.now();
    const round = { id: `w${t.toString(36)}${randomInt(1e9).toString(36)}`, t, g: 'wheel', risk, idx, bet, m, pay, bal: f.balance };
    f.history.unshift(round);
    if (f.history.length > HISTORY_CAP) f.history.length = HISTORY_CAP;
    return round;
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, round: r.out, user: publicUser(r.user) });
}

// ---------------------------------------------------------------- limbo
// Result drawn like a crash point: P(result ≥ x) = 99 % / x. Win at or above the target.
async function limbo(env, req, me) {
  const { bet, target } = await readJson(req);
  if (!(Number.isInteger(target) && target >= 101 && target <= CRASH_MAX)) return fail(400, 'target', 'Ziel: 1,01× bis 10.000×');
  if (!Number.isInteger(bet) || bet < MIN_BET) return fail(400, 'min', 'Mindesteinsatz: 0,10 $');
  if (bet > MAX_BET) return fail(400, 'max', 'Höchsteinsatz: 1.000.000 $');
  // a one-time range set by the admin (boosts table) is used once and deleted
  const boost = await env.DB.prepare("DELETE FROM boosts WHERE user_id = ? AND game = 'limbo' RETURNING min100, max100").bind(me.id).first();
  const result = boost ? boost.min100 + randomInt(boost.max100 - boost.min100 + 1) : crashPoint(crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296);
  const m = result >= target ? target : 0, pay = Math.floor((bet * m) / 100);
  const r = await mutate(env, me.id, (f) => {
    if (bet > f.balance) return { error: fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.') };
    f.balance = f.balance - bet + pay;
    const st = f.stats;
    st.rounds += 1; st.wagered += bet; st.paid += pay;
    if (pay > bet) st.wins += 1; else if (pay < bet) st.losses += 1;
    st.bestWin = Math.max(st.bestWin, pay - bet); st.bestMult = Math.max(st.bestMult, m);
    const t = Date.now();
    const round = { id: `l${t.toString(36)}${randomInt(1e9).toString(36)}`, t, g: 'limbo', result, target, bet, m, pay, bal: f.balance };
    f.history.unshift(round);
    if (f.history.length > HISTORY_CAP) f.history.length = HISTORY_CAP;
    return round;
  });
  if (r.error) {
    if (boost) await env.DB.prepare("INSERT OR IGNORE INTO boosts (user_id, game, min100, max100) VALUES (?, 'limbo', ?, ?)").bind(me.id, boost.min100, boost.max100).run();
    return r.error;
  }
  return json({ api: true, ok: true, round: r.out, user: publicUser(r.user) });
}

// ---------------------------------------------------------------- slots
// One spin: the server draws all 15 cells, evaluates the 10 lines and books it.
async function slots(env, req, me) {
  const { bet } = await readJson(req);
  if (!Number.isInteger(bet) || bet < MIN_BET) return fail(400, 'min', 'Mindesteinsatz: 0,10 $');
  if (bet > MAX_BET) return fail(400, 'max', 'Höchsteinsatz: 1.000.000 $');
  const grid = Array.from({ length: SLOT_REELS }, (_, r) => Array.from({ length: SLOT_ROWS }, () => pickSymbol(r, randomInt(reelTotal(r)))));
  const { wins, total } = slotEval(grid);
  const m = slotM100(total), pay = slotPay(bet, total);
  const r = await mutate(env, me.id, (f) => {
    if (bet > f.balance) return { error: fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.') };
    f.balance = f.balance - bet + pay;
    const st = f.stats;
    st.rounds += 1; st.wagered += bet; st.paid += pay;
    if (pay > bet) st.wins += 1; else if (pay < bet) st.losses += 1;
    st.bestWin = Math.max(st.bestWin, pay - bet); st.bestMult = Math.max(st.bestMult, m);
    const t = Date.now();
    const round = { id: `s${t.toString(36)}${randomInt(1e9).toString(36)}`, t, g: 'slots', lines: wins.length, bet, m, pay, bal: f.balance };
    f.history.unshift(round);
    if (f.history.length > HISTORY_CAP) f.history.length = HISTORY_CAP;
    return round;
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, round: r.out, grid, wins, user: publicUser(r.user) });
}

// ---------------------------------------------------------------- shared
// Books an instant round (bet and win at once) and adds it to the history.
function bookInstant(f, bet, pay, m, round) {
  if (bet > f.balance) return { error: fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.') };
  f.balance = f.balance - bet + pay;
  const st = f.stats;
  st.rounds += 1; st.wagered += bet; st.paid += pay;
  if (pay > bet) st.wins += 1; else if (pay < bet) st.losses += 1;
  st.bestWin = Math.max(st.bestWin, pay - bet); st.bestMult = Math.max(st.bestMult, m);
  const t = Date.now();
  const r = { id: `${round.g[0]}${t.toString(36)}${randomInt(1e9).toString(36)}`, t, ...round, bet, m, pay, bal: f.balance };
  f.history.unshift(r);
  if (f.history.length > HISTORY_CAP) f.history.length = HISTORY_CAP;
  return r;
}
const betProblem = (bet) => (!Number.isInteger(bet) || bet < MIN_BET ? fail(400, 'min', 'Mindesteinsatz: 0,10 $') : bet > MAX_BET ? fail(400, 'max', 'Höchsteinsatz: 1.000.000 $') : null);

// ---------------------------------------------------------------- party
// A host invites 1–4 players; an invitation runs out after 15 seconds.
const PARTY_MAX = 5, INVITE_MS = 15000;
const inviteStatus = (i, now) => (i.status === 'pending' && now > i.expires ? 'expired' : i.status);
async function partyOf(env, userId) {
  const m = await env.DB.prepare('SELECT party_id FROM party_members WHERE user_id = ?').bind(userId).first();
  return m ? env.DB.prepare('SELECT * FROM parties WHERE id = ?').bind(m.party_id).first() : null;
}
async function partyView(env, me) {
  const now = Date.now();
  const p = await partyOf(env, me.id);
  if (!p) return null;
  const [mem, inv] = await env.DB.batch([
    env.DB.prepare('SELECT user_id, name, joined FROM party_members WHERE party_id = ? ORDER BY joined').bind(p.id),
    env.DB.prepare('SELECT id, to_name, created, expires, status FROM party_invites WHERE party_id = ? AND created > ? ORDER BY id DESC LIMIT 12').bind(p.id, now - 60000),
  ]);
  return {
    id: p.id, game: p.game, host: me.id === p.host_id, max: PARTY_MAX,
    members: mem.results.map((m) => ({ name: m.name, host: m.user_id === p.host_id, me: m.user_id === me.id })),
    invites: inv.results.map((i) => ({ id: i.id, to: i.to_name, expires: i.expires, status: inviteStatus(i, now) })),
  };
}
async function partyGet(env, me) {
  return json({ api: true, ok: true, now: Date.now(), party: await partyView(env, me) });
}
async function disband(env, partyId) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM party_members WHERE party_id = ?').bind(partyId),
    env.DB.prepare("UPDATE party_invites SET status = 'cancelled' WHERE party_id = ? AND status = 'pending'").bind(partyId),
    env.DB.prepare('DELETE FROM parties WHERE id = ?').bind(partyId),
  ]);
}
async function partyInvite(env, req, me) {
  const { names } = await readJson(req);
  if (!Array.isArray(names) || !names.length || names.length > PARTY_MAX - 1) return fail(400, 'names', 'Lade 1 bis 4 Spieler ein.');
  const now = Date.now();
  let p = await partyOf(env, me.id);
  if (p && p.host_id !== me.id) return fail(403, 'nohost', 'Nur der Gastgeber kann einladen.');
  if (!p) {
    p = await env.DB.prepare('INSERT INTO parties (host_id, created) VALUES (?, ?) RETURNING *').bind(me.id, now).first();
    await env.DB.prepare('INSERT INTO party_members (user_id, party_id, name, joined) VALUES (?, ?, ?, ?)').bind(me.id, p.id, me.name, now).run();
  }
  const [mem, pend] = await env.DB.batch([
    env.DB.prepare('SELECT user_id FROM party_members WHERE party_id = ?').bind(p.id),
    env.DB.prepare("SELECT to_id FROM party_invites WHERE party_id = ? AND status = 'pending' AND expires > ?").bind(p.id, now),
  ]);
  const inParty = new Set(mem.results.map((m) => m.user_id)), pending = new Set(pend.results.map((i) => i.to_id));
  let room = PARTY_MAX - inParty.size - pending.size;
  const sent = [], skipped = [];
  for (const raw of [...new Set(names.map((n) => String(n).trim().toLowerCase()))]) {
    const u = await env.DB.prepare('SELECT id, name FROM users WHERE name_key = ?').bind(raw).first();
    if (!u) { skipped.push(`${raw} (gibt es nicht)`); continue; }
    if (u.id === me.id || inParty.has(u.id)) { skipped.push(`${u.name} (schon in der Party)`); continue; }
    if (pending.has(u.id)) { skipped.push(`${u.name} (schon eingeladen)`); continue; }
    if (room <= 0) { skipped.push(`${u.name} (Party ist voll)`); continue; }
    await env.DB.prepare('INSERT INTO party_invites (party_id, from_id, from_name, to_id, to_name, created, expires) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(p.id, me.id, me.name, u.id, u.name, now, now + INVITE_MS).run();
    sent.push(u.name); room--;
  }
  return json({ api: true, ok: true, now, sent, skipped, party: await partyView(env, me) });
}
async function partyRespond(env, req, me) {
  const { id, accept } = await readJson(req);
  const now = Date.now();
  const inv = await env.DB.prepare('SELECT * FROM party_invites WHERE id = ? AND to_id = ?').bind(id, me.id).first();
  if (!inv) return fail(404, 'noinvite', 'Diese Einladung gibt es nicht.');
  if (inviteStatus(inv, now) !== 'pending') return fail(409, 'expired', inviteStatus(inv, now) === 'expired' ? 'Die Einladung ist abgelaufen.' : 'Diese Einladung gilt nicht mehr.');
  if (!accept) {
    await env.DB.prepare("UPDATE party_invites SET status = 'declined' WHERE id = ?").bind(id).run();
    return json({ api: true, ok: true, party: await partyView(env, me) });
  }
  const p = await env.DB.prepare('SELECT * FROM parties WHERE id = ?').bind(inv.party_id).first();
  if (!p) return fail(409, 'gone', 'Diese Party gibt es nicht mehr.');
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM party_members WHERE party_id = ?').bind(p.id).first();
  if (n.n >= PARTY_MAX) return fail(409, 'full', 'Die Party ist schon voll.');
  // leave an old party first (a host's old party is closed)
  const old = await partyOf(env, me.id);
  if (old && old.id !== p.id) { if (old.host_id === me.id) await disband(env, old.id); else await env.DB.prepare('DELETE FROM party_members WHERE user_id = ?').bind(me.id).run(); }
  await env.DB.batch([
    env.DB.prepare('INSERT OR REPLACE INTO party_members (user_id, party_id, name, joined) VALUES (?, ?, ?, ?)').bind(me.id, p.id, me.name, now),
    env.DB.prepare("UPDATE party_invites SET status = 'accepted' WHERE id = ?").bind(id),
  ]);
  return json({ api: true, ok: true, party: await partyView(env, me) });
}
async function partyLeave(env, me) {
  const p = await partyOf(env, me.id);
  if (p) { if (p.host_id === me.id) await disband(env, p.id); else await env.DB.prepare('DELETE FROM party_members WHERE user_id = ?').bind(me.id).run(); }
  return json({ api: true, ok: true, party: null });
}
// ---- party live crash: same stake for everyone, highest cash-out before the
// crash takes the whole pot; if nobody gets out in time, everyone gets the stake back.
const PG_JOIN_MS = 15000, PG_COUNTDOWN_MS = 3000;
const PG_STAKES = [100, 500, 1000, 5000, 10000, 50000, 100000];
async function pgCurrent(env, partyId) {
  return env.DB.prepare('SELECT * FROM party_games WHERE party_id = ? ORDER BY id DESC LIMIT 1').bind(partyId).first();
}
// moves a game along: join → run (or cancelled), run → done (settled)
async function pgAdvance(env, g, now = Date.now()) {
  if (!g) return g;
  if (g.status === 'join' && now >= g.join_until) {
    const n = (await env.DB.prepare('SELECT COUNT(*) AS n FROM party_game_players WHERE game_id = ?').bind(g.id).first()).n;
    if (n < 2) {
      const r = await env.DB.prepare("UPDATE party_games SET status = 'cancelled', result = ? WHERE id = ? AND status = 'join'").bind(JSON.stringify({ reason: 'Zu wenige Mitspieler' }), g.id).run();
      if (r.meta.changes) {
        const ps = await env.DB.prepare('SELECT user_id FROM party_game_players WHERE game_id = ?').bind(g.id).all();
        for (const pl of ps.results) await env.DB.prepare('UPDATE users SET balance = balance + ?, ver = ver + 1 WHERE id = ?').bind(g.stake, pl.user_id).run();
      }
    } else {
      const c100 = crashPoint(crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296);
      await env.DB.prepare("UPDATE party_games SET status = 'run', t0 = ?, c100 = ? WHERE id = ? AND status = 'join'").bind(g.join_until + PG_COUNTDOWN_MS, c100, g.id).run();
    }
    g = await env.DB.prepare('SELECT * FROM party_games WHERE id = ?').bind(g.id).first();
  }
  if (g.status === 'run' && now >= g.t0 + timeFor(g.c100)) {
    const ps = (await env.DB.prepare('SELECT user_id, name, cash100 FROM party_game_players WHERE game_id = ?').bind(g.id).all()).results;
    const pot = g.stake * ps.length;
    const out = ps.filter((x) => x.cash100);
    const best = out.length ? Math.max(...out.map((x) => x.cash100)) : 0;
    const winners = best ? out.filter((x) => x.cash100 === best) : [];
    const result = { pot, crash: g.c100, best, winners: winners.map((w) => w.name), refund: !winners.length };
    const r = await env.DB.prepare("UPDATE party_games SET status = 'done', result = ? WHERE id = ? AND status = 'run'").bind(JSON.stringify(result), g.id).run();
    if (r.meta.changes) {
      const share = winners.length ? Math.floor(pot / winners.length) : 0;
      for (const pl of ps) {
        const win = winners.some((w) => w.user_id === pl.user_id);
        const pay = winners.length ? (win ? share : 0) : g.stake;
        await mutate(env, pl.user_id, (f) => {
          f.balance += pay;
          const st = f.stats;
          st.rounds += 1; st.wagered += g.stake; st.paid += pay;
          if (pay > g.stake) st.wins += 1; else if (pay < g.stake) st.losses += 1;
          st.bestWin = Math.max(st.bestWin, pay - g.stake);
          const t = Date.now();
          const round = { id: `pc${g.id}u${pl.user_id}`, t, g: 'pcrash', bet: g.stake, pay, m: Math.floor((pay * 100) / g.stake), crash: g.c100, cash: pl.cash100 || 0, players: ps.length, bal: f.balance };
          f.history.unshift(round);
          if (f.history.length > HISTORY_CAP) f.history.length = HISTORY_CAP;
          return true;
        });
      }
    }
    g = await env.DB.prepare('SELECT * FROM party_games WHERE id = ?').bind(g.id).first();
  }
  return g;
}
async function pgView(env, g, me) {
  if (!g) return null;
  const ps = (await env.DB.prepare('SELECT user_id, name, cash100 FROM party_game_players WHERE game_id = ? ORDER BY rowid').bind(g.id).all()).results;
  const done = g.status === 'done' || g.status === 'cancelled';
  return {
    id: g.id, game: g.game, stake: g.stake, status: g.status, joinUntil: g.join_until, t0: g.t0,
    crash: done ? g.c100 : null, result: g.result ? JSON.parse(g.result) : null,
    players: ps.map((x) => ({ name: x.name, me: x.user_id === me.id, cash: x.cash100 })),
    joined: ps.some((x) => x.user_id === me.id),
  };
}
async function pgGet(env, me) {
  const now = Date.now();
  const p = await partyOf(env, me.id);
  if (!p) return json({ api: true, ok: true, now, game: null });
  let g = await pgAdvance(env, await pgCurrent(env, p.id), now);
  // finished games stay visible for a minute
  if (g && (g.status === 'done' || g.status === 'cancelled') && now - (g.t0 || g.join_until) > 90000) g = null;
  return json({ api: true, ok: true, now, game: await pgView(env, g, me) });
}
async function pgStart(env, req, me) {
  const { game, stake } = await readJson(req);
  if (game !== 'crash') return fail(400, 'game', 'Dieses Spiel gibt es noch nicht.');
  if (!PG_STAKES.includes(stake)) return fail(400, 'stake', 'Ungültiger Einsatz');
  const now = Date.now();
  const p = await partyOf(env, me.id);
  if (!p || p.host_id !== me.id) return fail(403, 'nohost', 'Nur der Gastgeber kann ein Spiel starten.');
  const n = (await env.DB.prepare('SELECT COUNT(*) AS n FROM party_members WHERE party_id = ?').bind(p.id).first()).n;
  if (n < 2) return fail(400, 'alone', 'Lade zuerst mindestens einen Freund in die Party ein.');
  const cur = await pgAdvance(env, await pgCurrent(env, p.id), now);
  if (cur && (cur.status === 'join' || cur.status === 'run')) return fail(409, 'running', 'Es läuft schon ein Spiel.');
  const paid = await env.DB.prepare('UPDATE users SET balance = balance - ?, ver = ver + 1 WHERE id = ? AND balance >= ?').bind(stake, me.id, stake).run();
  if (!paid.meta.changes) return fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.');
  const g = await env.DB.prepare("INSERT INTO party_games (party_id, game, stake, status, created, join_until) VALUES (?, 'crash', ?, 'join', ?, ?) RETURNING *").bind(p.id, stake, now, now + PG_JOIN_MS).first();
  await env.DB.prepare('INSERT INTO party_game_players (game_id, user_id, name) VALUES (?, ?, ?)').bind(g.id, me.id, me.name).run();
  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(me.id).first();
  return json({ api: true, ok: true, now, game: await pgView(env, g, me), user: publicUser(u) });
}
async function pgJoin(env, req, me) {
  const { id } = await readJson(req);
  const now = Date.now();
  const p = await partyOf(env, me.id);
  const g = p && await env.DB.prepare('SELECT * FROM party_games WHERE id = ? AND party_id = ?').bind(id, p.id).first();
  if (!g) return fail(404, 'nogame', 'Dieses Spiel gibt es nicht.');
  if (g.status !== 'join' || now >= g.join_until) return fail(409, 'late', 'Zu spät, die Runde hat schon begonnen.');
  if (await env.DB.prepare('SELECT 1 AS x FROM party_game_players WHERE game_id = ? AND user_id = ?').bind(g.id, me.id).first()) return fail(409, 'joined', 'Du bist schon dabei.');
  const paid = await env.DB.prepare('UPDATE users SET balance = balance - ?, ver = ver + 1 WHERE id = ? AND balance >= ?').bind(g.stake, me.id, g.stake).run();
  if (!paid.meta.changes) return fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.');
  await env.DB.prepare('INSERT INTO party_game_players (game_id, user_id, name) VALUES (?, ?, ?)').bind(g.id, me.id, me.name).run();
  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(me.id).first();
  return json({ api: true, ok: true, now, game: await pgView(env, g, me), user: publicUser(u) });
}
async function pgCashout(env, req, me) {
  const { id } = await readJson(req);
  const now = Date.now();
  const g = await env.DB.prepare('SELECT * FROM party_games WHERE id = ?').bind(id).first();
  if (!g || g.status !== 'run' || now < g.t0) return fail(409, 'norun', 'Die Runde läuft gerade nicht.');
  if (now >= g.t0 + timeFor(g.c100)) return fail(409, 'crashed', 'Zu spät, es ist schon gecrasht!');
  const m = multAt(now - g.t0);
  const r = await env.DB.prepare('UPDATE party_game_players SET cash100 = ? WHERE game_id = ? AND user_id = ? AND cash100 IS NULL').bind(m, g.id, me.id).run();
  if (!r.meta.changes) return fail(409, 'out', 'Du bist schon ausgestiegen.');
  return json({ api: true, ok: true, now, cash: m, game: await pgView(env, g, me) });
}

// Long poll: answers as soon as there is a new invitation (or money from a
// player) and otherwise after about 20 seconds. Replaces the page's old
// 20-second refresh, so it costs no extra requests.
async function partyWait(env, url, me) {
  const since = +url.searchParams.get('since') || 0, sinceGame = +url.searchParams.get('sinceGame') || 0;
  const end = Date.now() + 20000;
  for (;;) {
    const now = Date.now();
    const [inv, gifts, games] = await env.DB.batch([
      env.DB.prepare("SELECT id, from_name, expires FROM party_invites WHERE to_id = ? AND status = 'pending' AND expires > ? AND id > ? ORDER BY id").bind(me.id, now, since),
      env.DB.prepare('SELECT COUNT(*) AS n FROM transfers WHERE to_id = ? AND seen = 0').bind(me.id),
      // a party game I can still join
      env.DB.prepare("SELECT g.id, g.game, g.stake, g.join_until, (SELECT name FROM party_members WHERE user_id = pa.host_id) AS host FROM party_members m JOIN party_games g ON g.party_id = m.party_id JOIN parties pa ON pa.id = g.party_id WHERE m.user_id = ? AND g.status = 'join' AND g.join_until > ? AND g.id > ? AND NOT EXISTS (SELECT 1 FROM party_game_players x WHERE x.game_id = g.id AND x.user_id = ?)").bind(me.id, now, sinceGame, me.id),
    ]);
    if (inv.results.length || gifts.results[0].n || games.results.length || now > end) {
      return json({ api: true, ok: true, now, invites: inv.results.map((i) => ({ id: i.id, from: i.from_name, expires: i.expires })), gifts: gifts.results[0].n,
        games: games.results.map((x) => ({ id: x.id, game: x.game, stake: x.stake, until: x.join_until, host: x.host })) });
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
}

// ---------------------------------------------------------------- Lostopf
// The day's row is created on first use with a random base prize.
async function lotDay(env, day) {
  const base = LOT_BASE_MIN + randomInt((LOT_BASE_MAX - LOT_BASE_MIN) / 100 + 1) * 100;
  await env.DB.prepare('INSERT INTO lottery_days (day, base) VALUES (?, ?) ON CONFLICT(day) DO NOTHING').bind(day, base).run();
  return env.DB.prepare('SELECT * FROM lottery_days WHERE day = ?').bind(day).first();
}
// Draws every day whose 16:00 has passed and that is not drawn yet.
let lotCheckedDay = null; // per isolate: today's draw already done
async function lotDrawPending(env, now = Date.now()) {
  const today = dayKey(now);
  if (lotCheckedDay === today) return;
  const due = await env.DB.prepare('SELECT * FROM lottery_days WHERE drawn_at IS NULL AND day <= ? ORDER BY day').bind(today).all();
  let allDone = true;
  for (const d of due.results) {
    if (now < berlinMs(d.day, LOT_DRAW_H)) { allDone = false; continue; }
    const tickets = await env.DB.prepare('SELECT id, user_id, name FROM lottery_tickets WHERE day = ? ORDER BY id').bind(d.day).all();
    const list = tickets.results;
    if (!list.length) {
      await env.DB.prepare('UPDATE lottery_days SET drawn_at = ?, prize = 0 WHERE day = ? AND drawn_at IS NULL').bind(now, d.day).run();
      continue;
    }
    const k = randomInt(list.length), w = list[k];
    const prize = d.base + list.length * LOT_PRICE;
    // one transaction: mark the draw, pay the winner, leave a message for them
    await env.DB.batch([
      env.DB.prepare('UPDATE lottery_days SET drawn_at = ?, winner_id = ?, winner_name = ?, ticket_no = ?, prize = ? WHERE day = ? AND drawn_at IS NULL').bind(now, w.user_id, w.name, k + 1, prize, d.day),
      env.DB.prepare('UPDATE users SET balance = balance + ?, ver = ver + 1 WHERE id = ? AND changes() = 1').bind(prize, w.user_id),
      env.DB.prepare("INSERT INTO transfers (from_id, to_id, from_name, to_name, amount, t) SELECT 0, ?, 'Lostopf', ?, ?, ? WHERE changes() = 1").bind(w.user_id, w.name, prize, now),
    ]);
  }
  if (allDone && now >= berlinMs(today, LOT_DRAW_H)) lotCheckedDay = today;
}
async function lottery(env, me) {
  const now = Date.now();
  await lotDrawPending(env, now);
  // after the draw the page shows tomorrow's pot (sales start at 08:00)
  let day = dayKey(now);
  if (now >= berlinMs(day, LOT_DRAW_H)) day = nextDay(day);
  if (day < LOT_FIRST_DAY) day = LOT_FIRST_DAY;
  const d = await lotDay(env, day);
  const tickets = await env.DB.prepare('SELECT user_id, name FROM lottery_tickets WHERE day = ? ORDER BY id').bind(day).all();
  const last = await env.DB.prepare('SELECT day, winner_name, ticket_no, prize, sold, base FROM lottery_days WHERE drawn_at IS NOT NULL ORDER BY day DESC LIMIT 1').first();
  return json({
    api: true, ok: true, now,
    lottery: {
      day, phase: lotPhase(day, now), opensAt: berlinMs(day, LOT_OPEN_H), drawAt: berlinMs(day, LOT_DRAW_H),
      price: LOT_PRICE, max: LOT_MAX, perUser: LOT_PER_USER, base: d.base, sold: d.sold, pot: d.base + d.sold * LOT_PRICE,
      mine: tickets.results.filter((t) => t.user_id === me.id).length,
      tickets: tickets.results.map((t, i) => ({ no: i + 1, name: t.name, mine: t.user_id === me.id })),
      last: last ? { day: last.day, winner: last.winner_name, no: last.ticket_no, prize: last.prize, sold: last.sold } : null,
    },
  });
}
async function lotteryBuy(env, req, me) {
  const { count } = await readJson(req);
  if (!Number.isInteger(count) || count < 1 || count > LOT_PER_USER) return fail(400, 'count', `1 bis ${LOT_PER_USER} Lose`);
  const now = Date.now(), day = dayKey(now);
  const phase = lotPhase(day, now);
  if (phase !== 'open') return fail(409, 'closed', phase === 'before' ? 'Lose gibt es ab 8:00 Uhr.' : 'Der Verkauf ist für heute vorbei, die Ziehung war um 16:00 Uhr.');
  await lotDay(env, day);
  // each ticket: count it (if any are left, the player has fewer than 5 and
  // enough money), then add the ticket and take the money, all in one transaction
  const stmts = [];
  for (let i = 0; i < count; i++) {
    stmts.push(
      env.DB.prepare('UPDATE lottery_days SET sold = sold + 1 WHERE day = ? AND drawn_at IS NULL AND sold < ? AND (SELECT COUNT(*) FROM lottery_tickets WHERE day = ? AND user_id = ?) < ? AND (SELECT balance FROM users WHERE id = ?) >= ?')
        .bind(day, LOT_MAX, day, me.id, LOT_PER_USER, me.id, LOT_PRICE),
      env.DB.prepare('INSERT INTO lottery_tickets (day, user_id, name, t) SELECT ?, ?, ?, ? WHERE changes() = 1').bind(day, me.id, me.name, now),
      env.DB.prepare('UPDATE users SET balance = balance - ?, ver = ver + 1 WHERE id = ? AND changes() = 1').bind(LOT_PRICE, me.id),
    );
  }
  const res = await env.DB.batch(stmts);
  let bought = 0;
  for (let i = 2; i < res.length; i += 3) bought += res[i].meta.changes;
  if (!bought) {
    const d = await env.DB.prepare('SELECT sold FROM lottery_days WHERE day = ?').bind(day).first();
    const mine = await env.DB.prepare('SELECT COUNT(*) AS n FROM lottery_tickets WHERE day = ? AND user_id = ?').bind(day, me.id).first();
    if (d.sold >= LOT_MAX) return fail(409, 'soldout', 'Alle Lose für heute sind verkauft.');
    if (mine.n >= LOT_PER_USER) return fail(409, 'limit', `Du hast schon ${LOT_PER_USER} Lose, mehr gibt es pro Tag nicht.`);
    return fail(400, 'funds', 'Nicht genug Guthaben für ein Los.');
  }
  const u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(me.id).first();
  return json({ api: true, ok: true, bought, user: publicUser(u) });
}

// ---------------------------------------------------------------- daily missions
async function missionClaim(env, req, me) {
  const { i } = await readJson(req);
  if (![0, 1, 2, 3].includes(i)) return fail(400, 'mission', 'Unbekannte Aufgabe');
  const r = await mutate(env, me.id, (f) => {
    const st = dailyState(f.stats, dayKey(Date.now()));
    const view = missionList(st);
    if (st.c[i]) return { error: fail(409, 'claimed', 'Schon abgeholt.') };
    if (i < 3 && !view.list[i].done) return { error: fail(400, 'open', 'Diese Aufgabe ist noch nicht geschafft.') };
    if (i === 3 && !view.bonus.ready) return { error: fail(400, 'open', 'Hol zuerst alle drei Aufgaben ab.') };
    st.c[i] = true;
    f.stats.daily = st;
    f.balance += MISSION_REWARDS[i];
    return { amount: MISSION_REWARDS[i] };
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, amount: r.out.amount, user: publicUser(r.user) });
}

// ---------------------------------------------------------------- chicken
// The car lane is drawn at the start and kept secret; the page only learns it
// when the chicken gets there (or when the round ends).
const urand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
function publicChicken(g) {
  if (!g) return null;
  return { id: g.id, t: g.t, bet: g.bet, diff: g.diff, lane: g.lane, m: chickenM100(g.diff, g.lane) };
}
function chickenRound(f, g, lanes, lost) {
  const m = lost ? 0 : chickenM100(g.diff, lanes);
  const pay = lost ? 0 : payoutFor(g.bet, m);
  f.balance += pay;
  const st = f.stats;
  st.rounds += 1; st.paid += pay;
  if (pay > g.bet) st.wins += 1; else if (pay < g.bet) st.losses += 1;
  st.bestWin = Math.max(st.bestWin, pay - g.bet);
  st.bestMult = Math.max(st.bestMult, m);
  const round = { id: g.id, t: Date.now(), g: 'chicken', diff: g.diff, lanes, bet: g.bet, m, pay, bal: f.balance };
  f.history.unshift(round);
  if (f.history.length > HISTORY_CAP) f.history.length = HISTORY_CAP;
  return { round, lost, car: g.car };
}
async function chickenStart(env, req, me) {
  const { bet, diff } = await readJson(req);
  if (!validChickenDiff(diff)) return fail(400, 'diff', 'Unbekannte Schwierigkeit');
  const bad = betProblem(bet); if (bad) return bad;
  const car = carLane(diff, urand);
  const r = await mutate(env, me.id, (f) => {
    if (f.chicken) return { error: fail(409, 'active', 'Es läuft bereits eine Runde.') };
    if (bet > f.balance) return { error: fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.') };
    f.balance -= bet;
    f.stats.wagered += bet;
    const t = Date.now();
    f.chicken = { id: `c${t.toString(36)}${randomInt(1e9).toString(36)}`, t, bet, diff, car, lane: 0 };
    return true;
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, user: publicUser(r.user) });
}
async function chickenStep(env, req, me) {
  const { id } = await readJson(req);
  const r = await mutate(env, me.id, (f) => {
    const g = f.chicken;
    if (!g || (id && id !== g.id)) return { error: fail(409, 'nogame', 'Keine laufende Runde.') };
    const next = g.lane + 1;
    if (next === g.car) { f.chicken = null; return chickenRound(f, g, next, true); }
    g.lane = next;
    // all lanes crossed: paid out at once
    if (next >= CHICKEN_DIFFS[g.diff].lanes) { f.chicken = null; return chickenRound(f, g, next, false); }
    return { safe: true };
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, result: r.out.round ? r.out : null, user: publicUser(r.user) });
}
async function chickenCashout(env, req, me) {
  const { id } = await readJson(req);
  const r = await mutate(env, me.id, (f) => {
    const g = f.chicken;
    if (!g || (id && id !== g.id)) return { error: fail(409, 'nogame', 'Keine laufende Runde.') };
    if (!g.lane) return { error: fail(400, 'nostep', 'Lauf zuerst mindestens eine Spur.') };
    f.chicken = null;
    return chickenRound(f, g, g.lane, false);
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, result: r.out, user: publicUser(r.user) });
}
// Auto mode: one whole round in one request, cashing out after `steps` lanes.
async function chickenAuto(env, req, me) {
  const { bet, diff, steps } = await readJson(req);
  if (!validChickenDiff(diff)) return fail(400, 'diff', 'Unbekannte Schwierigkeit');
  if (!Number.isInteger(steps) || steps < 1 || steps > CHICKEN_DIFFS[diff].lanes) return fail(400, 'steps', `Schritte: 1 bis ${CHICKEN_DIFFS[diff].lanes}`);
  const bad = betProblem(bet); if (bad) return bad;
  const car = carLane(diff, urand);
  const r = await mutate(env, me.id, (f) => {
    if (f.chicken) return { error: fail(409, 'active', 'Beende zuerst die laufende Runde.') };
    if (bet > f.balance) return { error: fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.') };
    f.balance -= bet;
    f.stats.wagered += bet;
    const t = Date.now();
    const g = { id: `c${t.toString(36)}${randomInt(1e9).toString(36)}`, t, bet, diff, car };
    return car <= steps ? chickenRound(f, g, car, true) : chickenRound(f, g, steps, false);
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, result: r.out, user: publicUser(r.user) });
}

// ---------------------------------------------------------------- keno
async function keno(env, req, me) {
  const { bet, picks } = await readJson(req);
  if (!validPicks(picks)) return fail(400, 'picks', 'Wähle 1 bis 10 Zahlen von 1 bis 40.');
  const bad = betProblem(bet); if (bad) return bad;
  const pool = Array.from({ length: KENO_N }, (_, i) => i + 1);
  for (let i = pool.length - 1; i > 0; i--) { const j = randomInt(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const drawn = pool.slice(0, KENO_DRAW);
  const hits = kenoHits(picks, drawn), m = KENO_PAY[picks.length][hits], pay = Math.floor((bet * m) / 100);
  const r = await mutate(env, me.id, (f) => bookInstant(f, bet, pay, m, { g: 'keno', picks: picks.length, hits }));
  if (r.error) return r.error;
  return json({ api: true, ok: true, round: r.out, drawn, user: publicUser(r.user) });
}

// ---------------------------------------------------------------- scratch card
async function scratch(env, req, me) {
  const { bet } = await readJson(req);
  const bad = betProblem(bet); if (bad) return bad;
  const prize = scratchPrize(randomInt(SCRATCH_WEIGHT_TOTAL));
  const cells = scratchCard(prize, randomInt);
  const m = prize >= 0 ? SCRATCH_PRIZES[prize].m : 0, pay = Math.floor((bet * m) / 100);
  const r = await mutate(env, me.id, (f) => bookInstant(f, bet, pay, m, { g: 'scratch', sym: prize >= 0 ? SCRATCH_PRIZES[prize].sym : null }));
  if (r.error) return r.error;
  return json({ api: true, ok: true, round: r.out, cells, user: publicUser(r.user) });
}

// ---------------------------------------------------------------- dice
async function dice(env, req, me) {
  const { bet, target, over } = await readJson(req);
  if (typeof over !== 'boolean' || !diceValid(target, over)) return fail(400, 'target', 'Gewinnchance zwischen 0,5 % und 98 % wählen.');
  if (!Number.isInteger(bet) || bet < MIN_BET) return fail(400, 'min', 'Mindesteinsatz: 0,10 $');
  if (bet > MAX_BET) return fail(400, 'max', 'Höchsteinsatz: 1.000.000 $');
  const roll = randomInt(DICE_N), win = diceWins(roll, target, over);
  const m = win ? diceM100(target, over) : 0, pay = Math.floor((bet * m) / 100);
  const r = await mutate(env, me.id, (f) => {
    if (bet > f.balance) return { error: fail(400, 'funds', 'Nicht genug Guthaben für diesen Einsatz.') };
    f.balance = f.balance - bet + pay;
    const st = f.stats;
    st.rounds += 1; st.wagered += bet; st.paid += pay;
    if (pay > bet) st.wins += 1; else if (pay < bet) st.losses += 1;
    st.bestWin = Math.max(st.bestWin, pay - bet); st.bestMult = Math.max(st.bestMult, m);
    const t = Date.now();
    const round = { id: `d${t.toString(36)}${randomInt(1e9).toString(36)}`, t, g: 'dice', roll, target, over, bet, m, pay, bal: f.balance };
    f.history.unshift(round);
    if (f.history.length > HISTORY_CAP) f.history.length = HISTORY_CAP;
    return round;
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, round: r.out, user: publicUser(r.user) });
}

// ---------------------------------------------------------------- roulette
async function roulette(env, req, me) {
  const { bets } = await readJson(req);
  if (!Array.isArray(bets) || !bets.length || bets.length > R_MAX_BETS) return fail(400, 'bets', 'Bitte zuerst Chips setzen.');
  const clean = [];
  const seen = new Set();
  for (const b0 of bets) {
    const b = { type: b0 && b0.type, value: b0 && b0.value, amount: b0 && b0.amount };
    if (!rValid(b) || b.amount < MIN_BET || seen.has(rKey(b))) return fail(400, 'bets', 'Ungültiger Einsatz.');
    seen.add(rKey(b)); clean.push(b);
  }
  const total = clean.reduce((a, b) => a + b.amount, 0);
  if (total > MAX_BET) return fail(400, 'max', 'Höchsteinsatz: 1.000.000 $ pro Dreh');
  const n = randomInt(37);
  const pay = clean.reduce((a, b) => a + rPay(b, n), 0);
  const m = Math.floor((pay * 100) / total);
  const r = await mutate(env, me.id, (f) => {
    if (total > f.balance) return { error: fail(400, 'funds', 'Nicht genug Guthaben für diese Einsätze.') };
    f.balance = f.balance - total + pay;
    const st = f.stats;
    st.rounds += 1; st.wagered += total; st.paid += pay;
    if (pay > total) st.wins += 1; else if (pay < total) st.losses += 1;
    st.bestWin = Math.max(st.bestWin, pay - total); st.bestMult = Math.max(st.bestMult, m);
    const t = Date.now();
    const round = { id: `r${t.toString(36)}${randomInt(1e9).toString(36)}`, t, g: 'roulette', n, color: rColor(n), bet: total, pay, m, bets: clean.length, bal: f.balance };
    f.history.unshift(round);
    if (f.history.length > HISTORY_CAP) f.history.length = HISTORY_CAP;
    return round;
  });
  if (r.error) return r.error;
  return json({ api: true, ok: true, round: r.out, user: publicUser(r.user) });
}

// ---------------------------------------------------------------- players & transfers
// Public profile of a player (stats and the last rounds), opened from the ranking.
async function player(env, url, me) {
  const key = String(url.searchParams.get('name') || '').trim().toLowerCase();
  const u = key && await env.DB.prepare('SELECT * FROM users WHERE name_key = ?').bind(key).first();
  if (!u) return fail(404, 'noplayer', 'Diesen Spieler gibt es nicht.');
  const [aheadR, sentR, gotR] = await env.DB.batch([
    env.DB.prepare('SELECT COUNT(*) AS n FROM users WHERE balance > ?').bind(u.balance),
    // money sent to / received from other players (totals only; the Lostopf is not a player)
    env.DB.prepare('SELECT COALESCE(SUM(amount), 0) AS s, COUNT(*) AS n FROM transfers WHERE from_id = ?').bind(u.id),
    env.DB.prepare('SELECT COALESCE(SUM(amount), 0) AS s, COUNT(*) AS n FROM transfers WHERE to_id = ? AND from_id != 0').bind(u.id),
  ]);
  const ahead = aheadR.results[0];
  const history = JSON.parse(u.history);
  const games = {};
  for (const r of history) games[r.g || 'plinko'] = (games[r.g || 'plinko'] || 0) + 1;
  // the last rounds, without ids and seeds
  const recent = history.slice(0, 12).map(({ id, seed, ...r }) => r);
  return json({
    api: true, ok: true,
    player: { name: u.name, created: u.created, balance: u.balance, rank: ahead.n + 1, stats: JSON.parse(u.stats), games, recent, me: u.id === me.id,
      sent: { sum: sentR.results[0].s, n: sentR.results[0].n }, got: { sum: gotR.results[0].s, n: gotR.results[0].n } },
  });
}

const SEND_MIN = 10; // 0,10 $
// Sends money to another player. One SQL statement moves the money (atomic:
// either both balances change or neither), the log entry is written in the
// same batch only if the money moved.
async function send(env, req, me) {
  const { to = '', amount } = await readJson(req);
  if (!Number.isInteger(amount) || amount < SEND_MIN) return fail(400, 'amount', 'Mindestens 0,10 $ schicken.');
  if (amount > 1e12) return fail(400, 'amount', 'Betrag zu groß.');
  const other = await env.DB.prepare('SELECT id, name FROM users WHERE name_key = ?').bind(String(to).trim().toLowerCase()).first();
  if (!other) return fail(404, 'noplayer', 'Diesen Spieler gibt es nicht.');
  if (other.id === me.id) return fail(400, 'self', 'Du kannst dir nicht selbst Geld schicken.');
  const now = Date.now();
  const [moved] = await env.DB.batch([
    env.DB.prepare(
      `UPDATE users SET balance = balance + CASE WHEN id = ?1 THEN -?3 ELSE ?3 END, ver = ver + 1
       WHERE id IN (?1, ?2) AND (SELECT balance FROM users WHERE id = ?1) >= ?3
         AND (SELECT COUNT(*) FROM users WHERE id IN (?1, ?2)) = 2`,
    ).bind(me.id, other.id, amount),
    env.DB.prepare(
      'INSERT INTO transfers (from_id, to_id, from_name, to_name, amount, t) SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE changes() = 2',
    ).bind(me.id, other.id, me.name, other.name, amount, now),
  ]);
  if (moved.meta.changes !== 2) return fail(400, 'funds', 'Nicht genug Guthaben.');
  const fresh = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(me.id).first();
  return json({ api: true, ok: true, sent: { to: other.name, amount, t: now }, user: publicUser(fresh) });
}

// Your own transfers (sent and received), newest first.
async function transfers(env, me) {
  const { results } = await env.DB.prepare(
    'SELECT from_id, from_name, to_name, amount, t FROM transfers WHERE from_id = ?1 OR to_id = ?1 ORDER BY t DESC LIMIT 30',
  ).bind(me.id).all();
  return json({ api: true, ok: true, list: results.map((r) => ({ out: r.from_id === me.id, name: r.from_id === me.id ? r.to_name : r.from_name, amount: r.amount, t: r.t })) });
}

// Money received since the last look: shown once as a message, then marked seen.
async function inbox(env, me) {
  const { results } = await env.DB.prepare('SELECT id, from_name, amount, t FROM transfers WHERE to_id = ? AND seen = 0 ORDER BY t').bind(me.id).all();
  if (results.length) await env.DB.prepare(`UPDATE transfers SET seen = 1 WHERE id IN (${results.map(() => '?').join(',')})`).bind(...results.map((r) => r.id)).run();
  return results.map((r) => ({ from: r.from_name, amount: r.amount, t: r.t }));
}

// ---------------------------------------------------------------- static files
const SECURITY = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-frame-options': 'DENY' };
function serveStatic(req, url) {
  const f = STATIC[url.pathname === '/' ? '/index.html' : url.pathname];
  if (!f || (req.method !== 'GET' && req.method !== 'HEAD')) return new Response('Nicht gefunden', { status: 404, headers: SECURITY });
  // Always revalidate, so players get updates right away.
  const headers = { 'content-type': f.type, etag: f.etag, 'cache-control': 'no-cache', ...SECURITY };
  if (req.headers.get('if-none-match') === f.etag) return new Response(null, { status: 304, headers });
  // Images are stored as base64; decode once and keep the bytes.
  if (f.b64 && !f.bytes) f.bytes = Uint8Array.from(atob(f.body), (ch) => ch.charCodeAt(0));
  return new Response(req.method === 'HEAD' ? null : (f.bytes || f.body), { headers });
}

// ---------------------------------------------------------------- router
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return serveStatic(req, url);
    try {
      const route = `${req.method} ${url.pathname}`;
      if (req.method === 'POST') {
        // Same-origin check against cross-site form posts.
        const origin = req.headers.get('origin');
        if (origin && origin !== url.origin) return fail(403, 'origin', 'Ungültige Herkunft');
      }
      if (route === 'GET /api/health') return json({ api: true, ok: true });
      if (route === 'POST /api/register') return await register(env, req);
      if (route === 'POST /api/login') return await login(env, req);
      if (route === 'POST /api/logout') return json({ api: true, ok: true }, 200, { 'set-cookie': clearCookie });
      if (route === 'GET /api/leaderboard') return await leaderboard(env, req);
      const me = await sessionUser(env, req);
      // Not being logged in is a normal state for /api/me, not an error.
      if (!me) return fail(route === 'GET /api/me' ? 200 : 401, 'auth', 'Nicht angemeldet');
      if (route === 'GET /api/me') {
        // a blocked connection is logged out on its next page load
        if (nameBlocked(me.name)) await banHere(env, req, me, `Seite geöffnet als ${me.name}`);
        if (nameBlocked(me.name) || await ipBlocked(env, req)) return json({ api: true, ok: false, code: 'auth', message: 'Der Zugang von diesem Anschluss ist gesperrt.' }, 200, { 'set-cookie': clearCookie });
        await noteIp(env, req, me);
        // online status: page open (written at most every 90 s; every booking also sets it)
        if (!me.last_seen || Date.now() - me.last_seen > 90000) await env.DB.prepare('UPDATE users SET last_seen = ? WHERE id = ?').bind(Date.now(), me.id).run();
        await lotDrawPending(env).catch(() => {});
        return json({ api: true, ok: true, user: publicUser(me), inbox: await inbox(env, me) });
      }
      if (route === 'GET /api/player') return await player(env, url, me);
      if (route === 'GET /api/party') return await partyGet(env, me);
      if (route === 'GET /api/party/wait') return await partyWait(env, url, me);
      if (route === 'POST /api/party/invite') return await partyInvite(env, req, me);
      if (route === 'POST /api/party/respond') return await partyRespond(env, req, me);
      if (route === 'POST /api/party/leave') return await partyLeave(env, me);
      if (route === 'GET /api/party/game') return await pgGet(env, me);
      if (route === 'POST /api/party/game/start') return await pgStart(env, req, me);
      if (route === 'POST /api/party/game/join') return await pgJoin(env, req, me);
      if (route === 'POST /api/party/game/cashout') return await pgCashout(env, req, me);
      if (route === 'POST /api/send') return await send(env, req, me);
      if (route === 'GET /api/transfers') return await transfers(env, me);
      if (route === 'POST /api/play') return await play(env, req, me);
      if (route === 'POST /api/bonus') return await bonus(env, req, me);
      if (route === 'POST /api/mines/start') return await minesStart(env, req, me);
      if (route === 'POST /api/mines/reveal') return await minesReveal(env, req, me);
      if (route === 'POST /api/mines/cashout') return await minesCashout(env, req, me);
      if (route === 'POST /api/freefall') return await freefall(env, req, me);
      if (route === 'POST /api/blackjack/start') return await bjStart(env, req, me);
      if (route === 'POST /api/crash/start') return await crashStart(env, req, me);
      if (route === 'POST /api/wheel') return await wheel(env, req, me);
      if (route === 'POST /api/roulette') return await roulette(env, req, me);
      if (route === 'POST /api/dice') return await dice(env, req, me);
      if (route === 'POST /api/slots') return await slots(env, req, me);
      if (route === 'POST /api/keno') return await keno(env, req, me);
      if (route === 'POST /api/missions/claim') return await missionClaim(env, req, me);
      if (route === 'GET /api/lottery') return await lottery(env, me);
      if (route === 'POST /api/lottery/buy') return await lotteryBuy(env, req, me);
      if (route === 'POST /api/chicken/start') return await chickenStart(env, req, me);
      if (route === 'POST /api/chicken/step') return await chickenStep(env, req, me);
      if (route === 'POST /api/chicken/cashout') return await chickenCashout(env, req, me);
      if (route === 'POST /api/chicken/auto') return await chickenAuto(env, req, me);
      if (route === 'POST /api/scratch') return await scratch(env, req, me);
      if (route === 'POST /api/limbo') return await limbo(env, req, me);
      if (route === 'POST /api/crash/wait') return await crashWait(env, req, me);
      if (route === 'POST /api/crash/cashout') return await crashCashout(env, req, me);
      if (route === 'POST /api/blackjack/action') return await bjAction(env, req, me);
      if (route === 'POST /api/settings') return await settings(env, req, me);
      if (route === 'POST /api/rename') return await rename(env, req, me);
      return fail(404, 'notfound', 'Unbekannte Anfrage');
    } catch (e) {
      console.error(e);
      return fail(500, 'server', 'Serverfehler – bitte gleich noch einmal versuchen.');
    }
  },
  // cron (see wrangler.toml): the Lostopf draw at 16:00 German time
  async scheduled(event, env, ctx) {
    ctx.waitUntil(lotDrawPending(env));
  },
};
