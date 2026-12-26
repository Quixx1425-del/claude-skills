/** Räume: zusammenhängende Zellen eines Hauses auf einer Etage. Möbel hängen an der Zelle, nicht am Raum. */
import { DX, DZ } from './grid'
import { type Furniture, furniture } from './furniture'
import { hash, rng } from './hash'
import { isWalkable, shopDoor, shopOf } from './shops'
import { type CellTuple, type Change, type Details, type Mode, type Placed, type RoomCell, type ShopTuple, World, cellKey } from './world'

export const ROOM = 4
export const STEP = 0.25
export const MAX_ROOM = 24
export interface RoomSide { x: number; z: number; d: number; kind: 'wand' | 'fenster' | 'tuer' }
export interface Room {
  y: number; cells: { x: number; z: number }[]; x0: number; z0: number; nx: number; nz: number
  sides: RoomSide[]; shop?: string; value: number; wall: number; floor: number
  has: (x: number, z: number) => boolean
}
export interface Item { def: Furniture; x: number; z: number; rot: number; col: number; y: number; cell: { x: number; z: number }; index: number; raw: Placed }

export function roomAt(w: World, x: number, y: number, z: number): Room | null {
  const value = w.get(x, y, z)
  if (value < 0) return null
  const shop = w.shops.get(cellKey(x, y, z))
  const same = (a: number, c: number) => w.get(a, y, c) === value && w.shops.get(cellKey(a, y, c)) === shop
  // Immer von derselben Zelle aus füllen, damit große Häuser stabile Räume ergeben
  let cells = flood(x, z, same, 400)
  cells.sort((a, b) => a.x - b.x || a.z - b.z)
  if (cells.length > MAX_ROOM) {
    const rest = new Set(cells.map((c) => `${c.x},${c.z}`))
    while (rest.size) {
      const [a, c] = [...rest][0].split(',').map(Number)
      cells = flood(a, c, (i, j) => rest.has(`${i},${j}`), MAX_ROOM)
      cells.forEach((k) => rest.delete(`${k.x},${k.z}`))
      if (cells.some((k) => k.x === x && k.z === z)) break
    }
  }
  const set = new Set(cells.map((c) => `${c.x},${c.z}`))
  const has = (a: number, c: number) => set.has(`${a},${c}`)
  const xs = cells.map((c) => c.x), zs = cells.map((c) => c.z)
  const x0 = Math.min(...xs), z0 = Math.min(...zs)
  const sides: RoomSide[] = []
  let door = false
  for (const c of cells)
    for (let d = 0; d < 4; d++) {
      const nx = c.x + DX[d], nz = c.z + DZ[d]
      if (has(nx, nz)) continue
      const v = w.get(nx, y, nz)
      const isDoor: boolean = shop ? shopDoor(w, c.x, y, c.z) === d : !door && isWalkable(v)
      door ||= isDoor
      sides.push({ x: c.x, z: c.z, d, kind: isDoor ? 'tuer' : v >= 0 ? 'wand' : 'fenster' })
    }
  // Ohne Ausgang ins Freie führt eine Tür ins Treppenhaus
  if (!door && sides.length) (sides.find((s) => s.kind === 'wand') ?? sides[0]).kind = 'tuer'
  const styled = cells.map((c) => w.rooms.get(cellKey(c.x, y, c.z))).find(Boolean)
  const h = hash(x0, z0, y, 301)
  return { y, cells, x0, z0, nx: Math.max(...xs) - x0 + 1, nz: Math.max(...zs) - z0 + 1, sides, shop, value, has,
    wall: styled?.wall ?? (shop ? 0 : Math.floor(h * 6)), floor: styled?.floor ?? (shop ? 4 : Math.floor(h * 97) % 2) }
}
function flood(x: number, z: number, ok: (x: number, z: number) => boolean, max: number) {
  const out = [{ x, z }]
  const seen = new Set([`${x},${z}`])
  for (let i = 0; i < out.length && out.length < max; i++)
    for (let d = 0; d < 4 && out.length < max; d++) {
      const n = { x: out[i].x + DX[d], z: out[i].z + DZ[d] }
      const k = `${n.x},${n.z}`
      if (seen.has(k) || !ok(n.x, n.z)) continue
      seen.add(k)
      out.push(n)
    }
  return out
}

/** Halbe Ausdehnung in x und z nach Drehung */
export const halfSize = (d: Furniture, rot: number): [number, number] => (rot % 2 ? [d.d / 2, d.w / 2] : [d.w / 2, d.d / 2])
export const kindOf = (d: Furniture) => (d.rug ? 'rug' : d.wall !== undefined ? 'wall' : d.small ? 'small' : 'floor')

/** Möbel eines Raums in Metern relativ zur Raumecke; kleine Dinge bekommen ihre Standhöhe. */
export function itemsIn(w: World, r: Room): Item[] {
  const out: Item[] = []
  for (const c of r.cells)
    w.rooms.get(cellKey(c.x, r.y, c.z))?.items.forEach((raw, index) => {
      const def = furniture(raw[0])
      if (def) out.push({ def, x: (c.x - r.x0) * ROOM + raw[1] * STEP, z: (c.z - r.z0) * ROOM + raw[2] * STEP, rot: raw[3], col: raw[4], y: def.wall ?? 0, cell: c, index, raw })
    })
  for (const i of out) if (i.def.small) i.y = topAt(out, i.x, i.z)
  return out
}
export function topAt(items: Item[], x: number, z: number) {
  let y = 0
  for (const o of items) {
    if (!o.def.top) continue
    const [hx, hz] = halfSize(o.def, o.rot)
    if (Math.abs(x - o.x) <= hx - 0.04 && Math.abs(z - o.z) <= hz - 0.04) y = Math.max(y, o.def.top)
  }
  return y
}
const inside = (r: Room, x: number, z: number) => r.has(Math.floor(x / ROOM) + r.x0, Math.floor(z / ROOM) + r.z0)

export function fits(r: Room, items: Item[], def: Furniture, x: number, z: number, rot: number, skip?: Item): boolean {
  const [hx, hz] = halfSize(def, rot)
  const e = 0.03
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) if (!inside(r, x - hx + e + ((hx - e) * i) / 2, z - hz + e + ((hz - e) * j) / 2)) return false
  const k = kindOf(def)
  for (const o of items) {
    if (o === skip || (skip && o.cell === skip.cell && o.index === skip.index) || kindOf(o.def) !== k) {
      // Wandschmuck hinter hohen Schränken wäre unsichtbar
      if (!(k === 'wall' && kindOf(o.def) === 'floor' && o.def.h > 1.4)) continue
    }
    const [ox, oz] = halfSize(o.def, o.rot)
    if (Math.abs(x - o.x) < hx + ox - 0.05 && Math.abs(z - o.z) < hz + oz - 0.05) return false
  }
  return true
}

export interface Spot { x: number; z: number; rot: number }
/** Zeiger → Rasterplatz. An Wänden rückt das Möbel bündig an und dreht ihr den Rücken zu. */
export function snap(r: Room, def: Furniture, px: number, pz: number, rot: number, fixed: boolean): Spot {
  let best: { s: RoomSide; dist: number } | null = null
  for (const s of r.sides) {
    const cx = (s.x - r.x0 + 0.5) * ROOM, cz = (s.z - r.z0 + 0.5) * ROOM
    const along = DX[s.d] ? Math.abs(pz - cz) : Math.abs(px - cx)
    if (along > ROOM / 2) continue
    const dist = ROOM / 2 - (DX[s.d] ? (px - cx) * DX[s.d] : (pz - cz) * DZ[s.d])
    if (dist > -1.5 && (!best || dist < best.dist)) best = { s, dist }
  }
  const wall = kindOf(def) === 'wall'
  const free = kindOf(def) === 'rug' || kindOf(def) === 'small'
  if (best && !free && (wall || (!fixed && best.dist < 0.95))) rot = backTo(best.s.d)
  const [hx, hz] = halfSize(def, rot)
  const q = (v: number, lo: number, hi: number) => {
    const g = Math.round(v / STEP) * STEP
    return hi < lo ? Math.round((lo + hi) / 2 / STEP) * STEP : g < lo ? Math.ceil(lo / STEP - 0.13) * STEP : g > hi ? Math.floor(hi / STEP + 0.13) * STEP : g
  }
  let x = q(px, hx, r.nx * ROOM - hx), z = q(pz, hz, r.nz * ROOM - hz)
  if (best && (wall || best.dist < Math.max(hx, hz) + 0.3) && !free) {
    const cx = (best.s.x - r.x0 + 0.5) * ROOM, cz = (best.s.z - r.z0 + 0.5) * ROOM
    // Raster rundet nach innen, damit nichts in der Wand steckt
    const lay = (c: number, dir: number, h: number) => { const p = (ROOM / 2 - h) / STEP; return c + dir * Math.floor(p + 0.13) * STEP }
    if (DX[best.s.d]) x = lay(cx, DX[best.s.d], hx)
    else z = lay(cz, DZ[best.s.d], hz)
  }
  return { x, z, rot }
}
/** Drehung, bei der der Rücken zur Wand d zeigt */
export const backTo = (d: number) => [3, 2, 1, 0][d]
export const facing = (rot: number): [number, number] => [Math.round(Math.sin((rot * Math.PI) / 2)), Math.round(Math.cos((rot * Math.PI) / 2))]

const cellOf = (r: Room, x: number, z: number) => {
  const cx = Math.min(r.nx - 1, Math.floor(x / ROOM)), cz = Math.min(r.nz - 1, Math.floor(z / ROOM))
  return { x: cx + r.x0, z: cz + r.z0, fx: Math.round((x - cx * ROOM) / STEP), fz: Math.round((z - cz * ROOM) / STEP) }
}
/** Änderungen als Vorher/Nachher ganzer Zellen: passt in denselben Verlauf wie das Bauen. */
export class RoomEdit {
  private next = new Map<number, { x: number; z: number; v: RoomCell }>()
  constructor(private w: World, private r: Room) {}
  private cell(x: number, z: number) {
    const k = cellKey(x, this.r.y, z)
    let c = this.next.get(k)
    if (!c) this.next.set(k, (c = { x, z, v: { ...(this.w.rooms.get(k) ?? { wall: this.r.wall, floor: this.r.floor, items: [] }) } }))
    return c
  }
  remove(i: Item) {
    const c = this.cell(i.cell.x, i.cell.z)
    c.v.items = c.v.items.filter((p) => p !== i.raw)
    return this
  }
  add(def: Furniture, s: Spot, col: number) {
    const p = cellOf(this.r, s.x, s.z)
    const c = this.cell(p.x, p.z)
    c.v.items = [...c.v.items, [def.id, p.fx, p.fz, s.rot, col]]
    return this
  }
  style(wall: number, floor: number) {
    for (const { x, z } of this.r.cells) Object.assign(this.cell(x, z).v, { wall, floor })
    return this
  }
  changes(): Change[] {
    return [...this.next].map(([k, c]) => {
      const v = this.w.get(c.x, this.r.y, c.z)
      return { x: c.x, y: this.r.y, z: c.z, from: v, to: v, meta: { layer: 'room' as const, a: this.w.rooms.get(k), b: c.v } }
    })
  }
}

const THEMES: Record<string, string[]> = {
  wohnen: ['sofa', 'regal', 'tv', 'kuechenzeile', 'herd', 'kuehlschrank', 'stehlampe', 'pflanze', 'esstisch', 'stuhl', 'stuhl', 'sessel', 'bild', 'uhr', 'teppich'],
  schlafen: ['bett', 'nachttisch', 'schrank', 'kommode', 'spiegel', 'schreibtisch', 'stehlampe', 'pflanze', 'bild', 'wandregal', 'rundteppich'],
  bad: ['wanne', 'waschtisch', 'toilette', 'dusche', 'kommode', 'pflanze', 'bild', 'rundteppich'],
  arbeiten: ['schreibtisch', 'regal', 'regal', 'klavier', 'sessel', 'stehlampe', 'pflanze', 'einzelbett', 'bild', 'uhr', 'teppich'],
}
/** Richtet einen Raum passend ein; `seed` liefert andere Vorschläge. */
export function furnish(w: World, r: Room, seed: number): Change[] {
  const rand = rng(seed * 7919 + 13)
  const edit = new RoomEdit(w, r)
  for (const i of itemsIn(w, r)) edit.remove(i)
  const items: Item[] = []
  const put = (def: Furniture, s: Spot, col = Math.floor(rand() * Math.min(4, def.colors.length))) => {
    edit.add(def, s, col)
    items.push({ def, ...s, col, y: def.wall ?? 0, cell: { x: 0, z: 0 }, index: -1, raw: ['', 0, 0, 0, 0] })
  }
  const shop = shopOf(r.shop)
  const lists: string[][] = shop ? [[...shop.stock, 'bild', 'wandlampe']] : r.y === 0 ? [THEMES.wohnen] : [THEMES[['schlafen', 'arbeiten', 'schlafen'][Math.floor(rand() * 3)]]]
  // große Räume bekommen mehrere Bereiche
  for (let n = 3; n < r.cells.length; n += 3) lists.push(shop ? [...shop.stock.slice(1), 'pflanze'] : THEMES[['schlafen', 'bad', 'arbeiten', 'wohnen'][Math.floor(n / 3 - 1) % 4]])
  const doors = r.sides.filter((s) => s.kind === 'tuer').map((s) => [(s.x - r.x0 + 0.5) * ROOM + DX[s.d] * 1.45, (s.z - r.z0 + 0.5) * ROOM + DZ[s.d] * 1.45])
  const clear = (def: Furniture, s: Spot) => {
    if (def.rug || def.small) return true
    const [hx, hz] = halfSize(def, s.rot)
    if (doors.some(([x, z]) => Math.abs(x - s.x) < hx + 0.7 && Math.abs(z - s.z) < hz + 0.7)) return false
    if (kindOf(def) === 'wall') return true
    // Platz zum Davorstehen
    const [fx, fz] = facing(s.rot)
    const reach = (fx ? hx : hz) + 0.45
    return items.every((o) => {
      if (kindOf(o.def) !== 'floor') return true
      const [ox, oz] = halfSize(o.def, o.rot)
      const [ux, uz] = facing(o.rot)
      const or = (ux ? ox : oz) + 0.45
      return !(Math.abs(s.x + fx * reach - o.x) < ox + 0.2 && Math.abs(s.z + fz * reach - o.z) < oz + 0.2) && !(Math.abs(o.x + ux * or - s.x) < hx + 0.2 && Math.abs(o.z + uz * or - s.z) < hz + 0.2)
    })
  }
  const tryAt = (def: Furniture, s: Spot) => fits(r, items, def, s.x, s.z, s.rot) && clear(def, s) && (put(def, s), true)
  const wallSpot = (def: Furniture) => {
    const sides = r.sides.map((s) => ({ s, k: rand() + (s.kind === 'fenster' && def.h + (def.wall ?? 0) > 1.2 ? 1 : 0) + (s.kind === 'tuer' ? 0.6 : 0) })).sort((a, b) => a.k - b.k)
    for (const { s } of sides) {
      if (def.wall !== undefined && s.kind !== 'wand' && def.w > 0.6) continue
      const offs = [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75, 1, -1, 1.25, -1.25, 1.5, -1.5].sort(() => rand() - 0.5)
      for (const o of offs) {
        const cx = (s.x - r.x0 + 0.5) * ROOM + DX[s.d] * 1.7 + DZ[s.d] * o, cz = (s.z - r.z0 + 0.5) * ROOM + DZ[s.d] * 1.7 + DX[s.d] * o
        if (tryAt(def, snap(r, def, cx, cz, 0, false))) return true
      }
    }
    return false
  }
  for (const list of lists)
    for (const id of list) {
      const def = furniture(id)!
      if (id === 'theke') {
        // Kasse steht frei, dahinter ist Platz für die Bedienung
        const spots = r.sides.filter((s) => s.kind !== 'tuer').sort(() => rand() - 0.5)
        if (spots.some((s) => [0, 0.75, -0.75].some((o) => tryAt(def, { x: Math.round(((s.x - r.x0 + 0.5) * ROOM + DX[s.d] * 0.75 + DZ[s.d] * o) * 4) / 4, z: Math.round(((s.z - r.z0 + 0.5) * ROOM + DZ[s.d] * 0.75 + DX[s.d] * o) * 4) / 4, rot: backTo(s.d) })))) continue
        wallSpot(def)
      } else if (def.rug || id === 'esstisch' || id === 'bistro' || id === 'buchtisch') {
        const c = [...r.cells].sort(() => rand() - 0.5)
        done: for (const k of c)
          for (let t = 0; t < 14; t++) {
            const o = def.rug && t === 0 ? 0 : 1
            if (tryAt(def, { x: (k.x - r.x0 + 0.5) * ROOM + o * Math.round((rand() - 0.5) * 8) * STEP, z: (k.z - r.z0 + 0.5) * ROOM + o * Math.round((rand() - 0.5) * 8) * STEP, rot: def.rug ? 0 : Math.floor(rand() * 2) })) break done
          }
      } else if (id === 'stuhl') {
        const t = items.filter((i) => i.def.id === 'esstisch' || i.def.id === 'bistro').sort(() => rand() - 0.5)
        for (const i of t) {
          const [hx, hz] = halfSize(i.def, i.rot)
          for (const [dx, dz, rot] of [[0, 1, 2], [0, -1, 0], [1, 0, 3], [-1, 0, 1]] as const) {
            const s = { x: Math.round((i.x + dx * (hx + 0.27)) * 4) / 4, z: Math.round((i.z + dz * (hz + 0.27)) * 4) / 4, rot }
            if (fits(r, items, def, s.x, s.z, rot)) put(def, s, i.col)
          }
        }
      } else wallSpot(def)
    }
  for (const i of [...items]) {
    if (!i.def.top || i.def.top > 1.1 || i.def.id === 'herd' || i.def.id === 'theke') continue
    const small = i.def.id === 'nachttisch' ? 'tischlampe' : ['vase', 'blume', 'buecher', 'tischlampe'][Math.floor(rand() * 4)]
    if (rand() < 0.8) {
      const s = { x: Math.round(i.x * 4) / 4, z: Math.round(i.z * 4) / 4, rot: i.rot }
      const def = furniture(small)!
      if (fits(r, items, def, s.x, s.z, s.rot)) put(def, s)
    }
  }
  const sofa = items.find((i) => i.def.id === 'sofa')
  if (sofa) {
    const [fx, fz] = facing(sofa.rot)
    const def = furniture('couchtisch')!
    const s = { x: Math.round((sofa.x + fx * 1.25) * 4) / 4, z: Math.round((sofa.z + fz * 1.25) * 4) / 4, rot: sofa.rot }
    if (fits(r, items, def, s.x, s.z, s.rot)) put(def, s)
  }
  if (!w.rooms.has(cellKey(r.cells[0].x, r.y, r.cells[0].z))) edit.style(r.wall, r.floor)
  return edit.changes()
}

/** Fertig eingerichtete Läden für die Startstädte */
export function stocked(cells: CellTuple[], mode: Mode, shops: ShopTuple[]): Details {
  const w = new World()
  w.load(cells, mode, { shops })
  for (const [x, y, z] of shops) {
    const r = roomAt(w, x, y, z)
    if (r && !itemsIn(w, r).length) w.apply(furnish(w, r, x * 31 + z * 7 + y))
  }
  return w.details()
}
