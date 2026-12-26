import { describe, expect, it } from 'vitest'
import { starterShops, starterTown } from '../src/core/generator'
import { FURNITURE, furniture } from '../src/core/furniture'
import { astar } from '../src/core/path'
import { ROOM, RoomEdit, fits, furnish, itemsIn, roomAt, snap, stocked } from '../src/core/rooms'
import { SHOPS, reachable, shopAt } from '../src/core/shops'
import { type CellTuple, DECK, World, cellKey, planRemove, withDetails } from '../src/core/world'
import { starterResort, starterResortShops } from '../src/goldriff/items'
import { City } from '../src/state/city'
import { parseFile, toFile } from '../src/state/saves'

const world = (c: CellTuple[], shops: [number, number, number, string][] = []) => {
  const w = new World()
  w.load(c, 'hafen', { shops })
  return w
}
const L: CellTuple[] = [[0, 0, 0, 1], [1, 0, 0, 1], [1, 0, 1, 1], [0, 0, 1, DECK], [2, 0, 0, 3]]

describe('Räume', () => {
  it('folgen dem Grundriss und haben genau eine Haustür', () => {
    const r = roomAt(world(L), 1, 0, 1)!
    expect(r.cells).toHaveLength(3)
    expect(r.sides.filter((s) => s.kind === 'tuer')).toHaveLength(1)
    expect(r.sides.some((s) => s.kind === 'wand')).toBe(true)
    expect(roomAt(world(L), 0, 0, 1)).toBeNull()
  })
  it('große Häuser zerfallen in stabile Räume', () => {
    const t: CellTuple[] = Array.from({ length: 60 }, (_, i) => [i % 10, 0, Math.floor(i / 10), 0])
    const w = world(t)
    const seen = new Map<string, string>()
    for (const [x, , z] of t) {
      const r = roomAt(w, x, 0, z)!
      expect(r.has(x, z)).toBe(true)
      const id = r.cells.map((c) => `${c.x},${c.z}`).join('|')
      for (const c of r.cells) {
        const k = `${c.x},${c.z}`
        expect(seen.get(k) ?? id).toBe(id)
        seen.set(k, id)
      }
    }
  })
  it('Vorschläge passen immer: nichts steckt in Wänden oder ineinander', () => {
    const towns: World[] = [world(L), world([[0, 0, 0, 0]]), world(starterTown()), ...SHOPS.map((s) => world([[0, 0, 0, 0], [1, 0, 0, DECK]], [[0, 0, 0, s.id]]))]
    for (const w of towns)
      for (const [x, y, z, v] of w.toTuples()) {
        if (v < 0) continue
        for (const seed of [1, 2, 3]) {
          const r = roomAt(w, x, y, z)!
          w.apply(furnish(w, r, seed))
          const items = itemsIn(w, r)
          expect(items.length).toBeGreaterThan(2)
          for (const i of items) expect(fits(r, items, i.def, i.x, i.z, i.rot, i), i.def.id).toBe(true)
          if (r.shop) expect(items.some((i) => i.def.id === 'theke'), r.shop).toBe(true)
        }
      }
  })
  it('jedes Möbel findet an der Wand und in der Mitte Platz', () => {
    const r = roomAt(world([[0, 0, 0, 0]]), 0, 0, 0)!
    for (const def of FURNITURE)
      for (const [x, z] of [[0.05, 2], [3.95, 2], [2, 0.05], [2, 3.95], [2, 2]]) {
        const s = snap(r, def, x, z, 0, false)
        expect(fits(r, [], def, s.x, s.z, s.rot), `${def.id} ${x},${z}`).toBe(true)
      }
  })
  it('setzen, stapeln, verschieben, rückgängig', () => {
    const c = new City()
    c.load([[0, 0, 0, 0]])
    const room = () => roomAt(c.world, 0, 0, 0)!
    c.commit(new RoomEdit(c.world, room()).add(furniture('esstisch')!, { x: 2, z: 2, rot: 0 }, 1).changes())
    c.commit(new RoomEdit(c.world, room()).add(furniture('vase')!, { x: 2, z: 2, rot: 0 }, 0).changes())
    let items = itemsIn(c.world, room())
    expect(items.find((i) => i.def.id === 'vase')!.y).toBeCloseTo(0.75)
    expect(fits(room(), items, furniture('sofa')!, 2, 2, 0)).toBe(false)
    const t = items.find((i) => i.def.id === 'esstisch')!
    c.commit(new RoomEdit(c.world, room()).remove(t).add(t.def, { x: 1, z: 1, rot: 1 }, 1).changes())
    expect(itemsIn(c.world, room()).find((i) => i.def.id === 'esstisch')).toMatchObject({ x: 1, z: 1, rot: 1 })
    expect(c.isRoomStep()).toBe(true)
    c.undo()
    c.undo()
    items = itemsIn(c.world, room())
    expect(items.map((i) => i.def.id)).toEqual(['esstisch'])
  })
  it('Abriss nimmt Laden und Möbel mit, Rückgängig bringt sie zurück', () => {
    const c = new City()
    c.load([[0, 0, 0, 0]], 'hafen', { shops: [[0, 0, 0, 'cafe']] })
    c.commit(furnish(c.world, roomAt(c.world, 0, 0, 0)!, 1))
    const before = JSON.stringify(c.world.details())
    c.commit(withDetails(c.world, planRemove(c.world, 0, 0, 0)))
    expect(c.world.details()).toEqual({ shops: [], rooms: [] })
    c.undo()
    expect(JSON.stringify(c.world.details())).toBe(before)
    expect(shopAt(c.world, 0, 0, 0)!.id).toBe('cafe')
  })
  it('Export → Import erhält Läden und Möbel, Unsinn fällt weg', () => {
    const w = world([[0, 0, 0, 0]], [[0, 0, 0, 'eis']])
    w.apply(furnish(w, roomAt(w, 0, 0, 0)!, 4))
    const file = toFile('A', w.toTuples(), 'hafen', w.details())
    const f = parseFile(JSON.stringify(file))
    expect({ shops: f.shops, rooms: f.rooms }).toEqual(w.details())
    const bad = parseFile(JSON.stringify({ ...file, shops: [[0, 0, 0, 'bank'], [5, 0, 0, 'eis'], 7], rooms: [[0, 0, 0, 99, -1, [['drache', 1, 1, 0, 0], ['sofa', 99, 1, 0, 0], ['sofa', 8, 8, 9, 9]]]] }))
    expect(bad.shops).toEqual([])
    expect(bad.rooms).toEqual([[0, 0, 0, 0, 0, [['sofa', 8, 8, 0, 0]]]])
    expect(cellKey(0, 0, 0)).toBeGreaterThan(0)
  })
  it('A* findet den kürzesten Weg um eine Mauer', () => {
    const W = 9
    const wall = (n: number) => n % W === 4 && Math.floor(n / W) < 8
    const p = astar(W * W, 0, 8, () => 0, (a, v) => {
      const x = a % W, y = Math.floor(a / W)
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (x + i >= 0 && x + i < W && y + j >= 0 && y + j < W && !wall((y + j) * W + x + i)) v((y + j) * W + x + i, 1)
    })!
    expect(p).toHaveLength(8 + 16 + 1)
    void ROOM
  })
})

describe('Modelle', () => {
  it('jedes Möbel hat ein Modell, das zu seinen Maßen passt', async () => {
    const { model, hasModel } = await import('../src/room/models')
    for (const d of FURNITURE) {
      expect(hasModel(d.id), d.id).toBe(true)
      let tris = 0
      const lo = [9, 9, 9], hi = [-9, -9, -9]
      for (const p of model(d.id, 0)) {
        const a = p.geo.attributes.position
        tris += a.count / 3
        for (let i = 0; i < a.array.length; i++) {
          if (!Number.isFinite(a.array[i])) throw new Error(`NaN ${d.id}`)
          lo[i % 3] = Math.min(lo[i % 3], a.array[i]); hi[i % 3] = Math.max(hi[i % 3], a.array[i])
        }
      }
      const over = [Math.max(-lo[0], hi[0]) - d.w / 2, Math.max(-lo[2], hi[2]) - d.d / 2, hi[1] - d.h, -lo[1]].map((v) => +v.toFixed(2))
      if (over.some((v) => v > 0.13)) console.log('groß', d.id, over)
      if (tris > 45000) console.log('viel', d.id, tris)
      expect(Math.max(...over), `${d.id} ${over}`).toBeLessThan(0.35)
    }
  })
  it('Figuren sind geschlossen und richtig proportioniert', async () => {
    const { LOOKS, personGeometry } = await import('../src/people/model')
    LOOKS.forEach((_, i) => {
      const g = personGeometry(i, 'stadt')
      g.computeBoundingBox()
      expect(g.boundingBox!.max.y).toBeGreaterThan(1.65)
      expect(g.boundingBox!.max.y).toBeLessThan(1.9)

      for (const v of g.attributes.normal.array) if (!Number.isFinite(v)) throw new Error('NaN')
    })
  })
})

describe('Startstädte', () => {
  it('jeder Laden steht in einem Haus, ist eingerichtet und zu Fuß erreichbar', () => {
    for (const [cells, mode, shops] of [[starterTown(), 'hafen', starterShops()], [starterResort(), 'goldriff', starterResortShops()]] as const) {
      const w = new World()
      w.load(cells, mode, stocked(cells, mode, shops))
      for (const [x, y, z, id] of shops) {
        expect(w.house(x, y, z), `${id} ${x},${z}`).toBe(true)
        const r = roomAt(w, x, y, z)!
        expect(itemsIn(w, r).some((i) => i.def.id === 'theke' || i.def.id === 'eistheke'), id).toBe(true)
        expect(r.cells.some((c) => reachable(w, c.x, y, c.z)), id).toBe(true)
      }
    }
  })
})
