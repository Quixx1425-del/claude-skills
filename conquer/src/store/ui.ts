import { create } from 'zustand';

export type CameraView = 'raum' | 'schreibtisch' | 'bett' | 'regal' | 'computer';
export type Panel = 'inventar' | 'pause' | null;
export interface Toast { id: number; tone: 'good' | 'bad' | 'info'; title: string; body?: string }

interface Ui {
  screen: 'menu' | 'game';
  view: CameraView;
  /** Zählt bei jedem Ansichtswechsel hoch, damit auch die erneute Wahl derselben Ansicht wirkt. */
  viewNonce: number;
  computerOpen: boolean;
  panel: Panel;
  toasts: Toast[];
  setScreen: (screen: Ui['screen']) => void;
  goTo: (view: CameraView) => void;
  openComputer: () => void;
  closeComputer: () => void;
  setPanel: (panel: Panel) => void;
  toast: (tone: Toast['tone'], title: string, body?: string) => void;
  dismiss: (id: number) => void;
}
let toastId = 1;

export const useUi = create<Ui>((set, get) => ({
  screen: 'menu', view: 'raum', viewNonce: 0, computerOpen: false, panel: null, toasts: [],
  setScreen: (screen) => set((s) => ({ screen, view: 'raum', viewNonce: s.viewNonce + 1, computerOpen: false, panel: null, toasts: [] })),
  goTo: (view) => set((s) => ({ view, viewNonce: s.viewNonce + 1 })),
  openComputer: () => get().goTo('computer'),
  closeComputer: () => { set({ computerOpen: false }); get().goTo('raum'); },
  setPanel: (panel) => set({ panel }),
  toast: (tone, title, body) => {
    const id = toastId++;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, tone, title, body }] }));
    setTimeout(() => get().dismiss(id), 5200);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
