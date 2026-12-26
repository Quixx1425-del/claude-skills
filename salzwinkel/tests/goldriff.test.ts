import { describe, expect, it } from 'vitest'
import { CHUNK, buildChunk, chunkOf } from '../src/build/chunk'
import { DISCOVERIES, discoveriesIn } from '../src/core/discoveries'
import { starterShops, starterTown } from '../src/core/generator'
import { type CellTuple, CLUB, DRIVE, EMPTY, HELI, LAWN, POOL, ROCK, SAND, World, YACHT } from '../src/core/world'
import { ITEMS, STILT, VILLAS, bareIsland, fameOf, planAtoll, planClear, planItem, spillAt, starterResort, starterResortShops, yachtAt } from '../src/goldriff/items'
import { City } from '../src/state/city'
import { ImportError, parseFile, toFile } from '../src/state/saves'

const world = (c: CellTuple[]) => {
  const w = new World()
  w.load(c, 'goldriff')
  return w
}
const chunks = (w: World) => [...new Set(w.toTuples().map(([x, , z]) => `${chunkOf(x)},${chunkOf(z)}`))].map((k) => k.split(',').map(Number) as [number, number])
const row = (n: number, z = 0): CellTuple[] => Array.from({ length: n }, (_, x) => [x, 0, z, YACHT])

describe('Goldriff: Regeln', () => {
  it('Yachten wachsen in der Reihe bis fünf Felder', () => {
    const w = world([])
    for (let x = 0; x < 5; x++) w.apply(planItem(w, 'yacht', 0, x, 0, 0).changes)
    for (let x = 0; x < 5; x++) expect(yachtAt(w, x, 0)).toEqual({ axis: 0, index: x, size: 5 })
    expect(planItem(w, 'yacht', 0, 5, 0, 0).changes).toEqual([])
    expect(planItem(w, 'yacht', 0, 2, 0, 1).changes).toEqual([])
    expect(planItem(w, 'yacht', 0, 2, 0, 2).changes).toHaveLength(1)
  })
  it('zwei Yachten verschmelzen nie zu einer zu langen', () => {
    const w = world([...row(3), ...row(2).map(([x, y, z, v]) => [x + 4, y, z, v] as CellTuple)])
    expect(planItem(w, 'yacht', 0, 3, 0, 0).changes).toEqual([])
  })
  it('Untergrund wird geprüft und erklärt', () => {
    const w = world([[0, 0, 0, SAND], [1, 0, 0, ROCK]])
    expect(planItem(w, 'yacht', 0, 0, 0, 0).why).toBeTruthy()
    expect(planItem(w, 'steg', 0, 0, 0, 0).why).toBeTruthy()
    expect(planItem(w, 'fels', 0, 0, 1, 0).changes).toEqual([])
    expect(planItem(w, 'fels', 0, 1, 1, 0).changes).toHaveLength(1)
    expect(planItem(w, 'pool', 0, 1, 1, 0).changes).toHaveLength(1)
    expect(planItem(w, 'pool', 0, 3, 1, 0).changes).toEqual([])
  })
  it('Abriss hinterlässt Sand und nichts Schwebendes', () => {
    const w = world([[0, 0, 0, 1], [0, 1, 0, POOL], [2, 0, 0, STILT]])
    w.apply(planClear(w, 0, 0, 0).changes)
    w.apply(planClear(w, 2, 0, 0).changes)
    expect(w.toTuples()).toEqual([[0, 0, 0, SAND]])
    w.apply(planClear(w, 0, 0, 0).changes)
    expect(w.get(0, 0, 0)).toBe(EMPTY)
  })
  it('Überlaufpool nur über freiem Raum', () => {
    const w = world([[0, 0, 0, ROCK], [0, 1, 0, POOL], [1, 0, 0, SAND], [0, 0, 1, POOL]])
    expect([0, 1, 2, 3].map((d) => spillAt(w, 0, 1, 0, d)).sort()).toEqual([-1, -1, 0, 0])
    expect(spillAt(w, 0, 0, 1, 0)).toBeNull()
  })
  it('mehr bauen bringt mehr Ruhm', () => {
    expect(fameOf(world(bareIsland())).rank).toBe(0)
    expect(fameOf(world(starterResort())).points).toBeGreaterThan(400)
  })
  it('jede Entdeckung ist erreichbar', () => {
    const has = (id: string, c: CellTuple[]) => expect(discoveriesIn(world(c)).map((d) => d.id), id).toContain(id)
    has('wasserfall', [[0, 0, 0, ROCK], [0, 1, 0, POOL]])
    has('dachpool', [[0, 0, 0, 1], [0, 1, 0, POOL]])
    has('hangvilla', [[0, 0, 0, ROCK], [0, 1, 0, 1]])
    has('megayacht', row(5))
    has('heli', [[0, 0, 0, 1], [0, 1, 0, HELI]])
    has('wasservilla', [[0, 0, 0, STILT]])
    has('anwesen', [[0, 0, 0, 1], [1, 0, 0, POOL], [-1, 0, 0, LAWN], [0, 0, 1, DRIVE]])
    { const w = new World(); w.load(starterResort(), 'goldriff', { shops: starterResortShops() }); expect(discoveriesIn(w).map((d) => d.id)).toContain('boutiquen') }
    has('milliarden', [[20, 0, 20, CLUB], ...Array.from({ length: 160 }, (_, i) => [i % 16, 0, Math.floor(i / 16), 1] as CellTuple)])
    const hafen = new Set<string>()
    for (const c of [starterTown(), Array.from({ length: 6 }, (_, y) => [0, y, 0, 0] as CellTuple), [[0, 0, 0, 0], [0, 1, 0, 0], [1, 1, 0, 0], [2, 1, 0, 0], [2, 0, 0, 0]] as CellTuple[], [[0, 0, 0, 0], [0, 1, 0, 0], [1, 0, 0, -1], [1, 1, 0, 0]] as CellTuple[], [[0, 0, 0, -1], [2, 0, 0, -1]] as CellTuple[],
      Array.from({ length: 9 }, (_, i) => [i % 3, 0, Math.floor(i / 3), i === 4 ? -1 : 0] as CellTuple), Array.from({ length: 25 }, (_, i) => [i % 5, 0, Math.floor(i / 5), -1] as CellTuple)]) {
      const w = new World()
      w.load(c, 'hafen', { shops: starterShops() })
      for (const d of discoveriesIn(w)) hafen.add(d.id)
    }
    expect([...hafen].sort()).toEqual(DISCOVERIES.filter((d) => d.mode === 'hafen').map((d) => d.id).sort())
  })
})

describe('Goldriff: Geometrie', () => {
  const messy = () => {
    const w = world(starterResort())
    let s = 7
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647
    for (let i = 0; i < 1500; i++) {
      const [x, y, z] = [Math.floor(r() * 18) - 9, Math.floor(r() * 5), Math.floor(r() * 18) - 9]
      w.apply((r() < 0.2 ? planClear(w, x, y, z) : planItem(w, ITEMS[Math.floor(r() * 10)].id, Math.floor(r() * VILLAS.length), x, y, z)).changes)
    }
    return w
  }
  it('nur endliche Zahlen, eindeutige Schlüssel, auch im Durcheinander', () => {
    for (const w of [world(starterResort()), world(bareIsland()), messy()])
      for (const [cx, cz] of chunks(w)) {
        const c = buildChunk(w, cx, cz)
        const seen = new Set<string>()
        for (const f of c.mesh.features) {
          expect(seen.has(f.key), f.key).toBe(false)
          seen.add(f.key)
        }
        for (const v of c.mesh.position) if (!Number.isFinite(v)) throw new Error(`NaN in ${cx},${cz}`)
      }
  })
  it('Änderungen wirken nur auf neu gebaute Abschnitte', () => {
    const w = messy()
    const snap = () => new Map(chunks(w).map(([a, b]) => [`${a},${b}`, Array.from(buildChunk(w, a, b).mesh.position)]))
    const before = snap()
    const p = planItem(w, 'villa', 2, 0, 0, 0)
    w.apply(p.changes.length ? p.changes : planClear(w, 0, 0, 0).changes)
    for (const [k, v] of snap()) {
      const [cx, cz] = k.split(',').map(Number)
      const far = (c: number) => Math.max(0, c * CHUNK, -(c * CHUNK + CHUNK - 1)) > 6
      if (far(cx) || far(cz)) expect(v).toEqual(before.get(k))
    }
  })
})

describe('Goldriff: Speichern', () => {
  it('Export → Import erhält Welt und Zellen', () => {
    const w = world(starterResort())
    const f = parseFile(JSON.stringify(toFile('Bucht', w.toTuples(), 'goldriff')))
    expect(f.world).toBe('goldriff')
    expect(world(f.cells).toTuples()).toEqual(w.toTuples())
  })
  it('alte Städte bleiben Hafenstädte, Fremdes wird abgewiesen', () => {
    const old = { format: 'salzwinkel-stadt', version: 1, name: 'Alt', savedAt: '', palette: ['krabbe'], cells: [[0, 0, 0, 0], [1, 0, 0, -1]] }
    expect(parseFile(JSON.stringify(old)).world).toBe('hafen')
    expect(() => parseFile(JSON.stringify({ ...old, cells: [[0, 0, 0, YACHT]] }))).toThrow(ImportError)
    expect(() => parseFile(JSON.stringify({ ...old, world: 'mond' }))).toThrow(ImportError)
    expect(() => parseFile(JSON.stringify({ ...old, version: 2, world: 'goldriff', palette: ['perle'], cells: [[0, 0, 0, -1]] }))).toThrow(ImportError)
  })
  it('Atoll ist rückgängig zu machen', () => {
    const c = new City()
    c.load(bareIsland(), 'goldriff')
    const a = JSON.stringify(c.world.toTuples())
    expect(c.commit(planAtoll(c.world, 20, 20, 5))).toBeTruthy()
    c.undo()
    expect(JSON.stringify(c.world.toTuples())).toBe(a)
  })
})
