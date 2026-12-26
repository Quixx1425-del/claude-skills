import { floorY, normalToWorld, toWorld } from '../core/grid'
import type { Radii } from '../core/rules'
import { DECK, type World } from '../core/world'
import { Frame, type V3 } from './MeshBuilder'

export const GRID = [0, 0.08, 0.16, 0.5, 0.84, 0.92, 1]
export const GRID_ROUND = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1]
export const gridFor = (r: Radii) => (r[0] > 0.3 ? GRID_ROUND : GRID)

/**
 * Rundet die Ecken einer Einheitszelle: das Eckquadrat wird stetig auf einen Viertelkreis abgebildet
 * (L∞-Norm → L2-Norm). Mit Radius 0.5 wird aus der Zelle ein Kreis und aus dem Walmdach ein Kegel.
 */
export function roundCell(u: number, v: number, r: Radii): { u: number; v: number; nu: number; nv: number } {
  const hu = u > 0.5
  const hv = v > 0.5
  const rad = r[hu ? (hv ? 2 : 1) : hv ? 3 : 0]
  const a = hu ? 1 - u : u
  const b = hv ? 1 - v : v
  if (rad <= 0 || a > rad || b > rad) return { u, v, nu: 0, nv: 0 }
  const p = rad - a
  const q = rad - b
  const l = Math.hypot(p, q)
  if (l < 1e-9) return { u, v, nu: 0, nv: 0 }
  const k = Math.max(p, q) / l
  const su = hu ? 1 : -1
  const sv = hv ? 1 : -1
  return { u: hu ? 1 - (rad - p * k) : rad - p * k, v: hv ? 1 - (rad - q * k) : rad - q * k, nu: (su * p) / l, nv: (sv * q) / l }
}

/** Punkt der Zelle (x,z) an lokaler Position (u,v), gerundet und in Weltkoordinaten. */
export function cellPoint(x: number, z: number, u: number, v: number, r: Radii, y: number): V3 {
  const p = roundCell(u, v, r)
  const w = toWorld(x + p.u, z + p.v)
  return [w.x, y, w.z]
}

export interface EdgePoint { x: number; z: number; nx: number; nz: number; t: number; lx: number; lz: number; lnx: number; lnz: number }
export interface Edge {
  pts: EdgePoint[]
  /** Rahmen in der Kantenmitte, n zeigt nach außen */
  mid: (y: number) => Frame
  len: number
  /** durchlaufende Koordinate entlang der Kante für Texturen */
  u: (t: number) => number
}

export const edgeUV = (d: number, t: number): [number, number] => (d === 0 ? [1, t] : d === 1 ? [1 - t, 1] : d === 2 ? [0, 1 - t] : [t, 0])

const EN = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const

export function cellEdge(x: number, z: number, d: number, r: Radii): Edge {
  const pts = gridFor(r).map((t) => {
    const [u, v] = edgeUV(d, t)
    const p = roundCell(u, v, r)
    const flat = !p.nu && !p.nv
    const lnx = flat ? EN[d][0] : p.nu
    const lnz = flat ? EN[d][1] : p.nv
    const w = toWorld(x + p.u, z + p.v)
    const n = normalToWorld(x + p.u, z + p.v, lnx, lnz)
    return { x: w.x, z: w.z, nx: n.x, nz: n.z, t, lx: x + p.u, lz: z + p.v, lnx, lnz }
  })
  const m = pts[(pts.length - 1) / 2]
  const a = pts[0]
  const b = pts[pts.length - 1]
  const along = d === 0 ? z : d === 1 ? -x - 1 : d === 2 ? -z - 1 : x
  return {
    pts,
    len: Math.hypot(b.x - a.x, b.z - a.z),
    mid: (y) => Frame.wall(m.x, y, m.z, m.nx, m.nz),
    // Blickrichtung von außen: rechts = -Kantenrichtung
    u: (t) => -(along + t) * 2,
  }
}

/** Vorgebackene Umgebungsverdeckung: tastet belegte Zellen rund um den Punkt entlang der Normalen ab. */
export function occlusion(w: World, lx: number, y: number, lz: number, nx: number, ny: number, nz: number): number {
  let o = 0
  const probe = (dx: number, dy: number, dz: number, k: number) => {
    const py = (y + dy - 0.42) / 1.5
    const l = Math.floor(py)
    if (l < 0) {
      if (w.filled(Math.floor(lx + dx), 0, Math.floor(lz + dz))) o += k
      return
    }
    const v = w.get(Math.floor(lx + dx), l, Math.floor(lz + dz))
    if (v >= 0) o += k
    else if (v === DECK && y + dy - floorY(l) < 0.12) o += k
  }
  const s = 0.22
  probe(nx * s, ny * 0.35, nz * s, 0.2)
  probe(nx * s, ny * 0.35 - 0.3, nz * s, 0.16)
  probe(nx * s, ny * 0.35 + 0.45, nz * s, 0.16)
  probe(nx * s - nz * 0.24 + (ny ? 0.24 : 0), ny * 0.35, nz * s + nx * 0.24, 0.14)
  probe(nx * s + nz * 0.24 - (ny ? 0.24 : 0), ny * 0.35, nz * s - nx * 0.24, 0.14)
  if (ny) {
    probe(0, ny * 0.35, 0.24, 0.14)
    probe(0, ny * 0.35, -0.24, 0.14)
  }
  return 1 - Math.min(0.62, o)
}
