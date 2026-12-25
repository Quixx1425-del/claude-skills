import * as THREE from 'three';

interface Key { h: number; sun: string; power: number; sky: string; horizon: string; fill: number; back: string; lamps: number }
/** Tagesverlauf in Stützpunkten; dazwischen wird interpoliert. lamps = 1 heißt: Lampen sind an. */
const KEYS: Key[] = [
  { h: 0, sun: '#7f98c9', power: 0.5, sky: '#0a1322', horizon: '#1e2a3f', fill: 0.34, back: '#161a1c', lamps: 1 },
  { h: 5.5, sun: '#8f9fc4', power: 0.5, sky: '#1b2a45', horizon: '#6a5e6e', fill: 0.36, back: '#23272b', lamps: 1 },
  { h: 7, sun: '#ffc48a', power: 6, sky: '#6f9cc4', horizon: '#f3c9a0', fill: 0.62, back: '#a59c8c', lamps: 0.3 },
  { h: 9, sun: '#ffe6c4', power: 10, sky: '#4f97d6', horizon: '#cfe3ec', fill: 0.92, back: '#d3cfc2', lamps: 0 },
  { h: 13, sun: '#fff3e0', power: 11, sky: '#3f8dd4', horizon: '#cde4f0', fill: 1, back: '#d9d6ca', lamps: 0 },
  { h: 17, sun: '#ffd2a0', power: 9.5, sky: '#5f93c4', horizon: '#f2cfa4', fill: 0.78, back: '#c9bda8', lamps: 0.1 },
  { h: 19, sun: '#ff9a55', power: 6, sky: '#4a5f8a', horizon: '#f19a63', fill: 0.42, back: '#5f5852', lamps: 0.8 },
  { h: 20.5, sun: '#a58bb0', power: 0.8, sky: '#25304f', horizon: '#74606a', fill: 0.36, back: '#2a2a2c', lamps: 1 },
  { h: 22, sun: '#7f98c9', power: 0.5, sky: '#0d1728', horizon: '#26324a', fill: 0.34, back: '#181c1e', lamps: 1 },
  { h: 24, sun: '#7f98c9', power: 0.5, sky: '#0a1322', horizon: '#1e2a3f', fill: 0.34, back: '#161a1c', lamps: 1 },
];
const parsed = KEYS.map((k) => ({ ...k, sun: new THREE.Color(k.sun), sky: new THREE.Color(k.sky), horizon: new THREE.Color(k.horizon), back: new THREE.Color(k.back) }));

export function createDaylight() {
  return { sun: new THREE.Color(), sky: new THREE.Color(), horizon: new THREE.Color(), back: new THREE.Color(), power: 0, fill: 0, lamps: 0, angle: 0 };
}
export type Daylight = ReturnType<typeof createDaylight>;

export function sampleDaylight(minutes: number, out: Daylight) {
  const h = (minutes / 60) % 24;
  const i = Math.max(0, parsed.findIndex((k) => k.h > h) - 1);
  const a = parsed[i]; const b = parsed[i + 1]; const t = (h - a.h) / (b.h - a.h);
  out.sun.lerpColors(a.sun, b.sun, t); out.sky.lerpColors(a.sky, b.sky, t); out.horizon.lerpColors(a.horizon, b.horizon, t); out.back.lerpColors(a.back, b.back, t);
  out.power = THREE.MathUtils.lerp(a.power, b.power, t); out.fill = THREE.MathUtils.lerp(a.fill, b.fill, t); out.lamps = THREE.MathUtils.lerp(a.lamps, b.lamps, t);
  out.angle = THREE.MathUtils.clamp((h - 13) / 7, -1, 1);
  return out;
}
/** Vom Lichtsystem pro Bild aktualisiert, von Fenster und Lampen gelesen. */
export const daylight = createDaylight();
