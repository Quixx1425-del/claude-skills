// Daily missions: three a day (one easy, one for a given game, one challenge),
// the same for every player, new at midnight German time. Progress is counted
// on the server from the rounds a player finishes; rewards are claimed by hand.
// Shared by the worker (counting, claiming) and the page (showing).
const g = (game) => (r) => r.g === game;
const win = (r) => r.pay > r.bet;

export const MISSION_POOLS = {
  easy: [
    { id: 'rounds30', text: 'Spiele 30 Runden, egal welches Spiel', target: 30, add: () => 1 },
    { id: 'wins10', text: 'Gewinne 10 Runden', target: 10, add: (r) => (win(r) ? 1 : 0) },
    { id: 'wager500', text: 'Setze insgesamt 500 $ ein', target: 50000, money: true, add: (r) => r.bet },
    { id: 'wins5x2', text: 'Gewinne 5 Runden mit mindestens 2×', target: 5, add: (r) => (r.pay > 0 && r.m >= 200 ? 1 : 0) },
  ],
  game: [
    { id: 'g_plinko', text: 'Lass 30 Kugeln bei Plinko fallen', target: 30, add: (r) => (g('plinko')(r) ? 1 : 0) },
    { id: 'g_mines', text: 'Spiele 10 Runden Mines', target: 10, add: (r) => (g('mines')(r) ? 1 : 0) },
    { id: 'g_freefall', text: 'Springe 10-mal bei Drop the Rich', target: 10, add: (r) => (g('freefall')(r) ? 1 : 0) },
    { id: 'g_blackjack', text: 'Spiele 10 Hände Blackjack', target: 10, add: (r) => (g('blackjack')(r) ? 1 : 0) },
    { id: 'g_crash', text: 'Spiele 10 Runden Crash', target: 10, add: (r) => (g('crash')(r) ? 1 : 0) },
    { id: 'g_wheel', text: 'Drehe 15-mal am Glücksrad', target: 15, add: (r) => (g('wheel')(r) ? 1 : 0) },
    { id: 'g_roulette', text: 'Spiele 10 Runden Roulette', target: 10, add: (r) => (g('roulette')(r) ? 1 : 0) },
    { id: 'g_dice', text: 'Würfle 20-mal bei Dice', target: 20, add: (r) => (g('dice')(r) ? 1 : 0) },
    { id: 'g_limbo', text: 'Spiele 20 Runden Limbo', target: 20, add: (r) => (g('limbo')(r) ? 1 : 0) },
    { id: 'g_slots', text: 'Drehe 20-mal am Spielautomaten', target: 20, add: (r) => (g('slots')(r) ? 1 : 0) },
    { id: 'g_keno', text: 'Spiele 15 Runden Keno', target: 15, add: (r) => (g('keno')(r) ? 1 : 0) },
    { id: 'g_scratch', text: 'Rubble 15 Lose frei', target: 15, add: (r) => (g('scratch')(r) ? 1 : 0) },
    { id: 'g_chicken', text: 'Spiele 10 Runden Hühnerlauf', target: 10, add: (r) => (g('chicken')(r) ? 1 : 0) },
  ],
  challenge: [
    { id: 'c_mult10', text: 'Gewinne in irgendeinem Spiel mit mindestens 10×', target: 1, add: (r) => (r.pay > 0 && r.m >= 1000 ? 1 : 0) },
    { id: 'c_chicken6', text: 'Schaffe im Hühnerlauf 6 Spuren in einer Runde und zahle aus', target: 1, add: (r) => (g('chicken')(r) && r.pay > 0 && r.lanes >= 6 ? 1 : 0) },
    { id: 'c_mines6', text: 'Finde bei Mines 6 Juwelen in einer Runde und zahle aus', target: 1, add: (r) => (g('mines')(r) && r.pay > 0 && r.picks >= 6 ? 1 : 0) },
    { id: 'c_blackjack', text: 'Gewinne beim Blackjack mit einem Blackjack', target: 1, add: (r) => (g('blackjack')(r) && (r.hands || []).some((h) => h.result === 'blackjack') ? 1 : 0) },
    { id: 'c_crash3', text: 'Zahle bei Crash bei mindestens 3× aus', target: 1, add: (r) => (g('crash')(r) && r.pay > 0 && r.m >= 300 ? 1 : 0) },
    { id: 'c_keno4', text: 'Triff bei Keno mindestens 4 Zahlen in einer Runde', target: 1, add: (r) => (g('keno')(r) && r.hits >= 4 ? 1 : 0) },
    { id: 'c_scratch3', text: 'Finde auf 3 Rubbellosen drei gleiche Symbole', target: 3, add: (r) => (g('scratch')(r) && r.pay > 0 ? 1 : 0) },
    { id: 'c_slots2', text: 'Gewinne am Spielautomaten auf 2 Linien gleichzeitig', target: 1, add: (r) => (g('slots')(r) && r.lines >= 2 ? 1 : 0) },
    { id: 'c_hole', text: 'Fliege bei Drop the Rich durch ein schwarzes Loch', target: 1, add: (r) => (g('freefall')(r) && r.hole ? 1 : 0) },
    { id: 'c_limbo5', text: 'Gewinne bei Limbo mit einem Ziel von mindestens 5×', target: 1, add: (r) => (g('limbo')(r) && r.pay > 0 && r.target >= 500 ? 1 : 0) },
  ],
};
// rewards in cents: easy, game, challenge, then the bonus for all three
export const MISSION_REWARDS = [50000, 75000, 150000, 100000];
export const MISSION_KIND = ['Leicht', 'Spiel des Tages', 'Herausforderung'];

// 'YYYY-MM-DD' of a moment in German time
export function dayKey(ms) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
}
// ms until the next midnight in German time
export function msToNextDay(ms) {
  const today = dayKey(ms);
  let lo = ms, hi = ms + 26 * 3600e3;
  while (hi - lo > 1000) { const mid = Math.floor((lo + hi) / 2); if (dayKey(mid) === today) lo = mid; else hi = mid; }
  return hi - ms;
}
function hash(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
// the three missions of a day (same for everybody)
export function dailyMissions(day) {
  const pick = (pool, salt) => pool[hash(day + salt) % pool.length];
  return [pick(MISSION_POOLS.easy, 'e'), pick(MISSION_POOLS.game, 'g'), pick(MISSION_POOLS.challenge, 'c')];
}
// a player's state for `day` (a fresh one when the stored day is over)
export function dailyState(stats, day) {
  const d = stats && stats.daily;
  return d && d.day === day ? { day, p: [...d.p], c: [...d.c] } : { day, p: [0, 0, 0], c: [false, false, false, false] };
}
// counts finished rounds (oldest first); returns true when anything changed
export function countRounds(state, rounds) {
  const defs = dailyMissions(state.day);
  let changed = false;
  for (const r of rounds) defs.forEach((m, i) => {
    if (state.p[i] >= m.target) return;
    const add = m.add(r) || 0;
    if (add > 0) { state.p[i] = Math.min(m.target, state.p[i] + add); changed = true; }
  });
  return changed;
}
// what the page shows
export function missionList(state) {
  const defs = dailyMissions(state.day);
  const list = defs.map((m, i) => ({ id: m.id, kind: MISSION_KIND[i], text: m.text, target: m.target, money: !!m.money, prog: state.p[i], done: state.p[i] >= m.target, claimed: state.c[i], reward: MISSION_REWARDS[i] }));
  return { day: state.day, list, bonus: { reward: MISSION_REWARDS[3], ready: list.every((m) => m.claimed), claimed: state.c[3] } };
}
