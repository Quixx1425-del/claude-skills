import { useEffect } from 'react';
import { play, setComputerNoise, unlockAudio } from '@/audio/sound';
import { Computer } from '@/os/Computer';
import { startClock, useGame, type Speed } from '@/store/game';
import { useUi } from '@/store/ui';
import { Hud } from '@/ui/Hud';
import { MainMenu } from '@/ui/MainMenu';
import { BankruptDialog, InventoryPanel, PausePanel } from '@/ui/Panels';
import { Toasts } from '@/ui/Toasts';
import { Scene } from '@/world/Scene';

const isTyping = (t: EventTarget | null) => t instanceof HTMLInputElement || t instanceof HTMLSelectElement;

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const ui = useUi.getState();
      if (isTyping(e.target)) { if (ui.computerOpen && e.key.length === 1) play('key'); return; }
      if (ui.screen !== 'game' || ui.panel || e.repeat || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') { if (ui.computerOpen) { play('close'); ui.closeComputer(); } else ui.setPanel('pause'); }
      else if (e.key === 'c' && !ui.computerOpen) ui.openComputer();
      else if (e.key === 'i' && !ui.computerOpen) ui.setPanel('inventar');
      else if (['0', '1', '2', '4'].includes(e.key)) useGame.getState().setSpeed(Number(e.key) as Speed);
    };
    addEventListener('keydown', onKey); addEventListener('pointerdown', unlockAudio); addEventListener('keydown', unlockAudio);
    return () => { removeEventListener('keydown', onKey); removeEventListener('pointerdown', unlockAudio); removeEventListener('keydown', unlockAudio); };
  }, []);
}

export function App() {
  const { screen, view, computerOpen, panel } = useUi();
  const playing = useGame((s) => !!s.game); const bankrupt = useGame((s) => s.game?.bankrupt); const machine = useGame((s) => s.game?.placed.computer);
  useShortcuts();
  useEffect(startClock, []);
  // Der alte Laptop ist lauter als ein ordentlicher Tower.
  useEffect(() => setComputerNoise(screen === 'menu' ? 0 : (machine === 'laptop' ? 1 : 0.55) * (computerOpen ? 1.4 : 0.6)), [screen, machine, computerOpen]);
  const inGame = screen === 'game' && playing;
  return (
    <main className="fixed inset-0 overflow-hidden">
      <Scene />
      {screen === 'menu' && <MainMenu />}
      {inGame && view !== 'computer' && <Hud />}
      {inGame && computerOpen && <Computer />}
      {inGame && panel === 'inventar' && <InventoryPanel />}
      {inGame && panel === 'pause' && <PausePanel />}
      {inGame && bankrupt && <BankruptDialog />}
      <Toasts />
    </main>
  );
}
