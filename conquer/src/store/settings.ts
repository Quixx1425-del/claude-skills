import { create } from 'zustand';
import { readJson, writeJson } from './storage';

export type Quality = 'hoch' | 'mittel' | 'niedrig';
interface Settings {
  quality: Quality;
  sfx: number;
  ambience: number;
  reducedMotion: boolean;
}
const KEY = 'conquer.settings';
const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const DEFAULTS: Settings = {
  quality: coarse ? 'mittel' : 'hoch', sfx: 0.7, ambience: 0.5,
  reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches,
};

export const useSettings = create<Settings & { set: (patch: Partial<Settings>) => void }>((set, get) => ({
  ...DEFAULTS,
  ...readJson<Partial<Settings>>(KEY),
  set: (patch) => {
    set(patch);
    const { quality, sfx, ambience, reducedMotion } = get();
    writeJson(KEY, { quality, sfx, ambience, reducedMotion });
  },
}));
