import { AdaptiveDpr } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SHOWCASE } from '@/engine/hardware';
import { useGame } from '@/store/game';
import { useSettings } from '@/store/settings';
import { useUi } from '@/store/ui';
import { CameraRig } from './CameraRig';
import { Hotspots } from './Hotspots';
import { Lighting } from './Lighting';
import { Room } from './Room';


/** Weicher Bodenschatten unter dem Raummodell. */
function GroundShadow() {
  const material = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'varying vec2 vP; void main(){ vec2 q = max(abs(vP) - vec2(2.35,1.95), 0.); float d = length(q); gl_FragColor = vec4(vec3(.02,.018,.015), .55 * exp(-d * 1.9)); }',
  }), []);
  return <mesh rotation-x={-Math.PI / 2} position={[-0.05, -0.245, -0.05]} material={material}><planeGeometry args={[14, 14]} /></mesh>;
}

function Effects() {
  const quality = useSettings((s) => s.quality);
  if (quality === 'niedrig') return null;
  const high = quality === 'hoch';
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={0.42} distanceFalloff={0.9} intensity={high ? 2.6 : 2.1} quality={high ? 'medium' : 'performance'} halfRes={!high} color="#1a100a" />
      <Bloom mipmapBlur intensity={0.42} luminanceThreshold={1} luminanceSmoothing={0.25} radius={0.7} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <Vignette offset={0.28} darkness={0.42} />
      <SMAA />
    </EffectComposer>
  );
}

export function Scene() {
  const placed = useGame((s) => s.game?.placed);
  const quality = useSettings((s) => s.quality);
  const covered = useUi((s) => s.computerOpen);
  const labels = useRef<HTMLDivElement>(null!);
  const setup = placed ?? SHOWCASE;
  return (
    <>
    <div ref={labels} className="pointer-events-none absolute inset-0 z-[1] [&_button]:pointer-events-auto" />
    <Canvas key={quality === 'niedrig' ? 'plain' : 'fx'} shadows={{ type: THREE.PCFShadowMap, autoUpdate: false }} frameloop={covered ? 'never' : 'always'} dpr={quality === 'hoch' ? [1, 1.75] : quality === 'mittel' ? [1, 1.25] : 1}
      camera={{ fov: 34, near: 0.05, far: 60, position: [4.7, 3.35, 5.1] }} gl={{ antialias: quality === 'niedrig', powerPreference: 'high-performance', toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1 }}>
      <Lighting setup={setup} />
      <Room setup={setup} />
      <GroundShadow />
      <Hotspots labels={labels} />
      <CameraRig setup={setup} />
      <Effects />
      <AdaptiveDpr />
    </Canvas>
    </>
  );
}
