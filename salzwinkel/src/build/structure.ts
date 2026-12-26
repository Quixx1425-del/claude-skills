import { DX, DZ, SEABED, floorY, normalToWorld, toWorld } from '../core/grid'
import { type Bridge, deckRadii, houseRadii, landingBelow, stairAt, supportAt } from '../core/rules'
import { PALETTE } from '../core/palette'
import type { World } from '../core/world'
import { ANIM, Frame, M, type MeshBuilder, type V3 } from './MeshBuilder'
import { STONE_LIGHT, WOOD, WOOD_DARK, wallMat } from './shell'
import { cellEdge, cellPoint } from './shape'

const at = (x: number, z: number, y: number): V3 => {
  const p = toWorld(x, z)
  return [p.x, y, p.z]
}

/** Gewölbter Holzsteg zwischen zwei Flächen */
export function bridge(b: MeshBuilder, br: Bridge) {
  const { x, y, z, d, len } = br
  const y0 = floorY(y)
  const n = len * 11
  const rise = 0.26 + len * 0.16
  const hw = 0.27
  const ext = 0.07
  const L = len + ext * 2
  const point = (s: number, side: number, dy: number): V3 => {
    const a = 1 - ext + s * L
    const lift = Math.sin(Math.PI * s) * rise + 0.03
    return d === 0 ? at(x + a, z + 0.5 + side, y0 + lift + dy) : at(x + 0.5 - side, z + a, y0 + lift + dy)
  }
  b.begin(`br|${x},${y},${z}|${d}|${len}`, ANIM.POP, point(0.5, 0, -rise), 0.15)
  for (let i = 0; i < n; i++) {
    const s0 = (i + 0.06) / n
    const s1 = (i + 0.94) / n
    b.use(i % 3 ? WOOD : '#ad8160', M.PAINT)
    const [A, B, C, D] = [point(s0, -hw, 0), point(s0, hw, 0), point(s1, hw, 0), point(s1, -hw, 0)]
    const dn = (p: V3): V3 => [p[0], p[1] - 0.06, p[2]]
    b.quad(A, B, C, D)
    b.quad(dn(D), dn(C), dn(B), dn(A))
    b.quad(B, dn(B), dn(C), C)
    b.quad(D, dn(D), dn(A), A)
    b.quad(A, dn(A), dn(B), B)
    b.quad(C, dn(C), dn(D), D)
  }
  b.use(WOOD_DARK, M.PAINT)
  const seg = len * 6
  for (const side of [-1, 1]) {
    for (let i = 0; i < seg; i++) {
      const s = i / seg
      const t = (i + 1) / seg
      b.beam(point(s, side * hw * 0.9, -0.12), point(t, side * hw * 0.9, -0.12), 0.08, 0.15)
      b.beam(point(s, side * hw, 0.5), point(t, side * hw, 0.5), 0.06)
      b.beam(point(s, side * hw, 0.27), point(t, side * hw, 0.27), 0.035)
    }
    for (let i = 0; i <= seg; i += 2) b.beam(point(i / seg, side * hw, -0.08), point(i / seg, side * hw, 0.55), 0.075)
    if (len === 2)
      for (const s of [0.33, 0.67]) {
        const p = point(s, side * hw * 0.85, -0.1)
        const drop = y === 0 ? SEABED : y0 - 0.9
        b.beam([p[0], drop, p[2]], p, 0.12)
      }
  }
}

/** Freitreppe hinauf zur Dachterrasse */
export function stairs(b: MeshBuilder, w: World, x: number, y: number, z: number) {
  const s = stairAt(w, x, y, z)
  if (!s) return
  const e = cellEdge(x, z, s.d, [0, 0, 0, 0])
  const y0 = floorY(y)
  // Rahmen an der Wand, n zeigt ins Haus → umdrehen
  const m = e.mid(y0)
  const f = m.turn(Math.PI)
  b.begin(`st|${x},${y},${z}|${s.d}`, ANIM.GROW, m.o, 0.12)
  const steps = 9
  const run = 1.62 / steps
  const h = 1.5 / steps
  const W = 0.82
  for (let i = 0; i < steps; i++) {
    const top = 1.5 - i * h
    const n = (i + 0.5) * run
    b.use(STONE_LIGHT, M.ASHLAR)
    b.box(f, 0, top / 2, n, W, top, run, 0, false)
    b.use('#efe6d6', M.PAINT)
    b.box(f, 0, top - 0.015, n + 0.015, W + 0.05, 0.04, run + 0.02, 0, false)
  }
  b.use('#c9bdae', M.ASHLAR)
  for (const side of [-1, 1]) {
    const px = side * (W / 2 + 0.05)
    b.beam(f.p(px, 1.5 + 0.42, 0.02), f.p(px, 0.52, 1.6), 0.1, 0.09)
    b.box(f, px, 0.32, 1.6, 0.15, 0.64, 0.15, 0.02)
    b.use('#c98a68', M.PAINT)
    b.gem(f, px, 0.7, 1.6, 0.09)
    b.use('#c9bdae', M.ASHLAR)
    for (let i = 1; i < 6; i++) {
      const n = (i / 6) * 1.6
      const floor = 1.5 - Math.floor(n / run) * h
      const rail = 1.92 - (n / 1.6) * 1.4
      b.box(f, px, (floor + rail) / 2, n, 0.05, rail - floor, 0.05)
    }
  }
}

/** Bögen, Arkaden, Streben und Stelzen unter auskragenden Teilen */
export function supports(b: MeshBuilder, w: World, x: number, y: number, z: number) {
  const s = supportAt(w, x, y, z)
  if (s.kind === 'none') return
  const isHouse = w.house(x, y, z)
  const y0 = floorY(y) - (isHouse ? 0 : 0.15)
  const r = isHouse ? houseRadii(w, x, y, z) : deckRadii(w, x, y, z)
  const c = isHouse ? PALETTE[w.get(x, y, z)] : null
  const centre = cellPoint(x, z, 0.5, 0.5, r, y0)

  if (s.kind === 'arch') {
    b.begin(`sup|${x},${y},${z}|a${s.axis}${s.index}${s.span}`, ANIM.POP, centre, 0.08)
    const H = s.span === 1 ? 0.62 : 0.95
    const drop = (t: number) => {
      const q = ((s.index + t) / s.span) * 2 - 1
      return H * (1 - Math.sqrt(Math.max(0, 1 - q * q))) + 0.07
    }
    const seg = s.span === 1 ? 14 : 9
    const P = (t: number, side: number, dy: number): V3 => (s.axis === 0 ? at(x + t, z + side, y0 - dy) : at(x + 1 - side, z + t, y0 - dy))
    const ends = [0, 1].map((side) => {
      const nx = s.axis === 0 ? 0 : side ? -1 : 1
      const nz = s.axis === 0 ? (side ? 1 : -1) : 0
      return { side, nx, nz, open: !w.filled(x + nx, y, z + nz) || supportAt(w, x + nx, y, z + nz).kind !== 'arch' }
    })
    for (let i = 0; i < seg; i++) {
      // Stützstellen zum Kämpfer hin verdichten
      const ease = (k: number) => (s.span === 1 ? (1 - Math.cos((k / seg) * Math.PI)) / 2 : k / seg)
      const t0 = ease(i)
      const t1 = ease(i + 1)
      const d0 = drop(t0)
      const d1 = drop(t1)
      b.use(STONE_LIGHT, M.ASHLAR)
      b.ao = 0.6
      b.quad(P(t0, 0, d0), P(t1, 0, d1), P(t1, 1, d1), P(t0, 1, d0), undefined, [t0 * 2, 0, t1 * 2, 0, t1 * 2, 2, t0 * 2, 2])
      b.ao = 0.92
      for (const e of ends) {
        if (!e.open) continue
        const n = normalToWorld(x + 0.5, z + e.side, e.nx, e.nz)
        const N: V3 = [n.x, 0, n.z]
        b.use(c ? c.wall : STONE_LIGHT, c ? wallMat(c, 1) : M.ASHLAR)
        const uv = [t0 * 2, -d0, t1 * 2, -d1, t1 * 2, 0, t0 * 2, 0]
        const q: [V3, V3, V3, V3] = [P(t0, e.side, d0), P(t1, e.side, d1), P(t1, e.side, 0), P(t0, e.side, 0)]
        if (e.side) b.quad(...q, N, uv)
        else b.quad(q[1], q[0], q[3], q[2], N, [uv[2], uv[3], uv[0], uv[1], uv[6], uv[7], uv[4], uv[5]])
        // Bogensteine
        b.use(c ? c.trim : '#efe6d6', M.PAINT)
        const o = (p: V3, k: number, dy: number): V3 => [p[0] + n.x * k, p[1] + dy, p[2] + n.z * k]
        const a0 = P(t0, e.side, d0), a1 = P(t1, e.side, d1)
        const vou: [V3, V3, V3, V3] = [o(a0, 0.035, 0), o(a1, 0.035, 0), o(a1, 0.035, Math.min(0.12, d1)), o(a0, 0.035, Math.min(0.12, d0))]
        if (e.side) b.quad(...vou, N)
        else b.quad(vou[1], vou[0], vou[3], vou[2], N)
        const un: [V3, V3, V3, V3] = [o(a0, 0, 0), o(a1, 0, 0), o(a1, 0.035, 0), o(a0, 0.035, 0)]
        if (e.side) b.quad(...un)
        else b.quad(un[1], un[0], un[3], un[2])
      }
    }
    return
  }

  if (s.kind === 'arcade') {
    b.begin(`sup|${x},${y},${z}|c`, ANIM.GROW, [centre[0], floorY(y - 1), centre[2]], 0.05)
    const H = 1.5 - (isHouse ? 0 : 0.15)
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d]
      const nz = z + DZ[d]
      if (w.house(nx, y - 1, nz) || supportAt(w, nx, y, nz).kind === 'arcade') continue
      const e = cellEdge(x, z, d, r)
      const m = e.pts.length
      const dropAt = (t: number) => {
        const q = Math.min(1, Math.abs((t - 0.5) / 0.38))
        return 0.1 + 0.46 * (1 - Math.sqrt(1 - q * q))
      }
      const ts = [0, 0.08, 0.12, 0.15, 0.2, 0.28, 0.38, 0.5, 0.62, 0.72, 0.8, 0.85, 0.88, 0.92, 1]
      const pt = (t: number, off: number, dy: number): V3 => {
        let i = 0
        while (i < m - 2 && e.pts[i + 1].t < t) i++
        const p = e.pts[i], q = e.pts[i + 1]
        const k = (t - p.t) / (q.t - p.t)
        const n = [p.nx + (q.nx - p.nx) * k, p.nz + (q.nz - p.nz) * k]
        return [p.x + (q.x - p.x) * k + n[0] * off, y0 - dy, p.z + (q.z - p.z) * k + n[1] * off]
      }
      b.use(c ? c.wall : STONE_LIGHT, c ? wallMat(c, 1) : M.ASHLAR)
      for (let i = 0; i < ts.length - 1; i++) {
        const [t0, t1] = [ts[i], ts[i + 1]]
        const [d0, d1] = [dropAt(t0), dropAt(t1)]
        b.quad(pt(t1, 0, d1), pt(t0, 0, d0), pt(t0, 0, 0), pt(t1, 0, 0), undefined, [e.u(t1), -d1, e.u(t0), -d0, e.u(t0), 0, e.u(t1), 0])
        b.quad(pt(t0, -0.2, d0), pt(t1, -0.2, d1), pt(t1, -0.2, 0), pt(t0, -0.2, 0))
        b.quad(pt(t0, 0, d0), pt(t1, 0, d1), pt(t1, -0.2, d1), pt(t0, -0.2, d0))
      }
      // Säulen an beiden Enden (geteilte Ecken fallen exakt zusammen)
      for (const t of [0.07, 0.93]) {
        const p = pt(t, -0.1, 0)
        const g = Frame.wall(p[0], y0 - H, p[2], e.pts[3].nx, e.pts[3].nz)
        b.use(c ? c.trim : STONE_LIGHT, M.PAINT)
        b.lathe(g, [[0.16, 0], [0.16, 0.08], [0.1, 0.13], [0.09, H - 0.66], [0.15, H - 0.58], [0.15, H - 0.5], [0.1, H - 0.5]], 9)
      }
    }
    return
  }

  // Holz: Streben, wo eine Wand daneben steht, sonst Stelzen
  b.begin(`sup|${x},${y},${z}|t`, ANIM.GROW, [centre[0], y0 - 1.4, centre[2]], 0.05)
  b.use(WOOD_DARK, M.PAINT)
  const solid = [0, 1, 2, 3].map((d) => w.house(x + DX[d], y - 1, z + DZ[d]))
  const land = landingBelow(w, x, y, z)
  const foot = land ? floorY(land.level) - 0.05 : SEABED
  const corner = [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]] as const
  const braced = solid.some(Boolean)
  for (let d = 0; d < 4; d++) {
    if (!solid[d]) continue
    for (const t of [0.2, 0.8]) {
      const uv = (n: number): [number, number] => (d === 0 ? [1 - n, t] : d === 1 ? [t, 1 - n] : d === 2 ? [n, t] : [t, n])
      const a = uv(0)
      const o = uv(0.8)
      const pa = at(x + a[0], z + a[1], y0 - 1.05)
      const pb = at(x + o[0], z + o[1], y0 - 0.05)
      b.beam(pa, pb, 0.11, 0.13)
      b.beam(at(x + a[0], z + a[1], y0 - 0.06), pb, 0.1, 0.12)
    }
  }
  if (!braced) {
    const pts = corner.map(([u, v]) => at(x + u, z + v, 0))
    pts.forEach((p, i) => {
      b.beam([p[0], foot, p[2]], [p[0], y0, p[2]], 0.14)
      const q = pts[(i + 1) % 4]
      b.beam([p[0], y0 - 0.1, p[2]], [q[0], y0 - 0.1, q[2]], 0.09, 0.13)
      const lo = Math.max(foot + 0.35, y0 - 1.25)
      b.beam([p[0], lo, p[2]], [q[0], y0 - 0.15, q[2]], 0.055)
    })
  }
}
