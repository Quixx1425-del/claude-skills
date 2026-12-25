import { dayOf } from '@/engine/core';
import { netWorth } from '@/engine/finance';
import { SAVE_VERSION } from '@/engine/game';
import type { GameState } from '@/engine/types';
import { readJson, removeKey, writeJson } from './storage';

export const SLOTS = [1, 2, 3] as const;
export interface SaveMeta { slot: number; founder: string; day: number; cash: number; netWorth: number; savedAt: number }
interface SaveFile { version: number; savedAt: number; game: GameState }
const key = (slot: number) => `conquer.save.${slot}`;
const metaKey = (slot: number) => `conquer.meta.${slot}`;

export function writeSave(slot: number, game: GameState): boolean {
  const savedAt = Date.now();
  const ok = writeJson(key(slot), { version: SAVE_VERSION, savedAt, game } satisfies SaveFile);
  return ok && writeJson(metaKey(slot), { slot, founder: game.founder, day: dayOf(game.time), cash: game.cash, netWorth: netWorth(game).total, savedAt } satisfies SaveMeta);
}
export function readSave(slot: number): GameState | null {
  const file = readJson<SaveFile>(key(slot));
  return file && file.version === SAVE_VERSION && file.game?.market ? file.game : null;
}
export function deleteSave(slot: number) { removeKey(key(slot)); removeKey(metaKey(slot)); }
export const listSaves = (): (SaveMeta | null)[] => SLOTS.map((slot) => readJson<SaveMeta>(metaKey(slot)));
