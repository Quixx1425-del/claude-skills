import { DX, DZ, floorY, toWorld } from '../core/grid'
import { hash } from '../core/hash'
import { PALETTE } from '../core/palette'
import { deckRadii, plazaAt, quayAt } from '../core/rules'
import type { World } from '../core/world'
import { ANIM, Frame, M, type MeshBuilder, type V3 } from './MeshBuilder'
import { type Extras, STONE_LIGHT, WOOD, WOOD_DARK } from './shell'
import { flowerBox } from './facade'
import { cellEdge } from './shape'

const GREENS = ['#6fa653', '#86b85a', '#5c9660', '#a3bf57']
const BLOSSOM = ['#f7b3c2', '#ffd9e0', '#f0a24b']
const FLAGS = ['#ee6f5c', '#ffd15c', '#4fa8a0', '#fff6e6', '#6d8fd0']

export function tree(b: MeshBuilder, f: Frame, seed: number, scale = 1) {
  const s = scale * (0.85 + seed * 0.4)
  b.use('#7a5640', M.PAINT)
  b.beam(f.p(0, -0.02, 0), f.p(0.04 * s, 0.75 * s, 0), 0.1 * s)
  if (seed < 0.3) {
    // Zypresse
    b.use('#4c8560', M.FOLIAGE)
    b.blob(f, 0, 1.15 * s, 0, 0.27 * s, 0.95 * s, 0.27 * s, seed, 0.05)
    return
  }
  const col = seed > 0.82 ? BLOSSOM[Math.floor(seed * 100) % 3] : GREENS[Math.floor(seed * 100) % 4]
  b.use(col, M.FOLIAGE)
  b.blob(f, 0.03, 1.1 * s, 0, 0.46 * s, 0.42 * s, 0.46 * s, seed)
  b.blob(f, 0.27 * s, 0.93 * s, 0.14 * s, 0.29 * s, 0.26 * s, 0.29 * s, seed + 1)
  b.blob(f, -0.22 * s, 0.98 * s, -0.15 * s, 0.31 * s, 0.29 * s, 0.31 * s, seed + 2)
}

function lamp(b: MeshBuilder, f: Frame) {
  b.use('#35404a', M.METAL)
  b.lathe(f, [[0.12, 0], [0.11, 0.06], [0.045, 0.14], [0.032, 0.5], [0.028, 1.35]], 7)
  b.lathe(f, [[0.13, 1.62], [0.1, 1.68], [0.02, 1.78], [0, 1.82]], 6, false)
  b.use('#ffd98a', M.LAMP, 0.9)
  b.lathe(f, [[0.02, 1.33], [0.06, 1.36], [0.1, 1.62]], 6, false)
}

function crate(b: MeshBuilder, f: Frame, x: number, y: number, z: number, s: number) {
  b.use('#bb8a5c', M.PLANKS)
  b.box(f, x, y + s / 2, z, s, s, s, 0.015)
}
function barrel(b: MeshBuilder, f: Frame, x: number, z: number) {
  const g = f.at(x, 0, z)
  b.use('#95643f', M.PLANKS)
  b.lathe(g, [[0.13, 0], [0.17, 0.2], [0.13, 0.42], [0, 0.42]], 9)
  b.use('#4a4a52', M.METAL)
  b.lathe(g, [[0.157, 0.08], [0.165, 0.12]], 9)
  b.lathe(g, [[0.165, 0.3], [0.157, 0.34]], 9)
}

function bench(b: MeshBuilder, f: Frame) {
  b.use('#c2824f', M.PAINT)
  for (let i = 0; i < 3; i++) b.box(f, 0, 0.25, -0.1 + i * 0.1, 0.85, 0.035, 0.08, 0.008)
  for (let i = 0; i < 2; i++) b.box(f, 0, 0.38 + i * 0.12, -0.17, 0.85, 0.08, 0.035, 0.008)
  b.use('#3d4650', M.METAL)
  for (const s of [-1, 1]) {
    b.box(f, s * 0.35, 0.12, 0, 0.045, 0.24, 0.26)
    b.box(f, s * 0.35, 0.36, -0.19, 0.045, 0.36, 0.035)
  }
}

function parasol(b: MeshBuilder, f: Frame, seed: number) {
  b.use('#e8dcc6', M.PAINT)
  b.box(f, 0, 0.6, 0, 0.04, 1.2, 0.04)
  const col = FLAGS[Math.floor(seed * 5)]
  const n = 8
  for (let i = 0; i < n; i++) {
    b.use(i % 2 ? '#fff7ea' : col, M.CLOTH)
    const a = (i / n) * Math.PI * 2
    const c = ((i + 1) / n) * Math.PI * 2
    const P = (t: number, r: number, y: number): V3 => f.p(Math.sin(t) * r, y, Math.cos(t) * r)
    b.tri(P(a, 0.62, 1.0), P(c, 0.62, 1.0), f.p(0, 1.28, 0), undefined, [0, 0, 0, 0, 0, 0])
    b.tri(P(c, 0.62, 1.0), P(a, 0.62, 1.0), f.p(0, 1.28, 0), undefined, [0, 0, 0, 0, 0, 0])
  }
  b.use('#f5ead6', M.PAINT)
  b.lathe(f, [[0.12, 0], [0.03, 0.05], [0.03, 0.36], [0.27, 0.38], [0.27, 0.42], [0, 0.42]], 10, false)
  for (const s of [-1, 1]) {
    b.use(WOOD, M.PAINT)
    b.box(f, s * 0.42, 0.12, 0.08, 0.18, 0.24, 0.18, 0.02)
  }
}

function market(b: MeshBuilder, f: Frame, seed: number) {
  b.use('#b98357', M.PLANKS)
  b.box(f, 0, 0.24, 0.12, 1, 0.48, 0.4, 0.02)
  b.use(WOOD_DARK, M.PAINT)
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box(f, sx * 0.5, sz > 0 ? 0.55 : 0.65, sz * 0.32, 0.05, sz > 0 ? 1.1 : 1.3, 0.05)
  const col = FLAGS[Math.floor(seed * 97) % 3]
  for (let i = 0; i < 6; i++) {
    b.use(i % 2 ? '#fff7ea' : col, M.CLOTH)
    const a = -0.6 + i * 0.2
    const q = a + 0.2
    b.quad(f.p(a, 1.08, 0.46), f.p(q, 1.08, 0.46), f.p(q, 1.34, -0.4), f.p(a, 1.34, -0.4), undefined, [0, 0, 0, 0, 0, 0, 0, 0])
    b.quad(f.p(a, 1.34, -0.4), f.p(q, 1.34, -0.4), f.p(q, 1.08, 0.46), f.p(a, 1.08, 0.46), undefined, [0, 0, 0, 0, 0, 0, 0, 0])
    b.quad(f.p(a, 0.96, 0.46), f.p(q, 0.96, 0.46), f.p(q, 1.08, 0.46), f.p(a, 1.08, 0.46))
  }
  const fruit = ['#f0803c', '#e5485a', '#9cc653', '#f5c944']
  for (let i = 0; i < 12; i++) {
    b.use(fruit[Math.floor(i / 3)], M.PAINT)
    b.gem(f, -0.4 + Math.floor(i / 3) * 0.26 + (i % 3) * 0.06, 0.53, 0.06 + (i % 2) * 0.12, 0.06)
  }
}

function well(b: MeshBuilder, f: Frame) {
  b.use(STONE_LIGHT, M.ASHLAR)
  b.lathe(f, [[0.95, 0], [0.95, 0.08], [0.78, 0.08], [0.76, 0.42], [0.84, 0.46], [0.84, 0.52], [0.66, 0.52], [0.64, 0.36]], 18, false)
  b.use('#49b9bd', M.GLASS, 0.99)
  b.lathe(f, [[0.66, 0.4], [0, 0.41]], 18)
  b.use('#efe6d6', M.PAINT)
  b.lathe(f, [[0.16, 0.3], [0.1, 0.5], [0.09, 0.95], [0.34, 1.05], [0.36, 1.1], [0.08, 1.08], [0.06, 1.35], [0, 1.4]], 12)
  // Wetterfisch als eigenes Wahrzeichen
  b.use('#e8b64c', M.METAL)
  b.blob(f, 0, 1.52, 0, 0.2, 0.1, 0.05, 0, 0)
  b.tri(f.p(-0.17, 1.52, 0), f.p(-0.34, 1.64, 0), f.p(-0.34, 1.4, 0))
  b.tri(f.p(-0.34, 1.4, 0), f.p(-0.34, 1.64, 0), f.p(-0.17, 1.52, 0))
  b.use('#bfeef0', M.GLASS, 0.99)
  for (let i = 0; i < 6; i++) {
    const g = f.turn((i / 6) * Math.PI * 2)
    b.beam(g.p(0, 1.06, 0.33), g.p(0, 0.86, 0.47), 0.025)
    b.beam(g.p(0, 0.86, 0.47), g.p(0, 0.4, 0.52), 0.022)
  }
}

export function plaza(b: MeshBuilder, w: World, x: number, y: number, z: number) {
  if (!w.deck(x, y, z)) return
  const kind = plazaAt(w, x, y, z)
  if (kind === 'plain' || kind === 'stairs') return
  const p = toWorld(x + 0.5, z + 0.5)
  const y0 = floorY(y)
  const s = hash(x, z, y, 111)
  // Möbel zur nächsten Hauswand oder zum Wasser ausrichten
  let face = Math.floor(s * 4)
  for (let d = 0; d < 4; d++) if (!w.filled(x + DX[d], y, z + DZ[d])) face = d
  const e = cellEdge(x, z, face, [0, 0, 0, 0]).mid(y0)
  const f = Frame.wall(p.x, y0, p.z, e.n[0], e.n[2])
  b.begin(`pl|${x},${y},${z}|${kind}`, ANIM.POP, [p.x, y0, p.z], 0.2)
  switch (kind) {
    case 'well':
      well(b, f)
      break
    case 'tree':
      b.use(STONE_LIGHT, M.ASHLAR)
      b.lathe(f, [[0.4, 0], [0.4, 0.13], [0.32, 0.15], [0.3, 0.09]], 10, false)
      b.use('#7f6248', M.PAINT)
      b.lathe(f, [[0.32, 0.1], [0, 0.12]], 10)
      tree(b, f.at(0, 0.08, 0), s, 1.05)
      break
    case 'garden': {
      for (let i = 0; i < 3; i++) {
        const a = hash(x, z, i, 121) * Math.PI * 2
        const g = f.at(Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45)
        if (i === 0) tree(b, g, s, 0.95)
        else {
          b.use(GREENS[(i + Math.floor(s * 9)) % 4], M.FOLIAGE)
          b.blob(g, 0, 0.16, 0, 0.27, 0.22, 0.25, s + i)
        }
      }
      for (let i = 0; i < 14; i++) {
        const u = (hash(x, z, i, 122) - 0.5) * 1.4
        const v = (hash(x, z, i, 123) - 0.5) * 1.4
        b.use('#6ea653', M.FOLIAGE)
        b.gem(f, u, 0.04, v, 0.05, 0.1)
        b.use(['#ffd45e', '#fff4f0', '#f3859b', '#b48cf2'][i % 4], M.FOLIAGE)
        b.gem(f, u, 0.15, v, 0.04)
      }
      break
    }
    case 'market':
      market(b, f, s)
      break
    case 'bench':
      bench(b, f.at(0, 0, 0.25))
      if (s > 0.5) barrel(b, f, 0.62, 0.2)
      break
    case 'lamp':
      lamp(b, f.at(0.3, 0, 0.3))
      break
    case 'cafe':
      parasol(b, f, s)
      break
    case 'planter':
      flowerBox(b, f, 0, 0.09, 0.35, 0.9, s)
      b.use('#b8674a', M.PAINT)
      b.lathe(f.at(-0.45, 0, -0.3), [[0.12, 0], [0.18, 0.28], [0.2, 0.3], [0.15, 0.3], [0, 0.26]], 9)
      b.use(GREENS[Math.floor(s * 4)], M.FOLIAGE)
      b.blob(f.at(-0.45, 0, -0.3), 0, 0.46, 0, 0.23, 0.24, 0.23, s)
      break
    case 'crates':
      crate(b, f.turn(0.3), -0.2, 0, 0.1, 0.34)
      crate(b, f.turn(0.1), 0.2, 0, 0.18, 0.28)
      crate(b, f.turn(0.7), -0.12, 0.34, 0.12, 0.25)
      barrel(b, f, 0.5, -0.1)
      break
    case 'bunting': {
      // Wimpelkette oder Wäscheleine quer über die Gasse
      const d = w.house(x + 1, y, z) && w.house(x - 1, y, z) ? 0 : 1
      const a = cellEdge(x, z, d, [0, 0, 0, 0]).mid(y0 + 1.28).o
      const c = cellEdge(x, z, d + 2, [0, 0, 0, 0]).mid(y0 + 1.28).o
      const wash = s < 0.5
      const n = wash ? 5 : 8
      const at = (t: number): V3 => [a[0] + (c[0] - a[0]) * t, a[1] - Math.sin(Math.PI * t) * 0.16, a[2] + (c[2] - a[2]) * t]
      for (let i = 0; i < n; i++) {
        const p0 = at(i / n)
        const p1 = at((i + 1) / n)
        b.use('#efe4d0', M.PAINT)
        b.beam(p0, p1, 0.015)
        const col = wash ? ['#fffaf0', '#7fb7cf', '#f3b0a0', '#fffaf0', '#f5d47a'][i] : FLAGS[i % 5]
        b.use(col, M.CLOTH)
        const h = wash ? 0.3 + hash(i, x, z) * 0.12 : 0.22
        const q0 = at((i + 0.15) / n)
        const q1 = at((i + 0.85) / n)
        const lo = (p: V3, dy: number): V3 => [p[0], p[1] - dy, p[2]]
        if (wash) {
          b.quad(lo(q0, h), lo(q1, h), q1, q0, undefined, [0.4, 0, 0.4, 0, 0, 0, 0, 0])
          b.quad(lo(q1, h), lo(q0, h), q0, q1, undefined, [0.4, 0, 0.4, 0, 0, 0, 0, 0])
        } else {
          const m = lo(at((i + 0.5) / n), h)
          b.tri(m, q1, q0, undefined, [0.3, 0, 0, 0, 0, 0])
          b.tri(q0, q1, m, undefined, [0, 0, 0, 0, 0.3, 0])
        }
      }
      break
    }
  }
}

export function quays(b: MeshBuilder, w: World, x: number, z: number, extras: Extras) {
  if (!w.deck(x, 0, z)) return
  for (let d = 0; d < 4; d++) {
    const kind = quayAt(w, x, z, d)
    if (kind === 'none') continue
    const f = cellEdge(x, z, d, deckRadii(w, x, 0, z)).mid(floorY(0))
    b.begin(`q|${x},${z}|${d}|${kind}`, ANIM.POP, f.o, 0.22)
    if (kind === 'steps') {
      b.use(STONE_LIGHT, M.ASHLAR)
      for (let i = 0; i < 4; i++) b.box(f, 0, -0.1 - i * 0.13 - 0.35, 0.16 + i * 0.2, 0.95, 0.7, 0.24, 0.015)
      b.use('#4a4a52', M.METAL)
      b.box(f, 0.55, 0.12, -0.02, 0.05, 0.5, 0.05)
    } else {
      const poles = kind === 'boat' ? [-0.42, 0.42] : [0]
      for (const a of poles) {
        b.use('#4a4f58', M.METAL)
        b.lathe(f.at(a, 0.02, -0.12), [[0.075, 0], [0.055, 0.12], [0.09, 0.17], [0.08, 0.22], [0, 0.24]], 8)
      }
      if (kind === 'boat') {
        const o = f.p(0, 0, 0.62)
        extras.boats.push({ x: o[0], z: o[2], yaw: Math.atan2(f.r[0], f.r[2]), seed: hash(x, z, d, 131) })
      }
    }
  }
}

/** Farbvorschau für Bootsrümpfe aus der Stadtpalette */
export const boatColor = (seed: number) => PALETTE[Math.floor(seed * PALETTE.length)].wall
