import { type CellTuple, type Mode, YACHT, SAND, cellKey, isValidCell, isValidValue } from '../core/world'
import { PALETTE } from '../core/palette'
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
}

export interface SlotInfo { id: string; name: string; savedAt: string; count: number; world?: Mode }

export function toFile(name: string, cells: CellTuple[], world: Mode = 'hafen'): CityFile {
  return { format: FORMAT, version: world === 'hafen' ? 1 : VERSION, name, world, savedAt: new Date().toISOString(), palette: idsOf(world), cells }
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
  return { format: FORMAT, version: f.version, world, name: String(f.name ?? 'Unbenannt').slice(0, 40), savedAt: String(f.savedAt ?? new Date().toISOString()), palette: ids, cells }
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
  save(id: string, name: string, cells: CellTuple[], world: Mode = 'hafen'): boolean {
    const file = toFile(name, cells, world)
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
