import { DX, DZ } from './grid'
import { rng } from './hash'
import { PALETTE } from './palette'
import { type CellTuple, type Change, DECK, EMPTY, type World, isValidCell, type ShopTuple } from './world'

/** Lässt um (cx,cz) eine neue kleine Insel wachsen und gibt nur Änderungen auf freiem Wasser zurück. */
export function planIsland(w: World, cx: number, cz: number, seed: number, size = 26): Change[] {
  const r = rng(seed)
  const free = (x: number, z: number) => {
    if (!isValidCell(x, 0, z)) return false
    for (let y = 0; y < 6; y++) if (w.filled(x, y, z)) return false
    return true
  }
  const land = new Map<string, [number, number]>()
  const frontier: [number, number][] = [[cx, cz]]
  while (land.size < size && frontier.length) {
    const i = Math.floor(r() * r() * frontier.length)
    const [x, z] = frontier.splice(i, 1)[0]
    if (land.has(`${x},${z}`) || !free(x, z)) continue
    land.set(`${x},${z}`, [x, z])
    for (let d = 0; d < 4; d++) if (r() < 0.8) frontier.push([x + DX[d], z + DZ[d]])
  }
  const scheme = Array.from({ length: 4 }, () => Math.floor(r() * PALETTE.length))
  const out: Change[] = []
  const put = (x: number, y: number, z: number, v: number) => {
    if (isValidCell(x, y, z) && w.get(x, y, z) === EMPTY) out.push({ x, y, z, from: EMPTY, to: v })
  }
  let tower = false
  for (const [x, z] of land.values()) {
    const dist = Math.hypot(x - cx, z - cz)
    const roll = r()
    if (roll < 0.42) {
      put(x, 0, z, DECK)
      continue
    }
    const c = scheme[Math.floor(Math.abs(Math.sin(Math.floor(x / 2) * 7.3 + Math.floor(z / 2) * 3.1 + seed)) * 3.999)]
    let h = 1 + Math.floor(r() * Math.max(1, 3.4 - dist * 0.45))
    if (!tower && dist > 2.4 && roll > 0.93) {
      h = 6
      tower = true
    }
    for (let y = 0; y < h; y++) put(x, y, z, c)
    if (h <= 2 && r() < 0.14) put(x, h, z, DECK)
  }
  return out
}

/** Handgebaute Startstadt, die alle Bauregeln einmal zeigt. */
/** Läden der Startstadt rund um den Marktplatz */
export const starterShops = (): ShopTuple[] => [[-1, 0, -2, 'baeckerei'], [-1, 0, -3, 'baeckerei'], [1, 0, -2, 'cafe'], [1, 0, -3, 'cafe'], [-3, 0, 0, 'blumen'], [-3, 0, 1, 'blumen'], [2, 0, 0, 'buecher'], [2, 0, 2, 'eis'], [3, 0, 2, 'eis'], [-1, 0, 3, 'mode']]
export function starterTown(): CellTuple[] {
  const t: CellTuple[] = []
  const col = (x: number, z: number, h: number, c: number, terrace = false) => {
    for (let y = 0; y < h; y++) t.push([x, y, z, c])
    if (terrace) t.push([x, h, z, DECK])
  }
  const deck = (...p: [number, number][]) => p.forEach(([x, z]) => t.push([x, 0, z, DECK]))
  // Marktplatz mit Brunnen
  for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) deck([x, z])
  // Häuserzeile im Norden: Giebel an Giebel
  col(-2, -2, 2, 0); col(-1, -2, 3, 6); col(0, -2, 2, 3); col(1, -2, 3, 5); col(2, -2, 2, 9)
  col(-2, -3, 2, 0); col(-1, -3, 3, 6); col(0, -3, 2, 3); col(1, -3, 3, 5)
  // Großes Haus im Westen mit Winkel
  col(-3, -1, 3, 2); col(-3, 0, 3, 2); col(-3, 1, 2, 2); col(-4, 1, 2, 2); col(-4, 0, 3, 2)
  deck([-2, -1], [-2, 0], [-2, 1])
  // Ostseite: Terrasse mit Treppe, Brückenhaus
  col(2, 0, 1, 12, true); col(3, 0, 2, 12); col(3, -1, 2, 12); deck([2, -1], [2, 1], [3, 1])
  col(2, 2, 2, 1); col(3, 2, 2, 1); col(4, 2, 3, 1)
  // Süden: Kai, Torhaus über der Gasse
  deck([-1, 2], [0, 2], [1, 2], [-2, 2], [0, 3], [0, 4], [-1, 4], [1, 4])
  col(-1, 3, 2, 7); col(1, 3, 2, 7); t.push([0, 1, 3, 7])
  // Hof
  col(-3, 2, 1, 10); col(-3, 3, 2, 10); col(-2, 3, 2, 10)
  // Steg zur Leuchtturminsel
  deck([5, 1], [6, 1], [7, 1], [7, 0], [6, 0])
  col(7, -1, 6, 8)
  // Nachbarinsel mit Reetkate
  deck([-1, 6], [0, 6], [0, 7]); col(-1, 7, 1, 11); col(-2, 7, 1, 11); col(-2, 6, 1, 11)
  // Stelzenhaus
  t.push([-5, 1, 4, 4], [-6, 1, 4, 4], [-5, 2, 4, 4])
  return t
}
