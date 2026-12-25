import { useMemo } from 'react';
import * as THREE from 'three';
import { bookRow, cached, lathe, rounded, slab, smallLeaf, tube } from '../geometry';
import { mat } from '../materials';
import { series } from '../noise';
import { Block, Part, Rod } from '../parts';
import { artPrint } from '../textures';

/** Kleiderschrank mit gerahmten Türen, Schattenfugen und Messinggriffen. Front nach +x. */
export function Wardrobe() {
  const w = 1.24; const h = 2.08; const d = 0.56; const door = w / 2 - 0.014;
  return (
    <group position={[-2.5 + d / 2 + 0.02, 0, 0.72]}>
      <Block size={[d - 0.03, h - 0.1, w]} r={0.006} m="walnut" grain="y" position={[-0.012, h / 2 + 0.05, 0]} />
      <Block size={[d + 0.01, 0.03, w + 0.03]} r={0.008} m="walnut" grain="z" position={[0, h + 0.012, 0]} />
      <Block size={[d - 0.08, 0.1, w - 0.08]} r={0.004} m="black" position={[-0.03, 0.05, 0]} />
      {[-1, 1].map((s) => (
        <group key={s} position={[d / 2 - 0.018, h / 2 + 0.05, (s * w) / 4]}>
          <Block size={[0.022, h - 0.13, door]} r={0.004} m="lacquer" />
          {[[0.44, 1.02], [-0.56, 0.78]].map(([y, ph]) => (
            <group key={y} position={[0.011, y, 0]}>
              <Block size={[0.012, 0.022, door - 0.11]} r={0.005} m="lacquer" position={[0, ph / 2, 0]} />
              <Block size={[0.012, 0.022, door - 0.11]} r={0.005} m="lacquer" position={[0, -ph / 2, 0]} />
              {[-1, 1].map((e) => <Block key={e} size={[0.012, ph + 0.02, 0.022]} r={0.005} m="lacquer" position={[0, 0, e * (door / 2 - 0.066)]} />)}
            </group>
          ))}
          <Rod radius={0.0065} height={0.2} m="brass" position={[0.038, 0, -s * (door / 2 - 0.032)]} />
          {[-1, 1].map((e) => <Rod key={e} radius={0.005} height={0.028} m="brass" rotation-z={Math.PI / 2} position={[0.024, e * 0.085, -s * (door / 2 - 0.032)]} />)}
        </group>
      ))}
      <Block size={[0.36, 0.2, 0.46]} r={0.012} m="cardboard" position={[-0.03, h + 0.13, -0.26]} rotation-y={0.08} />
      <Block size={[0.32, 0.14, 0.36]} r={0.03} m="duvetOld" position={[-0.03, h + 0.1, 0.28]} />
    </group>
  );
}

const POT: [number, number][] = [[0.001, 0], [0.034, 0.001], [0.046, 0.03], [0.05, 0.075], [0.047, 0.088], [0.043, 0.086], [0.042, 0.07]];

/** Efeutute: hängende Ranken, Blätter als eine Instanz-Gruppe. */
function TrailingPlant({ seed, vines = 6, drop = 0.5, ...props }: { seed: number; vines?: number; drop?: number; position: [number, number, number] }) {
  const { curves, leaves } = useMemo(() => {
    const r = series(seed); const curveList: THREE.CatmullRomCurve3[] = []; const m: THREE.Matrix4[] = [];
    for (let i = 0; i < vines; i++) {
      const a = (i / vines) * Math.PI * 1.25 - 0.35; const reach = r(0.06, 0.12); const fall = drop * r(0.4, 1);
      const c = new THREE.CatmullRomCurve3([[0, 0.08, 0], [Math.cos(a) * reach * 0.7, 0.13, Math.sin(a) * reach * 0.7], [Math.cos(a) * reach * 1.2, 0.03, Math.sin(a) * reach * 1.2], [Math.cos(a) * reach * 1.35 + r(-0.03, 0.03), -fall, Math.sin(a) * reach * 1.25]].map((p) => new THREE.Vector3(...(p as [number, number, number]))));
      curveList.push(c); const n = Math.round(5 + fall * 16);
      for (let k = 1; k <= n; k++) {
        const p = c.getPoint(k / n); const size = r(0.045, 0.07) * (1 - (k / n) * 0.3);
        m.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(r(1.7, 2.7), -a + Math.PI / 2 + r(-1, 1), r(-0.6, 0.6), 'YXZ')), new THREE.Vector3(size, size, size)));
      }
    }
    return { curves: curveList, leaves: m };
  }, [seed, vines, drop]);
  return (
    <group {...props}>
      <Part geo={lathe('pot', POT)} m="ceramic" />
      <Rod radius={0.042} height={0.01} m="soil" position={[0, 0.07, 0]} />
      {curves.map((c, i) => <mesh key={i} material={mat('stem')}><tubeGeometry args={[c, 20, 0.0016, 5]} /></mesh>)}
      <instancedMesh args={[smallLeaf(), mat('leafLight'), leaves.length]} castShadow ref={(im) => { if (im) { leaves.forEach((x, i) => im.setMatrixAt(i, x)); im.instanceMatrix.needsUpdate = true; } }} />
    </group>
  );
}

/** Offenes Regal an der linken Wand, gefüllt mit Büchern, Boxen und Pflanze. */
export function Bookshelf() {
  const w = 0.84; const h = 1.56; const d = 0.3; const shelves = [0.06, 0.43, 0.8, 1.17, 1.54];
  return (
    <group position={[-2.5 + d / 2 + 0.01, 0, -0.5]} rotation-y={Math.PI / 2}>
      {[-1, 1].map((s) => <Block key={s} size={[0.024, h, d]} r={0.005} m="oak" grain="y" position={[s * (w / 2), h / 2, 0]} />)}
      {shelves.map((y) => <Block key={y} size={[w - 0.02, 0.024, d - 0.01]} r={0.005} m="oak" position={[0, y, 0]} />)}
      <Block size={[w - 0.02, h - 0.05, 0.008]} r={0.002} m="oak" position={[0, h / 2, -d / 2 + 0.006]} />
      <Part geo={bookRow('s1', 0.5, 0.27, 3)} m="books" position={[-0.39, 1.182, 0.1]} />
      <Part geo={bookRow('s2', 0.36, 0.25, 9)} m="books" position={[0.02, 0.812, 0.1]} />
      <Part geo={bookRow('s3', 0.74, 0.29, 15)} m="books" position={[-0.38, 0.442, 0.1]} />
      <Block size={[0.34, 0.24, 0.25]} r={0.02} m="blanket" position={[-0.21, 0.2, 0.01]} />
      <Block size={[0.34, 0.24, 0.25]} r={0.02} m="linen" position={[0.2, 0.2, 0.01]} />
      {[-0.21, 0.2].map((x) => <Block key={x} size={[0.08, 0.02, 0.006]} r={0.003} m="walnut" position={[x, 0.25, 0.138]} />)}
      <group position={[0.26, 1.182, 0.02]}>
        <Part geo={lathe('vase', [[0.001, 0], [0.04, 0.002], [0.062, 0.05], [0.055, 0.11], [0.022, 0.16], [0.02, 0.2], [0.028, 0.215], [0.024, 0.213]])} m="ceramicRed" />
      </group>
      <group position={[-0.22, 0.812, 0]}>
        <Part geo={slab(0.2, 0.16, 0.016, 0.004)} m="walnut" position={[0, 0.082, -0.02]} rotation-x={-0.14} />
        <Part geo={slab(0.165, 0.125, 0.004, 0.002, 0.001)} m="accentWall" position={[0, 0.083, -0.009]} rotation-x={-0.14} />
        <Block size={[0.13, 0.03, 0.1]} m="paper" r={0.003} position={[0.02, 0.016, 0.07]} rotation-y={0.2} />
      </group>
      <TrailingPlant seed={5} position={[0.24, 1.552, 0.03]} drop={0.62} vines={7} />
      <Part geo={bookRow('s4', 0.3, 0.22, 27)} m="books" position={[-0.38, 1.552, 0.1]} />
    </group>
  );
}

/** Wandboard über dem Schreibtisch. */
export function WallShelf({ leds }: { leds: boolean }) {
  return (
    <group position={[-1.52, 1.72, -2.1]}>
      <Block size={[1.25, 0.03, 0.21]} r={0.006} m="oak" position={[0, 0, 0.105]} />
      {[-0.45, 0.45].map((x) => <group key={x}><Block size={[0.018, 0.14, 0.01]} r={0.003} m="blackMetal" position={[x, -0.08, 0.006]} /><Block size={[0.018, 0.008, 0.18]} r={0.003} m="blackMetal" position={[x, -0.019, 0.09]} /></group>)}
      <Part geo={bookRow('w1', 0.36, 0.23, 41)} m="books" position={[-0.58, 0.015, 0.18]} />
      <group position={[-0.08, 0.015, 0.1]}>
        {/* Alte Kamera */}
        <Block size={[0.13, 0.078, 0.05]} r={0.012} m="black" position={[0, 0.039, 0]} />
        <Block size={[0.126, 0.02, 0.046]} r={0.006} m="steel" position={[0, 0.082, 0]} />
        <Rod radius={0.028} top={0.025} height={0.04} m="blackMetal" rotation-x={Math.PI / 2} position={[0.012, 0.038, 0.04]} />
        <Rod radius={0.02} height={0.004} m="smokedGlass" rotation-x={Math.PI / 2} position={[0.012, 0.038, 0.061]} />
        <Rod radius={0.008} height={0.012} m="steel" position={[-0.045, 0.097, 0]} />
      </group>
      <TrailingPlant seed={12} position={[0.42, 0.015, 0.1]} drop={0.26} vines={6} />
      <Block size={[0.075, 0.1, 0.075]} r={0.01} m="ceramic" position={[0.18, 0.065, 0.1]} rotation-y={0.4} />
      {leds && <mesh position={[0, -0.02, 0.02]}><boxGeometry args={[1.2, 0.006, 0.01]} /><meshStandardMaterial color="#000" emissive="#ff9a5c" emissiveIntensity={4} /></mesh>}
    </group>
  );
}

export function ArtPrints() {
  const prints = useMemo(() => [0, 1, 2].map((v) => new THREE.MeshStandardMaterial({ map: artPrint(v), roughness: 0.85 })), []);
  const layout: [number, number, number][] = [[1.62, 1.72, 0.3], [1.98, 1.84, 0.3], [2.3, 1.68, 0.24]];
  return (
    <group position={[0, 0, -2.1]}>
      {layout.map(([x, y, w], i) => (
        <group key={i} position={[x, y, 0.014]}>
          <Block size={[w, w * 1.38, 0.022]} r={0.003} m={i === 1 ? 'blackMetal' : 'oak'} grain="y" />
          <mesh position={[0, 0, 0.0118]} material={prints[i]} receiveShadow><planeGeometry args={[w - 0.03, w * 1.38 - 0.03]} /></mesh>
        </group>
      ))}
    </group>
  );
}

/** Umzugskartons der Startphase. Sie verschwinden, sobald ein Teppich liegt. */
export function MovingBoxes() {
  const flap = cached('flap', () => rounded(0.4, 0.006, 0.17, 0.002).clone());
  return (
    <group position={[-1.35, 0, 1.45]} rotation-y={0.25}>
      <Block size={[0.5, 0.34, 0.38]} r={0.006} m="cardboard" position={[0, 0.17, 0]} />
      <Block size={[0.06, 0.004, 0.385]} r={0.001} m="tape" position={[0, 0.341, 0]} />
      <group position={[0.03, 0.342, 0.01]} rotation-y={-0.22}>
        <Block size={[0.4, 0.26, 0.32]} r={0.005} m="cardboard" position={[0, 0.13, 0]} />
        <Part geo={flap} m="cardboard" position={[0, 0.285, 0.225]} rotation-x={-0.45} />
        <Part geo={flap} m="cardboard" position={[0, 0.285, -0.225]} rotation-x={0.5} />
        <Part geo={bookRow('box', 0.32, 0.2, 77)} m="books" position={[-0.16, 0.12, 0.08]} />
      </group>
      <group position={[0.62, 0, 0.1]} rotation-y={0.5}>
        <Block size={[0.42, 0.3, 0.34]} r={0.006} m="cardboard" position={[0, 0.15, 0]} />
        <Block size={[0.05, 0.004, 0.345]} r={0.001} m="tape" position={[0, 0.301, 0]} />
        <Part geo={tube('coil', Array.from({ length: 26 }, (_, i) => [Math.cos(i * 0.9) * 0.07, 0.306 + i * 0.0012, Math.sin(i * 0.9) * 0.07]), 0.004, 160, 6)} m="black" />
      </group>
    </group>
  );
}
