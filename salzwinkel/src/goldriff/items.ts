/** Goldriff: Bausteine, Platzierungsregeln und Ruhm der Tropeninsel. Reine Logik ohne Three.js. */
import { DX, DZ } from '../core/grid'
import { hash, rng } from '../core/hash'
import { type CellTuple, type Change, CLUB, DRIVE, EMPTY, HELI, JETTY, LAWN, POOL, ROCK, SAND, type World, YACHT, isValidCell, type ShopTuple } from '../core/world'

export type Item = 'villa' | 'pool' | 'garten' | 'allee' | 'club' | 'heli' | 'sand' | 'fels' | 'steg' | 'yacht'
export const ITEMS: { id: Item; name: string; hint: string; value: number; fame: number }[] = [
  { id: 'villa', name: 'Villa', hint: 'Stapelbar, gleiche Stile verschmelzen', value: 0, fame: 12 },
  { id: 'pool', name: 'Pool', hint: 'Auf Dach oder Fels wird er zum Überlaufpool', value: POOL, fame: 10 },
  { id: 'garten', name: 'Garten', hint: 'Rasen, Palmen und Blumen', value: LAWN, fame: 4 },
  { id: 'allee', name: 'Auffahrt', hint: 'Naturstein mit Sportwagen', value: DRIVE, fame: 5 },
  { id: 'club', name: 'Strandbar', hint: 'Reetdach, Tresen und Lichter', value: CLUB, fame: 14 },
  { id: 'heli', name: 'Landeplatz', hint: 'Lockt einen Hubschrauber an', value: HELI, fame: 25 },
  { id: 'sand', name: 'Strand', hint: 'Neues Land im Wasser', value: SAND, fame: 1 },
  { id: 'fels', name: 'Fels', hint: 'Stapelbar, für Villen mit Aussicht', value: ROCK, fame: 2 },
  { id: 'steg', name: 'Steg', hint: 'Führt hinaus zu den Yachten', value: JETTY, fame: 3 },
  { id: 'yacht', name: 'Yacht', hint: 'In einer Reihe setzen: Sie wächst bis fünf Felder', value: YACHT, fame: 15 },
]
export const itemOf = (id: Item) => ITEMS.find((i) => i.id === id)!

export interface Villa { id: string; name: string; wall: string; trim: string; accent: string; mat: 'putz' | 'holz' | 'stein'; round: boolean }
/** Reihenfolge ist Teil des Speicherformats: nur anhängen. */
export const VILLAS: Villa[] = [
  { id: 'perle', name: 'Perle', wall: '#fbf6ec', trim: '#ffffff', accent: '#c79a5b', mat: 'putz', round: true },
  { id: 'koralle', name: 'Koralle', wall: '#f3a48c', trim: '#fff4e8', accent: '#c65b4c', mat: 'putz', round: true },
  { id: 'teak', name: 'Teak', wall: '#b27a4c', trim: '#f4ead9', accent: '#5d4030', mat: 'holz', round: false },
  { id: 'onyx', name: 'Onyx', wall: '#47505a', trim: '#e9e4da', accent: '#d9a441', mat: 'stein', round: false },
  { id: 'travertin', name: 'Travertin', wall: '#e2cba6', trim: '#fbf3e4', accent: '#8c6a46', mat: 'stein', round: false },
  { id: 'lagune', name: 'Lagune', wall: '#8fd3cc', trim: '#fffdf6', accent: '#2f8f94', mat: 'putz', round: true },
  { id: 'hibiskus', name: 'Hibiskus', wall: '#ec8fae', trim: '#fff6f2', accent: '#a83f6b', mat: 'putz', round: true },
  { id: 'wasser', name: 'Wasservilla', wall: '#c08a59', trim: '#f7ecd8', accent: '#6d4a36', mat: 'holz', round: false },
]
/** Die Wasservilla steht im Erdgeschoss auf Stelzen statt auf Sand. */
export const STILT = 7

export const isSurface = (v: number) => v === SAND || v === LAWN || v === POOL || v === DRIVE || v === HELI || v === CLUB
export const isLand = (w: World, x: number, z: number) => {
  const v = w.get(x, 0, z)
  return v !== EMPTY && v !== JETTY && v !== YACHT && v !== STILT
}
const carries = (v: number) => v >= 0 || v === ROCK

export const MAX_YACHT = 5
export interface Berth { axis: 0 | 1; index: number; size: number }
/** Teil welcher Yacht ist diese Zelle? Gerade Reihen bilden ein Schiff. */
export function yachtAt(w: World, x: number, z: number): Berth | null {
  const y = (a: number, b: number) => w.get(a, 0, b) === YACHT
  const alongX = (a: number, b: number) => y(a - 1, b) || y(a + 1, b)
  if (!y(x, z)) return null
  const run = (axis: 0 | 1, ok: (a: number, b: number) => boolean): Berth => {
    const [dx, dz] = axis ? [0, 1] : [1, 0]
    let back = 0
    while (ok(x - dx * (back + 1), z - dz * (back + 1))) back++
    let fwd = 0
    while (ok(x + dx * (fwd + 1), z + dz * (fwd + 1))) fwd++
    const start = Math.floor(back / MAX_YACHT) * MAX_YACHT
    return { axis, index: back - start, size: Math.min(MAX_YACHT, back + fwd + 1 - start) }
  }
  if (alongX(x, z)) return run(0, y)
  const r = run(1, (a, b) => y(a, b) && !alongX(a, b))
  if (r.size > 1) return r
  // Einzelnes Boot: längs zum Steg oder Ufer festmachen
  const side = (a: number, b: number) => w.get(a, 0, b) === JETTY || isLand(w, a, b)
  return { axis: side(x + 1, z) || side(x - 1, z) ? 1 : 0, index: 0, size: 1 }
}

export type Plan = { changes: Change[]; why?: string }
const no = (why: string): Plan => ({ changes: [], why })

export function planItem(w: World, item: Item, villa: number, x: number, y: number, z: number): Plan {
  if (!isValidCell(x, y, z)) return no('Hier endet die Bucht.')
  const from = w.get(x, y, z)
  const to = item === 'villa' ? villa : itemOf(item).value
  const done: Plan = { changes: [{ x, y, z, from, to }] }
  if (from === to || carries(from)) return no('')
  if (item === 'steg' || item === 'yacht') {
    if (y > 0 || from !== EMPTY) return no(item === 'steg' ? 'Stege gehören ins Wasser.' : 'Yachten brauchen freies Wasser.')
    if (w.filled(x, 1, z)) return no('Hier ist etwas im Weg.')
    if (item === 'yacht') {
      const near = [0, 1, 2, 3].filter((d) => w.get(x + DX[d], 0, z + DZ[d]) === YACHT)
      if (new Set(near.map((d) => d % 2)).size > 1) return no('Yachten brauchen etwas Abstand zueinander.')
      let size = 1
      for (const d of near) {
        const [sx, sz] = [DX[d], DZ[d]]
        const nx = x + sx
        const nz = z + sz
        if (w.get(nx + sz, 0, nz + sx) === YACHT || w.get(nx - sz, 0, nz - sx) === YACHT) return no('Yachten brauchen etwas Abstand zueinander.')
        for (let i = 1; w.get(x + sx * i, 0, z + sz * i) === YACHT; i++) size++
      }
      if (size > MAX_YACHT) return no('Größer baut diese Yacht keine Werft.')
    }
    return done
  }
  if (from === JETTY || from === YACHT) return no('Hier ist schon etwas festgemacht.')
  if (item === 'sand' && (y > 0 || from !== EMPTY)) return no(y > 0 ? 'Sand gibt es nur auf Meereshöhe.' : '')
  if (y > 0 && item !== 'villa' && !carries(w.get(x, y - 1, z))) return no('Dafür braucht es Fels oder eine Villa darunter.')
  if (item === 'fels' && y > 0 && w.get(x, y - 1, z) !== ROCK) return no('Fels wächst nur auf Fels.')
  return done
}

export function planClear(w: World, x: number, y: number, z: number): Plan {
  const from = w.get(x, y, z)
  if (from === EMPTY) return no('')
  if (from === ROCK && w.get(x, y + 1, z) === ROCK) return no('Fels bitte von oben abtragen.')
  const toSand = y === 0 && isLand(w, x, z) && from !== SAND
  const out: Change[] = [{ x, y, z, from, to: toSand ? SAND : EMPTY }]
  // Beläge auf dem entfernten Block können nicht schweben
  const top = w.get(x, y + 1, z)
  if (carries(from) && isSurface(top)) out.push({ x, y: y + 1, z, from: top, to: EMPTY })
  return { changes: out }
}

/** Überlaufpool: freie Kante über dem Abgrund. Liefert die Etage, auf der das Wasser landet (-1 = Meer). */
export function spillAt(w: World, x: number, y: number, z: number, d: number): number | null {
  const nx = x + DX[d]
  const nz = z + DZ[d]
  if (y === 0 || w.get(x, y, z) !== POOL || w.filled(nx, y, nz)) return null
  for (let k = y - 1; k >= 0; k--) {
    const v = w.get(nx, k, nz)
    if (v === EMPTY) continue
    return carries(v) ? k + 1 : k
  }
  return -1
}

// ───────────── Inselruhm ─────────────
export const RANKS = [
  { at: 0, name: 'Geheimtipp' }, { at: 150, name: 'Strandparadies' }, { at: 400, name: 'Villenviertel' },
  { at: 900, name: 'Jetset-Treff' }, { at: 1800, name: 'Milliardärsbucht' }, { at: 3500, name: 'Legende' },
]
export function fameOf(w: World): { points: number; rank: number; next: number | null; progress: number } {
  let p = 0
  for (const [x, y, z, v] of w.toTuples()) {
    p += v >= 0 ? 12 + y * 3 : ITEMS.find((i) => i.value === v)?.fame ?? 0
    if (v >= 0) for (let d = 0; d < 4; d++) {
      const n = w.get(x + DX[d], y, z + DZ[d])
      if (n === POOL) p += 6
      else if (n === LAWN) p += 3
    }
    if (v === POOL && [0, 1, 2, 3].some((d) => spillAt(w, x, y, z, d) !== null)) p += 15
    if (v === YACHT) p += 6 * (yachtAt(w, x, z)?.size ?? 1)
  }
  let rank = 0
  while (rank < RANKS.length - 1 && p >= RANKS[rank + 1].at) rank++
  const next = RANKS[rank + 1]?.at ?? null
  return { points: p, rank, next, progress: next ? (p - RANKS[rank].at) / (next - RANKS[rank].at) : 1 }
}

// ───────────── Inseln ─────────────
const rows = (list: [number, number, number, number, number][]) => {
  const m = new Map<string, CellTuple>()
  for (const [z, x0, x1, y, v] of list) for (let x = x0; x <= x1; x++) m.set(`${x},${y},${z}`, [x, y, z, v])
  return [...m.values()]
}
/** Unberührte Insel als Bauplatz */
export function bareIsland(): CellTuple[] {
  const t: CellTuple[] = []
  for (let x = -6; x <= 6; x++) for (let z = -5; z <= 5; z++) if ((x / 6.2) ** 2 + (z / 4.9) ** 2 + (hash(x, z, 5) - 0.5) * 0.22 < 1) t.push([x, 0, z, SAND])
  for (const [x, z] of [[-2, -3], [-1, -3], [0, -3], [-1, -2]]) t.find((c) => c[0] === x && c[2] === z)![3] = ROCK
  t.push([-1, 1, -3, ROCK])
  return t
}
export const starterResortShops = (): ShopTuple[] => [[-1, 0, 1, 'mode'], [0, 0, 1, 'mode'], [-4, 0, 1, 'cafe'], [-5, 0, 1, 'cafe'], [3, 0, 1, 'eis'], [4, 0, 1, 'eis'], [3, 0, -2, 'obst'], [3, 0, -3, 'obst']]
export function starterResort(): CellTuple[] {
  return rows([
    // Land
    [-5, -3, 2, 0, SAND], [-4, -5, 4, 0, SAND], [-3, -6, 5, 0, SAND], [-2, -7, 6, 0, SAND], [-1, -7, 6, 0, SAND], [0, -7, 6, 0, SAND], [1, -6, 6, 0, SAND], [2, -6, 5, 0, SAND], [3, -5, 4, 0, SAND], [4, -3, 2, 0, SAND],
    // Felsen mit Hangvilla und Überlaufpool
    [-4, -4, 1, 0, ROCK], [-3, -5, 1, 0, ROCK], [-2, -5, 0, 0, ROCK], [-4, -4, 0, 1, ROCK], [-3, -4, 0, 1, ROCK],
    [-4, -4, -2, 2, 0], [-3, -4, -3, 2, 0], [-4, -3, -2, 3, 0], [-3, -2, -1, 2, POOL], [-4, -1, 0, 2, LAWN], [-3, 0, 0, 2, LAWN],
    [-2, -2, -1, 1, POOL], [-2, -5, -3, 1, LAWN], [-2, 0, 0, 1, LAWN],
    // Anwesen im Osten
    [-3, 3, 4, 0, 3], [-2, 3, 5, 0, 3], [-3, 3, 4, 1, 3], [-2, 3, 3, 1, POOL], [-2, 4, 5, 1, 3], [-3, 3, 3, 2, HELI], [-1, 3, 4, 0, POOL], [-1, 5, 6, 0, LAWN], [0, 3, 4, 0, POOL], [0, 5, 5, 0, LAWN], [-4, 3, 4, 0, LAWN],
    // Auffahrt
    [0, -6, 2, 0, DRIVE], [-1, 2, 2, 0, DRIVE], [-2, 2, 2, 0, DRIVE], [-3, 2, 2, 0, DRIVE],
    // Villen am Strand
    [1, -5, -4, 0, 1], [1, -5, -5, 1, 1], [2, -5, -4, 0, POOL], [1, -3, -3, 0, LAWN], [1, -1, 0, 0, 5], [2, -1, -1, 0, 5], [1, -1, -1, 1, 5], [2, 0, 1, 0, POOL], [1, 1, 1, 0, LAWN], [-1, -6, -5, 0, LAWN],
    [1, 3, 3, 0, 2], [1, 4, 4, 0, 2], [1, 4, 4, 1, 2], [3, -2, -2, 0, CLUB], [4, 1, 1, 0, CLUB],
    // Marina
    [5, 0, 0, 0, JETTY], [6, -4, 4, 0, JETTY], [7, -4, -4, 0, JETTY], [8, -4, -4, 0, JETTY], [7, 4, 4, 0, JETTY], [8, 4, 4, 0, JETTY], [9, 4, 4, 0, JETTY],
    [8, -2, 2, 0, YACHT], [10, 4, 6, 0, YACHT], [7, 6, 6, 0, YACHT], [7, -6, -5, 0, YACHT],
    // Wasservillen
    [-1, 7, 9, 0, JETTY], [-2, 8, 8, 0, 7], [0, 9, 9, 0, 7], [-1, 10, 10, 0, 7],
  ])
}
/** Neue kleine Trauminsel auf freiem Wasser */
export function planAtoll(w: World, cx: number, cz: number, seed: number): Change[] {
  const r = rng(seed)
  const out: Change[] = []
  const put = (x: number, y: number, z: number, to: number) => isValidCell(x, y, z) && out.push({ x, y, z, from: EMPTY, to })
  const style = Math.floor(r() * 7)
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      const q = Math.hypot(i, j) + r() * 0.9
      const x = cx + i
      const z = cz + j
      if (q > 3.2 || !isValidCell(x, 0, z) || w.filled(x, 0, z) || w.filled(x, 1, z)) continue
      const k = r()
      if (q < 1.5) {
        put(x, 0, z, ROCK)
        put(x, 1, z, k < 0.6 ? style : k < 0.85 ? POOL : LAWN)
        if (k < 0.3) put(x, 2, z, style)
      } else put(x, 0, z, k < 0.14 ? style : k < 0.24 ? POOL : k < 0.45 ? LAWN : k < 0.5 ? CLUB : SAND)
    }
  return out
}
