import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as Controls } from 'three-stdlib';
import type { Slot } from '@/engine/types';
import { useSettings } from '@/store/settings';
import { useUi, type CameraView } from '@/store/ui';
import { DESK } from './furniture/Workplace';

type V3 = [number, number, number];
type Shot = { from: V3; to: V3 };
const SHOTS: Record<Exclude<CameraView, 'computer'>, Shot> = {
  raum: { from: [4.95, 3.6, 5.35], to: [-0.1, 0.62, -0.15] },
  schreibtisch: { from: [0.15, 1.62, 0.55], to: [-1.3, 0.95, -1.75] },
  bett: { from: [-0.6, 1.75, 1.6], to: [1.35, 0.55, -1.1] },
  regal: { from: [0.55, 1.45, 0.35], to: [-2.35, 0.85, -0.5] },
};
const MENU: Shot = { from: [2.35, 1.95, 2.5], to: [-0.85, 0.85, -1.2] };

function computerShot(setup: Partial<Record<Slot, string>>): Shot {
  const y = DESK.top;
  if (setup.computer === 'laptop' && !setup.monitor1) return { from: [DESK.x, y + 0.27, DESK.z + 0.32], to: [DESK.x, y + 0.13, DESK.z - 0.13] };
  const oak = setup.desk === 'desk-oak' && setup.computer !== 'laptop';
  const x = DESK.x + (setup.monitor2 && setup.computer !== 'laptop' ? 0.31 : setup.computer === 'laptop' ? -0.2 : 0) + (oak ? -0.07 : 0);
  return { from: [x - (setup.monitor2 ? 0.05 : 0), y + 0.36, DESK.z + 0.34], to: [x, y + 0.34, DESK.z - 0.16] };
}

/** Freie Rundumsicht innerhalb der offenen Raumecke, dazu gefilmte Fahrten zwischen den Ansichten. */
export function CameraRig({ setup }: { setup: Partial<Record<Slot, string>> }) {
  const controls = useRef<Controls>(null);
  const { camera, size } = useThree();
  const { screen, view, viewNonce } = useUi();
  const reduced = useSettings((s) => s.reducedMotion);
  const flying = useRef(false); const first = useRef(true); const setupRef = useRef(setup); setupRef.current = setup;
  const portrait = size.width / size.height;

  useEffect(() => {
    const c = controls.current!;
    const shot = screen === 'menu' ? MENU : view === 'computer' ? computerShot(setupRef.current) : SHOTS[view];
    const to = new THREE.Vector3(...shot.to); const from = new THREE.Vector3(...shot.from);
    // Im Hochformat weiter weg, damit der Raum ganz ins Bild passt.
    if (view !== 'computer') from.sub(to).multiplyScalar(portrait < 1.3 ? Math.min(2.2, 1.3 / portrait) : 1).add(to);
    const done = () => { flying.current = false; if (useUi.getState().view === 'computer' && useUi.getState().screen === 'game') useUi.setState({ computerOpen: true }); };
    if (first.current || reduced) { first.current = false; camera.position.copy(from); c.target.copy(to); c.update(); done(); return; }
    flying.current = true;
    const tl = gsap.timeline({ defaults: { duration: view === 'computer' ? 1.5 : 1.7, ease: 'power3.inOut' }, onUpdate: () => { camera.lookAt(c.target); }, onComplete: done });
    tl.to(camera.position, { x: from.x, y: from.y, z: from.z }, 0).to(c.target, { x: to.x, y: to.y, z: to.z, ease: 'power2.inOut' }, 0);
    return () => { tl.kill(); };
  }, [screen, view, viewNonce, camera, reduced]); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(({ clock }) => {
    const c = controls.current; if (!c) return;
    c.enabled = screen === 'game' && view !== 'computer' && !flying.current;
    if (screen === 'menu' && !flying.current && !reduced) {
      const t = clock.elapsedTime * 0.12; const k = portrait < 1.3 ? Math.min(2.2, 1.3 / portrait) : 1;
      camera.position.set(MENU.to[0] + (MENU.from[0] - MENU.to[0]) * k + Math.sin(t) * 0.35, MENU.from[1] + Math.sin(t * 0.7) * 0.12, MENU.to[2] + (MENU.from[2] - MENU.to[2]) * k - Math.sin(t) * 0.3);
      camera.lookAt(c.target);
    }
  });

  return (
    <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={0.08} minDistance={0.9} maxDistance={portrait < 1.3 ? 19 : 9.2}
      minPolarAngle={0.55} maxPolarAngle={1.5} minAzimuthAngle={-0.12} maxAzimuthAngle={Math.PI / 2 + 0.06} panSpeed={0.6} rotateSpeed={0.55} zoomSpeed={0.7}
      onChange={() => { const t = controls.current?.target; if (t && !flying.current) t.set(THREE.MathUtils.clamp(t.x, -2.3, 2.2), THREE.MathUtils.clamp(t.y, 0.2, 1.9), THREE.MathUtils.clamp(t.z, -2, 1.8)); }} />
  );
}
