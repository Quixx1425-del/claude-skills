import { DX, DZ, MAX_LEVEL, WORLD_R, inWorld } from './grid'
import { PALETTE } from './palette'

/** Zellwerte: EMPTY = Luft/Wasser, DECK = begehbare Fläche, 0..n = Haus in Palettenfarbe n */
export const EMPTY = -2
export const DECK = -1

/** Zusätzliche Werte der Welt „Goldriff“ (alle negativ, damit `house` = Wert ≥ 0 bleibt) */
export const SAND = -3
export const LAWN = -4
export const POOL = -5
export const DRIVE = -6
export const HELI = -7
export const CLUB = -8
export const ROCK = -9
export const JETTY = -10
export const YACHT = -11

export type Mode = 'hafen' | 'goldriff'

/** Möbelstück: Kennung, Rasterplatz in der Zelle (Viertelmeter), Drehung, Farbe */
export type Placed = [id: string, fx: number, fz: number, rot: number, col: number]
export interface RoomCell { wall: number; floor: number; items: Placed[] }
/** Laden oder Einrichtung einer Zelle; der Zellwert bleibt dabei unverändert. */
export type Meta = { layer: 'shop'; a?: string; b?: string } | { layer: 'room'; a?: RoomCell; b?: RoomCell }
export type Change = { x: number; y: number; z: number; from: number; to: number; meta?: Meta }
export type ShopTuple = [x: number, y: number, z: number, id: string]
export type RoomTuple = [x: number, y: number, z: number, wall: number, floor: number, items: Placed[]]
export interface Details { shops: ShopTuple[]; rooms: RoomTuple[] }
export type CellTuple = [x: number, y: number, z: number, v: number]

const OFF = 128
export const cellKey = (x: number, y: number, z: number) => ((x + OFF) * 256 + (z + OFF)) * 32 + y
export const decodeKey = (k: number): [number, number, number] => {
  const y = k % 32
  const c = (k - y) / 32
  const z = c % 256
  return [(c - z) / 256 - OFF, y, z - OFF]
}

export const isValidCell = (x: number, y: number, z: number) =>
  Number.isInteger(x) && Number.isInteger(y) && Number.isInteger(z) && y >= 0 && y < MAX_LEVEL && Math.abs(x) <= WORLD_R && Math.abs(z) <= WORLD_R && inWorld(x, z)

export const isValidValue = (v: number) => Number.isInteger(v) && v >= DECK && v < PALETTE.length

/** Reiner Datenspeicher der Stadt, ohne React und ohne Three.js. */
export class World {
  readonly cells = new Map<number, number>()
  readonly shops = new Map<number, string>()
  readonly rooms = new Map<number, RoomCell>()
  maxLevel = 0
  mode: Mode = 'hafen'

  get(x: number, y: number, z: number): number {
    if (y < 0) return EMPTY
    return this.cells.get(cellKey(x, y, z)) ?? EMPTY
  }
  house(x: number, y: number, z: number) {
    return this.get(x, y, z) >= 0
  }
  deck(x: number, y: number, z: number) {
    return this.get(x, y, z) === DECK
  }
  filled(x: number, y: number, z: number) {
    return this.get(x, y, z) !== EMPTY
  }
  set(x: number, y: number, z: number, v: number) {
    if (v === EMPTY) this.cells.delete(cellKey(x, y, z))
    else {
      this.cells.set(cellKey(x, y, z), v)
      if (y > this.maxLevel) this.maxLevel = y
    }
  }
  apply(changes: Change[], reverse = false) {
    for (const c of changes) {
      if (!c.meta) {
        this.set(c.x, c.y, c.z, reverse ? c.from : c.to)
        continue
      }
      const v = reverse ? c.meta.a : c.meta.b
      const m = (c.meta.layer === 'shop' ? this.shops : this.rooms) as Map<number, unknown>
      if (v === undefined) m.delete(cellKey(c.x, c.y, c.z))
      else m.set(cellKey(c.x, c.y, c.z), v)
    }
  }
  clear() {
    this.cells.clear()
    this.shops.clear()
    this.rooms.clear()
    this.maxLevel = 0
  }
  toTuples(): CellTuple[] {
    return [...this.cells].map(([k, v]) => [...decodeKey(k), v] as CellTuple).sort((a, b) => a[1] - b[1] || a[0] - b[0] || a[2] - b[2])
  }
  details(): Details {
    const at = (k: number) => decodeKey(k)
    return {
      shops: [...this.shops].map(([k, v]) => [...at(k), v]),
      rooms: [...this.rooms].map(([k, r]) => [...at(k), r.wall, r.floor, r.items]),
    }
  }
  load(tuples: CellTuple[], mode: Mode = 'hafen', details?: Partial<Details>) {
    this.clear()
    this.mode = mode
    for (const [x, y, z, v] of tuples) this.set(x, y, z, v)
    for (const [x, y, z, id] of details?.shops ?? []) this.shops.set(cellKey(x, y, z), id)
    for (const [x, y, z, wall, floor, items] of details?.rooms ?? []) this.rooms.set(cellKey(x, y, z), { wall, floor, items })
  }
}

/** Ein Haus ansetzen/aufstocken bzw. eine Fläche pflastern. */
export function planPlace(w: World, x: number, y: number, z: number, v: number): Change[] {
  if (!isValidCell(x, y, z)) return []
  const from = w.get(x, y, z)
  if (from === v || (from >= 0 && v === DECK)) return []
  return [{ x, y, z, from, to: v }]
}

/** Abriss: Haus im Erdgeschoss hinterlässt sein Fundament als Platz, ein zweiter Klick entfernt auch dieses. */
export function planRemove(w: World, x: number, y: number, z: number): Change[] {
  const from = w.get(x, y, z)
  if (from === EMPTY) return []
  return [{ x, y, z, from, to: from >= 0 && y === 0 ? DECK : EMPTY }]
}

export function planPaint(w: World, x: number, y: number, z: number, v: number): Change[] {
  const from = w.get(x, y, z)
  return from >= 0 && from !== v && v >= 0 ? [{ x, y, z, from, to: v }] : []
}

/** Wird ein Haus abgerissen, verschwinden auch sein Laden und seine Einrichtung. */
export function withDetails(w: World, changes: Change[]): Change[] {
  const extra: Change[] = []
  for (const c of changes) {
    if (c.meta || c.from < 0 || c.to >= 0) continue
    const k = cellKey(c.x, c.y, c.z)
    const at = { x: c.x, y: c.y, z: c.z, from: c.to, to: c.to }
    if (w.shops.has(k)) extra.push({ ...at, meta: { layer: 'shop', a: w.shops.get(k) } })
    if (w.rooms.has(k)) extra.push({ ...at, meta: { layer: 'room', a: w.rooms.get(k) } })
  }
  return [...changes, ...extra]
}

/** Zusammenhängendes Gebäude gleicher Farbe (für die Anzeige und Tests). */
export function buildingAt(w: World, x: number, y: number, z: number): CellTuple[] {
  const v = w.get(x, y, z)
  if (v < 0) return []
  const seen = new Set([cellKey(x, y, z)])
  const out: CellTuple[] = [[x, y, z, v]]
  for (let i = 0; i < out.length; i++) {
    const [cx, cy, cz] = out[i]
    const next: [number, number, number][] = [[cx, cy + 1, cz], [cx, cy - 1, cz]]
    for (let d = 0; d < 4; d++) next.push([cx + DX[d], cy, cz + DZ[d]])
    for (const [nx, ny, nz] of next) {
      const k = cellKey(nx, ny, nz)
      if (!seen.has(k) && w.get(nx, ny, nz) === v) {
        seen.add(k)
        out.push([nx, ny, nz, v])
      }
    }
  }
  return out
}
