import { Color } from 'three'

/** Material-IDs – die Muster dazu entstehen prozedural im Fragment-Shader (render/cityMaterial.ts). */
export const M = {
  PAINT: 0, PLASTER: 1, BRICK: 2, PLANKS: 3, TILES: 4, COBBLE: 5, ASHLAR: 6, GLASS: 7,
  FOLIAGE: 8, DECKING: 9, LAMP: 10, GRASS: 11, THATCH: 12, SLATE: 13, CLOTH: 14, METAL: 15,
  SAND: 16, POOL: 17, ROCK: 18, MARBLE: 19,
} as const

/** Einblend-Verhalten: 0 = aufploppen, 1 = aus dem Boden wachsen, 2 = Dach senkt sich auf, 3 = aufploppen und schwimmen */
export const ANIM = { POP: 0, GROW: 1, ROOF: 2, FLOAT: 3 } as const

export type V3 = [number, number, number]

export interface Feature { key: string; v0: number; v1: number; i0: number; i1: number; birth: number }

export interface MeshData {
  position: Float32Array
  normal: Int8Array
  color: Uint8Array
  mat: Float32Array
  anim: Float32Array
  index: Uint32Array
  features: Feature[]
}

const colorCache = new Map<string, V3>()
const tmp = new Color()
export function rgb(hex: string): V3 {
  let c = colorCache.get(hex)
  if (!c) {
    const n = tmp.set(hex).getHex()
    c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    colorCache.set(hex, c)
  }
  return c
}
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a)
  const y = rgb(b)
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

/** Lokales Koordinatensystem: r = rechts (vom Betrachter vor der Wand), u = oben, n = nach außen. */
export class Frame {
  constructor(public o: V3, public r: V3 = [1, 0, 0], public u: V3 = [0, 1, 0], public n: V3 = [0, 0, 1]) {}
  static wall(x: number, y: number, z: number, nx: number, nz: number) {
    return new Frame([x, y, z], [nz, 0, -nx], [0, 1, 0], [nx, 0, nz])
  }
  static yaw(x: number, y: number, z: number, a: number) {
    return Frame.wall(x, y, z, Math.sin(a), Math.cos(a))
  }
  p(a: number, b: number, c: number): V3 {
    const { o, r, u, n } = this
    return [o[0] + r[0] * a + u[0] * b + n[0] * c, o[1] + r[1] * a + u[1] * b + n[1] * c, o[2] + r[2] * a + u[2] * b + n[2] * c]
  }
  dir(a: number, b: number, c: number): V3 {
    const { r, u, n } = this
    return [r[0] * a + u[0] * b + n[0] * c, r[1] * a + u[1] * b + n[1] * c, r[2] * a + u[2] * b + n[2] * c]
  }
  at(a: number, b: number, c: number) {
    return new Frame(this.p(a, b, c), this.r, this.u, this.n)
  }
  /** Drehung in der Wandebene (Roll), um die Hochachse (Yaw), um die Querachse (Kippen) */
  roll(t: number) {
    const c = Math.cos(t), s = Math.sin(t)
    return new Frame(this.o, this.dir(c, s, 0), this.dir(-s, c, 0), this.n)
  }
  turn(t: number) {
    const c = Math.cos(t), s = Math.sin(t)
    return new Frame(this.o, this.dir(c, 0, -s), this.u, this.dir(s, 0, c))
  }
  tilt(t: number) {
    const c = Math.cos(t), s = Math.sin(t)
    return new Frame(this.o, this.r, this.dir(0, c, s), this.dir(0, -s, c))
  }
}

export class MeshBuilder {
  private cap = 8192
  private icap = 16384
  private pos = new Float32Array(this.cap * 3)
  private nor = new Int8Array(this.cap * 4)
  private col = new Uint8Array(this.cap * 4)
  private mt = new Float32Array(this.cap * 4)
  private an = new Float32Array(this.cap * 4)
  private idx = new Uint32Array(this.icap)
  nv = 0
  ni = 0
  features: Feature[] = []

  // aktueller Pinselzustand
  private c: V3 = [255, 255, 255]
  private m = 0
  private kind = 0
  private pivot: V3 = [0, 0, 0]
  private birth = 0
  rand = 0
  ao = 1

  constructor(private birthOf: (key: string, delay: number) => number = () => 0) {}

  begin(key: string, kind: number, pivot: V3, delay = 0) {
    this.closeFeature()
    this.kind = kind
    this.pivot = pivot
    this.birth = this.birthOf(key, delay)
    this.features.push({ key, v0: this.nv, v1: this.nv, i0: this.ni, i1: this.ni, birth: this.birth })
    this.ao = 1
    return this
  }
  private closeFeature() {
    const f = this.features[this.features.length - 1]
    if (f) {
      f.v1 = this.nv
      f.i1 = this.ni
    }
  }
  use(color: string, mat: number, rand = this.rand) {
    this.c = rgb(color)
    this.m = mat
    this.rand = rand
    return this
  }

  vert(p: V3, n: V3, u = 0, v = 0, ao = this.ao): number {
    if (this.nv >= this.cap) this.growV()
    const i = this.nv++
    this.pos.set(p, i * 3)
    const l = Math.hypot(n[0], n[1], n[2])
    if (!(l > 1e-9)) n = [0, 1, 0]
    const j = i * 4
    this.nor[j] = (n[0] / (l || 1)) * 127
    this.nor[j + 1] = (n[1] / (l || 1)) * 127
    this.nor[j + 2] = (n[2] / (l || 1)) * 127
    this.col[j] = this.c[0]
    this.col[j + 1] = this.c[1]
    this.col[j + 2] = this.c[2]
    this.col[j + 3] = Math.max(0, Math.min(1, ao)) * 255
    this.mt[j] = this.m + this.kind * 32
    this.mt[j + 1] = this.rand
    this.mt[j + 2] = u
    this.mt[j + 3] = v
    this.an[j] = this.pivot[0]
    this.an[j + 1] = this.pivot[1]
    this.an[j + 2] = this.pivot[2]
    this.an[j + 3] = this.birth
    return i
  }
  face(a: number, b: number, c: number) {
    if (this.ni + 3 > this.icap) {
      this.icap *= 2
      const n = new Uint32Array(this.icap)
      n.set(this.idx)
      this.idx = n
    }
    this.idx[this.ni++] = a
    this.idx[this.ni++] = b
    this.idx[this.ni++] = c
  }
  private growV() {
    this.cap *= 2
    const g = <T extends Float32Array | Int8Array | Uint8Array>(old: T, size: number): T => {
      const n = new (old.constructor as new (n: number) => T)(this.cap * size)
      n.set(old as never)
      return n
    }
    this.pos = g(this.pos, 3)
    this.nor = g(this.nor, 4)
    this.col = g(this.col, 4)
    this.mt = g(this.mt, 4)
    this.an = g(this.an, 4)
  }

  /** Viereck gegen den Uhrzeigersinn; Normale wird bei Bedarf berechnet. uv in Weltmaß. */
  quad(a: V3, b: V3, c: V3, d: V3, n?: V3, uv?: number[], ao?: number[]) {
    let nn = n ?? faceNormal(a, b, c)
    // Zum Dreieck entartete Vierecke: Normale aus der anderen Hälfte
    if (!nn[0] && !nn[1] && !nn[2]) nn = faceNormal(a, c, d)
    const i = this.vert(a, nn, uv?.[0], uv?.[1], ao?.[0])
    this.vert(b, nn, uv?.[2], uv?.[3], ao?.[1])
    this.vert(c, nn, uv?.[4], uv?.[5], ao?.[2])
    this.vert(d, nn, uv?.[6], uv?.[7], ao?.[3])
    this.face(i, i + 1, i + 2)
    this.face(i, i + 2, i + 3)
  }
  tri(a: V3, b: V3, c: V3, n?: V3, uv?: number[], ao?: number[]) {
    const nn = n ?? faceNormal(a, b, c)
    const i = this.vert(a, nn, uv?.[0], uv?.[1], ao?.[0])
    this.vert(b, nn, uv?.[2], uv?.[3], ao?.[1])
    this.vert(c, nn, uv?.[4], uv?.[5], ao?.[2])
    this.face(i, i + 1, i + 2)
  }

  /** Quader, Mittelpunkt (x,y,z) im Frame. bevel fast die Vorderkanten; back=false spart die Rückseite. */
  box(f: Frame, x: number, y: number, z: number, w: number, h: number, d: number, bevel = 0, back = true) {
    const X = w / 2, Y = h / 2, Z = d / 2
    const P = (a: number, b: number, c: number) => f.p(x + a, y + b, z + c)
    const b = Math.min(bevel, X * 0.9, Y * 0.9)
    const zs = Z - b
    const F = (p: V3, q: V3, r: V3, s: V3, n: V3, lu: number, lv: number) => this.quad(p, q, r, s, n, [0, 0, lu, 0, lu, lv, 0, lv])
    F(P(-X + b, -Y + b, Z), P(X - b, -Y + b, Z), P(X - b, Y - b, Z), P(-X + b, Y - b, Z), f.n, w, h)
    if (b > 0) {
      const k = 0.707
      F(P(-X, -Y, zs), P(X, -Y, zs), P(X - b, -Y + b, Z), P(-X + b, -Y + b, Z), f.dir(0, -k, k), w, b)
      F(P(X - b, Y - b, Z), P(X, Y, zs), P(-X, Y, zs), P(-X + b, Y - b, Z), f.dir(0, k, k), w, b)
      F(P(X, -Y, zs), P(X, Y, zs), P(X - b, Y - b, Z), P(X - b, -Y + b, Z), f.dir(k, 0, k), h, b)
      F(P(-X, Y, zs), P(-X, -Y, zs), P(-X + b, -Y + b, Z), P(-X + b, Y - b, Z), f.dir(-k, 0, k), h, b)
    }
    F(P(X, -Y, zs), P(X, -Y, -Z), P(X, Y, -Z), P(X, Y, zs), f.r, d, h)
    F(P(-X, -Y, -Z), P(-X, -Y, zs), P(-X, Y, zs), P(-X, Y, -Z), f.dir(-1, 0, 0), d, h)
    F(P(-X, Y, zs), P(X, Y, zs), P(X, Y, -Z), P(-X, Y, -Z), f.u, w, d)
    F(P(-X, -Y, -Z), P(X, -Y, -Z), P(X, -Y, zs), P(-X, -Y, zs), f.dir(0, -1, 0), w, d)
    if (back) F(P(X, -Y, -Z), P(-X, -Y, -Z), P(-X, Y, -Z), P(X, Y, -Z), f.dir(0, 0, -1), w, h)
  }

  /** Balken zwischen zwei Punkten */
  beam(a: V3, b: V3, w: number, h = w) {
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const l = Math.hypot(...d)
    if (l < 1e-4) return
    const n: V3 = [d[0] / l, d[1] / l, d[2] / l]
    const up: V3 = Math.abs(n[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]
    const r = norm(cross(up, n))
    const f = new Frame([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r, cross(n, r), n)
    this.box(f, 0, 0, 0, w, h, l)
  }

  /** Rotationskörper um die Hochachse des Frames. profile: [Radius, Höhe] von unten nach oben. */
  lathe(f: Frame, profile: [number, number][], seg = 10, smooth = true, scaleX = 1) {
    const sl: V3[] = []
    for (let i = 0; i < profile.length - 1; i++) {
      const dr = profile[i + 1][0] - profile[i][0]
      const dh = profile[i + 1][1] - profile[i][1]
      const l = Math.hypot(dr, dh) || 1
      sl.push([dh / l, -dr / l, 0])
    }
    for (let i = 0; i < profile.length - 1; i++) {
      const [r0, h0] = profile[i]
      const [r1, h1] = profile[i + 1]
      const blend = (a: V3, b?: V3): V3 => (smooth && b && a[0] * b[0] + a[1] * b[1] > 0.5 ? [a[0] + b[0], a[1] + b[1], 0] : a)
      const n0 = blend(sl[i], sl[i - 1])
      const n1 = blend(sl[i], sl[i + 1])
      const base = this.nv
      for (let s = 0; s <= seg; s++) {
        const t = (s / seg) * Math.PI * 2
        const c = Math.cos(t), q = Math.sin(t)
        this.vert(f.p(c * r0 * scaleX, h0, q * r0), f.dir(c * n0[0], n0[1], q * n0[0]), (s / seg) * 6.28 * Math.max(r0, r1), h0)
        this.vert(f.p(c * r1 * scaleX, h1, q * r1), f.dir(c * n1[0], n1[1], q * n1[0]), (s / seg) * 6.28 * Math.max(r0, r1), h1)
      }
      for (let s = 0; s < seg; s++) {
        const a = base + s * 2
        if (r0 > 1e-4) this.face(a, a + 2, a + 3)
        if (r1 > 1e-4) this.face(a, a + 3, a + 1)
      }
      // Dreiecke so ordnen, dass die Außenseite sichtbar ist
      this.fixWinding(base)
    }
  }
  /** Dreht seit `base` erzeugte Dreiecke, deren Umlaufsinn nicht zur Normalen passt. */
  private fixWinding(base: number) {
    for (let i = this.ni - 3; i >= 0 && this.idx[i] >= base; i -= 3) {
      const [a, b, c] = [this.idx[i], this.idx[i + 1], this.idx[i + 2]]
      const p = this.pos
      const g = (k: number): V3 => [p[k * 3], p[k * 3 + 1], p[k * 3 + 2]]
      const n = cross(sub(g(b), g(a)), sub(g(c), g(a)))
      const m = [a, b, c].reduce((s, k) => s + n[0] * this.nor[k * 4] + n[1] * this.nor[k * 4 + 1] + n[2] * this.nor[k * 4 + 2], 0)
      if (m < 0) {
        this.idx[i + 1] = c
        this.idx[i + 2] = b
      }
    }
  }

  /** Weicher Klumpen (Laub, Rauch, Felsen): verformte Kugel */
  blob(f: Frame, x: number, y: number, z: number, rx: number, ry: number, rz: number, seed = 0, wobble = 0.12) {
    const seg = 8
    const rings = 5
    const base = this.nv
    for (let i = 0; i <= rings; i++) {
      const a = (i / rings) * Math.PI
      for (let s = 0; s <= seg; s++) {
        const t = (s / seg) * Math.PI * 2
        const nx = Math.sin(a) * Math.cos(t), ny = -Math.cos(a), nz = Math.sin(a) * Math.sin(t)
        const k = 1 + wobble * Math.sin(nx * 5 + seed * 9) * Math.cos(nz * 4 + ny * 5 + seed * 5)
        this.vert(f.p(x + nx * rx * k, y + ny * ry * k, z + nz * rz * k), f.dir(nx / rx, ny / ry, nz / rz), t, a, this.ao * (0.72 + 0.28 * (i / rings)))
      }
    }
    const row = seg + 1
    for (let i = 0; i < rings; i++)
      for (let s = 0; s < seg; s++) {
        const a = base + i * row + s
        if (i > 0) this.face(a, a + row, a + 1)
        if (i < rings - 1) this.face(a + 1, a + row, a + row + 1)
      }
    this.fixWinding(base)
  }

  /** Oktaeder für Blüten, Früchte, kleine Blattbüschel */
  gem(f: Frame, x: number, y: number, z: number, r: number, ry = r) {
    const e: V3[] = [[r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r]]
    const P = (a: V3) => f.p(x + a[0], y + a[1], z + a[2])
    for (let i = 0; i < 4; i++) {
      const p = e[i]
      const q = e[(i + 1) % 4]
      this.tri(P(q), P(p), P([0, ry, 0]))
      this.tri(P(p), P(q), P([0, -ry, 0]))
    }
  }

  finish(): MeshData {
    this.closeFeature()
    return {
      position: this.pos.slice(0, this.nv * 3),
      normal: this.nor.slice(0, this.nv * 4),
      color: this.col.slice(0, this.nv * 4),
      mat: this.mt.slice(0, this.nv * 4),
      anim: this.an.slice(0, this.nv * 4),
      index: this.idx.slice(0, this.ni),
      features: this.features.filter((f) => f.i1 > f.i0),
    }
  }
}

export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
export const faceNormal = (a: V3, b: V3, c: V3) => norm(cross(sub(b, a), sub(c, a)))
