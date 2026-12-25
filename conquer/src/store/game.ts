import { produce, setAutoFreeze } from 'immer';
import { create } from 'zustand';
import { play } from '@/audio/sound';
import { isNight, minuteOfDay, WORK_START } from '@/engine/core';
import { newGame, tick } from '@/engine/game';
import type { GameState, Message, Result } from '@/engine/types';
import { deleteSave, readSave, writeSave } from './saves';
import { useUi } from './ui';

setAutoFreeze(false);

export type Speed = 0 | 1 | 2 | 4;
interface GameStore {
  game: GameState | null;
  slot: number;
  speed: Speed;
  savedAt: number;
  start: (slot: number, founder: string) => void;
  load: (slot: number) => boolean;
  save: (manual?: boolean) => boolean;
  quit: () => void;
  setSpeed: (speed: Speed) => void;
  /** Führt eine Spieleraktion aus. Abgelehnte Aktionen ändern nichts und erklären sich per Hinweis. */
  act: (fn: (s: GameState) => Result, sound?: Parameters<typeof play>[0]) => boolean;
  step: (ticks: number) => void;
  sleep: () => void;
}

function announce(before: GameState, after: GameState) {
  const lastSeen = before.messages[0]?.id ?? 0;
  const fresh = after.messages.filter((m) => m.id > lastSeen);
  if (!fresh.length) return;
  const tone = (m: Message) => (m.kind === 'bad' ? 'bad' : m.kind === 'good' || m.kind === 'money' ? 'good' : 'info');
  for (const m of fresh.slice(0, 2).reverse()) useUi.getState().toast(tone(m), m.title, m.body);
  play(fresh.some((m) => m.kind === 'money') ? 'cash' : fresh.some((m) => m.kind === 'bad') ? 'error' : 'notify');
}

export const useGame = create<GameStore>((set, get) => ({
  game: null, slot: 1, speed: 1, savedAt: 0,
  start: (slot, founder) => {
    const game = newGame(founder, (Date.now() ^ (Math.random() * 2 ** 31)) | 0);
    deleteSave(slot);
    set({ game, slot, speed: 1 });
    get().save();
    useUi.getState().setScreen('game');
  },
  load: (slot) => {
    const game = readSave(slot);
    if (!game) return false;
    set({ game, slot, speed: 1 });
    useUi.getState().setScreen('game');
    return true;
  },
  save: (manual) => {
    const { game, slot } = get();
    if (!game) return false;
    const ok = writeSave(slot, game);
    if (ok) set({ savedAt: Date.now() });
    if (manual) useUi.getState().toast(ok ? 'good' : 'bad', ok ? 'Gespeichert' : 'Speichern fehlgeschlagen', ok ? `Spielstand ${slot}` : 'Der Browser erlaubt hier keinen lokalen Speicher.');
    return ok;
  },
  quit: () => { get().save(); useUi.getState().setScreen('menu'); set({ game: null }); },
  setSpeed: (speed) => set({ speed }),
  act: (fn, sound = 'click') => {
    const before = get().game;
    if (!before) return false;
    let result: Result = { ok: false, reason: '' };
    const after = produce(before, (draft) => { result = fn(draft); });
    result = result as Result;
    if (!result.ok) {
      play('error');
      useUi.getState().toast('bad', result.reason);
      return false;
    }
    set({ game: after });
    play(sound);
    announce(before, after);
    return true;
  },
  step: (ticks) => {
    const before = get().game;
    if (!before) return;
    const after = produce(before, (draft) => { for (let i = 0; i < ticks; i++) tick(draft); });
    set({ game: after });
    announce(before, after);
    if (after.days.length !== before.days.length) get().save();
  },
  sleep: () => {
    const s = get().game;
    if (!s) return;
    const target = WORK_START * 60;
    const wait = (target - minuteOfDay(s.time) + 1440) % 1440 || 1440;
    get().step(wait / 10);
  },
}));

/** Eine Spielminute dauert bei einfachem Tempo eine Zehntelsekunde, nachts läuft die Uhr viermal so schnell. */
export function startClock() {
  let last = performance.now();
  let budget = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    const dt = Math.min(0.5, (now - last) / 1000);
    last = now;
    const { game, speed, step } = useGame.getState();
    if (!game || game.bankrupt || !speed || useUi.getState().panel === 'pause' || document.hidden) return;
    budget += dt * speed * (isNight(game.time) ? 4 : 1);
    const ticks = Math.floor(budget);
    if (ticks > 0) { budget -= ticks; step(ticks); }
  }, 100);
  const autosave = setInterval(() => { if (useGame.getState().game) useGame.getState().save(); }, 20000);
  const onHide = () => { if (document.hidden) useGame.getState().save(); };
  document.addEventListener('visibilitychange', onHide);
  addEventListener('pagehide', onHide);
  return () => { clearInterval(timer); clearInterval(autosave); document.removeEventListener('visibilitychange', onHide); removeEventListener('pagehide', onHide); };
}
