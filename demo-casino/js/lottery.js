// Lostopf: a daily draw. Tickets are sold from 08:00 to 16:00 German time,
// at 16:00 the server draws one ticket; its owner wins the day's base prize
// (100–1.000 $, paid by nobody) plus everything the tickets brought in.
// Shared by the worker and the page.
import { dayKey } from './missions.js';

export const LOT_PRICE = 10000;          // 100 $ per ticket
export const LOT_MAX = 40;               // tickets per day
export const LOT_PER_USER = 5;           // tickets per player and day
export const LOT_OPEN_H = 8;             // sales open (German time)
export const LOT_DRAW_H = 16;            // draw (German time)
export const LOT_FIRST_DAY = '2026-12-10';
export const LOT_BASE_MIN = 10000, LOT_BASE_MAX = 100000; // base prize range in cents

const HOUR = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
// hour (0–23, with minutes as a fraction) of a moment in German time
export function berlinHour(ms) {
  const [h, m] = HOUR.format(new Date(ms)).split(':').map(Number);
  return h + m / 60;
}
// the moment `day` (YYYY-MM-DD) shows `hour`:00 in German time
export function berlinMs(day, hour) {
  const [y, mo, d] = day.split('-').map(Number);
  for (const off of [1, 2]) {
    const t = Date.UTC(y, mo - 1, d, hour - off);
    if (dayKey(t) === day && berlinHour(t) === hour) return t;
  }
  return Date.UTC(y, mo - 1, d, hour - 1);
}
export const nextDay = (day) => dayKey(berlinMs(day, 12) + 864e5);
// sales state of a day at a moment: 'before' (not yet / not started), 'open', 'closed' (draw time passed)
export function lotPhase(day, ms) {
  if (day < LOT_FIRST_DAY) return 'before';
  if (ms < berlinMs(day, LOT_OPEN_H)) return 'before';
  if (ms < berlinMs(day, LOT_DRAW_H)) return 'open';
  return 'closed';
}
export { dayKey };
