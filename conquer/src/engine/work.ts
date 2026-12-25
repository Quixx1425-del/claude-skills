import { cents, isWorkTime, TICK } from './core';
import { finishJob } from './freelance';
import { workSpeed } from './hardware';
import { devHours, finishDevelopment } from './shop';
import { fail, OK, type Focus, type GameState, type Result } from './types';

/** Deine Arbeitszeit ist die knappste Ressource: Es läuft immer genau eine Aufgabe. */
export function setFocus(s: GameState, focus: Focus | null): Result {
  if (focus && !resolve(s, focus)) return fail('Diese Aufgabe gibt es nicht mehr.');
  s.focus = focus;
  return OK;
}

export function resolve(s: GameState, focus: Focus | null) {
  if (!focus) return null;
  if (focus.kind === 'job') {
    const job = s.jobs.find((j) => j.id === focus.id);
    return job ? { title: job.title, done: job.done, total: job.hours } : null;
  }
  const product = s.shops.find((sh) => sh.id === focus.shopId)?.products.find((p) => p.id === focus.id);
  return product && product.dev !== null
    ? { title: `${product.name} verbessern`, done: product.dev, total: devHours(product) }
    : null;
}

export function nextTask(s: GameState): Focus | null {
  const job = [...s.jobs].sort((a, b) => a.deadline - b.deadline)[0];
  if (job) return { kind: 'job', id: job.id };
  for (const shop of s.shops) {
    const product = shop.products.find((p) => p.dev !== null);
    if (product) return { kind: 'product', shopId: shop.id, id: product.id };
  }
  return null;
}

export function workTick(s: GameState) {
  if (!isWorkTime(s.time)) return;
  if (!resolve(s, s.focus)) s.focus = nextTask(s);
  const focus = s.focus;
  if (!focus) return;
  const hours = (TICK / 60) * workSpeed(s);
  if (focus.kind === 'job') {
    const job = s.jobs.find((j) => j.id === focus.id)!;
    job.done = cents(job.done + hours * (1 + (skillLevel(s.skills[job.skill]) - 1) * 0.08));
    if (job.done >= job.hours) finishJob(s, job);
  } else {
    const shop = s.shops.find((sh) => sh.id === focus.shopId)!;
    const product = shop.products.find((p) => p.id === focus.id)!;
    product.dev = cents((product.dev ?? 0) + hours);
    if (product.dev >= devHours(product)) finishDevelopment(s, product);
  }
  if (!resolve(s, s.focus)) s.focus = nextTask(s);
}

/** 0 XP = Stufe 1; jede Stufe braucht etwas mehr Stunden. */
export const skillLevel = (xp: number) => Math.min(10, 1 + Math.floor(Math.sqrt(xp / 9)));
export const xpForLevel = (level: number) => 9 * (level - 1) ** 2;
