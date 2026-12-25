import { create } from 'zustand';

export type AppId = 'browser' | 'finanzen' | 'postfach' | 'system';
export type SiteId = 'start' | 'freelancehub' | 'tradex' | 'shopforge' | 'voltkauf';
export interface Win { id: AppId; x: number; y: number; w: number; h: number; z: number; min: boolean; max: boolean }
export interface Tab { id: number; history: SiteId[]; at: number }

export const SITES: Record<SiteId, { name: string; host: string; about: string; color: string }> = {
  start: { name: 'Startseite', host: 'start.kontor', about: '', color: '#5b655f' },
  freelancehub: { name: 'FreelanceHub', host: 'freelancehub.work', about: 'Aufträge annehmen, liefern, Ruf aufbauen', color: '#2b4bd8' },
  tradex: { name: 'TradeX', host: 'tradex.market', about: 'Aktien und Krypto an simulierten Märkten', color: '#0c1214' },
  shopforge: { name: 'ShopForge', host: 'shopforge.shop', about: 'Onlineshops gründen und führen', color: '#5c2444' },
  voltkauf: { name: 'Voltkauf', host: 'voltkauf.de', about: 'Technik und Möbel für dein Zimmer', color: '#e8b800' },
};
const DEFAULT: Record<AppId, Pick<Win, 'x' | 'y' | 'w' | 'h'>> = {
  browser: { x: 0.1, y: 0.04, w: 1120, h: 740 }, finanzen: { x: 0.14, y: 0.07, w: 940, h: 660 }, postfach: { x: 0.5, y: 0.08, w: 460, h: 560 }, system: { x: 0.3, y: 0.12, w: 560, h: 480 },
};
let nextTab = 2; let top = 1;

interface Os {
  wins: Win[]; tabs: Tab[]; tab: number;
  open: (id: AppId, desk: { w: number; h: number }) => void;
  focus: (id: AppId) => void;
  patch: (id: AppId, patch: Partial<Win>) => void;
  close: (id: AppId) => void;
  go: (site: SiteId, newTab?: boolean) => void;
  step: (dir: -1 | 1) => void;
  closeTab: (id: number) => void;
  selectTab: (id: number) => void;
}
export const siteOf = (t: Tab) => t.history[t.at];

export const useOs = create<Os>((set, get) => ({
  wins: [], tabs: [{ id: 1, history: ['start'], at: 0 }], tab: 1,
  open: (id, desk) => {
    if (get().wins.some((w) => w.id === id)) { get().patch(id, { min: false }); get().focus(id); return; }
    const d = DEFAULT[id]; const w = Math.min(d.w, desk.w - 24); const h = Math.min(d.h, desk.h - 24);
    const small = desk.w < 720;
    set((s) => ({ wins: [...s.wins, { id, w, h, x: Math.min(d.x * desk.w, desk.w - w - 12), y: Math.min(d.y * desk.h, desk.h - h - 12), z: ++top, min: false, max: small }] }));
  },
  focus: (id) => get().patch(id, { z: ++top }),
  patch: (id, patch) => set((s) => ({ wins: s.wins.map((w) => (w.id === id ? { ...w, ...patch } : w)) })),
  close: (id) => set((s) => ({ wins: s.wins.filter((w) => w.id !== id) })),
  go: (site, newTab) => set((s) => {
    const open = s.tabs.find((t) => siteOf(t) === site);
    if (newTab && open) return { tab: open.id };
    if (newTab) {
      const blank = s.tabs.find((t) => siteOf(t) === 'start');
      if (!blank || site === 'start') { const id = nextTab++; return { tabs: [...s.tabs, { id, history: [site], at: 0 }], tab: id }; }
      return { tab: blank.id, tabs: s.tabs.map((t) => (t === blank ? push(t, site) : t)) };
    }
    return { tabs: s.tabs.map((t) => (t.id === s.tab ? push(t, site) : t)) };
  }),
  step: (dir) => set((s) => ({ tabs: s.tabs.map((t) => (t.id === s.tab ? { ...t, at: Math.min(t.history.length - 1, Math.max(0, t.at + dir)) } : t)) })),
  selectTab: (tab) => set({ tab }),
  closeTab: (id) => set((s) => {
    if (s.tabs.length === 1) { const n = nextTab++; return { tabs: [{ id: n, history: ['start'], at: 0 }], tab: n }; }
    const i = s.tabs.findIndex((t) => t.id === id); const tabs = s.tabs.filter((t) => t.id !== id);
    return { tabs, tab: s.tab === id ? tabs[Math.max(0, i - 1)].id : s.tab };
  }),
}));
const push = (t: Tab, site: SiteId): Tab => (siteOf(t) === site ? t : { ...t, history: [...t.history.slice(0, t.at + 1), site], at: t.at + 1 });
