import { describe, expect, it } from 'vitest'
import { buildChunk, CHUNK, chunkOf } from '../src/build/chunk'
import { floorY, toLattice, toWorld } from '../src/core/grid'
import { planIsland, starterTown } from '../src/core/generator'
import { PALETTE } from '../src/core/palette'
import { pick } from '../src/core/picking'
import * as R from '../src/core/rules'
import { type CellTuple, DECK, EMPTY, World, buildingAt, decodeKey, cellKey, planPaint, planPlace, planRemove } from '../src/core/world'
import { City } from '../src/state/city'
import { ImportError, Saves, parseFile, toFile } from '../src/state/saves'

const world = (cells: CellTuple[]) => {
  const w = new World()
  w.load(cells)
  return w
}
const block = (x0: number, z0: number, nx: number, nz: number, h = 1, c = 0) => {
  const t: CellTuple[] = []
  for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) for (let y = 0; y < h; y++) t.push([x0 + x, y, z0 + z, c])
  return t
}
const chunksOf = (w: World) => {
  const s = new Set<string>()
  for (const [x, , z] of w.toTuples()) s.add(`${chunkOf(x)},${chunkOf(z)}`)
  return [...s].map((k) => k.split(',').map(Number) as [number, number])
}

describe('Gitter', () => {
  it('Verzerrung ist überall umkehrbar', () => {
    for (let x = -58; x < 58; x += 3.7)
      for (let z = -58; z < 58; z += 4.3) {
        const p = toWorld(x, z)
        const l = toLattice(p.x, p.z, 14)
        expect(Math.hypot(l.x - x, l.z - z)).toBeLessThan(1e-3)
      }
  })
  it('Zellen klappen nicht um', () => {
    for (let x = -58; x < 58; x++)
      for (let z = -58; z < 58; z++) {
        const a = toWorld(x, z), b = toWorld(x + 1, z), c = toWorld(x, z + 1)
        expect((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)).toBeGreaterThan(1.6)
      }
  })
  it('Schlüssel sind verlustfrei', () => {
    for (const c of [[-60, 0, 60], [0, 23, 0], [13, 5, -44]] as [number, number, number][]) expect(decodeKey(cellKey(...c))).toEqual([...c])
  })
})

describe('Bauen', () => {
  it('Haus → Platz → Wasser beim Abreißen', () => {
    const w = new World()
    w.apply(planPlace(w, 0, 0, 0, 3))
    expect(w.get(0, 0, 0)).toBe(3)
    w.apply(planRemove(w, 0, 0, 0))
    expect(w.get(0, 0, 0)).toBe(DECK)
    w.apply(planRemove(w, 0, 0, 0))
    expect(w.get(0, 0, 0)).toBe(EMPTY)
    expect(planRemove(w, 0, 0, 0)).toEqual([])
  })
  it('baut nicht außerhalb der Welt, streicht nur Häuser', () => {
    const w = new World()
    expect(planPlace(w, 90, 0, 0, 1)).toEqual([])
    expect(planPlace(w, 0, 24, 0, 1)).toEqual([])
    w.set(0, 0, 0, DECK)
    expect(planPaint(w, 0, 0, 0, 2)).toEqual([])
  })
  it('Undo/Redo stellt jeden Zustand exakt wieder her', () => {
    const c = new City()
    const snaps = [JSON.stringify(c.world.toTuples())]
    let s = 1
    const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647)
    for (let i = 0; i < 300; i++) {
      const [x, y, z] = [Math.floor(rnd() * 5), Math.floor(rnd() * 4), Math.floor(rnd() * 5)]
      const ok = c.commit(rnd() < 0.6 ? planPlace(c.world, x, y, z, Math.floor(rnd() * 15) - 1) : planRemove(c.world, x, y, z))
      if (ok) snaps.push(JSON.stringify(c.world.toTuples()))
    }
    for (let i = snaps.length - 2; i >= 0; i--) {
      c.undo()
      expect(JSON.stringify(c.world.toTuples())).toBe(snaps[i])
    }
    expect(c.undo()).toBeNull()
    for (let i = 1; i < snaps.length; i++) {
      c.redo()
      expect(JSON.stringify(c.world.toTuples())).toBe(snaps[i])
    }
  })
  it('erkennt zusammenhängende Gebäude', () => {
    const w = world([...block(0, 0, 2, 3, 2, 1), ...block(3, 0, 1, 1, 1, 1), ...block(2, 0, 1, 1, 1, 4)])
    expect(buildingAt(w, 0, 0, 0)).toHaveLength(12)
  })
})

describe('Dächer', () => {
  it('schmales Haus bekommt durchlaufenden First und zwei Giebel', () => {
    const w = world(block(0, 0, 4, 1))
    expect(R.isGable(w, 0, 0, 0, 2)).toBe(true)
    expect(R.isGable(w, 3, 0, 0, 0)).toBe(true)
    expect(R.isGable(w, 1, 0, 0, 1)).toBe(false)
    for (let x = 0; x < 4; x++) {
      const f = R.roofField(w, x, 0, 0)
      for (const u of [0, 0.5, 1]) expect(f(x + u, 0.5)).toBeCloseTo(0.5)
      expect(f(x + 0.5, 0)).toBe(0)
    }
  })
  it('Winkelhaus hat eine Kehle an der Innenecke', () => {
    const w = world([...block(0, 0, 3, 1), ...block(0, 1, 1, 2)])
    const f = R.roofField(w, 0, 0, 0)
    expect(f(1, 1)).toBe(0)
    expect(f(0.5, 0.5)).toBeCloseTo(0.5)
    expect(f(0.75, 0.75)).toBeCloseTo(0.25)
  })
  it('Dachhöhen sind über Zellgrenzen hinweg nahtlos (Zufallsgrundrisse)', () => {
    let s = 7
    const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647)
    for (let n = 0; n < 60; n++) {
      const cells: CellTuple[] = []
      for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) if (rnd() < 0.6) for (let y = 0; y <= (rnd() < 0.2 ? 1 : 0); y++) cells.push([x, y, z, 0])
      const w = world(cells)
      for (const [x, y, z] of cells)
        for (const d of [0, 1]) {
          if (!R.isRoofed(w, x, y, z) || R.roofEdge(w, x, y, z, d) !== 'inner') continue
          const [nx, nz] = d === 0 ? [x + 1, z] : [x, z + 1]
          const a = R.roofField(w, x, y, z), b = R.roofField(w, nx, y, nz)
          for (const t of [0, 0.16, 0.5, 0.84, 1]) {
            const p: [number, number] = d === 0 ? [x + 1, z + t] : [x + t, z + 1]
            expect(Math.abs(a(...p) - b(...p))).toBeLessThan(1e-9)
          }
        }
    }
  })
  it('Dach endet an höherer Nachbarwand statt davor abzufallen', () => {
    const w = world([[0, 0, 0, 1], [1, 0, 0, 2], [1, 1, 0, 2]])
    expect(R.roofEdge(w, 0, 0, 0, 0)).toBe('wall')
    expect(R.facadeAt(w, 1, 1, 0, 2)).toBe('blank')
  })
})

describe('Fassaden, Türme, Treppen, Brücken', () => {
  it('jedes Gebäude am Platz hat mindestens eine Tür', () => {
    for (let n = 0; n < 40; n++) {
      const w = world([...block(0, 0, 1 + (n % 4), 1 + (n % 3), 1 + (n % 2), n % 14)])
      for (let x = -1; x < 6; x++) for (let z = -1; z < 5; z++) if (!w.filled(x, 0, z)) w.set(x, 0, z, DECK)
      let doors = 0
      for (const [x, y, z, v] of w.toTuples()) if (v >= 0 && y === 0) for (let d = 0; d < 4; d++) if (R.facadeAt(w, x, y, z, d) === 'door') doors++
      expect(doors).toBeGreaterThan(0)
    }
  })
  it('Haus im Wasser bekommt eine Wassertür, kein Haus Innenwände', () => {
    const w = world(block(0, 0, 2, 2))
    const all = w.toTuples().flatMap(([x, y, z]) => [0, 1, 2, 3].map((d) => R.facadeAt(w, x, y, z, d)))
    expect(all.filter((k) => k === 'waterdoor')).toHaveLength(1)
    expect(all.filter((k) => k === 'none')).toHaveLength(8)
  })
  it('freistehende Säule wird Rundturm, ab fünf Geschossen Leuchtturm', () => {
    expect(R.towerSpan(world(block(0, 0, 1, 1, 2)), 0, 0, 0)).toBeNull()
    expect(R.towerSpan(world(block(0, 0, 1, 1, 3)), 0, 1, 0)).toEqual({ from: 0, to: 2 })
    expect(R.isLighthouse(R.towerSpan(world(block(0, 0, 1, 1, 5)), 0, 4, 0))).toBe(true)
  })
  it('genau eine Treppe zur Terrasse, Geländer dort offen', () => {
    const w = world([[1, 0, 0, 2], [1, 1, 0, DECK], [0, 0, 0, DECK], [0, 0, 1, DECK], [1, 0, 1, DECK]])
    const st = [[0, 0], [0, 1], [1, 1]].map(([x, z]) => R.stairAt(w, x, 0, z)).filter(Boolean)
    expect(st).toHaveLength(1)
    const open = [0, 1, 2, 3].filter((d) => !R.needsRailing(w, 1, 1, 0, d))
    expect(open).toHaveLength(1)
  })
  it('Stege überspannen 1–2 Zellen, nicht 3, und nie parallel im Pulk', () => {
    const two = (g: number) => world([[0, 0, 0, DECK], [g + 1, 0, 0, DECK]])
    expect(R.bridgeFrom(two(1), 0, 0, 0, 0)?.len).toBe(1)
    expect(R.bridgeFrom(two(2), 0, 0, 0, 0)?.len).toBe(2)
    expect(R.bridgeFrom(two(3), 0, 0, 0, 0)).toBeNull()
    expect(R.bridgeOnEdge(two(2), 3, 0, 0, 2)).toBe(true)
    const w = new World()
    for (let z = 0; z < 8; z++) for (const x of [0, 2]) w.set(x, 0, z, DECK)
    const zs = Array.from({ length: 8 }, (_, z) => z).filter((z) => R.bridgeFrom(w, 0, 0, z, 0))
    for (let i = 1; i < zs.length; i++) expect(zs[i] - zs[i - 1]).toBeGreaterThan(3)
  })
  it('Auskragungen: Bogen, Arkade, Holz', () => {
    const arch = world([[0, 0, 0, 1], [0, 1, 0, 1], [1, 1, 0, 1], [2, 0, 0, 1], [2, 1, 0, 1]])
    expect(R.supportAt(arch, 1, 1, 0)).toMatchObject({ kind: 'arch', span: 1 })
    expect(R.supportAt(world([[0, 0, 0, DECK], [0, 1, 0, 1]]), 0, 1, 0).kind).toBe('arcade')
    expect(R.supportAt(world([[0, 2, 0, 1]]), 0, 2, 0).kind).toBe('timber')
  })
  it('Innenhof wird zum Garten', () => {
    const w = world(block(0, 0, 3, 3, 1, 1))
    w.set(1, 0, 1, DECK)
    expect(R.plazaAt(w, 1, 0, 1)).toBe('garden')
  })
})

describe('Geometrie', () => {
  const towns: [string, World][] = [['Startstadt', world(starterTown())]]
  for (let i = 0; i < 12; i++) {
    const w = new World()
    w.apply(planIsland(w, 0, 0, i * 17 + 3, 40))
    towns.push([`Insel ${i}`, w])
  }
  // wildes Rauschen als Härtetest
  const wild = new World()
  let s = 99
  const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647)
  for (let i = 0; i < 420; i++) wild.set(Math.floor(rnd() * 8), Math.floor(rnd() * 5), Math.floor(rnd() * 8), Math.floor(rnd() * 15) - 1)
  towns.push(['Chaos', wild])

  it.each(towns)('%s: endliche Werte, gültige Indizes, passende Normalen', (_n, w) => {
    for (const [cx, cz] of chunksOf(w)) {
      const { mesh: m } = buildChunk(w, cx, cz)
      expect(m.index.length % 3).toBe(0)
      for (const a of [m.position, m.mat, m.anim]) expect(a.every(Number.isFinite)).toBe(true)
      let flipped = 0
      let real = 0
      for (let i = 0; i < m.index.length; i += 3) {
        const [a, b, c] = [m.index[i], m.index[i + 1], m.index[i + 2]]
        expect(Math.max(a, b, c)).toBeLessThan(m.position.length / 3)
        const p = (k: number, j: number) => m.position[k * 3 + j]
        const e = [0, 1, 2].map((j) => p(b, j) - p(a, j)), f = [0, 1, 2].map((j) => p(c, j) - p(a, j))
        const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
        if (Math.hypot(...n) < 1e-5) continue
        real++
        const dot = [0, 1, 2].reduce((q, j) => q + n[j] * (m.normal[a * 4 + j] + m.normal[b * 4 + j] + m.normal[c * 4 + j]), 0)
        if (dot < 0) flipped++
      }
      expect(real).toBeGreaterThan(10)
      expect(flipped / real).toBeLessThan(0.002)
    }
  })
  it('gleiche Stadt → gleiche Geometrie, unabhängig von der Bau-Reihenfolge', () => {
    const t = starterTown()
    const a = buildChunk(world(t), 0, 0).mesh, b = buildChunk(world([...t].reverse()), 0, 0).mesh
    expect(b.position).toEqual(a.position)
    expect(b.color).toEqual(a.color)
  })
  it('Änderungen wirken höchstens REACH Zellen weit', () => {
    const w = world(starterTown())
    for (const [x, z, v] of [[0, 0, 4], [-3, 0, DECK], [2, -1, 5], [5, 2, 3]] as const) {
      const before = new Map(chunksOf(w).map((c) => [c.join(), buildChunk(w, c[0], c[1]).mesh.position]))
      const old = w.get(x, 0, z)
      w.set(x, 0, z, v)
      for (const [k, pos] of before) {
        const [cx, cz] = k.split(',').map(Number)
        const far = Math.max(cx * CHUNK - x, x - (cx + 1) * CHUNK + 1, cz * CHUNK - z, z - (cz + 1) * CHUNK + 1) > R.REACH
        if (far) expect(buildChunk(w, cx, cz).mesh.position).toEqual(pos)
      }
      w.set(x, 0, z, old)
    }
  })
  it('jeder Detailschlüssel ist im Abschnitt eindeutig', () => {
    for (const [, w] of towns)
      for (const c of chunksOf(w)) {
        const keys = buildChunk(w, c[0], c[1]).mesh.features.map((f) => f.key)
        expect(new Set(keys).size).toBe(keys.length)
      }
  })
})

describe('Zielen', () => {
  const aim = (w: World, target: [number, number, number], from: [number, number, number]) => {
    const d = target.map((v, i) => v - from[i])
    const l = Math.hypot(...d)
    return pick(w, from, d.map((v) => v / l) as [number, number, number])
  }
  it('Wasser, Dach, Wand und Platz', () => {
    const w = world([[0, 0, 0, 1], [3, 0, 0, DECK]])
    const c = toWorld(0.5, 0.5), wasser = toWorld(-3.5, 0.5), platz = toWorld(3.5, 0.5), wand = toWorld(1, 0.5)
    expect(aim(w, [wasser.x, 0, wasser.z], [wasser.x, 20, wasser.z + 4])?.place).toEqual({ x: -4, y: 0, z: 0 })
    expect(aim(w, [c.x, 2.5, c.z], [c.x + 1, 20, c.z + 1])).toMatchObject({ block: { x: 0, y: 0, z: 0 }, place: { x: 0, y: 1, z: 0 } })
    expect(aim(w, [wand.x, 1, wand.z], [wand.x + 9, 3, wand.z])).toMatchObject({ block: { x: 0, y: 0, z: 0 }, place: { x: 1, y: 0, z: 0 } })
    expect(aim(w, [platz.x, floorY(0), platz.z], [platz.x, 20, platz.z + 3])).toMatchObject({ place: { x: 3, y: 0, z: 0 } })
  })
})

describe('Speichern', () => {
  const mem = () => {
    const m = new Map<string, string>()
    return { persistent: true, get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => (m.set(k, v), true), del: (k: string) => void m.delete(k) }
  }
  it('Export → Import erhält Gebäude und Farben exakt', () => {
    const cells = world(starterTown()).toTuples()
    expect(parseFile(JSON.stringify(toFile('Probe', cells))).cells).toEqual(cells)
  })
  it('mehrere Speicherstände: anlegen, überschreiben, löschen', () => {
    const s = new Saves(mem())
    s.save('a', 'Eins', [[0, 0, 0, 1]])
    s.save('b', 'Zwei', [[1, 0, 0, 2]])
    s.save('a', 'Eins neu', [[0, 0, 0, 5]])
    expect(s.list().map((x) => x.name).sort()).toEqual(['Eins neu', 'Zwei'])
    expect(s.load('a')!.cells).toEqual([[0, 0, 0, 5]])
    s.remove('a')
    expect(s.load('a')).toBeNull()
    expect(s.list()).toHaveLength(1)
  })
  it('ordnet Farben über Namen zu und weist Unsinn ab', () => {
    const f = { ...toFile('x', [[0, 0, 0, 1]]), palette: [PALETTE[5].id, PALETTE[9].id] }
    expect(parseFile(JSON.stringify(f)).cells).toEqual([[0, 0, 0, 9]])
    for (const bad of ['{', '{}', JSON.stringify({ ...f, cells: [[0, 0, 0, 77]] }), JSON.stringify({ ...f, cells: [[0, 99, 0, 0]] }), JSON.stringify({ ...f, cells: [[0, 0, 0, 0], [0, 0, 0, 0]] })])
      expect(() => parseFile(bad)).toThrow(ImportError)
  })
})
