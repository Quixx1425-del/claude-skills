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

export type Change = { x: number; y: number; z: number; from: number; to: number }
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
    for (const c of changes) this.set(c.x, c.y, c.z, reverse ? c.from : c.to)
  }
  clear() {
    this.cells.clear()
    this.maxLevel = 0
  }
  toTuples(): CellTuple[] {
    return [...this.cells].map(([k, v]) => [...decodeKey(k), v] as CellTuple).sort((a, b) => a[1] - b[1] || a[0] - b[0] || a[2] - b[2])
  }
  load(tuples: CellTuple[], mode: Mode = 'hafen') {
    this.clear()
    this.mode = mode
    for (const [x, y, z, v] of tuples) this.set(x, y, z, v)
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
