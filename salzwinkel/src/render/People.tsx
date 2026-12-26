/** Menschen in der Stadt: Sie wohnen in Häusern, bummeln über Plätze, Stege und Treppen und kaufen in Läden ein. */
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { CanvasTexture, CircleGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, SRGBColorSpace, Sprite, SpriteMaterial, Vector3 } from 'three'
import type { MeshData } from '../build/MeshBuilder'
import { cellEdge } from '../build/shape'
import { BASE, DX, DZ, FLOOR, floorY, toLattice, toWorld } from '../core/grid'
import { astar } from '../core/path'
import { bridgeFrom, facadeAt, stairAt } from '../core/rules'
import { SHOPS, isOpenFront, isWalkable, shopDoor } from '../core/shops'
import { HELI, JETTY, type World, cellKey, decodeKey } from '../core/world'
import { Crowd, LOOKS, type Person, makePerson, peopleClock, personGeometry } from '../people/model'
import { turnTo } from '../room/folk'
import { city } from '../state/city'
import { visits } from '../state/visits'
import { useGame } from '../state/useGame'
import { cityChunks, extras } from './City'
import { NO_REFLECT } from './Water'
import { U } from './env'

const N = 8
const UNIT = 0.47
const Q = 0.1
type V = [number, number, number]
interface Door { node: number; at: V; shop?: string; key: number; comp: number }
interface Link { to: number; pts: V[]; cost: number }

const occKey = (ix: number, iz: number, level: number) => ((ix + 2048) * 4096 + iz + 2048) * 32 + level
/** Alles, was zwischen Knöchel- und Brusthöhe im Weg steht */
function obstacles(d: MeshData): Set<number> {
  const out = new Set<number>()
  const p = d.position
  for (let i = 0; i < d.index.length; i += 3) {
    const a = d.index[i] * 3, b = d.index[i + 1] * 3, c = d.index[i + 2] * 3
    const lo = Math.min(p[a + 1], p[b + 1], p[c + 1]), hi = Math.max(p[a + 1], p[b + 1], p[c + 1])
    if (hi - lo > 1.35) continue
    const level = Math.floor((hi - BASE - 0.1) / FLOOR)
    if (level < 0) continue
    const y0 = BASE + level * FLOOR
    if (lo > y0 + 0.72 && hi > y0 + 0.72) continue
    const n = Math.min(24, Math.ceil(Math.max(Math.hypot(p[b] - p[a], p[b + 2] - p[a + 2], p[b + 1] - p[a + 1]), Math.hypot(p[c] - p[a], p[c + 2] - p[a + 2], p[c + 1] - p[a + 1])) / Q) + 1)
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      const s = u / n, t = v / n
      const y = p[a + 1] + (p[b + 1] - p[a + 1]) * s + (p[c + 1] - p[a + 1]) * t - y0
      if (y < 0.1 || y > 0.72) continue
      out.add(occKey(Math.floor((p[a] + (p[b] - p[a]) * s + (p[c] - p[a]) * t) / Q), Math.floor((p[a + 2] + (p[b + 2] - p[a + 2]) * s + (p[c + 2] - p[a + 2]) * t) / Q), level))
    }
  }
  return out
}

class Streets {
  n = 0
  cells = 0
  private base = new Map<number, number>()
  private cellOf: [number, number, number][] = []
  private free = new Uint8Array(0)
  pos = new Float32Array(0)
  comp = new Int32Array(0)
  size: number[] = []
  links = new Map<number, Link[]>()
  doors: Door[] = []
  private occ = new Map<MeshData, Set<number>>()

  /** Hindernisse geänderter Abschnitte, höchstens einer pro Bild. `true` = alles aktuell */
  scan(): boolean {
    const live = new Set([...cityChunks.get().values()].map((c) => c.data))
    for (const k of this.occ.keys()) if (!live.has(k)) this.occ.delete(k)
    for (const d of live) if (!this.occ.has(d)) {
      this.occ.set(d, obstacles(d))
      return false
    }
    return true
  }
  build(w: World) {
    const list = [...w.cells].filter(([, v]) => isWalkable(v)).map(([k]) => k)
    this.base = new Map(list.map((k, i) => [k, i * N * N]))
    this.cellOf = list.map(decodeKey)
    this.cells = list.length
    this.n = list.length * N * N
    this.free = new Uint8Array(this.n)
    this.pos = new Float32Array(this.n * 3)
    this.links = new Map()
    this.doors = []
    const sets = [...this.occ.values()]
    const solid = new Set<number>()
    for (const s of sets) for (const k of s) solid.add(k)
    const hit = (x: number, z: number, y: number) => {
      const a = Math.floor(x / Q), b = Math.floor(z / Q)
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (solid.has(occKey(a + i, b + j, y))) return true
      return false
    }
    this.cellOf.forEach(([x, y, z], c) => {
      const v = w.get(x, y, z)
      const h = floorY(y) + (v === JETTY ? -0.02 : v === HELI ? 0.05 : 0.012) + (w.mode === 'goldriff' && y > 0 ? 0.025 : 0)
      const st = stairAt(w, x, y, z)
      const open = [0, 1, 2, 3].map((d) => this.base.has(cellKey(x + DX[d], y, z + DZ[d])))
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const n = c * N * N + j * N + i
        const a = (i + 0.5) / N, b = (j + 0.5) / N
        const p = toWorld(x + a, z + b)
        this.pos.set([p.x, h, p.z], n * 3)
        let ok = true
        if (st) {
          // vor und neben der Treppe bleibt Platz
          const depth = [1 - a, 1 - b, a, b][st.d], side = Math.abs((DX[st.d] ? b : a) - 0.5)
          ok = depth > 0.85 || side > 0.33
        }
        if (ok) for (let d = 0; d < 4; d++) if (!open[d] && !(st && d !== st.d)) { const edge = [N - 1 - i, N - 1 - j, i, j][d]; if (edge < 1) ok = false }
        if (ok && !(st && [1 - a, 1 - b, a, b][st.d] > 0.85)) ok = !hit(p.x, p.z, y)
        this.free[n] = ok ? 1 : 0
      }
    })
    const link = (a: number, b: number, pts: V[]) => {
      if (a < 0 || b < 0) return
      let cost = 0
      const all = [this.at(a), ...pts, this.at(b)]
      for (let i = 1; i < all.length; i++) cost += Math.hypot(all[i][0] - all[i - 1][0], all[i][2] - all[i - 1][2])
      const add = (p: number, q: number, l: V[]) => this.links.set(p, [...(this.links.get(p) ?? []), { to: q, pts: l, cost: cost * 4 }])
      add(a, b, pts)
      add(b, a, [...pts].reverse())
    }
    if (w.mode === 'hafen') for (const [x, y, z] of this.cellOf) {
      const st = stairAt(w, x, y, z)
      if (st) {
        const f = cellEdge(x, z, st.d, [0, 0, 0, 0]).mid(floorY(y)).turn(Math.PI)
        const lo = f.p(0, 0.02, 1.85), hi = f.p(0, FLOOR, -0.25)
        link(this.near(x, y, z, lo[0], lo[2]), this.near(x + DX[st.d], y + 1, z + DZ[st.d], hi[0], hi[2]), [f.p(0, 0.02, 1.66), f.p(0, FLOOR + 0.02, 0.08)])
      }
      for (const d of [0, 1] as const) {
        const br = bridgeFrom(w, x, y, z, d)
        if (!br) continue
        const L = br.len + 0.14, rise = 0.26 + br.len * 0.16
        const pts: V[] = []
        for (let i = 0; i <= 10; i++) {
          const s = i / 10, a = 0.93 + s * L
          const p = d === 0 ? toWorld(x + a, z + 0.5) : toWorld(x + 0.5, z + a)
          pts.push([p.x, floorY(y) + Math.sin(Math.PI * s) * rise + 0.045, p.z])
        }
        const e = pts[pts.length - 1]
        link(this.near(x, y, z, pts[0][0], pts[0][2]), this.near(x + DX[d] * (br.len + 1), y, z + DZ[d] * (br.len + 1), e[0], e[2]), pts)
      }
    }
    // Zusammenhängende Gebiete
    this.comp = new Int32Array(this.n).fill(-1)
    this.size = []
    for (let s = 0; s < this.n; s++) {
      if (!this.free[s] || this.comp[s] >= 0) continue
      const id = this.size.length
      const q = [s]
      this.comp[s] = id
      for (let i = 0; i < q.length; i++) this.next(q[i], (m) => { if (this.comp[m] < 0) { this.comp[m] = id; q.push(m) } })
      this.size.push(q.length)
    }
    const door = (x: number, y: number, z: number, d: number, shop?: string) => {
      const len = cellEdge(x, z, d, [0, 0, 0, 0])
      const f = len.mid(floorY(y))
      const half = shop ? (w.mode === 'goldriff' ? 0.8 : Math.min(0.78, len.len * 0.42)) : 0
      const at = f.p(shop ? half - 0.32 : 0, 0.012, 0.12)
      const node = this.near(x + DX[d], y, z + DZ[d], ...([f.p(shop ? half - 0.32 : 0, 0, 0.4)].map((p) => [p[0], p[2]])[0] as [number, number]))
      if (node >= 0) this.doors.push({ node, at, shop, key: cellKey(x, y, z), comp: this.comp[node] })
    }
    for (const [k, v] of w.cells) {
      if (v < 0) continue
      const [x, y, z] = decodeKey(k)
      const shop = w.shops.get(k)
      if (shop) {
        const d = shopDoor(w, x, y, z)
        if (d >= 0 && isOpenFront(w, x, y, z, d)) door(x, y, z, d, shop)
      } else for (let d = 0; d < 4; d++) if (w.mode === 'hafen' ? facadeAt(w, x, y, z, d) === 'door' : isOpenFront(w, x, y, z, d)) { door(x, y, z, d); break }
    }
  }
  at(n: number): V {
    return [this.pos[n * 3], this.pos[n * 3 + 1], this.pos[n * 3 + 2]]
  }
  private near(x: number, y: number, z: number, wx: number, wz: number) {
    const b = this.base.get(cellKey(x, y, z))
    if (b === undefined) return -1
    let best = -1, bd = 1.1
    for (let n = b; n < b + N * N; n++) if (this.free[n]) {
      const d = Math.hypot(this.pos[n * 3] - wx, this.pos[n * 3 + 2] - wz)
      if (d < bd) { bd = d; best = n }
    }
    return best
  }
  locate(p: { x: number; y: number; z: number }) {
    const l = toLattice(p.x, p.z)
    const y = Math.floor((p.y - BASE + 0.1) / FLOOR)
    if (Math.abs(p.y - floorY(y)) > 0.12) return -1
    return this.near(Math.floor(l.x), y, Math.floor(l.z), p.x, p.z)
  }
  private step(n: number, di: number, dj: number): number {
    const c = Math.floor(n / (N * N)), r = n % (N * N)
    let i = (r % N) + di, j = Math.floor(r / N) + dj
    if (i >= 0 && j >= 0 && i < N && j < N) { const m = c * N * N + j * N + i; return this.free[m] ? m : -1 }
    let [x, , z] = this.cellOf[c]
    if (i < 0) { i += N; x-- } else if (i >= N) { i -= N; x++ }
    if (j < 0) { j += N; z-- } else if (j >= N) { j -= N; z++ }
    const b = this.base.get(cellKey(x, this.cellOf[c][1], z))
    return b === undefined || !this.free[b + j * N + i] ? -1 : b + j * N + i
  }
  private next(n: number, visit: (m: number, cost: number) => void) {
    const e = this.step(n, 1, 0), s = this.step(n, 0, 1), w = this.step(n, -1, 0), o = this.step(n, 0, -1)
    for (const m of [e, s, w, o]) if (m >= 0) visit(m, 1)
    for (const [a, b, i, j] of [[e, s, 1, 1], [w, s, -1, 1], [e, o, 1, -1], [w, o, -1, -1]]) if (a >= 0 && b >= 0) { const m = this.step(n, i, j); if (m >= 0) visit(m, 1.414) }
    for (const l of this.links.get(n) ?? []) visit(l.to, l.cost)
  }
  private lattice(n: number): [number, number, number] {
    const [x, y, z] = this.cellOf[Math.floor(n / (N * N))]
    const r = n % (N * N)
    return [x * N + (r % N) + 0.5, y, z * N + Math.floor(r / N) + 0.5]
  }
  private clear(a: number, b: number) {
    const p = this.lattice(a), q = this.lattice(b)
    if (p[1] !== q[1]) return false
    const l = Math.hypot(q[0] - p[0], q[2] - p[2])
    if (l > 26) return false
    const n = Math.ceil(l * 2.5)
    for (let i = 1; i < n; i++) for (const s of [-0.35, 0.35]) {
      const i0 = Math.floor(p[0] + ((q[0] - p[0]) * i) / n + (s * (q[2] - p[2])) / l), j0 = Math.floor(p[2] + ((q[2] - p[2]) * i) / n - (s * (q[0] - p[0])) / l)
      const b0 = this.base.get(cellKey(Math.floor(i0 / N), p[1], Math.floor(j0 / N)))
      if (b0 === undefined || !this.free[b0 + (((j0 % N) + N) % N) * N + (((i0 % N) + N) % N)]) return false
    }
    return true
  }
  route(a: number, b: number): V[] | null {
    if (a < 0 || b < 0 || this.comp[a] !== this.comp[b]) return null
    const [gx, , gz] = this.at(b)
    const r = astar(this.n, a, b, (n) => Math.hypot(this.pos[n * 3] - gx, this.pos[n * 3 + 2] - gz) * 3.2, (n, v) => this.next(n, v), 30000)
    if (!r) return null
    const out: V[] = []
    let i = 0
    while (i < r.length - 1) {
      const l = this.links.get(r[i])?.find((q) => q.to === r[i + 1])
      if (l) { out.push(...l.pts, this.at(r[i + 1])); i++; continue }
      let k = i + 1
      while (k + 1 < r.length && !this.links.get(r[k])?.some((q) => q.to === r[k + 1]) && this.clear(r[i], r[k + 1])) k++
      out.push(this.at(r[k]))
      i = k
    }
    return out
  }
  /** Steckt jemand in einem Gegenstand? (Prüfung in Tests) */
  blocked(p: { x: number; y: number; z: number }) {
    const level = Math.round((p.y - BASE) / FLOOR)
    if (Math.abs(p.y - floorY(level)) > 0.06) return false
    const k = occKey(Math.floor(p.x / Q), Math.floor(p.z / Q), level)
    return [...this.occ.values()].some((s) => s.has(k))
  }
  randomNode(comp: number) {
    for (let t = 0; t < 60; t++) { const n = Math.floor(Math.random() * this.n); if (this.free[n] && this.comp[n] === comp) return n }
    return -1
  }
}

type Mode = 'geht' | 'steht' | 'drin' | 'weg'
interface Walker { p: Person; mode: Mode; path: V[]; door: Door | null; time: number; stops: number; speed: number; ox: number; oz: number; leaving: boolean }

const MAX = 60
/** Einkaufssymbol über dem Kopf nach einem Kauf */
function iconFor(id: string) {
  const s = SHOPS.find((q) => q.id === id)!
  const c = document.createElement('canvas')
  c.width = c.height = 96
  const g = c.getContext('2d')!
  g.fillStyle = '#fffaf0'
  g.beginPath(); g.arc(48, 42, 38, 0, 7); g.fill()
  g.beginPath(); g.moveTo(34, 72); g.lineTo(48, 94); g.lineTo(62, 72); g.fill()
  g.fillStyle = s.color
  g.beginPath(); g.moveTo(27, 34); g.lineTo(69, 34); g.lineTo(65, 66); g.lineTo(31, 66); g.fill()
  g.strokeStyle = s.color; g.lineWidth = 5
  g.beginPath(); g.arc(48, 34, 11, Math.PI, 0); g.stroke()
  g.fillStyle = s.accent
  g.beginPath(); g.arc(48, 50, 7, 0, 7); g.fill()
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

export const peopleStats = { count: 0, inside: 0, nodes: 0, buildMs: 0, visits: 0, stuck: () => 0, map: () => ({}) as object, pos: () => [] as [number, number, number, string][] }

export function People() {
  const s = useMemo(() => {
    const crowd = new Crowd(16, 'stadt', UNIT, false)
    const far = new Crowd(16, 'fern', UNIT, false)
    const cv = document.createElement('canvas')
    cv.width = cv.height = 64
    const g = cv.getContext('2d')!
    const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31)
    gr.addColorStop(0, 'rgba(20,16,40,.62)'); gr.addColorStop(0.55, 'rgba(20,16,40,.3)'); gr.addColorStop(1, 'rgba(20,16,40,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 64, 64)
    const geo = new CircleGeometry(0.21, 16)
    geo.rotateX(-Math.PI / 2)
    const blob = new InstancedMesh(geo, new MeshBasicMaterial({ map: new CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), MAX)
    for (const m of [...crowd.meshes, ...far.meshes, blob]) { m.frustumCulled = false; m.layers.set(NO_REFLECT); m.raycast = () => {} }
    blob.count = 0
    blob.renderOrder = 1
    const icons = new Map<string, SpriteMaterial['map']>()
    const pops = Array.from({ length: 8 }, () => {
      const o = new Sprite(new SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false }))
      o.visible = false
      o.layers.set(NO_REFLECT)
      o.renderOrder = 8
      o.raycast = () => {}
      return { o, t: 9, who: null as Walker | null }
    })
    return { crowd, far, blob, pops, icons, streets: new Streets(), list: [] as Walker[], ver: -1, wait: 0, ready: false, spawn: 0, m: new Matrix4(), v: new Vector3() }
  }, [])
  useEffect(() => {
    // Feine Figuren für die Räume in Ruhe vorbereiten, damit das erste Öffnen nicht stockt
    let i = 0
    let t = setTimeout(function go() {
      personGeometry(i++, 'raum')
      if (i < LOOKS.length) t = setTimeout(go, 500)
    }, 2500)
    return () => clearTimeout(t)
  }, [])
  useEffect(() => () => { s.crowd.dispose(); s.far.dispose(); s.blob.geometry.dispose() }, [s])
  useEffect(() => city.listen((e) => { if (e.type === 'reset') { s.list = []; s.ready = false; visits.clear() } }), [s])
  peopleStats.map = () => ({ sizes: s.streets.size.filter((n) => n > 20), doors: s.streets.doors.map((d) => [d.shop ?? 'haus', d.key, d.comp, s.streets.size[d.comp]]), shops: [...city.world.shops.values()].length })
  peopleStats.stuck = () => s.list.filter((w) => (w.mode === 'geht' || w.mode === 'steht') && w.p.shown > 0.9 && !w.door && s.streets.blocked(w.p)).length
  peopleStats.pos = () => s.list.map((w) => [w.p.x, w.p.y, w.p.z, w.mode])

  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.1)
    peopleClock.value += dt
    const { streets, list } = s
    if (s.ver !== extras.version || s.wait > 0) {
      if (s.ver !== extras.version) { s.ver = extras.version; s.wait = 0.35 }
      s.wait -= dt
      if (s.wait <= 0) {
        if (cityChunks.busy() || !streets.scan()) s.wait = 0.001
        else {
          const t0 = performance.now()
          streets.build(city.world)
          peopleStats.buildMs = performance.now() - t0
          peopleStats.nodes = streets.n
          s.ready = true
          for (const w of list) {
            if (w.mode === 'weg') continue
            if (w.mode === 'drin') { w.door = streets.doors.find((d) => d.key === w.door?.key) ?? null; if (!w.door) w.mode = 'weg'; continue }
            const n = streets.locate(w.p)
            // Wer gerade auf Steg oder Treppe ist, geht zu Ende, solange sie steht
            if (n < 0 && w.path.length && streets.locate({ x: w.path[w.path.length - 1][0], y: w.path[w.path.length - 1][1], z: w.path[w.path.length - 1][2] }) >= 0 && Math.abs(w.p.y - floorY(Math.round((w.p.y - BASE) / FLOOR))) > 0.05) continue
            w.path = []
            w.door = null
            w.leaving = false
            w.mode = n < 0 ? 'weg' : 'steht'
            w.time = 0.2
          }
        }
      }
    }
    if (!s.ready) { s.crowd.update([]); s.far.update([]); s.blob.count = 0; return }
    const night = U.uNight.value
    const shops = streets.doors.filter((d) => d.shop)
    const area = streets.size.reduce((a, n) => a + (n > 130 ? n : 0), 0) / 64
    const want = Math.min(MAX, Math.round((area * 0.42 + shops.length * 2.5) * (1 - night * 0.6)))
    s.spawn -= dt
    const active = list.filter((w) => !w.leaving && w.mode !== 'weg').length
    if (s.spawn <= 0 && active < want && list.length < MAX) {
      s.spawn = active < want * 0.6 ? 0.12 : 0.9
      const homes = streets.doors.filter((d) => !d.shop && streets.size[d.comp] > 130)
      const p = makePerson(Math.random)
      p.shown = 0
      const w: Walker = { p, mode: 'steht', path: [], door: null, time: 0.3, stops: 1 + Math.floor(Math.random() * 3), speed: (0.4 + Math.random() * 0.13) * (p.scale < 0.8 ? 1.05 : 1), ox: 0, oz: 0, leaving: false }
      let n = -1
      if (homes.length && Math.random() < 0.8) {
        const d = homes[Math.floor(Math.random() * homes.length)]
        n = d.node
        Object.assign(p, { x: d.at[0], y: d.at[1], z: d.at[2] })
        w.path = [streets.at(n)]
        w.mode = 'geht'
      } else {
        const c = streets.size.map((q, i) => [q, i]).filter(([q]) => q > 130)
        n = c.length ? streets.randomNode(c[Math.floor(Math.random() * c.length)][1]) : -1
        if (n >= 0) { const [x, y, z] = streets.at(n); Object.assign(p, { x, y, z, yaw: Math.random() * 6.28 }) }
      }
      if (n >= 0) list.push(w)
    }
    let searches = 1
    for (const w of list) {
      const { p } = w
      const hidden = w.mode === 'drin' || w.mode === 'weg'
      p.shown += ((hidden ? 0 : 1) - p.shown) * Math.min(1, dt * 7)
      if (w.mode === 'weg') continue
      if (w.mode === 'drin') {
        w.time -= dt
        if (w.time > 0) continue
        const d = w.door!
        w.door = null
        w.mode = 'geht'
        w.path = [streets.at(d.node)]
        Object.assign(p, { x: d.at[0], y: d.at[1], z: d.at[2], carry: 1, accent: parseInt(SHOPS.find((q) => q.id === d.shop)!.color.slice(1), 16) })
        visits.add(d.key)
        peopleStats.visits++
        const pop = s.pops.find((q) => q.t > 2.4)
        if (pop) {
          if (!s.icons.has(d.shop!)) s.icons.set(d.shop!, iconFor(d.shop!))
          pop.o.material.map = s.icons.get(d.shop!)!
          pop.o.material.needsUpdate = true
          pop.t = 0
          pop.who = w
        }
        continue
      }
      if (w.mode === 'steht') {
        p.walk += (0 - p.walk) * Math.min(1, dt * 8)
        w.time -= dt
        if (w.time > 0 || searches <= 0) continue
        searches--
        const here = streets.locate(p)
        if (here < 0) { w.mode = 'weg'; continue }
        const c = streets.comp[here]
        const mine = streets.doors.filter((d) => d.comp === c)
        const stores = mine.filter((d) => d.shop)
        let goal = -1
        if (w.stops <= 0 || active > want + 2) {
          const h = mine.filter((d) => !d.shop)
          if (!h.length) { w.mode = 'weg'; continue }
          w.door = h[Math.floor(Math.random() * h.length)]
          w.leaving = true
          goal = w.door.node
        } else if (stores.length && p.carry < 0.5 && Math.random() < 0.72) {
          w.door = stores[Math.floor(Math.random() * stores.length)]
          goal = w.door.node
        } else goal = streets.randomNode(c)
        w.stops--
        const r = streets.route(here, goal)
        if (!r) { w.door = null; w.leaving = false; w.time = 0.5; continue }
        w.path = w.door ? [...r, w.door.at] : r
        w.mode = 'geht'
        continue
      }
      // gehen
      let left = w.speed * dt
      while (left > 0 && w.path.length) {
        const [tx, ty, tz] = w.path[0]
        const dx = tx - p.x, dz = tz - p.z
        const d = Math.hypot(dx, dz)
        if (d <= left) { Object.assign(p, { x: tx, y: ty, z: tz }); w.path.shift(); left -= d; continue }
        p.y += (ty - p.y) * (left / d)
        p.x += (dx / d) * left
        p.z += (dz / d) * left
        p.yaw = turnTo(p.yaw, Math.atan2(dx, dz), dt * 8)
        left = 0
      }
      p.phase += dt * w.speed * (12.6 / p.scale)
      p.walk += (1 - p.walk) * Math.min(1, dt * 8)
      if (!w.path.length) {
        if (w.door) {
          if (w.leaving) w.mode = 'weg'
          else { w.mode = 'drin'; w.time = 4 + Math.random() * 5 }
        } else { w.mode = 'steht'; w.time = Math.random() < 0.35 ? 2 + Math.random() * 4 : 0.2 }
      }
    }
    s.list = list.filter((w) => w.mode !== 'weg' || w.p.shown > 0.03)
    // Entgegenkommende weichen sich aus (nur optisch, der Weg bleibt)
    const vis = s.list.filter((w) => w.p.shown > 0.03)
    for (const a of vis) {
      let tx = 0, tz = 0
      for (const b of vis) {
        if (a === b || Math.abs(a.p.y - b.p.y) > 0.5) continue
        const dx = a.p.x - b.p.x, dz = a.p.z - b.p.z, d = Math.hypot(dx, dz)
        if (d > 0.34) continue
        const k = (0.34 - d) * 0.5
        const nx = d > 0.02 ? dx / d : Math.cos(a.p.seed), nz = d > 0.02 ? dz / d : Math.sin(a.p.seed)
        tx += nx * k + -Math.cos(a.p.yaw) * k * 0.7
        tz += nz * k + Math.sin(a.p.yaw) * k * 0.7
      }
      const l = Math.max(1, Math.hypot(tx, tz) / 0.13)
      a.ox += (tx / l - a.ox) * Math.min(1, dt * 5)
      a.oz += (tz / l - a.oz) * Math.min(1, dt * 5)
    }
    // Aus der Ferne genügen gröbere Figuren
    const near = useGame.getState().level === 'niedrig' ? 10 : 20
    const drawn = vis.map((w) => ({ ...w.p, x: w.p.x + w.ox, z: w.p.z + w.oz }))
    const close = (p: Person) => camera.position.distanceToSquared(s.v.set(p.x, p.y, p.z)) < near * near
    s.crowd.update(drawn.filter(close))
    s.far.update(drawn.filter((p) => !close(p)))
    vis.forEach((w, i) => {
      const k = w.p.scale * w.p.shown
      s.blob.setMatrixAt(i, s.m.makeScale(k, 1, k).setPosition(w.p.x + w.ox, w.p.y + 0.014, w.p.z + w.oz))
    })
    s.blob.count = vis.length
    s.blob.instanceMatrix.needsUpdate = true
    for (const q of s.pops) {
      q.t += dt
      q.o.visible = q.t < 2.2 && !!q.who && !useGame.getState().photo
      if (!q.o.visible || !q.who) continue
      const k = Math.min(1, q.t * 5)
      q.o.position.set(q.who.p.x, q.who.p.y + 1.12 * q.who.p.scale + q.t * 0.12, q.who.p.z)
      q.o.scale.setScalar(0.42 * (k + Math.sin(k * Math.PI) * 0.25))
      q.o.material.opacity = Math.min(1, (2.2 - q.t) * 2.5)
    }
    peopleStats.count = vis.length
    peopleStats.inside = s.list.filter((w) => w.mode === 'drin').length
  })
  return (
    <>
      {[...s.crowd.meshes, ...s.far.meshes].map((m) => <primitive key={m.uuid} object={m} />)}
      <primitive object={s.blob} />
      {s.pops.map((q) => <primitive key={q.o.uuid} object={q.o} />)}
    </>
  )
}
