import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useSettings } from '@/store/settings';
import { cushion, lathe, latheHard, monsteraLeaf, rounded, slab, tube } from '../geometry';
import { mat } from '../materials';
import { series } from '../noise';
import { Block, Part, Rod } from '../parts';

/** Bürostuhl mit Fußkreuz, Rollen, Gasfeder und gebogenem Netzrücken. Blickrichtung -z. */
export function OfficeChair() {
  return (
    <group>
      {Array.from({ length: 5 }, (_, i) => (
        <group key={i} rotation-y={(i / 5) * Math.PI * 2 + 0.3}>
          <Block size={[0.27, 0.026, 0.042]} r={0.012} m="blackMetal" position={[0.165, 0.098, 0]} rotation-z={-0.13} />
          <group position={[0.29, 0.032, 0]} rotation-y={0.6 + i}>
            {[-1, 1].map((s) => <Rod key={s} radius={0.029} height={0.018} m="black" rotation-x={Math.PI / 2} position={[0.01, 0, s * 0.014]} />)}
            <Block size={[0.05, 0.03, 0.05]} r={0.012} m="graphite" position={[0, 0.024, 0]} />
          </group>
        </group>
      ))}
      <Rod radius={0.036} top={0.03} height={0.07} m="blackMetal" position={[0, 0.12, 0]} />
      <Rod radius={0.024} height={0.2} m="black" position={[0, 0.23, 0]} />
      <Rod radius={0.014} height={0.12} m="steel" position={[0, 0.36, 0]} />
      <Block size={[0.2, 0.045, 0.26]} r={0.014} m="graphite" position={[0, 0.405, 0.01]} />
      <Rod radius={0.005} height={0.16} m="steel" rotation-z={Math.PI / 2} position={[0.16, 0.41, -0.02]} />
      <Part geo={cushion('seat', 0.5, 0.48, 0.075, { dish: 0.018 })} m="seat" position={[0, 0.47, 0]} />
      <Part geo={tube('spine', [[0, 0.4, 0.12], [0, 0.42, 0.27], [0, 0.55, 0.31], [0, 0.8, 0.285]], 0.018, 40, 12)} m="blackMetal" />
      <group position={[0, 0.83, 0.265]} rotation-x={0.13}>
        <Part geo={cushion('back', 0.47, 0.6, 0.032, { dish: 0.055 })} m="meshFabric" rotation-x={Math.PI / 2} rotation-order="XYZ" scale={[1, 1, 1]} position={[0, 0.02, -0.03]} rotation={[-Math.PI / 2, 0, 0]} />
        <Part geo={tube('lumbar', [[-0.2, -0.12, -0.045], [-0.1, -0.13, 0.005], [0.1, -0.13, 0.005], [0.2, -0.12, -0.045]], 0.014, 40, 10)} m="graphite" />
        <Part geo={cushion('headrest', 0.27, 0.12, 0.05, { dish: 0.02 })} m="seat" rotation={[-Math.PI / 2 + 0.15, 0, 0]} position={[0, 0.4, -0.02]} />
        <Block size={[0.05, 0.12, 0.014]} r={0.005} m="blackMetal" position={[0, 0.34, 0.012]} />
      </group>
      {[-1, 1].map((s) => (
        <group key={s}>
          <Part geo={tube(`arm${s}`, [[s * 0.1, 0.41, 0.03], [s * 0.27, 0.42, 0.03], [s * 0.3, 0.52, 0.03], [s * 0.3, 0.655, 0.02]], 0.013, 40, 10)} m="blackMetal" />
          <Block size={[0.075, 0.026, 0.25]} r={0.013} m="black" position={[s * 0.295, 0.668, -0.01]} />
        </group>
      ))}
    </group>
  );
}

export function KitchenChair() {
  return (
    <group>
      {[[-1, -1], [1, -1]].map(([x, z]) => <Rod key={x} radius={0.013} top={0.018} height={0.45} m="pine" position={[x * 0.18, 0.222, z * 0.17]} rotation={[-0.06, 0, x * 0.05]} />)}
      {[-1, 1].map((x) => <Part key={x} geo={tube(`post${x}`, [[x * 0.19, 0, 0.21], [x * 0.18, 0.44, 0.17], [x * 0.17, 0.7, 0.2], [x * 0.16, 0.89, 0.25]], 0.015, 40, 12)} m="pine" />)}
      <Part geo={slab(0.42, 0.4, 0.03, 0.05, 0.008)} m="pine" rotation-x={-Math.PI / 2} position={[0, 0.455, 0]} />
      <Part geo={cushion('kitchenpad', 0.36, 0.34, 0.035)} m="blanket" position={[0, 0.486, -0.01]} />
      {[0.6, 0.72, 0.84].map((y) => <Block key={y} size={[0.33, 0.05, 0.014]} r={0.006} m="pine" position={[0, y, 0.19 + (y - 0.6) * 0.2]} rotation-x={0.2} />)}
      <Rod radius={0.009} height={0.35} m="pine" rotation-z={Math.PI / 2} position={[0, 0.2, 0.19]} />
      {[-1, 1].map((x) => <Rod key={x} radius={0.009} height={0.36} m="pine" rotation-x={Math.PI / 2} position={[x * 0.186, 0.25, 0.01]} />)}
    </group>
  );
}

/** Monstera: jedes Blatt hängt an einem eigenen gebogenen Stiel und wiegt sich leicht. */
export function Monstera() {
  const ref = useRef<THREE.Group>(null);
  const reduced = useSettings((s) => s.reducedMotion);
  const leaves = useMemo(() => {
    const r = series(31);
    return Array.from({ length: 13 }, (_, i) => {
      const a = i * 2.4; const reach = r(0.12, 0.27); const h = r(0.45, 1.12); const s = r(0.24, 0.36);
      const tip: [number, number, number] = [Math.cos(a) * reach, h, Math.sin(a) * reach];
      return { key: `mon${i}`, a, tip, size: s, tilt: r(1.75, 2.35), curve: [[Math.cos(a) * 0.02, 0.28, Math.sin(a) * 0.02], [Math.cos(a) * reach * 0.35, 0.3 + h * 0.5, Math.sin(a) * reach * 0.35], tip] as [number, number, number][] };
    });
  }, []);
  useFrame(({ clock }) => {
    if (reduced || !ref.current) return;
    ref.current.children.forEach((c, i) => { c.rotation.z = Math.sin(clock.elapsedTime * 0.7 + i * 1.7) * 0.012; });
  });
  return (
    <group position={[-0.02, 0, -1.55]} scale={0.86}>
      <Part geo={lathe('bigpot', [[0.001, 0], [0.12, 0.002], [0.165, 0.09], [0.185, 0.22], [0.18, 0.3], [0.186, 0.315], [0.172, 0.316], [0.165, 0.28]], 56)} m="ceramic" />
      <Rod radius={0.166} height={0.02} m="soil" position={[0, 0.275, 0]} seg={40} />
      <group ref={ref}>
        {leaves.map((l) => (
          <group key={l.key}>
            <Part geo={tube(l.key, l.curve, 0.0055, 20, 7)} m="stem" />
            <group position={l.tip} rotation-y={-l.a + Math.PI / 2}><Part geo={monsteraLeaf()} m="leaf" scale={l.size} rotation-x={l.tilt - 0.6} /></group>
          </group>
        ))}
      </group>
    </group>
  );
}

export function FloorLamp() {
  return (
    <group position={[-2.17, 0, 1.72]}>
      <Rod radius={0.14} top={0.135} height={0.022} m="blackMetal" position={[0, 0.011, 0]} seg={48} />
      <Part geo={tube('halm', [[0, 0.02, 0], [0, 0.9, 0], [0.02, 1.45, -0.02], [0.16, 1.72, -0.12], [0.34, 1.68, -0.24]], 0.0085, 80, 12)} m="blackMetal" />
      <group position={[0.36, 1.6, -0.255]}>
        <Part geo={latheHard('halmshade', [[0.02, 0.085], [0.035, 0.08], [0.17, -0.05], [0.168, -0.053], [0.03, 0.074]], 56)} m="linen" noShadow />
        <mesh position={[0, 0, 0]} name="bulb"><sphereGeometry args={[0.036, 24, 16]} /><meshStandardMaterial color="#fff2d8" emissive="#ffc27a" emissiveIntensity={2.4} /></mesh>
      </group>
    </group>
  );
}

export function Rug() {
  const fringe = useMemo(() => {
    const r = series(8); const m: THREE.Matrix4[] = [];
    for (let i = 0; i < 116; i++) for (const s of [-1, 1]) m.push(new THREE.Matrix4().compose(new THREE.Vector3(s * 1.03, 0.004, -0.69 + i * 0.012), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r(-0.3, 0.3), Math.PI / 2)), new THREE.Vector3(1, r(0.8, 1.15), 1)));
    return m;
  }, []);
  return (
    <group position={[0.05, 0, 0.85]} rotation-y={-0.06}>
      <Block size={[2, 0.014, 1.4]} r={0.006} m="rug" position={[0, 0.007, 0]} />
      <instancedMesh args={[undefined, mat('linen') as THREE.MeshPhysicalMaterial, fringe.length]} receiveShadow ref={(im) => { if (im) { fringe.forEach((x, i) => im.setMatrixAt(i, x)); im.instanceMatrix.needsUpdate = true; } }}>
        <cylinderGeometry args={[0.0022, 0.003, 0.07, 5]} />
      </instancedMesh>
    </group>
  );
}

/** Kleinkram, der den Raum bewohnt wirken lässt. */
export function Clutter() {
  return (
    <group>
      <group position={[0.62, 0, 0.12]} rotation-y={0.5}>
        {[0, 0.13].map((x, i) => (
          <group key={x} position={[x, 0, i * 0.05]} rotation-y={i * 0.25}>
            <Part geo={cushion('sole', 0.09, 0.26, 0.022)} m="linen" position={[0, 0.013, 0]} />
            <Part geo={cushion('toe', 0.094, 0.13, 0.05)} m="seat" position={[0, 0.042, 0.055]} />
          </group>
        ))}
      </group>
      <mesh geometry={rounded(0.2, 0.02, 0.27, 0.004)} material={mat('ceramicRed')} position={[1.95, 0.01, 0.5]} rotation-y={-0.5} castShadow receiveShadow />
      <mesh geometry={rounded(0.18, 0.024, 0.25, 0.004)} material={mat('paper')} position={[1.96, 0.032, 0.5]} rotation-y={-0.2} castShadow receiveShadow />
    </group>
  );
}
