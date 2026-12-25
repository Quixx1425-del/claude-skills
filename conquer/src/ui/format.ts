import { dayOf, minuteOfDay } from '@/engine/core';

const money = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' });
const whole = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
export const eur = (v: number) => money.format(v);
export const eur0 = (v: number) => whole.format(Math.abs(v) < 0.5 ? 0 : v);
/** Kurse unter 5 € brauchen vier Nachkommastellen. */
export const quote = (v: number) => (v < 5 ? v.toLocaleString('de-DE', { minimumFractionDigits: 4, maximumFractionDigits: 4 }) : v.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
export const num = (v: number, digits = 0) => v.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const pct = (v: number, digits = 1) => `${num(v * 100, digits)}\u00a0%`;
export const signedPct = (v: number, digits = 1) => `${v > 0 ? '+' : ''}${pct(v, digits)}`;
export const signedEur = (v: number) => `${v > 0 ? '+' : ''}${eur(v)}`;
export const clock = (t: number) => { const m = minuteOfDay(t); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export const stamp = (t: number) => (t < 0 ? `${1 - dayOf(t)} T. vor Start, ${clock(t + 100 * 1440)}` : `Tag ${dayOf(t)}, ${clock(t)}`);
/** Restzeit in gut lesbarer Form. */
export const span = (minutes: number) => { const h = Math.max(0, Math.round(minutes / 60)); return h < 24 ? `${h} Std.` : `${Math.floor(h / 24)} T. ${h % 24} Std.`; };
export const parseNum = (text: string) => Number(text.trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
