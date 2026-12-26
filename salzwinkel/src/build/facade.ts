import { DX, DZ, floorY } from '../core/grid'
import { hash } from '../core/hash'
import { type HouseColor, PALETTE } from '../core/palette'
import { facadeAt, houseRadii } from '../core/rules'
import type { World } from '../core/world'
import { shopAt, shopDoor } from '../core/shops'
import { storefront } from './store'
import { ANIM, type Frame, M, type MeshBuilder } from './MeshBuilder'
import { cellEdge } from './shape'

type Pt = [number, number]
const FLOWERS = ['#ff6f7d', '#ffd45e', '#fff4f0', '#f29bd4', '#ff9a4d', '#b48cf2']
const GLASS = '#5d8ea6'

const rect = (w: number, h: number): Pt[] => [[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]
const arch = (w: number, h: number, seg = 7): Pt[] => {
  const pts: Pt[] = [[-w / 2, 0], [w / 2, 0]]
  const s = h - w / 2
  for (let i = 0; i <= seg; i++) pts.push([Math.cos((i / seg) * Math.PI) * (w / 2), s + Math.sin((i / seg) * Math.PI) * (w / 2)])
  return pts
}
const circle = (r: number, seg = 12): Pt[] => Array.from({ length: seg }, (_, i) => [Math.cos((i / seg) * 2 * Math.PI) * r, Math.sin((i / seg) * 2 * Math.PI) * r])

/** Füllfläche + räumlicher Rahmen um einen konvexen Umriss (gegen den Uhrzeigersinn). */
function framed(b: MeshBuilder, f: Frame, pts: Pt[], fill: string, fillMat: number, frame: string, t = 0.055, depth = 0.07) {
  const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length
  const cy = pts.reduce((s, p) => s + p[1], 0) / pts.length
  b.use(fill, fillMat)
  const c = b.vert(f.p(cx, cy, 0.014), f.n, cx, cy)
  const ring = pts.map((p) => b.vert(f.p(p[0], p[1], 0.014), f.n, p[0], p[1]))
  ring.forEach((v, i) => b.face(c, v, ring[(i + 1) % ring.length]))
  b.use(frame, M.PAINT)
  const n = pts.length
  // Gehrung: Versatz entlang der Winkelhalbierenden
  const out = pts.map((p, i) => {
    const a = pts[(i + n - 1) % n]
    const q = pts[(i + 1) % n]
    const n1 = nrm(p[1] - a[1], a[0] - p[0])
    const n2 = nrm(q[1] - p[1], p[0] - q[0])
    const m = nrm(n1[0] + n2[0], n1[1] + n2[1])
    const k = t / Math.max(0.5, m[0] * n1[0] + m[1] * n1[1])
    return [p[0] + m[0] * k, p[1] + m[1] * k] as Pt
  })
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const P = (p: Pt, z: number) => f.p(p[0], p[1], z)
    b.quad(P(pts[i], depth), P(out[i], depth), P(out[j], depth), P(pts[j], depth), f.n)
    b.quad(P(out[i], depth), P(out[i], 0), P(out[j], 0), P(out[j], depth))
    b.quad(P(pts[i], 0.01), P(pts[i], depth), P(pts[j], depth), P(pts[j], 0.01))
  }
}
const nrm = (x: number, y: number): Pt => {
  const l = Math.hypot(x, y) || 1
  return [x / l, y / l]
}

export function roundWindow(b: MeshBuilder, f: Frame, x: number, y: number, r: number, c: HouseColor, lit: number, n = 0) {
  const g = f.at(x, y, n)
  b.rand = lit
  framed(b, g, circle(r), GLASS, M.GLASS, c.trim, 0.045, 0.06)
  b.use(c.trim, M.PAINT)
  b.box(g, 0, 0, 0.03, 0.025, r * 2, 0.02, 0, false)
  b.box(g, 0, 0, 0.03, r * 2, 0.025, 0.02, 0, false)
}

function windowUnit(b: MeshBuilder, f: Frame, x: number, y: number, w: number, h: number, c: HouseColor, lit: number, o: { arched?: boolean; shutters?: boolean; flowers?: number; sill?: boolean; rows?: number }) {
  const g = f.at(x, y, 0)
  b.rand = lit
  framed(b, g, o.arched ? arch(w, h) : rect(w, h), GLASS, M.GLASS, c.trim)
  b.use(c.trim, M.PAINT)
  b.box(g, 0, h / 2, 0.03, 0.03, h, 0.022, 0, false)
  const rows = o.rows ?? 2
  for (let i = 1; i < rows; i++) b.box(g, 0, (h * i) / rows, 0.03, w, 0.028, 0.022, 0, false)
  if (o.sill !== false) b.box(g, 0, -0.075, 0.06, w + 0.2, 0.05, 0.13, 0.012, false)
  if (!o.arched) b.box(g, 0, h + 0.075, 0.045, w + 0.17, 0.045, 0.1, 0.01, false)
  if (o.shutters) {
    const sw = Math.min(0.2, w * 0.48)
    for (const s of [-1, 1]) {
      const q = g.at(s * (w / 2 + 0.07 + sw / 2), h / 2, 0.03)
      b.use(c.shutter, M.PAINT)
      b.box(q, 0, 0, 0, sw, h + 0.04, 0.045, 0.014, false)
      b.use(c.shutter, M.PLANKS)
      b.quad(q.p(-sw * 0.32, -h * 0.4, 0.0235), q.p(sw * 0.32, -h * 0.4, 0.0235), q.p(sw * 0.32, h * 0.4, 0.0235), q.p(-sw * 0.32, h * 0.4, 0.0235), q.n, [0, 0, 0.2, 0, 0.2, h, 0, h])
    }
  }
  if (o.flowers !== undefined) flowerBox(b, g, 0, -0.07, 0.13, w + 0.1, o.flowers)
}

export function flowerBox(b: MeshBuilder, f: Frame, x: number, y: number, z: number, w: number, seed: number) {
  b.use('#8a5b40', M.PAINT)
  b.box(f, x, y, z, w, 0.13, 0.15, 0.015)
  const n = Math.max(3, Math.round(w / 0.13))
  const col = FLOWERS[Math.floor(seed * 97) % FLOWERS.length]
  const col2 = FLOWERS[Math.floor(seed * 53) % FLOWERS.length]
  for (let i = 0; i < n; i++) {
    const px = x + (i / (n - 1) - 0.5) * (w - 0.1)
    const j = hash(i, seed * 1e4)
    b.use('#5f9a4e', M.FOLIAGE)
    b.gem(f, px, y + 0.1, z + 0.02 * (j - 0.5), 0.085, 0.075)
    b.use(i % 2 ? col : col2, M.FOLIAGE)
    b.gem(f, px + 0.02, y + 0.15 + j * 0.03, z + 0.05, 0.042)
  }
}

export function wallLamp(b: MeshBuilder, f: Frame, x: number, y: number) {
  b.use('#3d3a44', M.METAL)
  b.box(f, x, y + 0.13, 0.07, 0.025, 0.025, 0.15)
  b.lathe(f.at(x, y, 0.14), [[0.075, 0.1], [0.03, 0.17], [0, 0.18]], 6, false)
  b.use('#ffd98a', M.LAMP, 0.9)
  b.lathe(f.at(x, y, 0.14), [[0, -0.03], [0.035, -0.02], [0.055, 0.1]], 6, false)
}

function door(b: MeshBuilder, f: Frame, c: HouseColor, h: number, step: boolean) {
  const arched = h < 0.55
  const H = 0.98
  const W = 0.5
  const g = f.at(0, 0.03, 0)
  b.rand = h
  framed(b, g, arched ? arch(W, H) : rect(W, H * 0.92), c.door, M.PLANKS, c.trim, 0.07, 0.085)
  // Oberlicht
  b.use('#ffdf9c', M.GLASS, 0.1)
  b.box(g, 0, 0.7, 0.03, 0.22, 0.16, 0.02, 0, false)
  b.use('#e9bd55', M.METAL)
  b.gem(g, 0.17, 0.42, 0.05, 0.03)
  if (step) {
    b.use('#cfc6b8', M.ASHLAR)
    b.box(f, 0, 0.03, 0.14, 0.78, 0.075, 0.32, 0.02)
  }
  if (h > 0.4) {
    // Vordach auf Konsolen
    b.use(c.roof, c.roofStyle === 'schiefer' ? M.SLATE : c.roofStyle === 'reet' ? M.THATCH : M.TILES)
    b.box(f.at(0, 1.2, 0.2).tilt(0.5), 0, 0, 0, 0.86, 0.06, 0.46)
    b.use(c.trim, M.PAINT)
    for (const s of [-1, 1]) b.beam(f.p(s * 0.34, 0.98, 0), f.p(s * 0.34, 1.13, 0.27), 0.045)
  }
  wallLamp(b, f, 0.44, 0.78)
}

function ivy(b: MeshBuilder, f: Frame, half: number, seed: number, height: number) {
  for (let i = 0; i < 26; i++) {
    const a = hash(i, seed * 1e5, 1)
    const t = hash(i, seed * 1e5, 2)
    const x = (a - 0.5) * 2 * half * (1 - t * 0.45)
    b.use(i % 3 ? '#5e8f4b' : '#7bab58', M.FOLIAGE)
    b.gem(f, x, 0.08 + t * height, 0.03, 0.1 + 0.05 * hash(i, 3), 0.085)
  }
}

export function facades(b: MeshBuilder, w: World, x: number, y: number, z: number) {
  const ci = w.get(x, y, z)
  const c = PALETTE[ci]
  const r = houseRadii(w, x, y, z)
  for (let d = 0; d < 4; d++) {
    const kind = facadeAt(w, x, y, z, d)
    if (kind === 'none') continue
    const e = cellEdge(x, z, d, r)
    const f = e.mid(floorY(y))
    const h = (s: number) => hash(x * 4 + d, z, y, s)
    const lit = h(101)
    const flowers = h(102) < 0.34 ? h(103) : undefined
    const half = e.len * 0.34
    b.begin(`f|${x},${y},${z}|${d}|${ci}|${kind}`, ANIM.POP, f.p(0, 0.6, 0), 0.16 + h(104) * 0.12)
    switch (kind) {
      case 'laden':
        storefront(b, f, shopAt(w, x, y, z)!, `${x},${y},${z}|${d}|${ci}`, Math.min(0.78, e.len * 0.42), shopDoor(w, x, y, z) === d, w.deck(x + DX[d], y, z + DZ[d]))
        break
      case 'door':
        door(b, f, c, h(105), y === 0)
        break
      case 'waterdoor': {
        door(b, f, c, h(105), false)
        b.use('#a47a55', M.DECKING)
        b.box(f, 0, -0.05, 0.42, 1.1, 0.07, 0.74)
        b.use('#6d4a36', M.PAINT)
        for (const s of [-1, 1]) {
          b.box(f, s * 0.5, -0.42, 0.72, 0.09, 1.5, 0.09)
          b.box(f, s * 0.14, -0.35, 0.83, 0.035, 0.62, 0.035)
        }
        for (let i = 0; i < 4; i++) b.box(f, 0, -0.14 - i * 0.14, 0.83, 0.28, 0.03, 0.035)
        break
      }
      case 'shop': {
        b.rand = 0.2
        windowUnit(b, f, 0, 0.36, Math.min(1, half * 1.45), 0.56, c, 0.15, { sill: true, rows: 1 })
        const W = Math.min(1.24, half * 1.85)
        const n = 7
        const g = f.at(0, 1.22, 0.02)
        for (let i = 0; i < n; i++) {
          b.use(i % 2 ? '#fff8ea' : c.shutter === '#f6f2e4' || c.shutter === '#f4ead2' ? c.door : c.shutter, M.CLOTH)
          const a = -W / 2 + (W * i) / n
          const q = a + W / n
          b.quad(g.p(a, -0.26, 0.5), g.p(q, -0.26, 0.5), g.p(q, 0, 0), g.p(a, 0, 0), undefined, [0, 0, 0, 0, 0, 0, 0, 0])
          b.quad(g.p(a, 0, 0), g.p(q, 0, 0), g.p(q, -0.26, 0.5), g.p(a, -0.26, 0.5), undefined, [0, 0, 0, 0, 0, 0, 0, 0])
          b.tri(g.p(a, -0.26, 0.5), g.p((a + q) / 2, -0.36, 0.5), g.p(q, -0.26, 0.5))
          b.tri(g.p(q, -0.26, 0.5), g.p((a + q) / 2, -0.36, 0.5), g.p(a, -0.26, 0.5), f.n)
        }
        for (const s of [-1, 1]) {
          b.use('#a97a52', M.PLANKS)
          b.box(f, s * 0.3, 0.13, 0.24, 0.4, 0.2, 0.24, 0.015)
          for (let i = 0; i < 5; i++) {
            b.use(s > 0 ? '#f08a3c' : '#8fc25a', M.PAINT)
            b.gem(f, s * 0.3 + (i - 2) * 0.075, 0.26, 0.22 + (i % 2) * 0.07, 0.055)
          }
        }
        break
      }
      case 'window':
        windowUnit(b, f, 0, 0.42, 0.44, 0.66, c, lit, { shutters: h(106) < 0.62, flowers, rows: 2 })
        break
      case 'arched':
        windowUnit(b, f, 0, 0.36, 0.5, 0.86, c, lit, { arched: true, flowers, rows: 3 })
        break
      case 'double':
        for (const s of [-1, 1]) windowUnit(b, f, s * Math.min(0.31, half * 0.5), 0.44, 0.34, 0.6, c, h(107 + s), { flowers: flowers !== undefined && s > 0 ? flowers : undefined })
        break
      case 'slit':
        windowUnit(b, f, 0, 0.46, 0.27, 0.6, c, lit, { arched: true })
        break
      case 'balcony': {
        windowUnit(b, f, 0, 0.06, 0.56, 1.04, c, lit, { sill: false, rows: 3, shutters: true })
        b.use(c.trim, M.PAINT)
        b.box(f, 0, -0.02, 0.28, 1.24, 0.09, 0.58, 0.02)
        for (const s of [-1, 1]) {
          b.beam(f.p(s * 0.45, -0.42, 0), f.p(s * 0.45, -0.07, 0.42), 0.07)
          b.box(f, s * 0.59, 0.43, 0.29, 0.045, 0.045, 0.54)
          for (let i = 0; i < 4; i++) b.box(f, s * 0.59, 0.22, 0.1 + i * 0.14, 0.028, 0.42, 0.028)
        }
        b.box(f, 0, 0.43, 0.54, 1.22, 0.05, 0.05)
        for (let i = 1; i < 9; i++) b.box(f, -0.59 + i * 0.131, 0.22, 0.54, 0.028, 0.42, 0.028)
        flowerBox(b, f, 0, 0.33, 0.65, 0.8, h(108))
        break
      }
      case 'bay': {
        const W = 0.5
        const D = 0.34
        b.use(c.wall, c.style === 'planken' ? M.PLANKS : M.PLASTER)
        b.box(f, 0, 0.68, D / 2, W * 2, 0.94, D, 0.05)
        b.use(c.trim, M.PAINT)
        b.box(f, 0, 0.2, D / 2 + 0.02, W * 2 + 0.07, 0.07, D + 0.05, 0.02)
        b.box(f, 0, 1.15, D / 2 + 0.02, W * 2 + 0.07, 0.07, D + 0.05, 0.02)
        // Konsole nach unten verjüngt
        const lo = [f.p(-0.18, -0.12, 0), f.p(0.18, -0.12, 0)]
        const hi = [f.p(-W, 0.17, 0), f.p(W, 0.17, 0), f.p(W, 0.17, D), f.p(-W, 0.17, D)]
        b.quad(lo[0], lo[1], hi[2], hi[3])
        b.tri(lo[1], hi[1], hi[2])
        b.tri(lo[0], hi[3], hi[0])
        // Pultdach
        b.use(c.roof, c.roofStyle === 'schiefer' ? M.SLATE : c.roofStyle === 'reet' ? M.THATCH : M.TILES)
        const o = 0.1
        const A = f.p(-W - o, 1.18, D + o), B = f.p(W + o, 1.18, D + o), C = f.p(W * 0.7, 1.46, 0), E = f.p(-W * 0.7, 1.46, 0)
        b.quad(A, B, C, E, undefined, [0, 0, 1.2, 0, 1, 0.5, 0.2, 0.5])
        b.tri(B, f.p(W + o, 1.18, 0), C, undefined, [0, 0, 0.4, 0, 0.4, 0.5])
        b.tri(f.p(-W - o, 1.18, 0), A, E, undefined, [0, 0, 0.4, 0, 0, 0.5])
        for (const s of [-1, 1]) windowUnit(b, f.at(0, 0, D), s * 0.22, 0.38, 0.3, 0.6, c, lit, { sill: false })
        for (const s of [-1, 1]) {
          const g = f.at(s * W, 0, D / 2).turn((s * Math.PI) / 2)
          windowUnit(b, g, 0, 0.38, 0.17, 0.6, c, lit, { sill: false })
        }
        break
      }
      case 'blank':
        if (y === 0 && h(109) < 0.45 && r[0] < 0.3) ivy(b, f, half, h(110), 1.15)
        else if (w.deck(x + DX[d], y, z + DZ[d]) && h(109) < 0.7) wallLamp(b, f, 0, 0.8)
        break
    }
    if (kind !== 'blank' && kind !== 'slit' && y === 0 && h(111) < 0.12 && r[0] < 0.3) ivy(b, f.at(-half, 0, 0), 0.22, h(112), 1)
  }
}
