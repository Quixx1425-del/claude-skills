import { useFrame } from '@react-three/fiber';
import { useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import type { Slot } from '@/engine/types';
import { Bed, Nightstand } from './furniture/Bed';
import { Clutter, FloorLamp, KitchenChair, Monstera, OfficeChair, Rug } from './furniture/Comfort';
import { Shell } from './furniture/Shell';
import { ArtPrints, Bookshelf, MovingBoxes, WallShelf, Wardrobe } from './furniture/Storage';
import { Workplace } from './furniture/Workplace';

/** Lässt neu gekaufte Möbel sanft in den Raum fallen. */
function Arrive({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null); const t = useRef(0);
  useFrame((_, dt) => {
    if (t.current >= 1 || !ref.current) return;
    t.current = Math.min(1, t.current + Math.min(dt, 0.05) * 1.8);
    const k = 1 - (1 - t.current) ** 3; ref.current.position.y = (1 - k) * 0.35 - Math.sin(k * Math.PI) * 0.015;
  });
  return <group ref={ref}>{children}</group>;
}

export function Room({ setup }: { setup: Partial<Record<Slot, string>> }) {
  return (
    <group>
      <Shell />
      <Bed fresh={!!setup.bedding} />
      <Nightstand />
      <Wardrobe />
      <Bookshelf />
      <WallShelf leds={!!setup.leds} />
      <Workplace setup={setup} />
      <group position={[-1.18, 0, -0.98]} rotation-y={-0.42}>
        <Arrive key={setup.chair}>{setup.chair === 'chair-office' ? <OfficeChair /> : <KitchenChair />}</Arrive>
      </group>
      {setup.rug ? <Arrive><Rug /></Arrive> : <MovingBoxes />}
      {setup.plant && <Arrive><Monstera /></Arrive>}
      {setup.lamp && <Arrive><FloorLamp /></Arrive>}
      {setup.art && <ArtPrints />}
      <Clutter />
    </group>
  );
}
