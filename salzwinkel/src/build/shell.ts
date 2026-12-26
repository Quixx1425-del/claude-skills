import { DX, DZ, SEABED, floorY } from '../core/grid'
import { hash } from '../core/hash'
import type { HouseColor } from '../core/palette'
import { PALETTE } from '../core/palette'
import {
  type Radii, deckRadii, houseRadii, isLighthouse, isRoofed, needsRailing, plazaAt, roofEdge, roofField, roofProfile, towerSpan,
} from '../core/rules'
import type { World } from '../core/world'
import { ANIM, Frame, M, type MeshBuilder, type V3, cross, faceNormal, mix, norm, sub } from './MeshBuilder'
import { type Edge, cellEdge, cellPoint, edgeUV, gridFor, occlusion } from './shape'
import { roundWindow } from './facade'

export interface Extras {
  smokes: V3[]
  beacons: V3[]
  helis: V3[]
  boats: { x: number; z: number; yaw: number; seed: number }[]
}

export const STONE = '#a89f94'
export const STONE_LIGHT = '#d9d0c1'
export const WOOD = '#9a6f4e'
export const WOOD_DARK = '#6d4a36'

const eqR = (a: Radii, b: Radii) => a.every((v, i) => v === b[i])

/** Profilleiste entlang einer Kante: [y0,y1] hoch, von nIn bis nOut entlang der Normalen. */
export function sweep(b: MeshBuilder, e: Edge, y0: number, y1: number, nOut: number, nIn = 0, i0 = 0, i1 = e.pts.length - 1, ends = false) {
  const P = (i: number, n: number, y: number): V3 => [e.pts[i].x + e.pts[i].nx * n, y, e.pts[i].z + e.pts[i].nz * n]
  const uv = (i: number, v0: number, v1: number) => [e.u(e.pts[i + 1].t), v0, e.u(e.pts[i].t), v0, e.u(e.pts[i].t), v1, e.u(e.pts[i + 1].t), v1]
  for (let i = i0; i < i1; i++) {
    const p = e.pts[i]
    const q = e.pts[i + 1]
    const k = b.vert(P(i + 1, nOut, y0), [q.nx, 0, q.nz], e.u(q.t), y0)
    b.vert(P(i, nOut, y0), [p.nx, 0, p.nz], e.u(p.t), y0)
    b.vert(P(i, nOut, y1), [p.nx, 0, p.nz], e.u(p.t), y1)
    b.vert(P(i + 1, nOut, y1), [q.nx, 0, q.nz], e.u(q.t), y1)
    b.face(k, k + 1, k + 2)
    b.face(k, k + 2, k + 3)
    b.quad(P(i + 1, nOut, y1), P(i, nOut, y1), P(i, nIn, y1), P(i + 1, nIn, y1), [0, 1, 0], uv(i, 0, nOut - nIn))
    b.quad(P(i + 1, nIn, y0), P(i, nIn, y0), P(i, nOut, y0), P(i + 1, nOut, y0), [0, -1, 0], uv(i, 0, nOut - nIn))
    if (nIn !== 0) b.quad(P(i, nIn, y0), P(i + 1, nIn, y0), P(i + 1, nIn, y1), P(i, nIn, y1), [-p.nx, 0, -p.nz], uv(i, y0, y1))
  }
  if (ends) {
    b.quad(P(i0, nOut, y0), P(i0, nIn, y0), P(i0, nIn, y1), P(i0, nOut, y1))
    b.quad(P(i1, nIn, y0), P(i1, nOut, y0), P(i1, nOut, y1), P(i1, nIn, y1))
  }
}

/** Ebene Fläche in Zellform */
export function plate(b: MeshBuilder, w: World, x: number, z: number, r: Radii, y: number, up: boolean) {
  const g = gridFor(r)
  const n = g.length
  const base = b.nv
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const p = cellPoint(x, z, g[i], g[j], r, y)
      // minimal nach innen versetzt abtasten, damit Kanten zwischen Zellen gleich hell sind
      b.vert(p, [0, up ? 1 : -1, 0], (x + g[i]) * 2, (z + g[j]) * 2, up ? occlusion(w, x + g[i], y, z + g[j], 0, 1, 0) : 0.62)
    }
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const a = base + i * n + j
      if (up) {
        b.face(a, a + 1, a + n)
        b.face(a + 1, a + n + 1, a + n)
      } else {
        b.face(a, a + n, a + 1)
        b.face(a + 1, a + n, a + n + 1)
      }
    }
}

export const wallMat = (c: HouseColor, y: number) =>
  c.style === 'klinker' ? M.BRICK : c.style === 'planken' ? M.PLANKS : c.style === 'fachwerk' && y === 0 ? M.BRICK : M.PLASTER

export function houseWalls(b: MeshBuilder, w: World, x: number, y: number, z: number) {
  const ci = w.get(x, y, z)
  const c = PALETTE[ci]
  const r = houseRadii(w, x, y, z)
  const y0 = floorY(y)
  const y1 = floorY(y + 1)
  const span = towerSpan(w, x, y, z)
  const light = isLighthouse(span)
  const roofed = isRoofed(w, x, y, z)
  const centre = cellPoint(x, z, 0.5, 0.5, r, y0)
  const mat = light ? M.PLASTER : wallMat(c, y)
  const wallCol = light && (y - span!.from) % 2 === 1 ? '#fbf6ea' : c.style === 'fachwerk' && y === 0 ? mix(c.wall, '#b5735a', 0.42) : c.wall

  for (let d = 0; d < 4; d++) {
    if (w.house(x + DX[d], y, z + DZ[d])) continue
    const e = cellEdge(x, z, d, r)
    const n = e.pts.length
    b.begin(`w|${x},${y},${z}|${d}|${ci}`, ANIM.GROW, centre)
    b.use(wallCol, mat)
    const rows = [y0, y0 + 0.4, y1 - 0.4, y1]
    const base = b.nv
    for (const yy of rows)
      for (const p of e.pts) b.vert([p.x, yy, p.z], [p.nx, 0, p.nz], e.u(p.t), yy, occlusion(w, p.lx, yy + (yy === y1 ? -0.05 : 0.02), p.lz, p.lnx, 0, p.lnz))
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < n - 1; i++) {
        const a = base + j * n + i
        b.face(a + 1, a, a + n)
        b.face(a + 1, a + n, a + n + 1)
      }

    b.ao = 0.95
    if (y === 0) {
      b.use(STONE, M.ASHLAR)
      sweep(b, e, y0, y0 + 0.19, 0.055)
    }
    const timber = c.style === 'fachwerk' && !light
    if (timber && y > 0) {
      b.use(c.trim, M.PAINT)
      sweep(b, e, y0, y0 + 0.1, 0.035)
      sweep(b, e, y1 - 0.11, y1, 0.035)
      const f = e.mid(y0)
      const half = e.len * 0.34
      const h = hash(x * 4 + d, z, y, 91)
      if (r[0] < 0.3) {
        for (const s of [-1, 1]) {
          b.box(f, s * half, 0.75, 0.012, 0.09, 1.3, 0.045, 0, false)
          if (h < 0.75) {
            const lean = h < 0.4 ? s : -s
            const g = f.at(s * (half - 0.16), 0.75, 0.01).roll(lean * 0.2)
            b.box(g, 0, 0, 0, 0.07, 1.3, 0.04, 0, false)
          }
        }
        // Ständer an der Gebäudenaht
        if (w.get(x + (d & 1 ? (d === 1 ? 1 : -1) : 0), y, z + (d & 1 ? 0 : d === 0 ? -1 : 1)) === ci) sweep(b, e, y0, y1, 0.03, 0, 0, 1)
      }
    } else if (!roofed) {
      b.use(light ? '#fbf6ea' : c.trim, M.PAINT)
      sweep(b, e, y1 - 0.045, y1 + 0.035, 0.045)
    }
    if (roofed) {
      b.use(timber ? c.trim : light ? '#fbf6ea' : c.trim, M.PAINT)
      sweep(b, e, y1 - 0.16, y1 - 0.05, 0.06)
    }
    // Ecklisenen
    if ((c.style === 'klinker' || c.style === 'planken') && r[0] < 0.3) {
      b.use(c.trim, M.PAINT)
      const [a, z2] = [e.pts[0], e.pts[n - 1]]
      if (Math.abs(a.lx - Math.round(a.lx)) > 1e-6 && Math.abs(a.lz - Math.round(a.lz)) > 1e-6) sweep(b, e, y0, y1 - 0.05, 0.028, 0, 0, 1, true)
      if (Math.abs(z2.lx - Math.round(z2.lx)) > 1e-6 && Math.abs(z2.lz - Math.round(z2.lz)) > 1e-6) sweep(b, e, y0, y1 - 0.05, 0.028, 0, n - 2, n - 1, true)
    }
  }

  // Übergänge zwischen unterschiedlich gerundeten Geschossen schließen
  const below = w.house(x, y - 1, z)
  const lower: Radii = y === 0 ? deckRadii(w, x, 0, z) : below ? houseRadii(w, x, y - 1, z) : r
  if (!eqR(lower, r)) {
    b.begin(`cap|${x},${y},${z}`, ANIM.GROW, centre)
    b.use(y === 0 ? STONE_LIGHT : c.trim, y === 0 ? M.COBBLE : M.PAINT)
    plate(b, w, x, z, lower, y0 + (y === 0 ? 0 : 0.01), true)
  }
  if (y > 0 && (!below || !eqR(lower, r))) {
    b.begin(`sof|${x},${y},${z}`, ANIM.GROW, centre)
    b.use(WOOD, M.DECKING)
    plate(b, w, x, z, r, y0 - 0.005, false)
  }
}

/** Dach einer Zelle inkl. Traufe, Giebelwand, Firstziegeln. */
export function houseRoof(b: MeshBuilder, w: World, x: number, y: number, z: number, extras: Extras, custom?: HouseColor) {
  if (!isRoofed(w, x, y, z)) return
  const ci = w.get(x, y, z)
  const c = custom ?? PALETTE[ci]
  const span = towerSpan(w, x, y, z)
  if (isLighthouse(span)) return lantern(b, w, x, y, z, c, extras)
  const r = houseRadii(w, x, y, z)
  const y1 = floorY(y + 1)
  const g = gridFor(r)
  const n = g.length
  const field = roofField(w, x, y, z)
  const pitch = span ? 1.95 + hash(x, z, 7) * 0.5 : c.pitch
  const H = (d: number) => (span ? d * 2 * pitch * (0.62 + 0.38 * Math.min(1, d * 3)) : roofProfile(d, pitch))
  const D = g.map((u) => g.map((v) => field(x + u, z + v)))
  const kinds = [0, 1, 2, 3].map((d) => roofEdge(w, x, y, z, d))
  let sig = 0
  for (const row of D) for (const v of row) sig = (sig * 31 + Math.round(v * 100)) | 0
  const centre = cellPoint(x, z, 0.5, 0.5, r, y1)
  const key = `${x},${y},${z}|${ci}|${sig}|${kinds.map((k) => k[0]).join('')}`
  const thatch = c.roofStyle === 'reet'
  const mat = thatch ? M.THATCH : c.roofStyle === 'schiefer' ? M.SLATE : M.TILES

  b.begin(`r|${key}`, ANIM.ROOF, centre, 0.1)
  b.use(c.roof, mat)

  const P = g.map((u, i) => g.map((v, j) => cellPoint(x, z, u, v, r, y1 + H(D[i][j]))))
  type Tri = { v: [number, number][]; n: V3; uAxis: boolean }
  const tris: Tri[] = []
  for (let i = 0; i < n - 1; i++)
    for (let j = 0; j < n - 1; j++) {
      const mid = field(x + (g[i] + g[i + 1]) / 2, z + (g[j] + g[j + 1]) / 2)
      const d1 = Math.abs((D[i][j] + D[i + 1][j + 1]) / 2 - mid)
      const d2 = Math.abs((D[i + 1][j] + D[i][j + 1]) / 2 - mid)
      // Diagonale entlang des Grats legen
      const quads: [number, number][][] = d1 <= d2 + 1e-9
        ? [[[i, j], [i, j + 1], [i + 1, j + 1]], [[i, j], [i + 1, j + 1], [i + 1, j]]]
        : [[[i, j], [i, j + 1], [i + 1, j]], [[i, j + 1], [i + 1, j + 1], [i + 1, j]]]
      for (const t of quads) {
        const v = t as Tri['v']
        const [a, q, s] = v.map(([k, l]) => P[k][l])
        // Gradient des Feldes bestimmt die Laufrichtung der Ziegel
        const gu = Math.max(...v.map(([k, l]) => Math.max(...v.map(([k2, l2]) => (l === l2 && k !== k2 ? Math.abs((D[k][l] - D[k2][l2]) / (g[k] - g[k2])) : 0)))))
        const gv = Math.max(...v.map(([k, l]) => Math.max(...v.map(([k2, l2]) => (k === k2 && l !== l2 ? Math.abs((D[k][l] - D[k2][l2]) / (g[l] - g[l2])) : 0)))))
        tris.push({ v, n: faceNormal(a, q, s), uAxis: gu > gv })
      }
    }
  const touch = new Map<number, V3[]>()
  for (const t of tris) for (const [i, j] of t.v) {
    const k = i * 32 + j
    const l = touch.get(k)
    if (l) l.push(t.n)
    else touch.set(k, [t.n])
  }
  const smooth = (i: number, j: number, m: V3): V3 => {
    const o: V3 = [0, 0, 0]
    for (const q of touch.get(i * 32 + j)!) if (q[0] * m[0] + q[1] * m[1] + q[2] * m[2] > 0.8) for (let k = 0; k < 3; k++) o[k] += q[k]
    return o
  }
  const ao = g.map((u) => g.map((v) => 0.35 + 0.65 * occlusion(w, x + u, y1 + 0.1, z + v, 0, 0.4, 0)))
  for (const t of tris) {
    const ids = t.v.map(([i, j]) => b.vert(P[i][j], smooth(i, j, t.n), span ? Math.atan2(g[j] - 0.5, g[i] - 0.5) * 2 : t.uAxis ? (z + g[j]) * 2 : (x + g[i]) * 2, D[i][j] * 2.9 * (span ? 1.9 : 1), ao[i][j]))
    b.face(ids[0], ids[1], ids[2])
  }

  // Traufen und Ortgänge
  const E = 0.17
  const th = thatch ? 0.17 : 0.085
  kinds.forEach((kind, d) => {
    if (kind === 'inner') return
    const e = cellEdge(x, z, d, r)
    const h = e.pts.map((p) => {
      const [u, v] = edgeUV(d, p.t)
      return H(field(x + u, z + v))
    })
    if (kind === 'wall' || kind === 'gable') {
      b.use(c.wall, wallMat(c, y + 1))
      for (let i = 0; i < e.pts.length - 1; i++) {
        const p = e.pts[i]
        const q = e.pts[i + 1]
        b.quad([q.x, y1, q.z], [p.x, y1, p.z], [p.x, y1 + h[i], p.z], [q.x, y1 + h[i + 1], q.z], [p.nx, 0, p.nz], [e.u(q.t), y1, e.u(p.t), y1, e.u(p.t), y1 + h[i], e.u(q.t), y1 + h[i + 1]])
      }
      if (kind === 'wall') return
    }
    const convexA = e.pts[0].lnx !== e.pts[3].lnx || e.pts[0].lnz !== e.pts[3].lnz
    const last = e.pts.length - 1
    const convexB = e.pts[last].lnx !== e.pts[3].lnx || e.pts[last].lnz !== e.pts[3].lnz
    const drop = (t: number) => 0.08 * (kind === 'eave' ? 1 : Math.max(convexA ? 1 - t / 0.16 : 0, convexB ? 1 - (1 - t) / 0.16 : 0, 0))
    const at = (i: number, out: number, dy: number): V3 => [e.pts[i].x + e.pts[i].nx * out, y1 + h[i] + dy, e.pts[i].z + e.pts[i].nz * out]
    for (let i = 0; i < last; i++) {
      const p = e.pts[i]
      const q = e.pts[i + 1]
      const a0 = at(i, E, -drop(p.t))
      const a1 = at(i + 1, E, -drop(q.t))
      const nTop = faceNormal(a1, a0, at(i, 0, 0))
      const uv = [e.u(q.t), -0.18, e.u(p.t), -0.18, e.u(p.t), 0, e.u(q.t), 0]
      b.use(c.roof, mat)
      b.quad(a1, a0, at(i, 0, 0), at(i + 1, 0, 0), nTop, uv)
      b.use(thatch ? mix(c.roof, '#5a3f2a', 0.25) : kind === 'gable' ? c.trim : mix(c.trim, c.roof, 0.25), thatch ? M.THATCH : M.PAINT)
      const l0 = at(i, E, -drop(p.t) - th)
      const l1 = at(i + 1, E, -drop(q.t) - th)
      const k = b.vert(l1, [q.nx, 0, q.nz], e.u(q.t), 0)
      b.vert(l0, [p.nx, 0, p.nz], e.u(p.t), 0)
      b.vert(a0, [p.nx, 0, p.nz], e.u(p.t), th)
      b.vert(a1, [q.nx, 0, q.nz], e.u(q.t), th)
      b.face(k, k + 1, k + 2)
      b.face(k, k + 2, k + 3)
      b.ao = 0.55
      b.quad(at(i + 1, 0, -0.13), at(i, 0, -0.13), l0, l1)
      b.ao = 1
    }
    b.use(c.trim, M.PAINT)
    b.quad(at(0, E, -drop(0) - th), at(0, 0, -0.13), at(0, 0, 0), at(0, E, -drop(0)))
    b.quad(at(last, 0, -0.13), at(last, E, -drop(1) - th), at(last, E, -drop(1)), at(last, 0, 0))
  })

  // Firste und Grate: konvexe Knicke zwischen benachbarten Dreiecken
  if (!span) {
    b.use(thatch ? mix(c.roof, '#7a5a35', 0.5) : mix(c.roof, '#2b1f2a', 0.18), thatch ? M.THATCH : M.PAINT)
    const edges = new Map<string, Tri>()
    const ridge = (p0: V3, q0: V3) => {
      const g = norm(sub(q0, p0))
      const p: V3 = [p0[0] - g[0] * 0.03, p0[1] - g[1] * 0.03, p0[2] - g[2] * 0.03]
      const q: V3 = [q0[0] + g[0] * 0.03, q0[1] + g[1] * 0.03, q0[2] + g[2] * 0.03]
      const s = norm(cross(sub(q, p), [0, 1, 0]))
      const wd = thatch ? 0.15 : 0.085
      const up = thatch ? 0.07 : 0.05
      const S = (v: V3, k: number, dy: number): V3 => [v[0] + s[0] * k, v[1] + dy, v[2] + s[2] * k]
      b.quad(S(p, wd, -wd * 0.75), S(q, wd, -wd * 0.75), S(q, 0, up), S(p, 0, up))
      b.quad(S(q, -wd, -wd * 0.75), S(p, -wd, -wd * 0.75), S(p, 0, up), S(q, 0, up))
    }
    for (const t of tris)
      for (let k = 0; k < 3; k++) {
        const a = t.v[k]
        const q = t.v[(k + 1) % 3]
        const ka = a[0] * 32 + a[1]
        const kq = q[0] * 32 + q[1]
        const id = ka < kq ? `${ka}-${kq}` : `${kq}-${ka}`
        const o = edges.get(id)
        if (!o) edges.set(id, t)
        else if (o.n[0] * t.n[0] + o.n[1] * t.n[1] + o.n[2] * t.n[2] < 0.8) {
          const far = o.v.find((v) => !(v[0] === a[0] && v[1] === a[1]) && !(v[0] === q[0] && v[1] === q[1]))!
          const rel = sub(P[far[0]][far[1]], P[a[0]][a[1]])
          if (rel[0] * t.n[0] + rel[1] * t.n[1] + rel[2] * t.n[2] < 0) ridge(P[a[0]][a[1]], P[q[0]][q[1]])
        }
      }
    for (const d of [0, 1]) {
      if (kinds[d] !== 'inner') continue
      for (let j = 0; j < n - 1; j++) {
        const m = (g[j] + g[j + 1]) / 2
        const at = (o: number) => (d === 0 ? field(x + 1 + o, z + m) : field(x + m, z + 1 + o))
        if (at(-0.05) < at(0) - 0.02 && at(0.05) < at(0) - 0.02) {
          if (d === 0) ridge(P[n - 1][j], P[n - 1][j + 1])
          else ridge(P[j][n - 1], P[j + 1][n - 1])
        }
      }
    }
  }

  // Giebelfenster und Fachwerk im Giebel
  kinds.forEach((kind, d) => {
    if (kind !== 'gable') return
    const e = cellEdge(x, z, d, r)
    const f = e.mid(y1)
    const lit = hash(x * 4 + d, z, y, 95)
    b.begin(`gw|${key}|${d}`, ANIM.POP, f.p(0, 0.4, 0), 0.32)
    b.rand = lit
    if (c.style === 'fachwerk') {
      b.use(c.trim, M.PAINT)
      b.box(f, 0, 0.05, 0.015, e.len * 0.82, 0.09, 0.05, 0, false)
      b.box(f, 0, 0.63, 0.015, e.len * 0.36, 0.07, 0.05, 0, false)
    }
    roundWindow(b, f, 0, 0.36, 0.15, c, lit)
  })

  if (span) {
    b.begin(`fin|${key}`, ANIM.POP, [centre[0], y1 + H(0.5), centre[2]], 0.35)
    const f = new Frame([centre[0], y1 + H(0.5) - 0.06, centre[2]])
    b.use('#e8b64c', M.METAL)
    b.lathe(f, [[0.07, 0], [0.05, 0.08], [0.02, 0.12], [0.02, 0.5], [0, 0.55]], 6)
    b.gem(f, 0, 0.24, 0, 0.065)
    b.use(c.shutter === '#f6f2e4' ? c.door : c.shutter, M.CLOTH)
    const q = f.turn(0.6)
    b.tri(q.p(0.02, 0.3, 0), q.p(0.42, 0.4, 0), q.p(0.02, 0.5, 0), undefined, [0, 0, 1, 0.5, 0, 1])
    b.tri(q.p(0.02, 0.5, 0), q.p(0.42, 0.4, 0), q.p(0.02, 0.3, 0), undefined, [0, 1, 1, 0.5, 0, 0])
    return
  }

  // Gauben auf Traufseiten
  kinds.forEach((kind, d) => {
    if (kind !== 'eave' || w.house(x + DX[d], y, z + DZ[d]) || hash(x * 4 + d, z, y, 96) > 0.3) return
    if (field(x + 0.5, z + 0.5) < 0.49) return
    const f = cellEdge(x, z, d, r).mid(y1)
    b.begin(`dor|${key}|${d}`, ANIM.POP, f.p(0, 0.2, -0.4), 0.3)
    dormer(b, f, c, mat, hash(x * 4 + d, z, y, 97))
  })

  // Schornstein
  if (!custom && hash(x, z, y, 98) < 0.36) {
    const u = hash(x, z, y, 99) < 0.5 ? 0.33 : 0.67
    const v = hash(x, z, y, 100) < 0.5 ? 0.33 : 0.67
    const hh = H(field(x + u, z + v))
    const p = cellPoint(x, z, u, v, r, y1 + hh)
    const f = Frame.yaw(p[0], p[1], p[2], 0.2)
    b.begin(`chi|${key}`, ANIM.POP, p, 0.28)
    b.use('#b0604c', M.BRICK)
    b.box(f, 0, 0.16, 0, 0.26, 0.95, 0.26)
    b.use(STONE_LIGHT, M.PAINT)
    b.box(f, 0, 0.64, 0, 0.34, 0.07, 0.34)
    b.use('#8c4a3c', M.PAINT)
    b.lathe(f, [[0.07, 0.66], [0.055, 0.84], [0.075, 0.86], [0, 0.86]], 7)
    if (hash(x, z, y, 101) < 0.6) extras.smokes.push(f.p(0, 0.9, 0))
  }
}

function dormer(b: MeshBuilder, f: Frame, c: HouseColor, mat: number, lit: number) {
  const W = 0.34
  const front = -0.13
  const back = -1
  const sill = 0.04
  const top = 0.6
  const peak = 0.86
  b.use(c.wall, wallMat(c, 1))
  b.quad(f.p(-W, sill, front), f.p(W, sill, front), f.p(W, top, front), f.p(-W, top, front), f.n, [-W, 0, W, 0, W, top, -W, top])
  b.tri(f.p(-W, top, front), f.p(W, top, front), f.p(0, peak, front), f.n)
  b.quad(f.p(W, sill, front), f.p(W, sill, back), f.p(W, top, back), f.p(W, top, front), undefined, [0, 0, 1, 0, 1, top, 0, top])
  b.quad(f.p(-W, sill, back), f.p(-W, sill, front), f.p(-W, top, front), f.p(-W, top, back), undefined, [0, 0, 1, 0, 1, top, 0, top])
  const o = 0.09
  const dy = ((peak - top) / W) * o
  const fr = front + 0.09
  b.use(c.roof, mat)
  for (const s of [-1, 1]) {
    const e0 = f.p(s * (W + o), top - dy, fr)
    const e1 = f.p(s * (W + o), top - dy, back)
    const r0 = f.p(0, peak + 0.045, fr)
    const r1 = f.p(0, peak + 0.045, back)
    const uv = [0, 0, 0.9, 0, 0.9, 0.5, 0, 0.5]
    if (s > 0) b.quad(e0, e1, r1, r0, undefined, uv)
    else b.quad(e1, e0, r0, r1, undefined, uv)
  }
  b.use(c.trim, M.PAINT)
  for (const s of [-1, 1]) {
    const a = f.p(s * (W + o), top - dy - 0.03, fr - 0.02)
    b.beam(a, f.p(0, peak + 0.015, fr - 0.02), 0.04, 0.07)
  }
  roundWindow(b, f, 0, 0.36, 0.17, c, lit, front)
}

/** Leuchtturm-Laterne mit Galerie */
function lantern(b: MeshBuilder, w: World, x: number, y: number, z: number, c: HouseColor, extras: Extras) {
  const y1 = floorY(y + 1)
  const r = houseRadii(w, x, y, z)
  const p = cellPoint(x, z, 0.5, 0.5, r, y1)
  const f = new Frame(p)
  b.begin(`lh|${x},${y},${z}`, ANIM.POP, p, 0.15)
  b.use('#fbf6ea', M.PAINT)
  b.lathe(f, [[0.8, -0.18], [1.12, 0], [1.14, 0.1], [0, 0.1]], 20, false)
  b.use(c.door, M.METAL)
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2
    b.box(Frame.yaw(p[0], p[1], p[2], a), 0, 0.27, 1.05, 0.03, 0.36, 0.03)
    const n = ((i + 1) / 14) * Math.PI * 2
    b.beam([p[0] + Math.sin(a) * 1.05, y1 + 0.46, p[2] + Math.cos(a) * 1.05], [p[0] + Math.sin(n) * 1.05, y1 + 0.46, p[2] + Math.cos(n) * 1.05], 0.045)
  }
  b.use(c.wall, M.PAINT)
  b.lathe(f, [[0.62, 0.1], [0.62, 0.42], [0.56, 0.46]], 16)
  b.use('#ffe9b0', M.LAMP, 1)
  b.lathe(f, [[0.5, 0.44], [0.5, 1.16]], 12, true)
  b.use('#fbf6ea', M.PAINT)
  for (let i = 0; i < 8; i++) b.box(Frame.yaw(p[0], p[1], p[2], (i / 8) * Math.PI * 2), 0, 0.8, 0.51, 0.04, 0.74, 0.04)
  b.use(c.roof, M.METAL)
  b.lathe(f, [[0.5, 1.12], [0.68, 1.12], [0.64, 1.2], [0.5, 1.42], [0.24, 1.6], [0.07, 1.66], [0.05, 1.78], [0.09, 1.84], [0, 1.95]], 16)
  extras.beacons.push([p[0], y1 + 0.8, p[2]])
}

/** Fundament, Platz oder Terrasse */
export function ground(b: MeshBuilder, w: World, x: number, y: number, z: number) {
  const isDeck = w.deck(x, y, z)
  if (y > 0 && !isDeck) return
  const r = deckRadii(w, x, y, z)
  const y0 = floorY(y)
  const centre = cellPoint(x, z, 0.5, 0.5, r, y === 0 ? SEABED : y0)
  const overHouse = y > 0 && w.house(x, y - 1, z)
  b.begin(`g|${x},${y},${z}|${isDeck ? 1 : 0}`, y === 0 ? ANIM.GROW : ANIM.POP, centre)
  if (isDeck) {
    const garden = plazaAt(w, x, y, z) === 'garden'
    if (y === 0) b.use(garden ? '#8dbb62' : '#d8c6ab', garden ? M.GRASS : M.COBBLE)
    else b.use(overHouse ? '#dcae8a' : '#bd9067', overHouse ? M.COBBLE : M.DECKING)
    plate(b, w, x, z, r, y0, true)
    if (y > 0) {
      b.use(WOOD, M.DECKING)
      plate(b, w, x, z, r, y0 - 0.15, false)
    }
  }
  for (let d = 0; d < 4; d++) {
    const nx = x + DX[d]
    const nz = z + DZ[d]
    if (y > 0) {
      if (w.deck(nx, y, nz) || w.house(nx, y, nz)) continue
      const e = cellEdge(x, z, d, r)
      const col = overHouse ? PALETTE[w.get(x, y - 1, z)] : null
      b.use(col ? col.trim : WOOD, M.PAINT)
      sweep(b, e, y0 - 0.15, y0 + 0.03, 0.06, -0.1)
      if (needsRailing(w, x, y, z, d)) {
        sweep(b, e, y0 + 0.44, y0 + 0.51, 0, -0.08)
        if (!col) sweep(b, e, y0 + 0.24, y0 + 0.28, -0.02, -0.06)
        const L = e.pts.length - 1
        const seg = 7
        for (let i = 0; i <= seg; i++) {
          // Pfosten gleichmäßig entlang des Kantenzugs
          const s = (i / seg) * L
          const k = Math.min(L - 1, Math.floor(s))
          const t = s - k
          const p = e.pts[k]
          const q = e.pts[k + 1]
          const px = p.x + (q.x - p.x) * t
          const pz = p.z + (q.z - p.z) * t
          const g = Frame.wall(px, y0, pz, p.nx + (q.nx - p.nx) * t, p.nz + (q.nz - p.nz) * t)
          const main = i === 0 || i === seg
          b.box(g, 0, main ? 0.27 : 0.23, -0.04, main ? 0.09 : 0.045, main ? 0.56 : 0.44, main ? 0.09 : 0.045)
        }
      }
      continue
    }
    if (w.filled(nx, 0, nz)) continue
    const e = cellEdge(x, z, d, r)
    b.use(STONE, M.ASHLAR)
    const rows: [number, number, number][] = [[SEABED, 0.2, 0.35], [0.06, 0.07, 0.72], [y0 - 0.08, 0.02, 0.95]]
    const base = b.nv
    for (const [yy, out, ao] of rows) for (const p of e.pts) b.vert([p.x + p.nx * out, yy, p.z + p.nz * out], [p.nx, 0.1, p.nz], e.u(p.t), yy, ao)
    const n = e.pts.length
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < n - 1; i++) {
        const a = base + j * n + i
        b.face(a + 1, a, a + n)
        b.face(a + 1, a + n, a + n + 1)
      }
    b.use(STONE_LIGHT, M.ASHLAR)
    sweep(b, e, y0 - 0.1, y0 + (isDeck ? 0.025 : 0.005), 0.09, isDeck ? -0.1 : 0)
  }
}
