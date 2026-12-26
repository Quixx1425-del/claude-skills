import { Color, Vector2, Vector3 } from 'three'
import { clamp, lerp } from '../core/hash'

/** Tageszeit → Licht. Alle Shader teilen sich dieselben Uniform-Objekte. */
export const U = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uSunDir: { value: new Vector3(0.4, 0.7, 0.3) },
  uSunCol: { value: new Color('#fff') },
  uTop: { value: new Color('#59b7d9') },
  uHorizon: { value: new Color('#dff3ee') },
  uDeep: { value: new Color('#1f9aa8') },
  uShallow: { value: new Color('#7fe0cf') },
  uCursor: { value: new Vector3(0, 0, 0) },
  uCenter: { value: new Vector2() },
}

export const env = {
  tropic: false, hour: 10.5, sunIntensity: 3, hemi: 1.2, hemiSky: new Color(), hemiGround: new Color(), dirty: true }

type Key = { t: number; sun: string; si: number; hs: string; hg: string; hi: number; top: string; hor: string; deep: string; shal: string; n: number }
const KEYS: Key[] = [
  { t: 0, sun: '#b9c8ff', si: 1.35, hs: '#8f9fd6', hg: '#5d6088', hi: 1.45, top: '#0e1a3f', hor: '#37508a', deep: '#0f2f55', shal: '#2f7f97', n: 1 },
  { t: 4.6, sun: '#b9c8ff', si: 0.8, hs: '#97a3d2', hg: '#696988', hi: 1.45, top: '#1c2c5c', hor: '#6d6f9f', deep: '#173a5e', shal: '#3d8a9c', n: 0.95 },
  { t: 5.4, sun: '#ffb08a', si: 0.05, hs: '#a99cc9', hg: '#7b6a80', hi: 1.35, top: '#4a63a0', hor: '#f3ad9b', deep: '#2d6b86', shal: '#6fb8b8', n: 0.7 },
  { t: 7, sun: '#ffd0a0', si: 2.3, hs: '#cfe0f2', hg: '#b59a90', hi: 1.35, top: '#7db8dc', hor: '#ffe0c4', deep: '#2f94a6', shal: '#8fe0d0', n: 0.12 },
  { t: 10, sun: '#fff0d6', si: 3.1, hs: '#d6efff', hg: '#b7b09c', hi: 1.45, top: '#4fb0dc', hor: '#dcf3ee', deep: '#189aa8', shal: '#7fe6d2', n: 0 },
  { t: 14, sun: '#fff3df', si: 3.2, hs: '#d6efff', hg: '#b7b09c', hi: 1.45, top: '#48a9dd', hor: '#dcf3f2', deep: '#1399ad', shal: '#7ae6d6', n: 0 },
  { t: 17.8, sun: '#ffc27a', si: 3, hs: '#e6d6dc', hg: '#b88f7c', hi: 1.25, top: '#6ba5cf', hor: '#ffd9a6', deep: '#2590a2', shal: '#9adcc2', n: 0.1 },
  { t: 19.4, sun: '#ff8d5c', si: 1.9, hs: '#c5a5c4', hg: '#96687a', hi: 1.2, top: '#5b6fb0', hor: '#ff9f78', deep: '#3a6f92', shal: '#d19a92', n: 0.55 },
  { t: 20.4, sun: '#e08080', si: 0.05, hs: '#a5a0d4', hg: '#74688c', hi: 1.5, top: '#2c3a7c', hor: '#c07a92', deep: '#254b78', shal: '#6a86a4', n: 0.88 },
  { t: 21.6, sun: '#b9c8ff', si: 1.2, hs: '#8f9fd6', hg: '#5d6088', hi: 1.45, top: '#12204c', hor: '#465a96', deep: '#12355c', shal: '#34839a', n: 1 },
  { t: 24, sun: '#b9c8ff', si: 1.35, hs: '#8f9fd6', hg: '#5d6088', hi: 1.45, top: '#0e1a3f', hor: '#37508a', deep: '#0f2f55', shal: '#2f7f97', n: 1 },
]
const c1 = new Color()
const c2 = new Color()

export function setHour(h: number) {
  const t = ((h % 24) + 24) % 24
  env.hour = t
  let i = 0
  while (i < KEYS.length - 2 && KEYS[i + 1].t < t) i++
  const a = KEYS[i]
  const b = KEYS[i + 1]
  const k = clamp((t - a.t) / (b.t - a.t))
  const col = (out: Color, p: string, q: string) => out.copy(c1.set(p)).lerp(c2.set(q), k)
  col(U.uSunCol.value, a.sun, b.sun)
  col(U.uTop.value, a.top, b.top)
  col(U.uHorizon.value, a.hor, b.hor)
  col(U.uDeep.value, a.deep, b.deep)
  col(U.uShallow.value, a.shal, b.shal)
  col(env.hemiSky, a.hs, b.hs)
  col(env.hemiGround, a.hg, b.hg)
  if (env.tropic) {
    // Goldriff: klareres, helleres Wasser und blauerer Himmel
    const day = 1 - lerp(a.n, b.n, k)
    U.uShallow.value.lerp(c1.set('#8ff5e0'), 0.6 * day)
    U.uDeep.value.lerp(c1.set('#08a6c9'), 0.65 * day)
    U.uTop.value.lerp(c1.set('#2f9fe6'), 0.45 * day)
  }
  env.sunIntensity = lerp(a.si, b.si, k)
  env.hemi = lerp(a.hi, b.hi, k) * 1.18
  U.uNight.value = lerp(a.n, b.n, k)
  let el: number
  let az: number
  if (t > 5.4 && t < 20.4) {
    const p = (t - 5.4) / 15
    el = 0.12 + Math.sin(Math.PI * p) * 0.86
    az = -1.5 + p * 3.6
  } else {
    el = 0.8
    az = 0.9
  }
  U.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
  env.dirty = true
}
setHour(10.5)

/** Schattenkarte nur neu zeichnen, solange sich etwas bewegt. */
let shadowUntil = 0
export const touchShadows = (seconds = 1) => void (shadowUntil = Math.max(shadowUntil, U.uTime.value + seconds))
export const shadowsActive = () => U.uTime.value < shadowUntil
