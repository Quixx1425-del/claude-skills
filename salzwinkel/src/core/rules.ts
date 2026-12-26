/**
 * Architektur-Regeln. Alles hier ist eine reine, lokale Funktion der Zellen:
 * gleiche Stadt → gleiche Architektur, unabhängig von der Bau-Reihenfolge.
 * REACH ist der größte Radius, in dem eine Zelle das Aussehen anderer beeinflusst.
 */
import { DX, DZ, inWorld } from './grid'
import { hash } from './hash'
import { EMPTY, ROCK, type World, cellKey } from './world'

export const REACH = 6

// ───────────────────────────── Grundriss ─────────────────────────────

export const CORNER_R = 0.16
export const ROUND_R = 0.5
/** Eckradien in der Reihenfolge (0,0) (1,0) (1,1) (0,1) */
export type Radii = [number, number, number, number]
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const

export function isolated(w: World, x: number, y: number, z: number) {
  for (let d = 0; d < 4; d++) if (w.house(x + DX[d], y, z + DZ[d])) return false
  return true
}

/** Freistehende Säulen ab drei Geschossen werden zu Rundtürmen. Liefert Höhe & Position im Turm. */
export function towerSpan(w: World, x: number, y: number, z: number): { from: number; to: number } | null {
  if (!w.house(x, y, z) || !isolated(w, x, y, z)) return null
  let from = y
  let to = y
  while (w.house(x, from - 1, z) && isolated(w, x, from - 1, z)) from--
  while (w.house(x, to + 1, z) && isolated(w, x, to + 1, z)) to++
  return to - from >= 2 ? { from, to } : null
}

/** Hohe Rundtürme (≥ 5 runde Geschosse) tragen ein Leuchtfeuer. */
export const isLighthouse = (s: { from: number; to: number } | null) => !!s && s.to - s.from >= 4

export function houseRadii(w: World, x: number, y: number, z: number): Radii {
  if (towerSpan(w, x, y, z)) return [ROUND_R, ROUND_R, ROUND_R, ROUND_R]
  return CORNERS.map(([cx, cz]) => (!w.house(x + cx, y, z) && !w.house(x, y, z + cz) ? CORNER_R : 0)) as Radii
}

export function deckRadii(w: World, x: number, y: number, z: number): Radii {
  return CORNERS.map(([cx, cz]) => (!w.filled(x + cx, y, z) && !w.filled(x, y, z + cz) ? CORNER_R : 0)) as Radii
}

// ───────────────────────────── Dächer ─────────────────────────────

export const isRoofed = (w: World, x: number, y: number, z: number) => w.house(x, y, z) && w.get(x, y + 1, z) === EMPTY

const tall = (w: World, x: number, y: number, z: number) => w.house(x, y + 1, z) && w.house(x, y, z)

/** Kante ist Teil des Daches derselben Farbe auf gleicher Höhe */
const sameRoof = (w: World, x: number, y: number, z: number, c: number) => w.get(x, y, z) === c && w.get(x, y + 1, z) === EMPTY

type Run = { cells: [number, number][]; d: number }

/** Gerade Dachkante (max. 2 Zellen, beide Enden konvex) → Kandidat für einen Giebel. */
function gableRun(w: World, x: number, y: number, z: number, d: number, c: number): Run | null {
  const tx = Math.abs(DZ[d])
  const tz = Math.abs(DX[d])
  const open = (cx: number, cz: number) => sameRoof(w, cx, y, cz, c) && !sameRoof(w, cx + DX[d], y, cz + DZ[d], c) && !tall(w, cx + DX[d], y, cz + DZ[d])
  if (!open(x, z)) return null
  const cells: [number, number][] = [[x, z]]
  for (const s of [-1, 1]) {
    let cx = x + s * tx
    let cz = z + s * tz
    while (open(cx, cz)) {
      cells.push([cx, cz])
      if (cells.length > 2) return null
      cx += s * tx
      cz += s * tz
    }
    // Ende muss konvex sein, und die Verlängerung darf kein anderes Dach berühren
    if (sameRoof(w, cx, y, cz, c) || tall(w, cx, y, cz) || sameRoof(w, cx + DX[d], y, cz + DZ[d], c)) return null
  }
  for (const [cx, cz] of cells) if (sameRoof(w, cx + 2 * DX[d], y, cz + 2 * DZ[d], c)) return null
  cells.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  return { cells, d }
}

/** Kleinerer Wert = eher Giebel. Schmale Seiten und solche ohne Nachbarhaus bevorzugt. */
function gableScore(w: World, run: Run, y: number): number {
  const [x, z] = run.cells[0]
  const { d } = run
  let blocked = 0
  for (const [cx, cz] of run.cells) if (w.house(cx + DX[d], y, cz + DZ[d])) blocked = 1
  const axis = d & 1
  return run.cells.length * 4 + blocked * 2 + (hash(x >> 1, z >> 1, y, 5) < 0.5 ? axis : 1 - axis) * 0.5 + hash(x, z, y, 11) * 0.1
}

/** Ist die Kante d dieser Dachzelle ein Giebel? */
export function isGable(w: World, x: number, y: number, z: number, d: number): boolean {
  const c = w.get(x, y, z)
  const run = gableRun(w, x, y, z, d, c)
  if (!run || towerSpan(w, x, y, z)) return false
  const [ax, az] = run.cells[0]
  // Etwas Abwechslung: manche breiten Enden bleiben Walmdächer
  if (run.cells.length === 2 && hash(ax, az, y, 21) < 0.35) return false
  const score = gableScore(w, run, y)
  // Über Eck darf nur ein Giebel stehen: der mit dem besseren Wert gewinnt
  const tx = Math.abs(DZ[d])
  const tz = Math.abs(DX[d])
  const first = run.cells[0]
  const last = run.cells[run.cells.length - 1]
  const lowDir = tx ? 2 : 3
  const highDir = tx ? 0 : 1
  for (const [cell, dir] of [[first, lowDir], [last, highDir]] as const) {
    const other = gableRun(w, cell[0], y, cell[1], dir, c)
    if (other && gableScore(w, other, y) < score) return false
  }
  return tx + tz === 1
}

export type RoofField = (px: number, pz: number) => number
export const ROOF_CAP = 1

/**
 * Abstand (L∞) zum Dachrand. Auf rechtwinkligen Grundrissen ergibt das exakt das "Straight Skeleton":
 * Grate an konvexen Ecken, Kehlen an konkaven, durchlaufende Firste. Giebel und höhere Nachbarwände
 * werden dabei virtuell zum Dach gezählt, sodass der First bis zur Kante durchläuft.
 */
export function roofField(w: World, x: number, y: number, z: number): RoofField {
  const c = w.get(x, y, z)
  const outside: [number, number][] = []
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) {
      const cx = x + i
      const cz = z + j
      if (sameRoof(w, cx, y, cz, c) || tall(w, cx, y, cz)) continue
      let virtual = false
      for (let d = 0; d < 4 && !virtual; d++) {
        const ix = cx - DX[d]
        const iz = cz - DZ[d]
        virtual = sameRoof(w, ix, y, iz, c) && isGable(w, ix, y, iz, d)
      }
      if (!virtual) outside.push([cx, cz])
    }
  return (px, pz) => {
    let m = ROOF_CAP
    for (const [cx, cz] of outside) {
      const dx = Math.max(cx - px, px - cx - 1, 0)
      const dz = Math.max(cz - pz, pz - cz - 1, 0)
      const d = Math.max(dx, dz)
      if (d < m) m = d
    }
    return m
  }
}

/** Dachquerschnitt: geschwungene Traufe, steile Fläche, flacherer Kniff oben. */
export function roofProfile(d: number, pitch = 1): number {
  const pts = [[0, 0], [0.08, 0.09], [0.16, 0.22], [0.5, 0.94], [1, 1.36]]
  for (let i = 1; i < pts.length; i++)
    if (d <= pts[i][0] + 1e-9) {
      const t = (d - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])
      return Math.min(1.42, (pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t) * pitch)
    }
  return Math.min(1.42, 1.36 * pitch)
}

export type EdgeRoof = 'inner' | 'eave' | 'gable' | 'wall'
export function roofEdge(w: World, x: number, y: number, z: number, d: number): EdgeRoof {
  const c = w.get(x, y, z)
  const nx = x + DX[d]
  const nz = z + DZ[d]
  if (sameRoof(w, nx, y, nz, c)) return 'inner'
  if (tall(w, nx, y, nz)) return 'wall'
  return isGable(w, x, y, z, d) ? 'gable' : 'eave'
}

// ───────────────────────────── Fassaden ─────────────────────────────

const edgeHash = (x: number, y: number, z: number, d: number, s: number) => hash(x * 4 + d, z, y, s)

/** Begehbare Kante (Platz oder Dachterrasse) vor einer Hauswand. */
const facesDeck = (w: World, x: number, y: number, z: number, d: number) => w.house(x, y, z) && w.deck(x + DX[d], y, z + DZ[d])
const facesAir = (w: World, x: number, y: number, z: number, d: number) => w.house(x, y, z) && !w.filled(x + DX[d], y, z + DZ[d])

/**
 * Genau eine Haustür im Umkreis von zwei Zellen desselben Gebäudes: die Kante mit dem kleinsten Hash.
 * So bekommt jedes Gebäude mindestens eine Tür, lange Zeilen bekommen mehrere.
 */
function winsDoor(w: World, x: number, y: number, z: number, d: number, faces: typeof facesDeck): { wins: boolean; anyDeck: boolean } {
  const c = w.get(x, y, z)
  const mine = edgeHash(x, y, z, d, 31)
  const seen = new Set([x * 1000 + z])
  const queue: [number, number, number][] = [[x, z, 0]]
  let wins = true
  let anyDeck = false
  for (let i = 0; i < queue.length; i++) {
    const [cx, cz, n] = queue[i]
    for (let e = 0; e < 4; e++) {
      if (facesDeck(w, cx, y, cz, e)) anyDeck = true
      if ((cx !== x || cz !== z || e !== d) && faces(w, cx, y, cz, e) && !stairAt(w, cx + DX[e], y, cz + DZ[e]) && edgeHash(cx, y, cz, e, 31) < mine) wins = false
      const ox = cx + DX[e]
      const oz = cz + DZ[e]
      const k = ox * 1000 + oz
      if (n < 2 && !seen.has(k) && w.get(ox, y, oz) === c) {
        seen.add(k)
        queue.push([ox, oz, n + 1])
      }
    }
  }
  return { wins, anyDeck }
}

export type Facade = 'none' | 'blank' | 'door' | 'waterdoor' | 'shop' | 'laden' | 'window' | 'double' | 'arched' | 'balcony' | 'bay' | 'slit'

export function facadeAt(w: World, x: number, y: number, z: number, d: number): Facade {
  const nx = x + DX[d]
  const nz = z + DZ[d]
  if (w.house(nx, y, nz)) return 'none'
  const span = towerSpan(w, x, y, z)
  const h = edgeHash(x, y, z, d, 41)
  // Dachfläche eines niedrigeren Nachbarn stößt an diese Wand
  if (isRoofed(w, nx, y - 1, nz)) return 'blank'
  if (w.deck(nx, y, nz)) {
    const stair = stairAt(w, nx, y, nz)
    if (stair) return 'blank'
    if (w.shops.has(cellKey(x, y, z))) return 'laden'
    if (winsDoor(w, x, y, z, d, facesDeck).wins) return 'door'
    if (span) return h < 0.6 ? 'slit' : 'blank'
    if (y === 0 && h < 0.3 && openDecks(w, nx, y, nz) >= 2) return 'shop'
    return h < 0.68 ? 'window' : h < 0.93 ? 'double' : 'blank'
  }
  if (w.shops.has(cellKey(x, y, z)) && !w.filled(nx, y, nz)) return 'laden'
  if (y === 0) {
    const r = winsDoor(w, x, y, z, d, facesAir)
    if (r.wins && !r.anyDeck) return 'waterdoor'
  }
  if (span) return (d + y + (hash(x, z, 3) < 0.5 ? 0 : 1)) % 2 === 0 ? 'slit' : 'blank'
  const freeBelow = y > 0 && !w.filled(nx, y - 1, nz) && !w.filled(nx, y + 1, nz)
  if (freeBelow && h < 0.12) return 'balcony'
  if (freeBelow && w.house(x, y - 1, z) && h < 0.21) return 'bay'
  if (h < 0.29) return 'arched'
  if (h < 0.7) return 'window'
  if (h < 0.93) return 'double'
  return 'blank'
}

export function openDecks(w: World, x: number, y: number, z: number) {
  let n = 0
  for (let d = 0; d < 4; d++) if (w.deck(x + DX[d], y, z + DZ[d])) n++
  return n
}

// ───────────────────────────── Treppen & Brücken ─────────────────────────────

function stairCandidate(w: World, x: number, y: number, z: number, d: number) {
  return w.deck(x, y, z) && w.get(x, y + 1, z) === EMPTY && w.house(x + DX[d], y, z + DZ[d]) && w.deck(x + DX[d], y + 1, z + DZ[d])
}

/**
 * Freitreppe: verbindet eine begehbare Fläche mit der Terrasse ein Geschoss höher.
 * Von mehreren möglichen Treppen in der Nähe bleibt nur eine übrig. Liefert die Aufstiegsrichtung.
 */
export function stairAt(w: World, x: number, y: number, z: number): { d: number } | null {
  if (!w.deck(x, y, z)) return null
  let best = -1
  let mine = 2
  for (let d = 0; d < 4; d++) {
    if (!stairCandidate(w, x, y, z, d)) continue
    // Antritt von vorne ist schöner als eine Treppe, die an einer Wand beginnt
    const h = edgeHash(x, y, z, d, 51) + (w.house(x - DX[d], y, z - DZ[d]) ? 1 : 0)
    if (h < mine) {
      mine = h
      best = d
    }
  }
  if (best < 0) return null
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) {
      if (!i && !j) continue
      for (let d = 0; d < 4; d++)
        if (stairCandidate(w, x + i, y, z + j, d) && edgeHash(x + i, y, z + j, d, 51) + (w.house(x + i - DX[d], y, z + j - DZ[d]) ? 1 : 0) < mine) return null
    }
  return { d: best }
}

export type Bridge = { x: number; y: number; z: number; d: 0 | 1; len: 1 | 2 }

function bridgeCandidate(w: World, x: number, y: number, z: number, d: 0 | 1): Bridge | null {
  if (!w.deck(x, y, z)) return null
  const sx = DZ[d]
  const sz = DX[d]
  for (const len of [1, 2] as const) {
    let free = true
    for (let i = 1; i <= len && free; i++) {
      const cx = x + DX[d] * i
      const cz = z + DZ[d] * i
      free = !w.filled(cx, y, cz) && !w.house(cx, y - 1, cz) && !w.filled(cx, y + 1, cz) && !w.filled(cx + sx, y, cz + sz) && !w.filled(cx - sx, y, cz - sz)
    }
    if (!free) return null
    if (w.deck(x + DX[d] * (len + 1), y, z + DZ[d] * (len + 1))) return { x, y, z, d, len }
  }
  return null
}

const bridgeHash = (b: Bridge) => hash(b.x * 2 + b.d, b.z, b.y, 61) + b.len * 0.5

/** Steg: überspannt Lücken von 1–2 Zellen zwischen zwei Flächen gleicher Höhe. */
export function bridgeFrom(w: World, x: number, y: number, z: number, d: 0 | 1): Bridge | null {
  const b = bridgeCandidate(w, x, y, z, d)
  if (!b) return null
  const mine = bridgeHash(b)
  for (let s = -3; s <= 3; s++) {
    if (!s) continue
    const o = bridgeCandidate(w, x + DZ[d] * s, y, z + DX[d] * s, d)
    if (o && bridgeHash(o) < mine) return null
  }
  return b
}

/** Endet an der Kante d dieser Fläche ein Steg? */
export function bridgeOnEdge(w: World, x: number, y: number, z: number, d: number): boolean {
  if (d < 2) return !!bridgeFrom(w, x, y, z, d as 0 | 1)
  const a = (d - 2) as 0 | 1
  for (const len of [1, 2]) {
    const b = bridgeFrom(w, x - DX[a] * (len + 1), y, z - DZ[a] * (len + 1), a)
    if (b && b.len === len) return true
  }
  return false
}

/** Geländer nötig? Nicht dort, wo Treppe, Steg oder Nachbarfläche anschließt. */
export function needsRailing(w: World, x: number, y: number, z: number, d: number): boolean {
  if (!w.deck(x, y, z)) return false
  const nx = x + DX[d]
  const nz = z + DZ[d]
  if (w.filled(nx, y, nz) || bridgeOnEdge(w, x, y, z, d)) return false
  if (y > 0) {
    const s = stairAt(w, nx, y - 1, nz)
    if (s && s.d === (d + 2) % 4) return false
  }
  return true
}

// ───────────────────────────── Auskragungen ─────────────────────────────

export type Support =
  | { kind: 'none' }
  /** Bogen zwischen zwei Häusern: Achse, Position der Zelle im Bogen, Bogenlänge */
  | { kind: 'arch'; axis: 0 | 1; index: number; span: number }
  /** Laubengang: Haus über einer begehbaren Fläche */
  | { kind: 'arcade' }
  /** Holzkonstruktion: Streben zu Nachbarwänden, sonst Stelzen */
  | { kind: 'timber' }

const hangs = (w: World, x: number, y: number, z: number) => y > 0 && w.filled(x, y, z) && !w.house(x, y - 1, z)

export function supportAt(w: World, x: number, y: number, z: number): Support {
  if (!hangs(w, x, y, z)) return { kind: 'none' }
  let best: Support | null = null
  for (const axis of [0, 1] as const) {
    let back = 0
    while (back < 4 && !w.house(x - DX[axis] * (back + 1), y - 1, z - DZ[axis] * (back + 1)) && hangs(w, x - DX[axis] * (back + 1), y, z - DZ[axis] * (back + 1))) back++
    let fwd = 0
    while (fwd < 4 && !w.house(x + DX[axis] * (fwd + 1), y - 1, z + DZ[axis] * (fwd + 1)) && hangs(w, x + DX[axis] * (fwd + 1), y, z + DZ[axis] * (fwd + 1))) fwd++
    const solidA = w.house(x - DX[axis] * (back + 1), y - 1, z - DZ[axis] * (back + 1))
    const solidB = w.house(x + DX[axis] * (fwd + 1), y - 1, z + DZ[axis] * (fwd + 1))
    const span = back + fwd + 1
    if (solidA && solidB && span <= 4 && (!best || span < (best as { span: number }).span)) best = { kind: 'arch', axis, index: back, span }
  }
  if (best) return best
  return w.deck(x, y - 1, z) ? { kind: 'arcade' } : { kind: 'timber' }
}

/** Höhe, auf der eine Stütze unter (x,y,z) aufsetzt: Level der nächsten Fläche, oder null = Wasser */
export function landingBelow(w: World, x: number, y: number, z: number): { level: number; roof: boolean } | null {
  for (let k = y - 1; k >= 0; k--) {
    const v = w.get(x, k, z)
    if (v >= 0 || v === ROCK) return { level: k + 1, roof: true }
    if (v !== EMPTY) return { level: k, roof: false }
  }
  return null
}

// ───────────────────────────── Plätze ─────────────────────────────

export type PlazaKind = 'stairs' | 'garden' | 'well' | 'tree' | 'market' | 'bench' | 'lamp' | 'bunting' | 'crates' | 'planter' | 'cafe' | 'plain'

const passage = (w: World, x: number, y: number, z: number) => {
  for (let d = 0; d < 4; d++) if (w.deck(x, y, z) && !w.filled(x + DX[d], y, z + DZ[d]) && bridgeOnEdge(w, x, y, z, d)) return true
  return false
}

const fullSquare = (w: World, x: number, y: number, z: number) => {
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (!w.deck(x + i, y, z + j)) return false
  return true
}

export function plazaAt(w: World, x: number, y: number, z: number): PlazaKind {
  if (stairAt(w, x, y, z)) return 'stairs'
  if (w.filled(x, y + 1, z)) return 'plain'
  let houses = 0
  let empties = 0
  const side: boolean[] = []
  for (let d = 0; d < 4; d++) {
    const v = w.get(x + DX[d], y, z + DZ[d])
    side.push(v >= 0)
    if (v >= 0) houses++
    if (v === EMPTY) empties++
  }
  const h = hash(x, z, y, 71)
  // Treppenantritt und Stegköpfe bleiben frei
  for (let d = 0; d < 4; d++) {
    const s = stairAt(w, x + DX[d], y, z + DZ[d])
    if (s && s.d === d) return 'plain'
  }
  if (passage(w, x, y, z)) return 'plain'
  if (y === 0 && fullSquare(w, x, y, z)) {
    let best = true
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if ((i || j) && fullSquare(w, x + i, y, z + j) && hash(x + i, z + j, y, 72) < hash(x, z, y, 72)) best = false
    if (best) return 'well'
    return h < 0.3 ? 'tree' : h < 0.5 ? 'market' : 'plain'
  }
  if (y === 0 && empties === 0 && houses >= 2 && (houses >= 3 || h < 0.4) && isEnclosed(w, x, z)) return 'garden'
  if (((side[0] && side[2]) || (side[1] && side[3])) && houses === 2) return h < 0.5 ? 'bunting' : h < 0.68 ? 'lamp' : 'plain'
  if (y > 0) return h < 0.3 ? 'planter' : h < 0.6 ? 'cafe' : 'plain'
  if (empties > 0) return h < 0.2 ? 'lamp' : h < 0.36 ? 'crates' : h < 0.52 ? 'bench' : h < 0.66 ? 'tree' : h < 0.76 ? 'market' : 'plain'
  return h < 0.22 ? 'tree' : h < 0.4 ? 'planter' : h < 0.54 ? 'lamp' : h < 0.68 ? 'bench' : h < 0.8 ? 'cafe' : 'plain'
}

/** Innenhof: das zusammenhängende Pflaster ist klein und berührt nirgends das Wasser. */
export function isEnclosed(w: World, x: number, z: number): boolean {
  const seen = new Set([x * 1000 + z])
  const q: [number, number][] = [[x, z]]
  for (let i = 0; i < q.length; i++) {
    if (q.length > 5) return false
    for (let d = 0; d < 4; d++) {
      const nx = q[i][0] + DX[d]
      const nz = q[i][1] + DZ[d]
      if (!w.filled(nx, 0, nz)) return false
      const k = nx * 1000 + nz
      if (w.deck(nx, 0, nz) && !seen.has(k)) {
        seen.add(k)
        q.push([nx, nz])
      }
    }
  }
  return true
}

export type QuayKind = 'none' | 'steps' | 'boat' | 'bollard'
export function quayAt(w: World, x: number, z: number, d: number): QuayKind {
  const nx = x + DX[d]
  const nz = z + DZ[d]
  if (!w.deck(x, 0, z) || w.filled(nx, 0, nz) || w.filled(nx, 1, nz) || bridgeOnEdge(w, x, 0, z, d) || !inWorld(nx, nz)) return 'none'
  const h = hash(x * 4 + d, z, 0, 81)
  // Boote und Stufen brauchen freies Wasser davor
  const clear = !w.filled(nx + DX[d], 0, nz + DZ[d]) && !w.filled(nx + DZ[d], 0, nz + DX[d]) && !w.filled(nx - DZ[d], 0, nz - DX[d])
  if (clear && h < 0.17) return 'steps'
  if (clear && h < 0.38) return 'boat'
  return h < 0.6 ? 'bollard' : 'none'
}
