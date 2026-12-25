import { Environment, Lightformer } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { minuteOfDay } from '@/engine/core';
import type { Slot } from '@/engine/types';
import { useGame } from '@/store/game';
import { useSettings } from '@/store/settings';
import { createDaylight, daylight, sampleDaylight } from './daylight';
import { ROOM, WINDOW } from './furniture/Shell';
import { DESK, LAMP_HEAD } from './furniture/Workplace';

RectAreaLightUniformsLib.init();
const MENU_TIME = 19.35 * 60;

/** Tageslicht, Lampen und Hintergrund. Schatten werden nur neu berechnet, wenn sich die Sonne merklich bewegt. */
export function Lighting({ setup }: { setup: Partial<Record<Slot, string>> }) {
  const { scene, gl } = useThree();
  const quality = useSettings((s) => s.quality);
  const sun = useRef<THREE.DirectionalLight>(null); const area = useRef<THREE.RectAreaLight>(null);
  const spot = useRef<THREE.SpotLight>(null); const night = useRef<THREE.PointLight>(null); const floor = useRef<THREE.PointLight>(null);
  const screen = useRef<THREE.PointLight>(null); const leds = useRef<THREE.PointLight>(null); const bounce = useRef<THREE.PointLight>(null);
  const target = useMemo(() => createDaylight(), []);
  const state = useMemo(() => ({ shown: -1, shadowAngle: 9, background: new THREE.Color(), setup, frame: 0 }), []); // eslint-disable-line react-hooks/exhaustive-deps
  const oak = setup.desk === 'desk-oak'; const lampX = DESK.x - (oak ? 0.85 : 0.6) + LAMP_HEAD[0];

  useFrame((_, dt) => {
    const game = useGame.getState().game;
    const wanted = game ? minuteOfDay(game.time) : MENU_TIME;
    // Die Uhr springt in Zehnerschritten, das Licht läuft weich hinterher (auch über Mitternacht).
    if (state.shown < 0) state.shown = wanted;
    let delta = wanted - state.shown; if (delta < -720) delta += 1440; if (delta > 720) delta -= 1440;
    state.shown = (state.shown + delta * Math.min(1, dt * 1.8) + 1440) % 1440;
    sampleDaylight(state.shown, target); Object.assign(daylight, target);
    const d = daylight;
    sun.current!.color.copy(d.sun); sun.current!.intensity = d.power; sun.current!.position.set(1.7 - d.angle * 2.6, 4.3 - Math.abs(d.angle) * 1.1, -6.2);
    area.current!.color.copy(d.horizon).lerp(d.sky, 0.35); area.current!.intensity = 1.2 + d.power * 0.9;
    spot.current!.intensity = d.lamps * 3.6; night.current!.intensity = d.lamps * 0.9;
    if (floor.current) floor.current.intensity = d.lamps * 3.4;
    if (leds.current) leds.current.intensity = 0.12 + d.lamps * 0.3;
    screen.current!.intensity = 0.25 + d.lamps * 0.35;
    bounce.current!.color.copy(d.sun); bounce.current!.intensity = d.power * 0.26;
    scene.environmentIntensity = d.fill;
    state.background.copy(d.back); (scene.background as THREE.Color | null)?.copy(state.background);
    if (Math.abs(d.angle - state.shadowAngle) > 0.012 || state.setup !== setup || state.frame < 4) {
      state.frame = state.setup !== setup ? 0 : state.frame + 1;
      state.shadowAngle = d.angle; state.setup = setup; gl.shadowMap.needsUpdate = true;
    }
  });

  const size = quality === 'hoch' ? 2048 : 1024;
  return (
    <>
      <color attach="background" args={['#5f5852']} />
      <Environment frames={1} resolution={128}>
        <color attach="background" args={['#6f6a62']} />
        <Lightformer form="rect" intensity={2.6} color="#fff1dd" position={[0, 5, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} />
        <Lightformer form="rect" intensity={3} color="#dfeaf5" position={[0, 1.5, -6]} scale={[5, 3, 1]} />
        <Lightformer form="rect" intensity={1.1} color="#ffe3c2" position={[6, 2, 4]} rotation-y={-2.2} scale={[4, 4, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#6d4a30" position={[0, -4, 0]} rotation-x={-Math.PI / 2} scale={[9, 9, 1]} />
      </Environment>
      <directionalLight ref={sun} castShadow={quality !== 'niedrig'} key={size} shadow-mapSize={[size, size]} shadow-bias={-0.0004} shadow-normalBias={0.012} shadow-radius={3.5} target-position={[0.35, 0.2, 0]}>
        <orthographicCamera attach="shadow-camera" args={[-4, 4, 4, -4, 1, 14]} />
      </directionalLight>
      <rectAreaLight ref={area} width={WINDOW.w} height={WINDOW.h} position={[WINDOW.x, WINDOW.y, -ROOM.d / 2 + 0.02]} rotation-y={Math.PI} />
      <pointLight ref={bounce} position={[0.6, 0.5, 0.3]} distance={5} decay={1.6} />
      <spotLight ref={spot} color="#ffc98f" position={[lampX, DESK.top + LAMP_HEAD[1] - 0.02, DESK.z - 0.18 + LAMP_HEAD[2]]} angle={1.05} penumbra={0.8} distance={3.2} decay={1.7} castShadow={quality === 'hoch'} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.01} shadow-camera-near={0.05}>
        <object3D attach="target" position={[0.3, -1, 0.25]} />
      </spotLight>
      <pointLight ref={night} color="#ffb066" position={[0.64, 0.78, -1.78]} distance={3.4} decay={1.7} />
      {setup.lamp && <pointLight ref={floor} color="#ffbe7d" position={[-1.81, 1.52, 1.46]} distance={5} decay={1.6} />}
      {setup.leds && <pointLight ref={leds} color="#ff9a5c" position={[-1.45, 1.45, -1.72]} distance={2.2} decay={1.6} />}
      <pointLight ref={screen} color="#bcd8dc" position={[DESK.x, 1.1, DESK.z + 0.35]} distance={1.9} decay={1.8} />
    </>
  );
}
