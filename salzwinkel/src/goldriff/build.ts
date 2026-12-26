/** Geometrie der Goldriff-Welt. Nutzt dieselben Werkzeuge und denselben Shader wie die Hafenstadt. */
import { ANIM, Frame, M, type MeshBuilder, type V3 } from '../build/MeshBuilder'
import { flowerBox } from '../build/facade'
import { type Extras, houseRoof, plate, sweep } from '../build/shell'
import { type Edge, cellEdge, cellPoint, occlusion } from '../build/shape'
import { DX, DZ, FLOOR, SEABED, floorY, toWorld } from '../core/grid'
import { hash } from '../core/hash'
import type { HouseColor } from '../core/palette'
import { CORNER_R, type Radii, landingBelow } from '../core/rules'
import { isOpenFront, shopAt, shopDoor } from '../core/shops'
import { storefront } from '../build/store'
import { CLUB, DRIVE, EMPTY, HELI, JETTY, LAWN, POOL, ROCK, SAND, type World, YACHT } from '../core/world'
import { STILT, VILLAS, isLand, isSurface, spillAt, yachtAt } from './items'

const SANDC = '#f4dfb4'
const WHITE = '#fffdf8'
const DARK = '#2c3640'
const TRAV = '#eadfcb'
const TEAK = '#b07b4f'
const WATER = '#3cc9d6'
const SIDES = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const
const radii = (same: (x: number, z: number) => boolean, x: number, z: number, r = CORNER_R) => SIDES.map(([a, c]) => (!same(x + a, z) && !same(x, z + c) ? r : 0)) as Radii

const THATCH: HouseColor = { id: 'wasser', name: 'Wasservilla', wall: '#c08a59', trim: '#f7ecd8', roof: '#c9a268', shutter: '#2f8f94', door: '#2f8f94', style: 'planken', roofStyle: 'reet', pitch: 1.05 }

export function palm(b: MeshBuilder, f: Frame, seed: number, s = 1) {
  const lean = 0.25 + seed * 0.35
  const h = (1.5 + seed * 0.8) * s
  const g = f.turn(seed * 40)
  b.use('#a5835d', M.PAINT)
  const at = (t: number): V3 => g.p(lean * t * t * s, h * t, 0)
  for (let i = 0; i < 6; i++) b.beam(at(i / 6), at((i + 1) / 6), (0.13 - i * 0.012) * s)
  const top = at(1)
  const n = 9
  for (let i = 0; i < n; i++) {
    const k = new Frame(top).turn((i / n) * Math.PI * 2 + seed * 5)
    const L = (0.82 + 0.2 * hash(i, seed * 999)) * s
    const up = i % 2 ? 0.26 : 0.1
    b.use(i % 3 ? '#4f9d55' : '#79b955', M.FOLIAGE)
    const pt = (t: number, side: number): V3 => k.p(side * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) * 0.17 * s, up * Math.sin(t * Math.PI * 0.8) * s - t * t * 0.62 * s - Math.abs(side) * 0.07 * s, t * L)
    for (let j = 0; j < 4; j++)
      for (const side of [-1, 1]) {
        const [a, c, d, e] = [pt(j / 4, 0), pt((j + 1) / 4, 0), pt((j + 1) / 4, side), pt(j / 4, side)]
        b.quad(a, c, d, e)
        b.quad(e, d, c, a)
      }
  }
  b.use('#8a5b36', M.PAINT)
  for (let i = 0; i < 3; i++) b.gem(new Frame(top), Math.sin(i * 2.1) * 0.09 * s, -0.08 * s, Math.cos(i * 2.1) * 0.09 * s, 0.065 * s)
}

const CLOTHS = ['#ff7f6b', '#2fa5a8', '#f7c04a', '#e76f9c', '#4c86c6']
function parasol(b: MeshBuilder, f: Frame, col: string, h = 0.95) {
  b.use(WHITE, M.PAINT)
  b.box(f, 0, h / 2, 0, 0.035, h, 0.035)
  const n = 10
  for (let i = 0; i < n; i++) {
    b.use(i % 2 ? WHITE : col, M.CLOTH)
    const P = (k: number): V3 => f.p(Math.sin((k / n) * 6.2832) * 0.5, h - 0.05, Math.cos((k / n) * 6.2832) * 0.5)
    const t = f.p(0, h + 0.17, 0)
    b.tri(P(i), P(i + 1), t, undefined, [0, 0, 0, 0, 0, 0])
    b.tri(P(i + 1), P(i), t, undefined, [0, 0, 0, 0, 0, 0])
  }
}
function lounger(b: MeshBuilder, f: Frame, col: string) {
  b.use(TEAK, M.PAINT)
  b.box(f, 0, 0.12, 0, 0.3, 0.05, 0.78)
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.box(f, s * 0.12, 0.05, e * 0.32, 0.04, 0.12, 0.04)
  b.use(col, M.PAINT)
  b.box(f, 0, 0.17, 0.12, 0.28, 0.06, 0.54, 0.02)
  b.box(f.at(0, 0.26, -0.26).tilt(-0.75), 0, 0, 0, 0.28, 0.06, 0.32, 0.02)
}
function sportsCar(b: MeshBuilder, f: Frame, col: string) {
  // flacher Keil aus Querschnitten
  const sec: [number, number, number, number][] = [[-0.62, 0.3, 0.12, 0.3], [-0.5, 0.34, 0.09, 0.36], [-0.2, 0.34, 0.09, 0.34], [0.25, 0.34, 0.09, 0.27], [0.58, 0.31, 0.1, 0.19], [0.66, 0.26, 0.12, 0.16]]
  const loft = (list: typeof sec) => {
    for (let i = 0; i < list.length - 1; i++) {
      const [z0, w0, l0, t0] = list[i], [z1, w1, l1, t1] = list[i + 1]
      b.quad(f.p(-w0 * 0.88, t0, z0), f.p(-w1 * 0.88, t1, z1), f.p(w1 * 0.88, t1, z1), f.p(w0 * 0.88, t0, z0))
      b.quad(f.p(w0, l0, z0), f.p(w0 * 0.88, t0, z0), f.p(w1 * 0.88, t1, z1), f.p(w1, l1, z1))
      b.quad(f.p(-w1, l1, z1), f.p(-w1 * 0.88, t1, z1), f.p(-w0 * 0.88, t0, z0), f.p(-w0, l0, z0))
    }
    const [z0, w0, l0, t0] = list[0], [z1, w1, l1, t1] = list[list.length - 1]
    b.quad(f.p(w0, l0, z0), f.p(-w0, l0, z0), f.p(-w0 * 0.88, t0, z0), f.p(w0 * 0.88, t0, z0))
    b.quad(f.p(-w1, l1, z1), f.p(w1, l1, z1), f.p(w1 * 0.88, t1, z1), f.p(-w1 * 0.88, t1, z1))
  }
  b.use(col, M.METAL)
  loft(sec)
  b.use('#23303a', M.GLASS, 0.99)
  loft([[-0.42, 0.27, 0.34, 0.36], [-0.24, 0.27, 0.33, 0.47], [0.02, 0.26, 0.3, 0.46], [0.3, 0.28, 0.24, 0.26]])
  b.use('#22252a', M.PAINT)
  for (const s of [-1, 1]) for (const z of [-0.38, 0.4]) b.lathe(new Frame(f.p(s * 0.31, 0.1, z), f.u, f.dir(s, 0, 0), f.n), [[0, -0.04], [0.1, -0.04], [0.1, 0.04], [0.05, 0.045], [0, 0.045]], 10, false)
  for (const s of [-1, 1]) {
    b.use('#fff3cf', M.LAMP, 0.9)
    b.box(f, s * 0.2, 0.15, 0.655, 0.1, 0.03, 0.03)
    b.use('#ff4b3e', M.LAMP, 0.9)
    b.box(f, s * 0.2, 0.24, -0.61, 0.12, 0.03, 0.03)
  }
}

/** Beachkante: läuft flach unter die Wasserlinie aus. */
function beach(b: MeshBuilder, w: World, e: Edge, y0: number) {
  b.use(SANDC, M.SAND)
  const rows: [number, number, number][] = [[-0.5, 1.3, 0.75], [-0.08, 0.92, 0.9], [0.2, 0.45, 1], [y0, 0, 1]]
  const n = e.pts.length
  const base = b.nv
  for (const [yy, out, ao] of rows)
    for (const p of e.pts) {
      const wob = out * (0.86 + 0.14 * Math.sin(p.lx * 3.1 + p.lz * 2.3))
      b.vert([p.x + p.nx * wob, yy, p.z + p.nz * wob], [p.nx * 0.35, 1, p.nz * 0.35], p.lx * 2 + p.lnx * out, p.lz * 2 + p.lnz * out, ao)
    }
  for (let j = 0; j < rows.length - 1; j++)
    for (let i = 0; i < n - 1; i++) {
      const a = base + j * n + i
      b.face(a + 1, a, a + n)
      b.face(a + 1, a + n, a + n + 1)
    }
  void w
}

const bulge = (x: number, y: number, z: number) => 0.14 + 0.12 * Math.sin(x * 4.7 + y * 2.9 + z * 1.3) + 0.1 * Math.sin(z * 5.3 - y * 3.7 + x * 0.9)
function rock(b: MeshBuilder, w: World, x: number, y: number, z: number) {
  const same = (a: number, c: number) => w.get(a, y, c) === ROCK
  const r = radii(same, x, z)
  const y0 = y === 0 ? SEABED : floorY(y)
  const y1 = floorY(y + 1)
  b.begin(`rk|${x},${y},${z}`, ANIM.GROW, cellPoint(x, z, 0.5, 0.5, r, y0))
  for (let d = 0; d < 4; d++) {
    if (same(x + DX[d], z + DZ[d])) continue
    const e = cellEdge(x, z, d, r)
    const n = 6
    const P = (i: number, j: number): V3 => {
      const p = e.pts[i]
      const t = j / n
      const yy = y0 + (y1 - y0) * t
      const above = w.get(x, y + 1, z) === ROCK
      const o = (j === n ? (above ? 0.05 : 0.02) : j === 0 && y > 0 ? 0.05 : bulge(p.lx, yy, p.lz) + (y === 0 ? (1 - t) * 0.3 : 0)) 
      return [p.x + p.nx * o, yy, p.z + p.nz * o]
    }
    for (let j = 0; j < n; j++)
      for (let i = 0; i < e.pts.length - 1; i++) {
        const tone = hash(x * 16 + i, z * 16 + j, y * 4 + d)
        b.use(tone < 0.3 ? '#b7a68f' : tone < 0.7 ? '#a99883' : '#c4b49b', M.ROCK)
        const ao = 0.7 + 0.3 * (j / n)
        b.quad(P(i + 1, j), P(i, j), P(i, j + 1), P(i + 1, j + 1), undefined, [e.u(e.pts[i + 1].t), P(i, j)[1], e.u(e.pts[i].t), P(i, j)[1], e.u(e.pts[i].t), P(i, j + 1)[1], e.u(e.pts[i + 1].t), P(i, j + 1)[1]], [ao, ao, ao, ao])
      }
  }
  const top = w.get(x, y + 1, z)
  if (top === ROCK) return
  b.use('#93bd62', M.GRASS)
  plate(b, w, x, z, r, y1, true)
  if (top !== EMPTY) return
  const s = hash(x, z, y, 211)
  const p = toWorld(x + 0.5, z + 0.5)
  const f = Frame.yaw(p.x, y1, p.z, s * 6)
  b.begin(`rkp|${x},${y},${z}`, ANIM.POP, f.o, 0.2)
  if (s < 0.4) palm(b, f, s * 2.4, 0.9)
  bushes(b, f, x, z, y, 3)
}

function bushes(b: MeshBuilder, f: Frame, x: number, z: number, y: number, n: number) {
  const bloom = ['#ff6f91', '#ffb03b', '#fff4f0', '#e45bb0', '#ff7a4d']
  for (let i = 0; i < n; i++) {
    const a = hash(x, z, i + y * 9, 221) * 6.28
    const d = 0.5 + 0.22 * hash(x, z, i, 222)
    const g = f.at(Math.sin(a) * d, 0, Math.cos(a) * d)
    const s = 0.16 + 0.1 * hash(x, z, i, 223)
    b.use(i % 2 ? '#5fa257' : '#83b957', M.FOLIAGE)
    b.blob(g, 0, s * 0.8, 0, s * 1.15, s, s * 1.1, i + x)
    b.use(bloom[Math.floor(hash(x, z, i, 224) * 5)], M.FOLIAGE)
    for (let k = 0; k < 5; k++) b.gem(g, Math.sin(k * 1.3) * s, s * (1.1 + 0.4 * Math.sin(k * 2)), Math.cos(k * 1.3) * s, 0.045)
  }
}

function villa(b: MeshBuilder, w: World, x: number, y: number, z: number, extras: Extras) {
  const v = w.get(x, y, z)
  const c = VILLAS[v]
  const same = (a: number, d: number) => w.house(a, y, d)
  const r = radii(same, x, z, c.round ? CORNER_R : 0)
  const y0 = floorY(y)
  const y1 = floorY(y + 1)
  const mid = cellPoint(x, z, 0.5, 0.5, r, y0)
  const mat = c.mat === 'holz' ? M.PLANKS : c.mat === 'stein' ? M.MARBLE : M.PLASTER
  const above = w.get(x, y + 1, z)
  const stilt = v === STILT
  b.begin(`vb|${x},${y},${z}|${v}`, ANIM.GROW, mid)
  b.use(c.trim, M.MARBLE)
  if (y === 0 || !w.house(x, y - 1, z)) {
    plate(b, w, x, z, r, y0 + 0.01, true)
    if (y > 0 || stilt) plate(b, w, x, z, r, y0 - 0.12, false)
  }
  if (above < 0) plate(b, w, x, z, r, y1 + 0.02, true)

  for (let d = 0; d < 4; d++) {
    const nx = x + DX[d]
    const nz = z + DZ[d]
    if (same(nx, nz)) continue
    const e = cellEdge(x, z, d, r)
    const n = e.pts.length
    const f = e.mid(y0)
    const h = (s: number) => hash(x * 4 + d, z, y, s)
    const next = w.get(nx, y, nz)
    const buried = next === ROCK
    const shop = buried ? undefined : shopAt(w, x, y, z)
    const glass = !buried && !shop && h(231) < (next === POOL || next === EMPTY ? 0.8 : 0.55)
    b.begin(`vw|${x},${y},${z}|${d}|${v}|${glass ? 1 : 0}${shop ? 's' : ''}`, ANIM.GROW, mid)
    b.use(glass ? '#4e8297' : c.wall, glass ? M.GLASS : mat, h(232))
    const rows = [y0, y0 + 0.4, y1 - 0.4, y1]
    const base = b.nv
    for (const yy of rows) for (const p of e.pts) b.vert([p.x, yy, p.z], [p.nx, 0, p.nz], e.u(p.t), yy, occlusion(w, p.lx, yy - 0.03, p.lz, p.lnx, 0, p.lnz))
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < n - 1; i++) {
        const a = base + j * n + i
        b.face(a + 1, a, a + n)
        b.face(a + 1, a + n, a + n + 1)
      }
    // Geschossplatten mit Lichtband
    b.use(c.trim, M.PAINT)
    sweep(b, e, y0 - (y === 0 && !stilt ? 0.02 : 0.12), y0 + 0.07, 0.09)
    // Unter dem Reetdach nur ein schmales Gesims, damit die Traufe frei bleibt
    sweep(b, e, y1 - 0.13, stilt && above === EMPTY ? y1 - 0.06 : y1 + 0.03, stilt && above === EMPTY ? 0.06 : 0.24, 0, 0, n - 1, true)
    b.use('#ffd9a0', M.LAMP, 0.9)
    sweep(b, e, y1 - 0.155, y1 - 0.13, 0.17, 0.12)
    if (glass) {
      b.use(c.mat === 'putz' ? WHITE : DARK, M.METAL)
      sweep(b, e, y0 + 0.07, y0 + 0.12, 0.035)
      for (const t of [0, 2, 3, 4, n - 1]) {
        const p = e.pts[t]
        b.box(Frame.wall(p.x, y0, p.z, p.nx, p.nz), 0, FLOOR / 2, 0.005, t === 0 || t === n - 1 ? 0.1 : 0.045, FLOOR, 0.05, 0, false)
      }
      if (next < 0 && next !== EMPTY) {
        b.use('#d8b46a', M.METAL)
        b.box(f, 0.08, 0.62, 0.05, 0.025, 0.36, 0.03)
      }
    } else if (shop) storefront(b, f, shop, `${x},${y},${z}|${d}|${v}`, 0.8, shopDoor(w, x, y, z) === d, isOpenFront(w, x, y, z, d))
    else if (!buried) {
      if (next === DRIVE || h(233) < 0.3) {
        // Portal
        b.use(c.accent, M.PLANKS)
        b.box(f, 0, 0.56, 0.02, 0.56, 1.1, 0.07, 0.015, false)
        b.use('#e2b75f', M.METAL)
        b.box(f, 0.18, 0.56, 0.075, 0.03, 0.5, 0.03)
        b.use(c.trim, M.PAINT)
        b.box(f, 0, 1.17, 0.24, 0.95, 0.06, 0.5, 0.015)
        b.use('#ffd9a0', M.LAMP, 0.9)
        for (const s of [-1, 1]) b.box(f, s * 0.42, 0.75, 0.05, 0.05, 0.34, 0.05)
      } else {
        // Wandscheibe in Akzentfarbe mit Fensterschlitz
        const s = h(234) < 0.5 ? -1 : 1
        b.use(c.accent, c.mat === 'putz' ? M.PLANKS : M.PLASTER)
        b.box(f, s * 0.36, 0.72, 0.02, 0.34, 1.28, 0.08, 0.012, false)
        b.use('#4e8297', M.GLASS, h(235))
        b.box(f, -s * 0.18, 0.78, 0.015, 0.5, 0.72, 0.03, 0, false)
        b.use(c.mat === 'putz' ? WHITE : DARK, M.METAL)
        b.box(f, -s * 0.18, 0.4, 0.04, 0.6, 0.05, 0.1)
        b.box(f, -s * 0.18, 1.16, 0.04, 0.6, 0.05, 0.1)
      }
    }
    // Balkon mit Glasbrüstung über freiem Raum
    if (y > 0 && next === EMPTY && h(236) < 0.42 && !stilt) {
      b.begin(`vc|${x},${y},${z}|${d}|${v}`, ANIM.POP, f.o, 0.18)
      b.use(c.trim, M.PAINT)
      b.box(f, 0, -0.03, 0.42, 1.5, 0.11, 0.8, 0.02)
      b.use('#a9d8dd', M.GLASS, 0.99)
      b.box(f, 0, 0.25, 0.79, 1.44, 0.4, 0.02)
      for (const s of [-1, 1]) b.box(f, s * 0.72, 0.25, 0.4, 0.02, 0.4, 0.76)
      b.use('#e2b75f', M.METAL)
      b.box(f, 0, 0.47, 0.79, 1.48, 0.035, 0.05)
      for (const s of [-1, 1]) b.box(f, s * 0.72, 0.47, 0.4, 0.05, 0.035, 0.8)
      if (h(237) < 0.5) flowerBox(b, f, -0.35, 0.1, 0.62, 0.5, h(238))
      else lounger(b, f.at(0.25, 0.03, 0.42).turn(1.57), WHITE)
    }
    if (above === EMPTY && !stilt) {
      b.begin(`vr|${x},${y},${z}|${d}|${v}`, ANIM.GROW, [mid[0], y1, mid[2]], 0.1)
      b.use('#b8e0e2', M.GLASS, 0.99)
      sweep(b, e, y1 + 0.03, y1 + 0.3, 0.12, 0.1)
      b.use(c.mat === 'putz' ? '#e2b75f' : DARK, M.METAL)
      sweep(b, e, y1 + 0.3, y1 + 0.33, 0.13, 0.09)
    }
  }
  // Pfeiler unter Auskragungen und Stelzen im Wasser
  if ((y > 0 && !w.house(x, y - 1, z) && w.get(x, y - 1, z) !== ROCK) || (stilt && y === 0)) {
    const land = y > 0 ? landingBelow(w, x, y, z) : null
    const foot = land ? floorY(land.level) : isLand(w, x, z) ? floorY(0) : SEABED
    b.begin(`vs|${x},${y},${z}`, ANIM.GROW, [mid[0], foot, mid[2]])
    b.use(stilt ? '#7a563d' : c.trim, M.PAINT)
    for (const [u, q] of [[0.14, 0.14], [0.86, 0.14], [0.86, 0.86], [0.14, 0.86]]) {
      const p = toWorld(x + u, z + q)
      b.lathe(new Frame([p.x, foot, p.z]), [[0.075, 0], [0.075, y0 - 0.1 - foot]], 8)
    }
  }
  if (stilt) {
    if (above === EMPTY) houseRoof(b, w, x, y, z, extras, THATCH)
    return
  }
  if (above !== EMPTY) return
  // Dachlandschaft
  const s = hash(x, z, y, 241)
  const f = Frame.yaw(mid[0], y1 + 0.03, mid[2], Math.floor(s * 40) * 1.5708)
  b.begin(`vt|${x},${y},${z}|${v}`, ANIM.POP, f.o, 0.3)
  if (s < 0.25) {
    for (let i = 0; i < 2; i++) {
      const g = f.at(0, 0.16, -0.35 + i * 0.62).tilt(0.35)
      b.use('#25405f', M.MARBLE)
      b.box(g, 0, 0, 0, 1.2, 0.035, 0.5)
      b.use('#c9d2d6', M.METAL)
      b.box(g, 0, -0.03, 0, 1.26, 0.03, 0.55)
    }
  } else if (s < 0.5) {
    b.use(WHITE, M.PAINT)
    b.lathe(f, [[0.55, 0], [0.55, 0.22], [0.42, 0.22], [0.4, 0.12]], 18, false)
    b.use(WATER, M.POOL)
    b.lathe(f, [[0.42, 0.17], [0, 0.175]], 18)
    lounger(b, f.at(0.75, 0, 0), CLOTHS[Math.floor(s * 97) % 5])
  } else if (s < 0.75) {
    parasol(b, f.at(0, 0, -0.1), CLOTHS[Math.floor(s * 97) % 5])
    for (const k of [-1, 1]) lounger(b, f.at(k * 0.36, 0, 0.05), WHITE)
  } else {
    flowerBox(b, f, 0, 0.08, 0.5, 1, s)
    b.use('#5fa257', M.FOLIAGE)
    b.blob(f, 0.4, 0.26, -0.4, 0.26, 0.27, 0.26, s)
    b.use('#3c8fa3', M.GLASS, 0.3)
    b.box(f, -0.35, 0.08, -0.25, 0.7, 0.14, 0.55, 0.03)
  }
}

function surface(b: MeshBuilder, w: World, x: number, y: number, z: number, extras: Extras) {
  const v = w.get(x, y, z)
  const s = hash(x, z, y, 251)
  const y0 = floorY(y) + (y > 0 ? 0.025 : 0)
  const p = toWorld(x + 0.5, z + 0.5)
  const O: V3 = [p.x, y0, p.z]
  const land = (a: number, c: number) => (y === 0 ? isLand(w, a, c) : w.filled(a, y, c))
  // außen den Umriss des Untergrunds übernehmen
  const r = y === 0 ? radii(land, x, z) : ([0, 0, 0, 0] as Radii)
  const edges = [0, 1, 2, 3].map((d) => ({ d, v: w.get(x + DX[d], y, z + DZ[d]) }))
  let face = Math.floor(s * 4)
  for (const e of edges) if (!land(x + DX[e.d], z + DZ[e.d])) face = e.d
  const m = cellEdge(x, z, face, [0, 0, 0, 0]).mid(y0)
  const f = Frame.wall(p.x, y0, p.z, m.n[0], m.n[2])
  b.begin(`sf|${x},${y},${z}|${v}`, ANIM.POP, O)
  const flat = (col: string, mat: number, up = 0) => {
    b.use(col, mat)
    plate(b, w, x, z, r, y0 + up, true)
  }
  if (v === SAND) {
    flat(SANDC, M.SAND)
    b.begin(`sp|${x},${y},${z}`, ANIM.POP, O, 0.2)
    if (s < 0.2) palm(b, f, s * 5)
    else if (s < 0.38) {
      parasol(b, f, CLOTHS[Math.floor(s * 91) % 5])
      for (const k of [-1, 1]) lounger(b, f.at(k * 0.36, 0, 0.08), WHITE)
    } else if (s < 0.46) {
      b.use('#7a563d', M.PAINT)
      b.beam(f.p(-0.6, 0.35, 0), f.p(0.6, 0.35, 0), 0.05)
      for (const k of [-0.5, 0.5]) b.beam(f.p(k, 0, 0), f.p(k, 0.4, 0), 0.05)
      for (let i = 0; i < 3; i++) {
        b.use(CLOTHS[(i + Math.floor(s * 90)) % 5], M.PAINT)
        const g = f.at(-0.34 + i * 0.34, 0.52, 0.12).tilt(-0.2)
        b.blob(g, 0, 0, 0, 0.12, 0.54, 0.025, 0, 0)
      }
    } else if (s < 0.6) bushes(b, f, x, z, y, 1)
    else if (s < 0.68) {
      b.use('#f2925a', M.PAINT)
      for (let i = 0; i < 5; i++) b.beam(f.p(0.2, 0.03, 0.1), f.p(0.2 + Math.sin(i * 1.257) * 0.13, 0.02, 0.1 + Math.cos(i * 1.257) * 0.13), 0.05, 0.04)
    }
  } else if (v === LAWN) {
    flat('#84bf5c', M.GRASS, 0.01)
    b.begin(`sp|${x},${y},${z}`, ANIM.POP, O, 0.2)
    if (s < 0.6) palm(b, f.at(0.15, 0, -0.1), (s * 1.6) % 1, y > 0 ? 0.75 : 1.05)
    else if (s < 0.8) {
      b.use('#4d8f53', M.FOLIAGE)
      for (const k of [-1, 1]) {
        b.blob(f, k * 0.45, 0.22, 0, 0.2, 0.22, 0.2, 0, 0.02)
        b.blob(f, k * 0.45, 0.56, 0, 0.14, 0.15, 0.14, 0, 0.02)
      }
    }
    bushes(b, f, x, z, y, 3)
  } else if (v === DRIVE) {
    flat(TRAV, M.MARBLE, 0.01)
    b.begin(`sp|${x},${y},${z}`, ANIM.POP, O, 0.2)
    const along = edges[0].v === DRIVE || edges[2].v === DRIVE ? 0 : 1
    const e = cellEdge(x, z, along, [0, 0, 0, 0]).mid(y0)
    const g = Frame.wall(p.x, y0 + 0.01, p.z, e.n[0], e.n[2])
    if (s < 0.48) sportsCar(b, g.at(s < 0.24 ? 0.4 : -0.4, 0, 0).turn(s < 0.24 ? 0 : Math.PI), ['#d9333f', '#f4b52e', '#1f7fae', '#f7f3ea', '#2b2f38'][Math.floor(s * 97) % 5])
    if (s > 0.36) {
      const q = g.at(-0.8, 0, 0.5)
      b.use(DARK, M.METAL)
      b.box(q, 0, 0.35, 0, 0.05, 0.7, 0.05)
      b.use('#ffd9a0', M.LAMP, 0.9)
      b.gem(q, 0, 0.76, 0, 0.09)
    }
  } else if (v === HELI) {
    flat('#46535e', M.PAINT, 0.05)
    b.use(WHITE, M.PAINT)
    const ring = (r0: number, r1: number) => {
      for (let i = 0; i < 28; i++) {
        const P = (k: number, R: number): V3 => f.p(Math.sin((k / 28) * 6.2832) * R, 0.057, Math.cos((k / 28) * 6.2832) * R)
        b.quad(P(i, r0), P(i, r1), P(i + 1, r1), P(i + 1, r0), [0, 1, 0])
      }
    }
    ring(0.68, 0.76)
    for (const k of [-1, 1]) b.box(f, k * 0.21, 0.056, 0, 0.09, 0.006, 0.66)
    b.box(f, 0, 0.056, 0, 0.4, 0.006, 0.09)
    b.use('#8fffb0', M.LAMP, 0.9)
    for (let i = 0; i < 8; i++) b.gem(f, Math.sin(i * 0.785) * 0.86, 0.08, Math.cos(i * 0.785) * 0.86, 0.035)
    if (w.get(x, y + 1, z) === EMPTY) extras.helis.push([p.x, y0 + 0.06, p.z])
  } else if (v === CLUB) {
    flat(SANDC, y === 0 ? M.SAND : M.DECKING)
    b.begin(`sp|${x},${y},${z}`, ANIM.POP, O, 0.2)
    b.use(TEAK, M.PLANKS)
    b.lathe(f, [[0.52, 0], [0.52, 0.42]], 14)
    b.use('#8b5c3a', M.PAINT)
    b.lathe(f, [[0.46, 0.42], [0.62, 0.42], [0.62, 0.48], [0, 0.48]], 14, false)
    b.lathe(f, [[0.06, 0], [0.05, 1.5]], 8)
    for (let i = 0; i < 6; i++) {
      const g = f.turn(i * 1.047 + 0.5)
      b.use('#8b5c3a', M.PAINT)
      b.lathe(g.at(0, 0, 0.8), [[0.03, 0], [0.03, 0.27], [0.1, 0.28], [0.1, 0.33], [0, 0.33]], 7, false)
      b.use('#ffcf7d', M.LAMP, 0.9)
      b.gem(g, 0, 1.0, 0.9, 0.045)
      b.use([...CLOTHS][i % 5], M.GLASS, 0.99)
      b.lathe(g.at(0.12, 0.48, 0.48), [[0.03, 0], [0.012, 0.03], [0.012, 0.07], [0.05, 0.13], [0, 0.12]], 6)
    }
    b.use('#c9a268', M.THATCH)
    b.lathe(f, [[0.98, 0.98], [1, 1.08], [0.62, 1.34], [0.24, 1.72], [0, 1.9]], 16)
    b.use('#8f6c40', M.THATCH)
    b.lathe(f, [[0, 1.35], [0.98, 0.98]], 16)
  } else if (v === POOL) {
    b.use(WATER, M.POOL)
    plate(b, w, x, z, r, y0 + 0.06, true)
    for (const e of edges) {
      if (e.v === POOL) continue
      const g = cellEdge(x, z, e.d, r)
      const spill = spillAt(w, x, y, z, e.d)
      if (spill === null) {
        b.use(TRAV, M.MARBLE)
        sweep(b, g, y0 - 0.02, y0 + 0.11, 0, -0.26)
        if (e.v === SAND || e.v === LAWN) {
          b.use('#c9d2d6', M.METAL)
          if (hash(x * 4 + e.d, z, y, 252) < 0.3) for (const k of [-0.13, 0.13]) {
            const q = g.mid(y0).at(k, 0, -0.2)
            b.beam(q.p(0, 0.1, 0), q.p(0, 0.38, 0), 0.03)
            b.beam(q.p(0, 0.38, 0), q.p(0, 0.38, -0.2), 0.03)
            b.beam(q.p(0, 0.38, -0.2), q.p(0, 0.05, -0.26), 0.03)
          }
        }
        continue
      }
      // Wasserfall über die Kante
      const foot = spill < 0 ? -0.05 : floorY(spill) + 0.03
      const H = y0 + 0.06 - foot
      const nr = 7
      const P = (i: number, j: number): V3 => {
        const t = j / nr
        const o = 0.03 + 0.5 * t ** 0.36
        return [g.pts[i].x + g.pts[i].nx * o, y0 + 0.06 - H * t * t, g.pts[i].z + g.pts[i].nz * o]
      }
      b.use('#7be0e6', M.POOL)
      for (let j = 0; j < nr; j++)
        for (let i = 0; i < g.pts.length - 1; i++) {
          const q: [V3, V3, V3, V3] = [P(i + 1, j + 1), P(i, j + 1), P(i, j), P(i + 1, j)]
          const uv = [g.u(g.pts[i + 1].t), q[0][1] * 0.35, g.u(g.pts[i].t), q[1][1] * 0.35, g.u(g.pts[i].t), q[2][1] * 0.35, g.u(g.pts[i + 1].t), q[3][1] * 0.35]
          b.quad(...q, undefined, uv)
          b.quad(q[1], q[0], q[3], q[2], undefined, [uv[2], uv[3], uv[0], uv[1], uv[6], uv[7], uv[4], uv[5]])
        }
      b.use(WHITE, M.FOLIAGE)
      const q = g.mid(foot)
      for (let i = 0; i < 6; i++) b.blob(q, -0.75 + i * 0.3, 0.03, 0.54, 0.17, 0.09, 0.14, i, 0.2)
    }
    if (s < 0.4) {
      // Schwimmring
      b.begin(`sp|${x},${y},${z}`, ANIM.FLOAT, [p.x, y0 + 0.1, p.z], 0.3)
      b.use(CLOTHS[Math.floor(s * 97) % 5], M.PAINT)
      b.lathe(f.at(0.2, 0.07, 0.1), [[0.11, 0.02], [0.14, 0.08], [0.2, 0.1], [0.26, 0.06], [0.27, 0], [0.2, -0.03], [0.11, 0.02]], 14)
    }
  }
  if (y > 0 && v !== POOL)
    for (const e of edges) {
      if (w.filled(x + DX[e.d], y, z + DZ[e.d])) continue
      const g = cellEdge(x, z, e.d, r)
      b.begin(`sr|${x},${y},${z}|${e.d}`, ANIM.GROW, O, 0.1)
      b.use('#b8e0e2', M.GLASS, 0.99)
      sweep(b, g, y0, y0 + 0.32, -0.06, -0.08)
      b.use('#e2b75f', M.METAL)
      sweep(b, g, y0 + 0.32, y0 + 0.35, -0.05, -0.09)
    }
}

function jetty(b: MeshBuilder, w: World, x: number, z: number) {
  const same = (a: number, c: number) => w.get(a, 0, c) === JETTY || isLand(w, a, c) || w.get(a, 0, c) === STILT
  const r = radii(same, x, z)
  const y0 = floorY(0) - 0.02
  const p = toWorld(x + 0.5, z + 0.5)
  b.begin(`jt|${x},${z}`, ANIM.POP, [p.x, 0, p.z])
  b.use('#c99c6c', M.DECKING)
  plate(b, w, x, z, r, y0, true)
  for (let d = 0; d < 4; d++) {
    if (same(x + DX[d], z + DZ[d])) continue
    const e = cellEdge(x, z, d, r)
    b.use('#8f6545', M.PAINT)
    sweep(b, e, y0 - 0.14, y0 + 0.03, 0.03, -0.08)
    const f = e.mid(0)
    b.use('#6f4d38', M.PAINT)
    for (const s of [-0.6, 0.6]) b.lathe(f.at(s, SEABED, 0.05), [[0.08, 0], [0.08, 1.45], [0, 1.52]], 8, false)
    if (hash(x * 4 + d, z, 261) < 0.4) {
      b.use(WHITE, M.PAINT)
      b.box(f, 0, y0 + 0.2, -0.12, 0.07, 0.4, 0.07)
      b.use('#ffd9a0', M.LAMP, 0.9)
      b.box(f, 0, y0 + 0.44, -0.12, 0.1, 0.1, 0.1)
    }
  }
}

/** Eine Yacht wächst mit ihrer Länge: Sportboot, Cruiser, Motoryacht, Superyacht, Megayacht. */
function yacht(b: MeshBuilder, w: World, x: number, z: number) {
  const at = yachtAt(w, x, z)
  if (!at || at.index) return
  const { axis, size } = at
  const A = axis ? toWorld(x + 0.5, z) : toWorld(x, z + 0.5)
  const B = axis ? toWorld(x + 0.5, z + size) : toWorld(x + size, z + 0.5)
  const c: V3 = [(A.x + B.x) / 2, 0, (A.z + B.z) / 2]
  const f = Frame.wall(c[0], 0, c[2], (B.x - A.x) / Math.hypot(B.x - A.x, B.z - A.z), (B.z - A.z) / Math.hypot(B.x - A.x, B.z - A.z))
  const L = Math.hypot(B.x - A.x, B.z - A.z) - 0.25
  const seed = hash(axis ? x : z, axis, 271)
  const accent = ['#1f5f86', '#d9a441', '#c2433f', '#2f8f94', '#34373f'][Math.floor(seed * 5)]
  const W = [0, 0.4, 0.56, 0.72, 0.82, 0.9][size]
  const H = [0, 0.34, 0.5, 0.66, 0.8, 0.92][size]
  b.begin(`ya|${x},${z}|${axis}|${size}`, ANIM.FLOAT, c)
  // Rumpf: scharfer Bug, breites Heck
  const n = 14
  const half = (t: number) => W * (t < 0.45 ? 0.88 + 0.12 * Math.sin((t / 0.45) * 1.57) : Math.pow(1 - ((t - 0.45) / 0.55) ** 2.1, 0.8))
  const top = (t: number) => H * (0.92 + 0.34 * Math.max(0, t - 0.4) ** 1.4)
  const Z = (t: number) => (t - 0.5) * L
  const P = (t: number, s: number, k: number): V3 => f.p(s * half(t) * (0.62 + 0.38 * k), -0.25 + (top(t) + 0.25) * k, Z(t) - (1 - k) * t * t * 0.24 * W * 2)
  const strips: [number, number, string][] = [[0, 0.36, accent], [0.36, 0.44, '#f2d9a0'], [0.44, 1, WHITE]]
  for (const [k0, k1, col] of strips) {
    b.use(col, M.METAL)
    for (const s of [-1, 1])
      for (let i = 0; i < n; i++) {
        const [t0, t1] = [i / n, (i + 1) / n]
        const q: [V3, V3, V3, V3] = [P(t0, s, k0), P(t0, s, k1), P(t1, s, k1), P(t1, s, k0)]
        if (s > 0) b.quad(...q)
        else b.quad(q[3], q[2], q[1], q[0])
      }
    b.quad(P(0, 1, k0), P(0, -1, k0), P(0, -1, k1), P(0, 1, k1))
  }
  const deck = (k: number, from: number, to: number, y: number, col: string, mat: number) => {
    b.use(col, mat)
    for (let i = 0; i < n; i++) {
      const t0 = from + ((to - from) * i) / n
      const t1 = from + ((to - from) * (i + 1)) / n
      const g = (t: number, s: number): V3 => f.p(s * half(t) * k, y < 0 ? top(t) - 0.01 : y, Z(t))
      b.quad(g(t0, -1), g(t1, -1), g(t1, 1), g(t0, 1), [0, 1, 0], [-W, Z(t0), -W, Z(t1), W, Z(t1), W, Z(t0)])
    }
  }
  deck(1, 0, 1, -1, '#cfa06e', M.DECKING)
  // Reling
  b.use('#dfe6e8', M.METAL)
  for (const s of [-1, 1])
    for (let i = size === 1 ? 8 : 5; i < n; i++) {
      const g = (t: number, up: number): V3 => f.p(s * half(t) * 0.95, top(t) + up, Z(t))
      b.beam(g(i / n, 0.17), g((i + 1) / n, 0.17), 0.018)
      b.beam(g(i / n, 0), g(i / n, 0.17), 0.015)
    }
  // Aufbauten: jedes Deck kürzer und schmaler, dunkles Fensterband
  let y = H * 0.93
  const levels = [0, 0, 1, 2, 2, 3][size]
  const house = (t0: number, t1: number, k: number, y0: number, h: number) => {
    const rake = 0.16
    const ring = (yy: number, inset: number): V3[] => {
      const g: V3[] = []
      const [a, c2] = [t0 + inset * 0.3, t1 - inset]
      for (const [t, s] of [[a, -1], [a + (c2 - a) * 0.6, -1], [c2, -0.62], [c2, 0.62], [a + (c2 - a) * 0.6, 1], [a, 1]] as const) g.push(f.p(s * W * k, yy, Z(t)))
      return g
    }
    const lv: [number, number, string, number][] = [[0, 0.24, WHITE, M.METAL], [0.24, 0.78, '#2c4a5c', M.GLASS], [0.78, 1, WHITE, M.METAL]]
    for (const [a, d, col, mat] of lv) {
      b.use(col, mat, seed * 0.5)
      const r0 = ring(y0 + h * a, (rake * a * 0.8) / size * 2)
      const r1 = ring(y0 + h * d, (rake * d * 0.8) / size * 2)
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6
        b.quad(r0[j], r0[i], r1[i], r1[j])
      }
      if (d === 1) {
        for (let i = 1; i < 5; i++) b.tri(r1[0], r1[i], r1[i + 1], [0, 1, 0])
      }
    }
    // auskragendes Dach mit Lichtkante
    b.use(WHITE, M.METAL)
    b.box(f, 0, y0 + h + 0.02, Z((t0 + t1) / 2 - 0.05), W * k * 2.12, 0.05, (t1 - t0) * L * 0.86, 0.01)
    b.use('#ffd9a0', M.LAMP, 0.9)
    b.box(f, 0, y0 + h - 0.015, Z(t0 + 0.02), W * k * 1.7, 0.02, 0.05)
  }
  if (levels === 0) {
    b.use('#2c4a5c', M.GLASS, 0.99)
    b.quad(f.p(-0.27, y, 0.22), f.p(0.27, y, 0.22), f.p(0.22, y + 0.24, 0.02), f.p(-0.22, y + 0.24, 0.02))
    b.quad(f.p(0.27, y, 0.22), f.p(-0.27, y, 0.22), f.p(-0.22, y + 0.24, 0.02), f.p(0.22, y + 0.24, 0.02))
    b.use('#f6efe2', M.PAINT)
    for (const s of [-1, 1]) {
      b.box(f, s * 0.15, y + 0.08, -0.2, 0.2, 0.14, 0.2, 0.02)
      b.box(f, s * 0.15, y + 0.2, -0.3, 0.2, 0.2, 0.05, 0.02)
    }
    b.use(accent, M.PAINT)
    b.box(f, 0, y + 0.06, -0.62, 0.55, 0.13, 0.26, 0.02)
  }
  let t0 = 0.24
  let t1 = 0.72
  let k = 0.76
  for (let i = 0; i < levels; i++) {
    const h = 0.4 + size * 0.015
    house(t0, t1, k, y, h)
    y += h + 0.045
    t0 += 0.045
    t1 -= 0.1
    k *= 0.84
  }
  if (levels) {
    // Mast mit Radar, Heckdeck mit Liegen
    const mz = Z((t0 + t1) / 2)
    b.use(WHITE, M.METAL)
    b.beam(f.p(0, y, mz), f.p(0, y + 0.42, mz - 0.12), 0.06)
    b.box(f, 0, y + 0.3, mz - 0.08, 0.42, 0.045, 0.07)
    b.gem(f, 0.17, y + 0.38, mz - 0.08, 0.07)
    b.gem(f, -0.17, y + 0.38, mz - 0.08, 0.07)
    b.use('#ff5a4a', M.LAMP, 0.9)
    b.gem(f, 0, y + 0.46, mz - 0.13, 0.03)
    for (const s of [-1, 1]) if (size > 2) lounger(b, f.at(s * W * 0.42, H * 0.93, Z(0.12)).turn(Math.PI), WHITE)
    b.use('#cfa06e', M.DECKING)
    b.box(f, 0, 0.1, Z(0) - 0.12, W * 1.5, 0.05, 0.3)
    if (size > 2) {
      b.use(WATER, M.POOL)
      b.box(f, 0, top(0.8) + 0.02, Z(0.8), W * 0.5, 0.05, 0.5)
    }
    if (size === 5) {
      b.use('#46535e', M.PAINT)
      b.lathe(f.at(0, H * 0.93 + 0.47, Z(0.24)), [[0, 0], [0.62, 0], [0.62, 0.05], [0, 0.05]], 20, false)
      b.use(WHITE, M.PAINT)
      for (const s of [-1, 1]) b.box(f, s * 0.15, H * 0.93 + 0.525, Z(0.24), 0.07, 0.01, 0.46)
      b.box(f, 0, H * 0.93 + 0.525, Z(0.24), 0.26, 0.01, 0.07)
    }
  }
}

export function resort(b: MeshBuilder, w: World, x: number, y: number, z: number, extras: Extras) {
  const v = w.get(x, y, z)
  if (v === YACHT) return yacht(b, w, x, z)
  if (v === JETTY) return jetty(b, w, x, z)
  if (v === ROCK) return rock(b, w, x, y, z)
  if (y === 0 && isLand(w, x, z)) {
    const r = radii((a, c) => isLand(w, a, c), x, z)
    b.begin(`bl|${x},${z}`, ANIM.GROW, cellPoint(x, z, 0.5, 0.5, r, SEABED))
    if (v >= 0) {
      b.use(TRAV, M.MARBLE)
      plate(b, w, x, z, r, floorY(0), true)
    }
    for (let d = 0; d < 4; d++) if (!isLand(w, x + DX[d], z + DZ[d])) beach(b, w, cellEdge(x, z, d, r), floorY(0))
  }
  if (v >= 0) villa(b, w, x, y, z, extras)
  else if (isSurface(v)) surface(b, w, x, y, z, extras)
}
