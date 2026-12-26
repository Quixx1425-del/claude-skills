import { type CellTuple, type Details, type Mode, type Placed, type RoomTuple, type ShopTuple, YACHT, SAND, cellKey, isValidCell, isValidValue } from '../core/world'
import { PALETTE } from '../core/palette'
import { FLOORS, WALLS, furniture } from '../core/furniture'
import { shopOf } from '../core/shops'
import { VILLAS } from '../goldriff/items'

export const FORMAT = 'salzwinkel-stadt'
export const VERSION = 2
const idsOf = (m: Mode) => (m === 'goldriff' ? VILLAS : PALETTE).map((c) => c.id)
const PREFIX = 'salzwinkel:'

export interface CityFile {
  format: typeof FORMAT
  version: number
  name: string
  /** fehlt bei Städten aus Version 1 */
  world: Mode
  savedAt: string
  /** Farbnamen in Reihenfolge der Indizes – macht Dateien unabhängig von späteren Palettenänderungen */
  palette: string[]
  /** [x, Etage, z, Wert]; Wert -1 = Pflaster, sonst Index in `palette` */
  cells: CellTuple[]
  /** [x, Etage, z, Ladenart]; fehlt in älteren Dateien */
  shops?: ShopTuple[]
  /** [x, Etage, z, Wand, Boden, Möbel] */
  rooms?: RoomTuple[]
}

export interface SlotInfo { id: string; name: string; savedAt: string; count: number; world?: Mode }

export function toFile(name: string, cells: CellTuple[], world: Mode = 'hafen', details?: Details): CityFile {
  return { format: FORMAT, version: world === 'hafen' ? 1 : VERSION, name, world, savedAt: new Date().toISOString(), palette: idsOf(world), cells, ...(details?.shops.length ? { shops: details.shops } : {}), ...(details?.rooms.length ? { rooms: details.rooms } : {}) }
}

export class ImportError extends Error {}

/** Prüft fremde Daten vollständig, bevor sie die Stadt ersetzen. */
export function parseFile(text: string): CityFile {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new ImportError('Die Datei enthält kein gültiges JSON.')
  }
  const f = raw as Partial<CityFile> | null
  if (!f || typeof f !== 'object' || f.format !== FORMAT || !Array.isArray(f.cells)) throw new ImportError('Das ist keine Salzwinkel-Stadt.')
  if (typeof f.version !== 'number' || f.version > VERSION) throw new ImportError('Diese Stadt stammt aus einer neueren Version.')
  if (f.world !== undefined && f.world !== 'hafen' && f.world !== 'goldriff') throw new ImportError('Diese Stadt gehört zu einer unbekannten Welt.')
  const world: Mode = f.world ?? 'hafen'
  const ids = idsOf(world)
  const names = Array.isArray(f.palette) ? f.palette : ids
  const map = names.map((id) => ids.indexOf(id))
  const seen = new Set<number>()
  const cells: CellTuple[] = []
  for (const c of f.cells as unknown[]) {
    if (!Array.isArray(c) || c.length !== 4) throw new ImportError('Die Stadt enthält beschädigte Zellen.')
    const [x, y, z, v] = c as number[]
    const fixed = world === 'goldriff' ? Number.isInteger(v) && v <= SAND && v >= YACHT : v === -1
    const mapped = fixed ? v : map[v]
    if (!isValidCell(x, y, z) || mapped === undefined || (!fixed && (mapped < 0 || (world === 'hafen' && !isValidValue(mapped))))) throw new ImportError('Die Stadt enthält ungültige Zellen oder Farben.')
    const k = cellKey(x, y, z)
    if (seen.has(k)) throw new ImportError('Die Stadt enthält doppelte Zellen.')
    seen.add(k)
    cells.push([x, y, z, mapped])
  }
  const houses = new Set(cells.filter((c) => c[3] >= 0).map((c) => cellKey(c[0], c[1], c[2])))
  const { shops, rooms } = parseDetails(f, houses)
  return { shops, rooms, format: FORMAT, version: f.version, world, name: String(f.name ?? 'Unbenannt').slice(0, 40), savedAt: String(f.savedAt ?? new Date().toISOString()), palette: ids, cells }
}

/** Läden und Möbel: Unbekanntes wird übergangen, damit die Stadt trotzdem öffnet. */
function parseDetails(f: Partial<CityFile>, houses: Set<number>): Details {
  const ok = (c: unknown): c is [number, number, number, ...unknown[]] => Array.isArray(c) && isValidCell(c[0], c[1], c[2]) && houses.has(cellKey(c[0], c[1], c[2]))
  const int = (v: unknown, n: number) => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < n ? (v as number) : 0)
  const shops: ShopTuple[] = []
  for (const c of Array.isArray(f.shops) ? (f.shops as unknown[]) : []) if (ok(c) && typeof c[3] === 'string' && shopOf(c[3])) shops.push([c[0], c[1], c[2], c[3]])
  const rooms: RoomTuple[] = []
  for (const c of Array.isArray(f.rooms) ? (f.rooms as unknown[]) : []) {
    if (!ok(c) || !Array.isArray(c[5])) continue
    const items: Placed[] = []
    for (const p of (c[5] as unknown[]).slice(0, 120)) {
      if (!Array.isArray(p) || typeof p[0] !== 'string') continue
      const def = furniture(p[0])
      if (def && [p[1], p[2]].every((v) => Number.isInteger(v) && v >= 0 && v <= 16)) items.push([p[0], p[1], p[2], int(p[3], 4), int(p[4], def.colors.length)])
    }
    rooms.push([c[0], c[1], c[2], int(c[3], WALLS.length), int(c[4], FLOORS.length), items])
  }
  return { shops, rooms }
}

/** localStorage kann fehlen (privater Modus, eingebettete Seite) – dann bleibt alles im Arbeitsspeicher. */
export interface Store { get(k: string): string | null; set(k: string, v: string): boolean; del(k: string): void; persistent: boolean }
export function createStore(): Store {
  try {
    const t = PREFIX + 'test'
    localStorage.setItem(t, '1')
    localStorage.removeItem(t)
    return {
      persistent: true,
      get: (k) => localStorage.getItem(PREFIX + k),
      set: (k, v) => {
        try {
          localStorage.setItem(PREFIX + k, v)
          return true
        } catch {
          return false
        }
      },
      del: (k) => localStorage.removeItem(PREFIX + k),
    }
  } catch {
    const m = new Map<string, string>()
    return { persistent: false, get: (k) => m.get(k) ?? null, set: (k, v) => (m.set(k, v), true), del: (k) => void m.delete(k) }
  }
}

export class Saves {
  constructor(readonly store: Store = createStore()) {}
  list(): SlotInfo[] {
    try {
      const l = JSON.parse(this.store.get('index') ?? '[]') as SlotInfo[]
      return Array.isArray(l) ? l.sort((a, b) => b.savedAt.localeCompare(a.savedAt)) : []
    } catch {
      return []
    }
  }
  save(id: string, name: string, cells: CellTuple[], world: Mode = 'hafen', details?: Details): boolean {
    const file = toFile(name, cells, world, details)
    if (!this.store.set(`stadt:${id}`, JSON.stringify(file))) return false
    const rest = this.list().filter((s) => s.id !== id)
    return this.store.set('index', JSON.stringify([{ id, name, savedAt: file.savedAt, count: cells.length, world }, ...rest]))
  }
  load(id: string): CityFile | null {
    const t = this.store.get(`stadt:${id}`)
    if (!t) return null
    try {
      return parseFile(t)
    } catch {
      return null
    }
  }
  remove(id: string) {
    this.store.del(`stadt:${id}`)
    this.store.set('index', JSON.stringify(this.list().filter((s) => s.id !== id)))
  }
}
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
