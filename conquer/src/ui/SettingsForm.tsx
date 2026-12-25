import type { ReactNode } from 'react';
import { play } from '@/audio/sound';
import { useSettings, type Quality } from '@/store/settings';
import { Segmented } from './primitives';

const QUALITY: { value: Quality; label: string }[] = [{ value: 'niedrig', label: 'Niedrig' }, { value: 'mittel', label: 'Mittel' }, { value: 'hoch', label: 'Hoch' }];
const NOTE: Record<Quality, string> = {
  niedrig: 'Keine Schatten und Effekte. Für schwache Geräte.',
  mittel: 'Schatten und Umgebungsverdeckung in reduzierter Auflösung.',
  hoch: 'Volle Schatten, Umgebungsverdeckung und Leuchteffekte.',
};
const Row = ({ label, note, children }: { label: string; note?: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
    <div className="min-w-0 flex-1 basis-44"><div className="font-semibold">{label}</div>{note && <p className="text-sm opacity-70">{note}</p>}</div>
    {children}
  </div>
);

export function SettingsForm({ light }: { light?: boolean }) {
  const s = useSettings();
  const seg = light ? { className: 'bg-sheet-2', active: 'bg-type text-sheet' } : {};
  return (
    <div className={`divide-y ${light ? 'divide-rule' : 'divide-line'}`}>
      <Row label="Grafik" note={NOTE[s.quality]}><Segmented label="Grafikqualität" options={QUALITY} value={s.quality} onChange={(quality) => { play('click'); s.set({ quality }); }} {...seg} /></Row>
      <Row label="Effekte"><input aria-label="Lautstärke Effekte" type="range" min={0} max={1} step={0.05} value={s.sfx} onChange={(e) => s.set({ sfx: +e.target.value })} onPointerUp={() => play('notify')} className="w-44" /></Row>
      <Row label="Raumklang"><input aria-label="Lautstärke Raumklang" type="range" min={0} max={1} step={0.05} value={s.ambience} onChange={(e) => s.set({ ambience: +e.target.value })} className="w-44" /></Row>
      <Row label="Weniger Bewegung" note="Keine Kamerafahrten und Animationen."><Segmented label="Weniger Bewegung" options={[{ value: 0, label: 'Aus' }, { value: 1, label: 'An' }]} value={s.reducedMotion ? 1 : 0} onChange={(v) => { play('click'); s.set({ reducedMotion: v === 1 }); }} {...seg} /></Row>
    </div>
  );
}
