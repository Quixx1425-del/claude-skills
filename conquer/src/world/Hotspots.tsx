import { Html } from '@react-three/drei';
import { useState, type RefObject } from 'react';
import { BedDouble, Monitor, Package } from 'lucide-react';
import { play } from '@/audio/sound';
import { useGame } from '@/store/game';
import { useUi } from '@/store/ui';

type V3 = [number, number, number];
/** Unsichtbare Klickfläche plus Beschriftung im Raum. */
function Hotspot({ at, size, label, icon: Icon, tag, onUse, shown, labels }: { shown: boolean; labels: RefObject<HTMLDivElement>; at: V3; size: V3; label: string; icon: typeof Monitor; tag: V3; onUse: () => void }) {
  const [hover, setHover] = useState(false);
  const use = () => { play('open'); onUse(); };
  return (
    <group>
      {shown && <mesh position={at} visible={false}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; play('hover'); }}
        onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
        onClick={(e) => { if (e.delta < 5) { e.stopPropagation(); document.body.style.cursor = ''; use(); } }}>
        <boxGeometry args={size} />
      </mesh>}
      <Html portal={labels} position={tag} center zIndexRange={[5, 0]}>
        <button type="button" onClick={use} aria-label={label} hidden={!shown} className={`hotspot [&[hidden]]:hidden ${hover ? 'is-hover' : ''}`}><Icon size={16} strokeWidth={2.2} /><span>{label}</span></button>
      </Html>
    </group>
  );
}

export function Hotspots({ labels }: { labels: RefObject<HTMLDivElement> }) {
  const visible = useUi((s) => s.screen === 'game' && s.view !== 'computer' && !s.panel);
  const ui = useUi.getState();
  return (
    <>
      <Hotspot labels={labels} shown={visible} at={[-1.35, 0.95, -1.65]} size={[1.7, 0.6, 0.8]} tag={[-1.3, 1.42, -1.55]} label="Computer öffnen" icon={Monitor} onUse={ui.openComputer} />
      <Hotspot labels={labels} shown={visible} at={[1.66, 0.45, -1]} size={[1.5, 0.7, 2]} tag={[1.66, 0.95, -0.7]} label="Schlafen bis 8 Uhr" icon={BedDouble} onUse={() => useGame.getState().sleep()} />
      <Hotspot labels={labels} shown={visible} at={[-2.2, 1.05, 0.72]} size={[0.6, 2.1, 1.24]} tag={[-1.85, 1.3, 0.72]} label="Inventar" icon={Package} onUse={() => ui.setPanel('inventar')} />
    </>
  );
}
