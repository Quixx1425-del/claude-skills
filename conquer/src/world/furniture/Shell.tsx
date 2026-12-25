import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { useSettings } from '@/store/settings';
import { daylight } from '../daylight';
import { boxUv, cached, curtain } from '../geometry';
import { mat } from '../materials';
import { Block, Part, Rod } from '../parts';
import { skyline } from '../textures';

export const ROOM = { w: 5, d: 4.2, h: 2.6, wall: 0.14 };
export const WINDOW = { x: 0.35, y: 1.57, w: 1.5, h: 1.26 };

const wallWithWindow = () => cached('windowWall', () => {
  const s = new THREE.Shape(); const { w, h, wall } = ROOM;
  s.moveTo(-w / 2 - wall, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2 - wall, h);
  const { x, y, w: ww, h: wh } = WINDOW; const hole = new THREE.Path();
  hole.moveTo(x - ww / 2, y - wh / 2); hole.lineTo(x - ww / 2, y + wh / 2); hole.lineTo(x + ww / 2, y + wh / 2); hole.lineTo(x + ww / 2, y - wh / 2);
  s.holes.push(hole);
  return boxUv(new THREE.ExtrudeGeometry(s, { depth: wall, bevelEnabled: false }));
});

/** Fensterblick: Der Sehstrahl trifft eine virtuelle Stadt in 40 m Entfernung. Kein Bild, sondern echte Parallaxe. */
function Skyline() {
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { city: { value: skyline() }, sky: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, night: { value: 0 }, time: { value: 0 } },
    vertexShader: 'varying vec3 vPos; void main(){ vec4 w = modelMatrix * vec4(position,1.); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform sampler2D city; uniform vec3 sky, horizon, sun; uniform float night, time; varying vec3 vPos;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
      void main(){
        vec3 dir = normalize(vPos - cameraPosition);
        vec2 hit = vPos.xy + dir.xy * (40. / max(.12, -dir.z));
        float up = hit.y + 14.;
        vec3 col = mix(horizon, sky, smoothstep(0., 34., up));
        float cloud = smoothstep(.52, .85, vnoise(hit * vec2(.05,.13) + time * .01) * .65 + vnoise(hit * vec2(.12,.3)) * .35);
        col = mix(col, mix(vec3(1.), sun, .35), cloud * .4 * (1. - night));
        vec4 b = texture2D(city, vec2(hit.x / 92. + .5, clamp(up / 23., .002, .998)));
        if (up < 23. && b.r > .5) {
          vec3 wall = mix(mix(sun, horizon, .4) * .3, horizon * .62, 1. - b.b);
          col = mix(wall, sky * .16, night * .85);
          col += step(.3, b.g) * mix(-wall * .35, vec3(1.5, .95, .45) * b.g, night);
        }
        gl_FragColor = vec4(col * mix(2.3, .8, night), 1.);
        #include <colorspace_fragment>
      }`,
  }), []);
  useFrame(({ clock }) => {
    const u = material.uniforms;
    u.sky.value.copy(daylight.sky); u.horizon.value.copy(daylight.horizon); u.sun.value.copy(daylight.sun);
    u.night.value = THREE.MathUtils.smoothstep(daylight.lamps, 0.4, 1); u.time.value = clock.elapsedTime;
  });
  return <mesh position={[WINDOW.x, WINDOW.y, -ROOM.d / 2 - ROOM.wall + 0.004]} material={material}><planeGeometry args={[WINDOW.w, WINDOW.h]} /></mesh>;
}

function Window() {
  const { x, y, w, h } = WINDOW; const z = -ROOM.d / 2 - 0.09; const f = 0.055;
  return (
    <group>
      <Skyline />
      <group position={[x, y, z]}>
        {[-1, 1].map((s) => <Block key={`h${s}`} size={[w, f, 0.06]} m="trim" position={[0, s * (h / 2 - f / 2), 0]} />)}
        {[-1, 0, 1].map((s) => <Block key={`v${s}`} size={[s ? f : 0.075, h, 0.06]} m="trim" position={[s * (w / 2 - f / 2), 0, s ? 0 : 0.004]} />)}
        <Block size={[0.014, 0.1, 0.02]} r={0.006} m="steel" position={[0.02, -0.05, 0.05]} />
        <mesh material={mat('glass')} position={[0, 0, 0.005]}><planeGeometry args={[w - 0.08, h - 0.08]} /></mesh>
      </group>
      <Block size={[w + 0.1, 0.035, 0.2]} r={0.01} m="trim" position={[x, y - h / 2 - 0.012, -ROOM.d / 2 - 0.01]} />
    </group>
  );
}

function Curtains() {
  const reduced = useSettings((s) => s.reducedMotion);
  const material = useMemo(() => {
    const m = mat('curtain').clone() as THREE.MeshPhysicalMaterial; const time = { value: 0 }; m.userData.time = time;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = time;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n float low = clamp(.5 - position.y / 2.2, 0., 1.); transformed.z += sin(uTime * .8 + position.x * 5.) * .014 * low * low;');
    };
    return m;
  }, []);
  useFrame(({ clock }) => { if (!reduced) material.userData.time.value = clock.elapsedTime; });
  const z = -ROOM.d / 2 + 0.17; const top = 2.4;
  return (
    <group>
      <Rod radius={0.012} height={2.3} m="blackMetal" rotation-z={Math.PI / 2} position={[WINDOW.x, top, z]} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={mat('blackMetal')} position={[WINDOW.x + s * 1.16, top, z]}><sphereGeometry args={[0.024, 20, 14]} /></mesh>
          <Block size={[0.02, 0.03, 0.14]} m="blackMetal" position={[WINDOW.x + s * 1.03, top, z - 0.07]} />
          <Part geo={curtain(`c${s}`, 0.5, 2.32, 6, s + 5)} m={material} position={[WINDOW.x + s * 0.86, top - 1.16, z]} />
          {Array.from({ length: 6 }, (_, i) => <mesh key={i} material={mat('blackMetal')} rotation-y={Math.PI / 2} position={[WINDOW.x + s * 0.86 - 0.21 + i * 0.084, top, z]}><torusGeometry args={[0.018, 0.0028, 8, 20]} /></mesh>)}
        </group>
      ))}
    </group>
  );
}

function Radiator() {
  return (
    <group position={[-0.05, 0.42, -ROOM.d / 2 + 0.085]}>
      {Array.from({ length: 9 }, (_, i) => <Block key={i} size={[0.05, 0.52, 0.075]} r={0.02} m="radiator" position={[-0.24 + i * 0.06, 0, 0]} />)}
      {[-1, 1].map((s) => <Rod key={s} radius={0.014} height={0.54} m="radiator" rotation-z={Math.PI / 2} position={[0, s * 0.2, 0]} />)}
      <Rod radius={0.009} height={0.18} m="steel" position={[-0.3, -0.3, 0]} />
      <Rod radius={0.02} top={0.024} height={0.05} m="trim" rotation-z={Math.PI / 2} position={[-0.32, -0.2, 0]} />
    </group>
  );
}

function Outlet({ position, rotation }: { position: [number, number, number]; rotation?: [number, number, number] }) {
  return (
    <group position={position} rotation={rotation}>
      <Block size={[0.082, 0.082, 0.01]} r={0.004} m="trim" />
      <Rod radius={0.026} height={0.004} m="wallCut" rotation-x={Math.PI / 2} position={[0, 0, 0.005]} />
    </group>
  );
}

/** Boden, Wände, Fenster. Zwei Seiten sind offen; unsichtbare Schattenwände halten das Sonnenlicht trotzdem draußen. */
export function Shell() {
  const { w, d, h, wall } = ROOM;
  return (
    <group>
      <Block size={[w, 0.04, d]} r={0.001} m="floor" position={[0, -0.02, 0]} noShadow />
      <Block size={[w + wall + 0.06, 0.2, d + wall + 0.06]} r={0.012} m="plinth" position={[-wall / 2, -0.142, -wall / 2]} />
      <Part geo={wallWithWindow()} m="wall" position={[0, 0, -d / 2 - wall]} />
      <Block size={[wall, h, d]} r={0.001} m="accentWall" position={[-w / 2 - wall / 2, h / 2, 0]} />
      <Block size={[w + wall, 0.012, wall]} r={0.002} m="wallCut" position={[-wall / 2, h + 0.004, -d / 2 - wall / 2]} noShadow />
      <Block size={[wall, 0.012, d]} r={0.002} m="wallCut" position={[-w / 2 - wall / 2, h + 0.004, 0]} noShadow />
      <Block size={[w, 0.085, 0.016]} r={0.005} m="trim" position={[0, 0.042, -d / 2 + 0.008]} />
      <Block size={[0.016, 0.085, d]} r={0.005} m="trim" position={[-w / 2 + 0.008, 0.042, 0]} />
      <mesh material={mat('shadowOnly')} castShadow position={[0, h + 0.05, 0]}><boxGeometry args={[w + 0.6, 0.05, d + 0.6]} /></mesh>
      <mesh material={mat('shadowOnly')} castShadow position={[w / 2 + 0.05, h / 2, 0]}><boxGeometry args={[0.05, h + 0.2, d + 0.6]} /></mesh>
      <Window />
      <Curtains />
      <Radiator />
      <Outlet position={[-0.42, 0.3, -d / 2 + 0.004]} />
      <Outlet position={[-w / 2 + 0.004, 1.08, 1.75]} rotation={[0, Math.PI / 2, 0]} />
    </group>
  );
}
