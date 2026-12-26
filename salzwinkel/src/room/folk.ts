/** Leben im Raum: Kundschaft stöbert, zahlt und geht; Bewohner schlendern und setzen sich. */
import { astar } from '../core/path'
import { ROOM, type Item, type Room, facing, halfSize, kindOf } from '../core/rooms'
import { DX, DZ } from '../core/grid'
import { shopOf } from '../core/shops'
import { Color } from 'three'
import { KEEPER, type Person, makePerson } from '../people/model'

const G = 0.2
type Goal = { x: number; z: number; yaw: number; act: 'stoebern' | 'zahlen' | 'sitzen' | 'schauen' | 'gehen'; time: number; seat?: [number, number, number] }
interface Mind { p: Person; path: [number, number][]; goal: Goal | null; wait: number; plan: number; out: number }
const ease = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, k)
export const turnTo = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, k)

export class Folk {
  minds: Mind[] = []
  served = 0
  private w: number
  private h: number
  private free = new Uint8Array(0)
  private door: [number, number, number] = [0, 0, 0]
  private items: Item[] = []
  private keeper: Person | null = null
  constructor(private room: Room) {
    this.w = Math.round((room.nx * ROOM) / G)
    this.h = Math.round((room.nz * ROOM) / G)
    const s = room.sides.find((q) => q.kind === 'tuer') ?? room.sides[0]
    this.door = [(s.x - room.x0 + 0.5) * ROOM + DX[s.d] * 1.82, (s.z - room.z0 + 0.5) * ROOM + DZ[s.d] * 1.82, Math.atan2(-DX[s.d], -DZ[s.d])]
  }
  get people() {
    return this.keeper ? [this.keeper, ...this.minds.map((m) => m.p)] : this.minds.map((m) => m.p)
  }
  update(items: Item[]) {
    this.items = items
    const { w, h, room } = this
    this.free = new Uint8Array(w * h)
    const solid = items.filter((i) => kindOf(i.def) === 'floor')
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = (i + 0.5) * G, z = (j + 0.5) * G
      const inR = (a: number, b: number) => room.has(Math.floor(a / ROOM) + room.x0, Math.floor(b / ROOM) + room.z0)
      let ok = inR(x - 0.2, z) && inR(x + 0.2, z) && inR(x, z - 0.2) && inR(x, z + 0.2)
      if (ok) for (const o of solid) { const [a, b] = halfSize(o.def, o.rot); if (Math.abs(x - o.x) < a + 0.17 && Math.abs(z - o.z) < b + 0.17) { ok = false; break } }
      this.free[j * w + i] = ok ? 1 : 0
    }
    // Bedienung hinter der Kasse
    const t = items.find((i) => i.def.id === 'theke') ?? items.find((i) => i.def.id === 'eistheke')
    if (room.shop && t) {
      const [fx, fz] = facing(t.rot)
      const k = (this.keeper ??= Object.assign(makePerson(Math.random, KEEPER), { accent: new Color(shopOf(room.shop)!.color).getHex() }))
      Object.assign(k, { x: t.x - fx * 0.55, z: t.z - fz * 0.55, yaw: (t.rot * Math.PI) / 2 })
    } else this.keeper = null
    for (const m of this.minds) { m.path = []; if (!m.p.sit) m.goal = null }
    const want = room.shop ? (t ? Math.min(4, 1 + Math.ceil(items.filter((i) => i.def.goods).length / 2)) : 0) : items.length > 2 ? Math.min(3, 1 + Math.floor(room.cells.length / 3)) : 0
    while (this.minds.length < want) this.minds.push({ p: { ...makePerson(Math.random), shown: 0 }, path: [], goal: null, wait: 0.6 + this.minds.length * (room.shop ? 3.2 : 1), plan: 0, out: 1 })
    this.minds.length = Math.min(this.minds.length, want)
  }
  private node(x: number, z: number): number {
    const { w, h } = this
    const ci = Math.floor(x / G), cj = Math.floor(z / G)
    let best = -1, bd = 1e9
    for (let r = 0; r < 7 && best < 0; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (i < 0 || j < 0 || i >= w || j >= h || !this.free[j * w + i]) continue
      const d = ((i + 0.5) * G - x) ** 2 + ((j + 0.5) * G - z) ** 2
      if (d < bd) { bd = d; best = j * w + i }
    }
    return best
  }
  private clear(a: [number, number], b: [number, number]) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.08)
    for (let i = 0; i <= n; i++) if (!this.free[Math.floor((a[1] + ((b[1] - a[1]) * i) / n) / G) * this.w + Math.floor((a[0] + ((b[0] - a[0]) * i) / n) / G)]) return false
    return true
  }
  private route(p: Person, x: number, z: number): [number, number][] | null {
    const { w, h } = this
    const a = this.node(p.x, p.z), b = this.node(x, z)
    if (a < 0 || b < 0) return null
    const r = astar(w * h, a, b, (n) => Math.hypot((n % w) - (b % w), Math.floor(n / w) - Math.floor(b / w)), (n, v) => {
      const i = n % w, j = Math.floor(n / w)
      for (let q = -1; q <= 1; q++) for (let s = -1; s <= 1; s++) {
        if ((!q && !s) || i + q < 0 || i + q >= w || j + s < 0 || j + s >= h || !this.free[n + q + s * w] || !this.free[n + q] || !this.free[n + s * w]) continue
        v(n + q + s * w, q && s ? 1.414 : 1)
      }
    })
    if (!r) return null
    const pts = r.map((n) => [((n % w) + 0.5) * G, (Math.floor(n / w) + 0.5) * G] as [number, number])
    const out = [pts[0]]
    for (let i = 0; i < pts.length - 1; ) { let k = pts.length - 1; while (k > i + 1 && !this.clear(pts[i], pts[k])) k--; out.push(pts[k]); i = k }
    return out
  }
  private inFront(o: Item, side: number): Goal {
    const [fx, fz] = facing(o.rot), [a, b] = halfSize(o.def, o.rot)
    const d = (fx ? a : b) + 0.32
    return { x: o.x + fx * d + fz * side, z: o.z + fz * d + fx * side, yaw: Math.atan2(-fx, -fz), act: 'stoebern', time: 2.5 + Math.random() * 2.5 }
  }
  private next(m: Mind): Goal {
    const any = <T,>(l: T[]) => l[Math.floor(Math.random() * l.length)]
    if (this.room.shop) {
      const goods = this.items.filter((i) => i.def.goods)
      if (m.plan < 2 && goods.length) { m.plan++; const o = any(goods); return this.inFront(o, (Math.random() - 0.5) * o.def.w * 0.6) }
      const till = this.items.find((i) => i.def.id === 'theke') ?? this.items.find((i) => i.def.id === 'eistheke')
      if (m.plan === 2 && till) { m.plan++; return { ...this.inFront(till, 0), act: 'zahlen', time: 2.4 } }
      return { x: this.door[0], z: this.door[1], yaw: this.door[2] + Math.PI, act: 'gehen', time: 0 }
    }
    const taken = new Set(this.minds.filter((q) => q !== m && q.goal?.seat).map((q) => q.goal!.seat!.join()))
    const seats = this.items.flatMap((o) => (o.def.seats ?? []).map(([sx, sz, sh]) => {
      const c = Math.cos((o.rot * Math.PI) / 2), s = Math.sin((o.rot * Math.PI) / 2)
      const bed = o.def.cat === 'schlafen' && o.def.id !== 'stuhl'
      return { seat: [o.x + sx * c + sz * s, sh, o.z - sx * s + sz * c] as [number, number, number], yaw: ((o.rot + (bed ? 1 : 0)) * Math.PI) / 2 }
    })).filter((q) => !taken.has(q.seat.join()))
    if (seats.length && Math.random() < 0.55) { const q = any(seats); return { x: q.seat[0] + Math.sin(q.yaw) * 0.55, z: q.seat[2] + Math.cos(q.yaw) * 0.55, yaw: q.yaw, act: 'sitzen', time: 8 + Math.random() * 10, seat: q.seat } }
    const look = this.items.filter((i) => ['regal', 'herd', 'kuechenzeile', 'kuehlschrank', 'spiegel', 'waschtisch', 'schrank', 'kamin', 'pflanze', 'kommode', 'klavier'].includes(i.def.id))
    if (look.length && Math.random() < 0.75) return this.inFront(any(look), 0)
    return { x: Math.random() * this.w * G, z: Math.random() * this.h * G, yaw: Math.random() * 6.28, act: 'schauen', time: 1.5 }
  }
  tick(dt: number) {
    for (const m of this.minds) {
      const { p } = m
      if (m.out) {
        m.wait -= dt
        p.shown = ease(p.shown, 0, dt * 7)
        if (m.wait > 0) continue
        Object.assign(p, makePerson(Math.random), { x: this.door[0], z: this.door[1], yaw: this.door[2], shown: 0 })
        if (this.node(p.x, p.z) < 0) { m.wait = 3; continue }
        Object.assign(m, { out: 0, plan: 0, goal: null, path: [] })
      }
      p.shown = ease(p.shown, 1, dt * 6)
      if (!m.goal) {
        const g = this.next(m)
        const r = this.route(p, g.x, g.z)
        if (!r) { m.wait = 0; if (this.room.shop && g.act === 'gehen') Object.assign(m, { out: 1, wait: 2 }); p.walk = ease(p.walk, 0, dt * 8); if (m.plan > 3) m.plan = 0; continue }
        m.goal = g
        m.path = r
        m.wait = g.time
      }
      const g = m.goal
      if (p.sit > 0.01 && !(g.act === 'sitzen' && !m.path.length)) {
        p.sit = ease(p.sit, 0, dt * 5)
        p.y = ease(p.y, 0, dt * 6)
        if (p.sit > 0.08) continue
        p.sit = 0; p.y = 0
      }
      if (m.path.length) {
        const [tx, tz] = m.path[0]
        const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz)
        const v = 0.95 * p.scale * dt
        if (d <= v) { p.x = tx; p.z = tz; m.path.shift() }
        else { p.x += (dx / d) * v; p.z += (dz / d) * v; p.yaw = turnTo(p.yaw, Math.atan2(dx, dz), dt * 9) }
        p.phase += dt * 6.2
        p.walk = ease(p.walk, 1, dt * 7)
        p.reach = ease(p.reach, 0, dt * 6)
        continue
      }
      p.walk = ease(p.walk, 0, dt * 9)
      p.yaw = turnTo(p.yaw, g.yaw, dt * 7)
      m.wait -= dt
      if (g.act === 'stoebern' || g.act === 'zahlen') { p.reach = ease(p.reach, m.wait > 0.5 && m.wait < g.time - 0.5 ? 1 : 0, dt * 5); if (g.act === 'zahlen' && m.wait < 0.8 && p.carry === 0) { p.carry = 0.01; this.served++ } }
      if (p.carry > 0) p.carry = ease(p.carry, 1, dt * 5)
      if (g.act === 'sitzen' && g.seat) {
        p.sit = ease(p.sit, 1, dt * 4)
        p.x = ease(p.x, g.seat[0], dt * 4); p.z = ease(p.z, g.seat[2], dt * 4); p.y = ease(p.y, g.seat[1] - 0.69 * p.scale, dt * 4)
      }
      if (m.wait <= 0) {
        if (g.act === 'gehen') Object.assign(m, { out: 1, wait: 1.5 + Math.random() * 5 })
        m.goal = null
      }
    }
    if (this.keeper) {
      const near = this.minds.find((m) => m.goal?.act === 'zahlen' && !m.path.length)
      this.keeper.reach = ease(this.keeper.reach, near ? 0.8 : 0, dt * 4)
    }
  }
}
