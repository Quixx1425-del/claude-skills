// Shared comic look: palette, toon materials with rim light + halftone dots, ink outlines.
import * as THREE from 'three';

export const PAL = {
  skyTop: 0x0b1030, skyLow: 0x35408c, fog: 0x1f2861, moon: 0xffe9b0,
  key: 0x9fb8ff, hemiSky: 0x4a5cc0, hemiGround: 0x1a1230, rim: 0x5cf2e0,
  eye: 0xffd23f, accent: 0xe8402a, ink: 0x0a0714,
  skin: 0x9fb39a, straw: 0xe0b354, shirt: 0xd9d2bd, pants: 0x5a4668,
  sack: 0xa9754a, bone: 0xf3e8c8, wood: 0x4a3350, grass: 0x3f6b5c
};

const ramp = new THREE.DataTexture(new Uint8Array([70, 150, 255]), 3, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;

// uDot = halftone cell size in device pixels (main.js scales it with the pixel ratio)
export const shared = { uRim: { value: new THREE.Color(PAL.rim) }, uDot: { value: 7 } };

/** Toon material. opts: rim 0..1, dots 0..1, outline (thickness, 0 = none), plus any MeshToonMaterial option. */
export function toon(color, { rim = 0.8, dots = 0.35, outline = 0.0035, ...rest } = {}) {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...rest });
  m.userData.outlineParameters = outline
    ? { thickness: outline, color: new THREE.Color(PAL.ink).toArray(), visible: true }
    : { visible: false };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, { uRimAmt: { value: rim }, uDots: { value: dots } });
    s.fragmentShader = 'uniform vec3 uRim; uniform float uDot, uRimAmt, uDots;\n' +
      s.fragmentShader.replace('#include <opaque_fragment>', `
      float lum = dot(outgoingLight, vec3(.3,.59,.11)) / max(dot(diffuseColor.rgb, vec3(.3,.59,.11)), .02);
      vec2 hp = mat2(.7071,-.7071,.7071,.7071) * gl_FragCoord.xy / uDot;
      float hd = length(fract(hp) - .5);
      float shade = 1. - smoothstep(.15, .75, lum);
      outgoingLight *= 1. - uDots * shade * step(hd, .34);
      float fr = 1. - saturate(dot(normalize(vViewPosition), normal));
      outgoingLight += uRim * uRimAmt * step(.66, fr) * smoothstep(.05, .35, normal.x);
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'comic-toon';
  return m;
}

/** Unlit flat colour (eyes, moon, glows). No outline unless asked. */
export function flat(color, { outline = 0, ...rest } = {}) {
  const m = new THREE.MeshBasicMaterial({ color, ...rest });
  m.userData.outlineParameters = outline
    ? { thickness: outline, color: new THREE.Color(PAL.ink).toArray(), visible: true }
    : { visible: false };
  return m;
}

/** Small deterministic random generator so the scene looks the same every time. */
export function rng(seed = 1) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
