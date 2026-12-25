import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Slot } from '@/engine/types';
import { useGame } from '@/store/game';
import { cached, lathe, latheHard, rounded, slab, tube } from '../geometry';
import { mat } from '../materials';
import { Block, Part, Rod } from '../parts';
import { createScreen, drawScreen, type ScreenKind } from '../screens';

export const DESK = { x: -1.35, z: -1.7, top: 0.745 };

function useScreen(kind: ScreenKind) {
  const { material, canvas, texture } = useMemo(() => {
    const s = createScreen();
    return { ...s, material: new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveMap: s.texture, emissiveIntensity: 0.95, roughness: 0.6 }) };
  }, []);
  useEffect(() => {
    const draw = () => { drawScreen(canvas, kind, useGame.getState().game); texture.needsUpdate = true; };
    draw(); void document.fonts?.ready.then(draw);
    const t = setInterval(draw, 1000);
    return () => { clearInterval(t); };
  }, [canvas, texture, kind]);
  return material;
}

function Desk({ oak }: { oak: boolean }) {
  if (!oak) return (
    <group>
      <Block size={[1.2, 0.028, 0.6]} r={0.006} m="pine" position={[0, 0.731, 0]} />
      <Block size={[1.08, 0.07, 0.018]} r={0.004} m="pine" position={[0, 0.68, 0.24]} />
      <Block size={[1.08, 0.07, 0.018]} r={0.004} m="pine" position={[0, 0.68, -0.24]} />
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => <Block key={`${x}${z}`} size={[0.044, 0.717, 0.044]} r={0.006} m="pine" grain="y" position={[x * 0.555, 0.3585, z * 0.255]} />)}
      <Block size={[0.07, 0.008, 0.07]} r={0.002} m="cardboard" position={[0.555, 0.004, 0.255]} />
    </group>
  );
  return (
    <group>
      <Block size={[1.7, 0.034, 0.74]} r={0.01} m="oak" position={[0, 0.728, 0]} />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.76, 0, 0]}>
          {[-0.31, 0.31].map((z) => <Block key={z} size={[0.04, 0.7, 0.04]} r={0.005} m="blackMetal" position={[0, 0.355, z]} />)}
          <Block size={[0.04, 0.04, 0.62]} r={0.005} m="blackMetal" position={[0, 0.02, 0]} />
          <Block size={[0.04, 0.03, 0.62]} r={0.005} m="blackMetal" position={[0, 0.694, 0]} />
        </group>
      ))}
      <Block size={[1.5, 0.05, 0.03]} r={0.005} m="blackMetal" position={[0, 0.62, -0.3]} />
      <Block size={[1, 0.06, 0.1]} r={0.008} m="blackMetal" position={[0.1, 0.665, -0.24]} />
      <group position={[-0.5, 0.34, 0]}>
        <Block size={[0.4, 0.56, 0.54]} r={0.01} m="lacquer" />
        {[0.18, 0.01, -0.17].map((y) => <group key={y}><Block size={[0.385, 0.16, 0.012]} r={0.004} m="lacquer" position={[0, y, 0.274]} /><Block size={[0.12, 0.01, 0.018]} r={0.004} m="brass" position={[0, y + 0.05, 0.286]} /></group>)}
        {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => <Rod key={`${x}${z}`} radius={0.022} height={0.022} m="black" rotation-z={Math.PI / 2} position={[x * 0.16, -0.316, z * 0.22]} />)}
      </group>
    </group>
  );
}

function Monitor({ kind, ...props }: { kind: ScreenKind; position: [number, number, number]; rotation?: [number, number, number] }) {
  const screen = useScreen(kind);
  return (
    <group {...props}>
      <Part geo={slab(0.24, 0.19, 0.012, 0.03, 0.003)} m="graphite" rotation-x={-Math.PI / 2} position={[0, 0.006, -0.03]} />
      <Block size={[0.05, 0.34, 0.024]} r={0.01} m="graphite" position={[0, 0.17, -0.075]} rotation-x={0.04} />
      <Rod radius={0.032} height={0.03} m="blackMetal" rotation-x={Math.PI / 2} position={[0, 0.31, -0.055]} />
      <group position={[0, 0.34, 0]} rotation-x={-0.05}>
        <Part geo={slab(0.612, 0.362, 0.014, 0.008, 0.003)} m="black" />
        <Part geo={slab(0.36, 0.22, 0.03, 0.03, 0.008)} m="graphite" position={[0, -0.01, -0.02]} />
        <mesh material={screen} position={[0, 0.004, 0.0076]}><planeGeometry args={[0.598, 0.336]} /></mesh>
        <mesh position={[0.28, -0.1735, 0.0078]}><circleGeometry args={[0.0018, 12]} /><meshBasicMaterial color="#8ff0c0" /></mesh>
      </group>
    </group>
  );
}

function Laptop(props: { position: [number, number, number]; rotation?: [number, number, number] }) {
  const screen = useScreen('desk');
  return (
    <group {...props}>
      <Part geo={slab(0.36, 0.25, 0.026, 0.014, 0.005)} m="greyPlastic" rotation-x={-Math.PI / 2} position={[0, 0.015, 0]} />
      <Block size={[0.32, 0.003, 0.125]} r={0.001} m="black" position={[0, 0.028, -0.035]} />
      <Keys cols={14} rows={5} pitch={0.0222} position={[0, 0.03, -0.035]} dark />
      <Block size={[0.09, 0.002, 0.055]} r={0.001} m="graphite" position={[0, 0.0285, 0.075]} />
      {[-0.12, 0.12].map((x) => <Rod key={x} radius={0.008} height={0.05} m="graphite" rotation-z={Math.PI / 2} position={[x, 0.03, -0.121]} />)}
      <group position={[0, 0.03, -0.122]} rotation-x={-0.3}>
        <Part geo={slab(0.36, 0.236, 0.012, 0.012, 0.003)} m="greyPlastic" position={[0, 0.12, 0]} />
        <Part geo={slab(0.35, 0.226, 0.003, 0.008, 0.001)} m="black" position={[0, 0.12, 0.006]} />
        <mesh material={screen} position={[0, 0.123, 0.0082]}><planeGeometry args={[0.322, 0.181]} /></mesh>
        <Block size={[0.03, 0.022, 0.001]} r={0.0004} m="sticky" position={[0.13, 0.19, -0.0066]} />
      </group>
    </group>
  );
}

/** Tasten als eine Instanz-Gruppe, letzte Reihe mit Leertaste. */
function Keys({ cols, rows, pitch, dark, ...props }: { cols: number; rows: number; pitch: number; dark?: boolean; position: [number, number, number]; rotation?: [number, number, number] }) {
  const matrices = useMemo(() => {
    const m: THREE.Matrix4[] = []; const q = new THREE.Quaternion();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const z = (r - (rows - 1) / 2) * pitch; const x = (c - (cols - 1) / 2) * pitch;
      if (r === rows - 1 && c > 3 && c < cols - 4) { if (c === 4) m.push(new THREE.Matrix4().compose(new THREE.Vector3(((cols / 2 - 0.5) - (cols - 1) / 2) * pitch, 0, z), q, new THREE.Vector3((cols - 8) * 1.09, 1, 1))); continue; }
      m.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(1, 1, 1)));
    }
    return m;
  }, [cols, rows, pitch]);
  const h = dark ? 0.003 : 0.008;
  return (
    <group {...props}>
      <instancedMesh args={[rounded(pitch * 0.86, h, pitch * 0.86, h * 0.35), mat(dark ? 'graphite' : 'keycap'), matrices.length]} castShadow receiveShadow ref={(im) => { if (im) { matrices.forEach((x, i) => im.setMatrixAt(i, x)); im.instanceMatrix.needsUpdate = true; } }} />
    </group>
  );
}

function KeyboardAndMouse() {
  return (
    <group>
      <Block size={[0.72, 0.004, 0.3]} r={0.0018} m="meshFabric" position={[0.08, 0.002, 0.18]} />
      <group position={[-0.05, 0.004, 0.18]}>
        <Block size={[0.33, 0.018, 0.122]} r={0.006} m="graphite" position={[0, 0.011, 0]} rotation-x={0.05} />
        <Keys cols={15} rows={5} pitch={0.0205} position={[0, 0.0235, 0]} rotation={[0.05, 0, 0]} />
        <Block size={[0.0175, 0.009, 0.0175]} r={0.003} m="ceramicRed" position={[-0.1435, 0.0265, -0.041]} rotation-x={0.05} />
      </group>
      <group position={[0.26, 0.004, 0.19]} rotation-y={-0.12}>
        <mesh material={mat('graphite')} scale={[0.031, 0.02, 0.054]} position={[0, 0.013, 0]} castShadow><sphereGeometry args={[1, 32, 20]} /></mesh>
        <Rod radius={0.007} height={0.005} m="ceramicRed" rotation-z={Math.PI / 2} position={[0, 0.03, -0.026]} />
      </group>
    </group>
  );
}

const fanBlades = () => cached('fan', () => {
  const s = new THREE.Shape();
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; s.moveTo(Math.cos(a) * 0.012, Math.sin(a) * 0.012); s.quadraticCurveTo(Math.cos(a + 0.15) * 0.035, Math.sin(a + 0.15) * 0.035, Math.cos(a + 0.55) * 0.05, Math.sin(a + 0.55) * 0.05); s.lineTo(Math.cos(a + 0.95) * 0.05, Math.sin(a + 0.95) * 0.05); s.quadraticCurveTo(Math.cos(a + 0.6) * 0.03, Math.sin(a + 0.6) * 0.03, Math.cos(a + 0.7) * 0.012, Math.sin(a + 0.7) * 0.012); }
  return new THREE.ShapeGeometry(s, 6);
});
const glow = (color: string, power: number) => new THREE.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: power });

function Fan({ ring, ...props }: { ring: THREE.Material; position: [number, number, number]; rotation?: [number, number, number] }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.z -= dt * 7; });
  return (
    <group {...props}>
      <mesh material={ring}><torusGeometry args={[0.055, 0.0032, 10, 48]} /></mesh>
      <mesh material={mat('black')}><torusGeometry args={[0.06, 0.0045, 8, 48]} /></mesh>
      <mesh ref={ref} geometry={fanBlades()} material={ring} scale={0.98} />
      <Rod radius={0.014} height={0.01} m="black" rotation-x={Math.PI / 2} />
    </group>
  );
}

/** Tower mit Glasseite, Mainboard, Grafikkarte und drehenden Lüftern. */
function Tower({ pro, ...props }: { pro: boolean; position: [number, number, number] }) {
  const ring = useMemo(() => glow(pro ? '#ffb27a' : '#7fd0c4', pro ? 1.5 : 1.1), [pro]);
  const w = 0.2; const h = 0.42; const d = 0.4; const shell = pro ? 'lacquer' : 'black';
  return (
    <group {...props}>
      <Block size={[w, 0.014, d]} r={0.006} m={shell} position={[0, h - 0.007, 0]} />
      <Block size={[w, 0.02, d]} r={0.006} m={shell} position={[0, 0.022, 0]} />
      <Block size={[0.01, h - 0.03, d]} r={0.004} m={shell} position={[-w / 2 + 0.005, h / 2, 0]} />
      <Block size={[w - 0.012, h - 0.03, 0.008]} r={0.003} m="black" position={[0, h / 2, -d / 2 + 0.006]} />
      <Block size={[w, h - 0.03, 0.012]} r={0.005} m={shell} position={[0, h / 2, d / 2 - 0.006]} />
      {[-1, 1].map((x) => [-1, 1].map((z) => <Rod key={`${x}${z}`} radius={0.014} height={0.012} m="black" position={[x * 0.075, 0.006, z * 0.16]} />))}
      <mesh material={ring} position={[0, h - 0.035, d / 2 + 0.0004]} rotation-x={0}><circleGeometry args={[0.005, 20]} /></mesh>
      <Block size={[0.004, 0.27, 0.25]} r={0.001} m="board" position={[-w / 2 + 0.014, 0.25, -0.05]} />
      <Block size={[0.045, 0.045, 0.24]} r={0.006} m="graphite" position={[-0.03, 0.2, -0.045]} />
      <mesh material={ring} position={[-0.007, 0.2, -0.045]}><boxGeometry args={[0.001, 0.004, 0.18]} /></mesh>
      {[0, 1, 2, 3].map((i) => <group key={i}><Block size={[0.032, 0.1, 0.005]} r={0.001} m="graphite" position={[-0.07, 0.31, 0.025 + i * 0.011]} /><mesh material={ring} position={[-0.052, 0.31, 0.025 + i * 0.011]}><boxGeometry args={[0.002, 0.1, 0.004]} /></mesh></group>)}
      <Block size={[w - 0.03, 0.075, d - 0.03]} r={0.004} m="black" position={[0, 0.07, 0]} />
      <Fan ring={ring} position={[-0.04, 0.32, -0.08]} rotation={[0, Math.PI / 2, 0]} />
      {[0.17, 0.3].map((y) => <Fan key={y} ring={ring} position={[0.01, y, d / 2 - 0.03]} />)}
      {pro && <><Part geo={tube('loop1', [[-0.03, 0.34, -0.07], [0.02, 0.38, -0.04], [0.02, 0.385, 0.05], [0, 0.35, 0.13]], 0.005, 40, 10)} m="ceramicRed" /><Part geo={tube('loop2', [[-0.03, 0.3, -0.07], [0.03, 0.29, 0], [0.03, 0.26, 0.08], [0, 0.25, 0.13]], 0.005, 40, 10)} m="ceramicRed" /></>}
      <mesh material={mat('smokedGlass')} position={[w / 2 - 0.002, h / 2, 0]} rotation-y={Math.PI / 2}><planeGeometry args={[d - 0.014, h - 0.045]} /></mesh>
    </group>
  );
}

export const LAMP_HEAD: [number, number, number] = [0.2, 0.47, 0.13];
function DeskLamp({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <Block size={[0.05, 0.05, 0.055]} r={0.008} m="blackMetal" position={[0, 0.008, 0]} />
      <Rod radius={0.009} height={0.05} m="brass" position={[0, 0.05, 0]} />
      <Part geo={tube('dl1', [[0, 0.07, 0], [-0.06, 0.38, -0.02]], 0.0055, 4, 10)} m="blackMetal" />
      <Part geo={tube('dl2', [[-0.06, 0.38, -0.02], [0.17, 0.52, 0.11]], 0.0055, 4, 10)} m="blackMetal" />
      {[[0, 0.07, 0], [-0.06, 0.38, -0.02]].map((p, i) => <mesh key={i} material={mat('brass')} position={p as [number, number, number]} castShadow><sphereGeometry args={[0.012, 20, 14]} /></mesh>)}
      <group position={LAMP_HEAD} rotation={[0.25, 0, 0.12]}>
        <Part geo={latheHard('dlshade', [[0.018, 0.06], [0.03, 0.05], [0.068, -0.03], [0.066, -0.031], [0.024, 0.046]], 40)} m="ceramicRed" noShadow />
        <mesh position={[0, -0.005, 0]}><sphereGeometry args={[0.02, 20, 14]} /><meshStandardMaterial color="#fff2d8" emissive="#ffc988" emissiveIntensity={3} /></mesh>
      </group>
    </group>
  );
}

function DeskItems({ x }: { x: number }) {
  return (
    <group>
      <group position={[x, 0, 0.17]}>
        <Part geo={lathe('mug', [[0.001, 0.001], [0.034, 0.001], [0.039, 0.012], [0.04, 0.085], [0.0385, 0.09], [0.036, 0.086], [0.035, 0.05]])} m="ceramic" />
        <Rod radius={0.036} height={0.002} m="coffee" position={[0, 0.074, 0]} />
        <mesh material={mat('ceramic')} position={[0.046, 0.047, 0]} castShadow><torusGeometry args={[0.021, 0.0052, 12, 28]} /></mesh>
      </group>
      <group position={[x - 0.03, 0, 0.02]} rotation-y={0.3}>
        <Block size={[0.105, 0.012, 0.15]} r={0.003} m="accentWall" position={[0, 0.006, 0]} />
        <Rod radius={0.0038} height={0.14} m="brass" rotation={[Math.PI / 2, 0, 0.5]} position={[0.01, 0.016, 0]} />
      </group>
      <Block size={[0.05, 0.008, 0.05]} r={0.001} m="sticky" position={[x + 0.07, 0.004, 0.07]} rotation-y={-0.2} />
    </group>
  );
}

/** Der Arbeitsplatz baut sich aus dem auf, was der Spieler besitzt und aufgestellt hat. */
export function Workplace({ setup }: { setup: Partial<Record<Slot, string>> }) {
  const oak = setup.desk === 'desk-oak'; const half = oak ? 0.85 : 0.6;
  const laptop = setup.computer === 'laptop'; const one = !!setup.monitor1; const two = !!setup.monitor2 && !laptop;
  const left = two ? -0.31 : laptop && one ? -0.2 : 0; const shift = oak && !laptop ? -0.07 : 0;
  const towerX = oak ? 0.72 : 0.76; const towerY = oak ? DESK.top : 0;
  return (
    <group position={[DESK.x, 0, DESK.z]}>
      <Desk oak={oak} />
      <group position={[0, DESK.top, 0]}>
        {one && <Monitor kind={two ? 'market' : 'desk'} position={[left + shift, 0, -0.16]} rotation={[0, two ? 0.14 : 0, 0]} />}
        {two && <Monitor kind="desk" position={[0.31 + shift, 0, -0.16]} rotation={[0, -0.14, 0]} />}
        {laptop && <Laptop position={one ? [0.36, 0, 0.02] : [0, 0, 0.02]} rotation={[0, one ? -0.35 : 0, 0]} />}
        {one && <KeyboardAndMouse />}
        <DeskLamp position={[-half + 0.012, 0, -0.18]} />
        <DeskItems x={laptop && !one ? 0.42 : oak ? 0.56 : 0.5} />
      </group>
      {!laptop && <Tower pro={setup.computer === 'workstation'} position={[towerX, towerY, -0.06]} />}
      <Part geo={tube(`cable${oak}`, [[0.1, 0.72, -0.31], [0.15, 0.4, -0.36], [0.45, 0.14, -0.35], [0.7, 0.12, -0.36], [0.93, 0.3, -0.385]], 0.0042, 80, 7)} m="black" />
      <Part geo={tube(`cable2${oak}`, [[-0.05, 0.72, -0.31], [0, 0.3, -0.37], [0.35, 0.06, -0.33], [0.75, 0.05, -0.35], [0.93, 0.29, -0.383]], 0.0035, 80, 7)} m="trim" />
      {setup.leds && <mesh position={[0, 0.7, -0.345]}><boxGeometry args={[half * 1.8, 0.008, 0.008]} /><meshStandardMaterial color="#000" emissive="#ff9a5c" emissiveIntensity={4} /></mesh>}
    </group>
  );
}
