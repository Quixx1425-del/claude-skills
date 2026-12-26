/** Ladenfront: Schaufenster mit Ware, Tür, Schriftzugbrett, Markise und Ausleger. Für beide Welten. */
import { ANIM, type Frame, M, type MeshBuilder } from './MeshBuilder'
import type { Shop } from '../core/shops'
import { flowerBox, wallLamp } from './facade'

const G = '#6fa3b5'
function goods(b: MeshBuilder, f: Frame, id: string, w: number) {
  const n = Math.max(3, Math.round(w / 0.14))
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1) - 0.5) * (w - 0.12)
    const c = (l: string[]) => l[i % l.length]
    if (id === 'baeckerei') { b.use(c(['#d08a42', '#e0a45c', '#b8733a']), M.PAINT); b.blob(f, x, 0.045, 0, 0.065, 0.045, 0.045, i, 0) }
    else if (id === 'cafe' || id === 'eis') { b.use('#fffaf0', M.PAINT); b.lathe(f.at(x, 0, 0), [[0.02, 0], [0.035, 0.05]], 8); b.use(c(id === 'cafe' ? ['#6b3f2a', '#f2cc5c', '#c94f44'] : ['#f7a8bc', '#bfe8cf', '#fff1c9', '#8a5a40']), M.PAINT); b.blob(f, x, 0.085, 0, 0.042, 0.05, 0.042, i, 0) }
    else if (id === 'blumen') { b.use('#8fa9a8', M.PAINT); b.lathe(f.at(x, 0, 0), [[0.03, 0], [0.045, 0.08]], 7); b.use('#5f9a4e', M.FOLIAGE); b.gem(f, x, 0.11, 0, 0.055); for (let k = 0; k < 3; k++) { b.use(c(['#ff6f7d', '#ffd45e', '#f29bd4', '#fff4f0']), M.FOLIAGE); b.gem(f, x + (k - 1) * 0.036, 0.16 + (k % 2) * 0.03, 0.025, 0.032) } }
    else if (id === 'buecher') { b.use(c(['#c4553f', '#3f6f7a', '#e0b04c', '#5b7a4f', '#8a4a63']), M.PAINT); b.box(f.at(x, 0.075, 0).tilt(-0.2), 0, 0, 0, 0.09, 0.15, 0.03) }
    else if (id === 'mode') { if (i % 2) continue; b.use(c(['#c0597f', '#3f8f8b', '#f0c052']), M.PAINT); b.lathe(f.at(x, 0, 0), [[0.075, 0.02], [0.04, 0.2], [0.055, 0.3], [0.02, 0.34], [0.03, 0.4], [0, 0.42]], 9) }
    else if (id === 'obst') { b.use(c(['#d8412f', '#f08a2c', '#8fc25a', '#f0cf3e']), M.PAINT); for (let k = 0; k < 3; k++) b.gem(f, x + (k - 1) * 0.042, 0.04 + (k % 2) * 0.05, 0, 0.04) }
    else { b.use(c(['#d9483b', '#3f8fb0', '#f0c052', '#6aa05a']), M.PAINT); if (i % 2) b.box(f, x, 0.05, 0, 0.1, 0.1, 0.09, 0.01); else b.blob(f, x, 0.07, 0, 0.055, 0.07, 0.05, i, 0) }
  }
}
/** Strichbuchstaben auf einem 2×4-Raster, x und y in Rasterschritten */
const A = [[0, 0, 0, 3], [0, 3, 1, 4], [1, 4, 2, 3], [2, 3, 2, 0], [0, 1.7, 2, 1.7]]
const E = [[2, 4, 0, 4], [0, 4, 0, 0], [0, 0, 2, 0], [0, 2, 1.6, 2]]
const O = [[0, 0, 2, 0], [2, 0, 2, 4], [2, 4, 0, 4], [0, 4, 0, 0]]
const GLYPH: Record<string, number[][]> = {
  A, E, O, Ä: [...A, [0.1, 5, 0.5, 5], [1.5, 5, 1.9, 5]], É: [...E, [0.8, 4.8, 1.5, 5.5]],
  B: [[0, 0, 0, 4], [0, 4, 1.6, 3.6], [1.6, 3.6, 1.6, 2.4], [1.6, 2.2, 0, 2.1], [1.6, 2.2, 2, 1.4], [2, 1.4, 1.8, 0.2], [1.8, 0.1, 0, 0]],
  C: [[2, 4, 0, 4], [0, 4, 0, 0], [0, 0, 2, 0]], D: [[0, 0, 0, 4], [0, 4, 1.3, 4], [1.3, 4, 2, 3], [2, 3, 2, 1], [2, 1, 1.3, 0], [1.3, 0, 0, 0]],
  F: [[2, 4, 0, 4], [0, 4, 0, 0], [0, 2, 1.6, 2]], G: [[2, 4, 0, 4], [0, 4, 0, 0], [0, 0, 2, 0], [2, 0, 2, 1.8], [2, 1.8, 1, 1.8]], H: [[0, 0, 0, 4], [2, 0, 2, 4], [0, 2, 2, 2]],
  M: [[0, 0, 0, 4], [0, 4, 1, 1.8], [1, 1.8, 2, 4], [2, 4, 2, 0]], I: [[1, 0, 1, 4]], K: [[0, 0, 0, 4], [0, 1.7, 2, 4], [0.7, 2.4, 2, 0]], L: [[0, 4, 0, 0], [0, 0, 2, 0]], N: [[0, 0, 0, 4], [0, 4, 2, 0], [2, 0, 2, 4]],
  P: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 2], [2, 2, 0, 2]], Q: [...O, [1.1, 1.2, 2.3, -0.4]], R: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 2], [2, 2, 0, 2], [0.7, 2, 2, 0]],
  S: [[2, 4, 0, 4], [0, 4, 0, 2], [0, 2, 2, 2], [2, 2, 2, 0], [2, 0, 0, 0]], T: [[0, 4, 2, 4], [1, 4, 1, 0]], U: [[0, 4, 0, 0], [0, 0, 2, 0], [2, 0, 2, 4]], Z: [[0, 4, 2, 4], [2, 4, 0, 0], [0, 0, 2, 0]],
}
function lettering(b: MeshBuilder, f: Frame, text: string, W: number) {
  const step = Math.min(0.125, W / text.length)
  const u = step * 0.31
  const v = Math.min(0.032, u * 1.25)
  ;[...text.toUpperCase()].forEach((c, i) => {
    const x = (i - (text.length - 1) / 2) * step - u
    for (const [a, p, q, r] of GLYPH[c] ?? []) b.beam(f.p(x + a * u, p * v, 0), f.p(x + q * u, r * v, 0), step * 0.17, 0.012)
  })
}
function emblem(b: MeshBuilder, f: Frame, s: Shop) {
  const a = (r: number, h: number, x = 0, y = 0) => { for (const side of [1, -1]) b.lathe(f.at(x, y, 0).turn(side > 0 ? 0 : Math.PI).tilt(Math.PI / 2), [[r, 0], [r, h], [0, h]], 14, false) }
  b.use(s.color, M.PAINT)
  a(0.17, 0.02)
  b.use(s.accent, M.PAINT)
  a(0.145, 0.026)
  for (const side of [1, -1]) {
    const g = f.turn(side > 0 ? 0 : Math.PI).at(0, -0.045, 0.034)
    const one = s.id === 'mode' ? 1 : 0
    b.use(s.color, M.PAINT)
    if (s.id === 'baeckerei') b.blob(g, 0, 0.045, 0, 0.085, 0.045, 0.012, 1, 0)
    else if (s.id === 'cafe') { b.box(g, -0.01, 0.045, 0, 0.1, 0.08, 0.014); b.box(g, 0.055, 0.05, 0, 0.03, 0.04, 0.012); b.box(g, -0.01, -0.01, 0, 0.14, 0.012, 0.014) }
    else if (s.id === 'blumen') { for (let i = 0; i < 6; i++) b.gem(g, Math.sin(i * 1.047) * 0.05, 0.045 + Math.cos(i * 1.047) * 0.05, 0, 0.03); b.use('#ffd45e', M.PAINT); b.gem(g, 0, 0.045, 0.01, 0.028) }
    else if (s.id === 'buecher') for (const q of [-1, 1]) b.box(g.at(q * 0.043, 0.045, 0).turn(q * 0.3), 0, 0, 0, 0.08, 0.11, 0.012)
    else if (one) { b.box(g, 0, 0.035, 0, 0.085, 0.11, 0.013); for (const q of [-1, 1]) b.box(g.at(q * 0.06, 0.068, 0).roll(q * -0.5), 0, 0, 0, 0.055, 0.045, 0.013) }
    else if (s.id === 'obst') { b.gem(g, -0.02, 0.035, 0, 0.05); b.gem(g, 0.025, 0.035, 0, 0.05); b.use('#5f9a4e', M.PAINT); b.blob(g, 0.03, 0.1, 0, 0.035, 0.014, 0.01, 0, 0) }
    else if (s.id === 'eis') { b.tri(g.p(-0.04, 0.045, 0), g.p(0, -0.055, 0), g.p(0.04, 0.045, 0), g.n); b.tri(g.p(0, -0.055, 0), g.p(-0.04, 0.045, 0), g.p(0.04, 0.045, 0), g.n); b.gem(g, 0, 0.07, 0, 0.05) }
    else { b.gem(g, 0, 0.02, 0, 0.055); b.gem(g, 0, 0.09, 0, 0.042); for (const q of [-1, 1]) b.gem(g, q * 0.035, 0.125, 0, 0.018) }
  }
}

export function storefront(b: MeshBuilder, f: Frame, s: Shop, key: string, half: number, main: boolean, outside: boolean) {
  b.begin(`shop|${key}|${s.id}|${main ? 1 : 0}${outside ? 1 : 0}`, ANIM.POP, f.p(0, 0.6, 0), 0.1)
  const W = half * 2
  const wood = s.color
  // Holzfront
  b.use(wood, M.PAINT)
  b.box(f, 0, 0.14, 0.03, W, 0.26, 0.06, 0.01, false)
  b.box(f, 0, 1.21, 0.045, W + 0.06, 0.24, 0.09, 0.015, false)
  for (const x of [-1, 1]) b.box(f, x * (half - 0.03), 0.66, 0.035, 0.07, 1.1, 0.07, 0.01, false)
  // Goldene Leiste und Schriftzug aus Strichbuchstaben
  b.use(s.accent, M.PAINT)
  b.box(f, 0, 1.09, 0.095, W + 0.04, 0.018, 0.02)
  lettering(b, f.at(0, 1.158, 0.096), s.name, W - 0.14)
  const doorW = 0.46
  const wx0 = -half + 0.07
  const wx1 = main ? half - 0.1 - doorW : half - 0.07
  const cx = (wx0 + wx1) / 2, ww = wx1 - wx0
  // Schaufenster mit beleuchteter Auslage davor
  b.use(G, M.GLASS, 0.08)
  b.box(f, cx, 0.68, 0.012, ww, 0.8, 0.02, 0, false)
  b.use(wood, M.PAINT)
  b.box(f, cx, 0.28, 0.1, ww + 0.04, 0.035, 0.2, 0.01)
  b.box(f, cx, 0.92, 0.03, ww, 0.025, 0.03, 0, false)
  goods(b, f.at(cx, 0.3, 0.11), s.id, ww)
  if (main) {
    const x = half - 0.09 - doorW / 2
    b.use(wood, M.PAINT)
    b.box(f, x, 0.55, 0.02, doorW, 1.08, 0.05, 0.01, false)
    b.use(G, M.GLASS, 0.05)
    b.box(f, x, 0.66, 0.045, doorW - 0.15, 0.66, 0.02, 0, false)
    b.use('#e9bd55', M.METAL)
    b.box(f, x - 0.18, 0.56, 0.065, 0.02, 0.16, 0.025)
    if (outside) {
      b.use('#b0714d', M.CLOTH)
      b.box(f, x, 0.015, 0.2, 0.44, 0.02, 0.26)
      b.use('#33403b', M.PAINT)
      for (const t of [-1, 1]) b.box(f.at(-half + 0.14, 0.16, 0.42 + t * 0.045).tilt(t * -0.2), 0, 0, 0, 0.22, 0.32, 0.02)
      b.use('#fff8ea', M.PAINT)
      for (let i = 0; i < 3; i++) b.box(f.at(-half + 0.14, 0.16, 0.477).tilt(-0.2), 0, 0.08 - i * 0.055, 0.004, 0.13 - i * 0.02, 0.014, 0.004)
      flowerBox(b, f, cx + 0.12, 0.08, 0.22, Math.max(0.3, ww - 0.4), 0.37 + s.name.length * 0.03)
    }
  }
  // Markise
  const n = 9
  const g = f.at(0, 1.09, 0.09)
  for (let i = 0; i < n; i++) {
    b.use(i % 2 ? '#fff8ea' : s.color, M.CLOTH)
    const a = -half + (W * i) / n
    const q = a + W / n
    const z = [0, 0, 0, 0, 0, 0, 0, 0]
    b.quad(g.p(a, -0.2, 0.44), g.p(q, -0.2, 0.44), g.p(q, 0, 0), g.p(a, 0, 0), undefined, z)
    b.quad(g.p(a, 0, 0), g.p(q, 0, 0), g.p(q, -0.2, 0.44), g.p(a, -0.2, 0.44), undefined, z)
    b.tri(g.p(a, -0.2, 0.44), g.p((a + q) / 2, -0.29, 0.44), g.p(q, -0.2, 0.44))
    b.tri(g.p(q, -0.2, 0.44), g.p((a + q) / 2, -0.29, 0.44), g.p(a, -0.2, 0.44), f.n)
  }
  if (main) {
    b.use('#3d3a44', M.METAL)
    b.beam(f.p(half + 0.02, 1.3, 0.02), f.p(half + 0.02, 1.3, 0.5), 0.022)
    emblem(b, f.at(half + 0.02, 1.08, 0.33).turn(Math.PI / 2), s)
    wallLamp(b, f, -half - 0.06, 0.82)
  }
}
