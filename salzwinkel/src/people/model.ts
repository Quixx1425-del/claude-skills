/**
 * Figuren: Haut, Haare und Kleidung sind je eine Distanzfunktion, die per Surface Nets vernetzt wird.
 * Dadurch gehen Schultern, Hände und Stofffalten ohne Nähte ineinander über. Bewegt wird im Vertex-Shader.
 */
import { BufferAttribute, BufferGeometry, Color, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshDepthMaterial, MeshStandardMaterial, RGBADepthPacking, SphereGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type P = [number, number, number]
type Sdf = (x: number, y: number, z: number) => number
const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ss = (a: number, b: number, v: number) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const smin = (a: number, b: number, k: number) => { const h = cl(0.5 + (0.5 * (b - a)) / k); return b + (a - b) * h - k * h * (1 - h) }
const smax = (a: number, b: number, k: number) => -smin(-a, -b, k)
const ell = (c: P, r: P): Sdf => (x, y, z) => {
  const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2]
  const k0 = Math.hypot(a, b, d), k1 = Math.hypot(a / r[0], b / r[1], d / r[2])
  return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1
}
const cap = (a: P, b: P, ra: number, rb: number): Sdf => {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const l = ux * ux + uy * uy + uz * uz
  return (x, y, z) => {
    const t = cl(((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / l)
    return Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t) - ra - (rb - ra) * t
  }
}
const join = (k: number, ...f: Sdf[]): Sdf => (x, y, z) => { let d = f[0](x, y, z); for (let i = 1; i < f.length; i++) d = smin(d, f[i](x, y, z), k); return d }

function nets(f: Sdf, lo: P, hi: P, h: number): BufferGeometry {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1)
  const [nx, ny, nz] = n
  const v = new Float32Array(nx * ny * nz)
  // Nur Blöcke nahe der Oberfläche genau abtasten, der Rest ist sicher innen oder außen
  const B = 5
  const far = B * h * 0.87 * 1.7
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const m = (B - 1) / 2
    const c = f(lo[0] + (i0 + m) * h, lo[1] + (j0 + m) * h, lo[2] + (k0 + m) * h)
    const near = Math.abs(c) < far
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++)
      v[i + nx * (j + ny * k)] = near ? f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h) : c
  }
  const id = new Int32Array(v.length).fill(-1)
  const pos: number[] = [], idx: number[] = []
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = at(i, j, k), s = v[q] < 0
    if (v[q + 1] < 0 === s && v[q + nx] < 0 === s && v[q + nx + 1] < 0 === s && v[q + nx * ny] < 0 === s && v[q + nx * ny + 1] < 0 === s && v[q + nx * ny + nx] < 0 === s && v[q + nx * ny + nx + 1] < 0 === s) continue
    const c = [0, 1, 2, 3, 4, 5, 6, 7].map((m) => v[at(i + (m & 1), j + ((m >> 1) & 1), k + (m >> 2))])
    let x = 0, y = 0, z = 0, m = 0
    for (const [a, b] of E) {
      if (c[a] < 0 === c[b] < 0) continue
      const t = c[a] / (c[a] - c[b])
      x += (a & 1) + ((b & 1) - (a & 1)) * t
      y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t
      z += (a >> 2) + ((b >> 2) - (a >> 2)) * t
      m++
    }
    if (!m) continue
    id[at(i, j, k)] = pos.length / 3
    pos.push(lo[0] + (i + x / m) * h, lo[1] + (j + y / m) * h, lo[2] + (k + z / m) * h)
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = v[at(i, j, k)] < 0
    const face = (b: boolean, p: number, q: number, r: number, s: number) => {
      if (a === b || p < 0 || q < 0 || r < 0 || s < 0) return
      if (a) idx.push(p, q, r, p, r, s)
      else idx.push(p, r, q, p, s, r)
    }
    face(v[at(i + 1, j, k)] < 0, id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)])
    face(v[at(i, j + 1, k)] < 0, id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k)], id[at(i, j, k - 1)])
    face(v[at(i, j, k + 1)] < 0, id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)])
  }
  // Auf die Fläche ziehen und Normalen aus dem Gradienten nehmen
  const nor = new Float32Array(pos.length)
  const e = 0.0025
  for (let i = 0; i < pos.length; i += 3) {
    for (let r = 0; r < 2; r++) {
      const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]]
      const g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]
      const l = Math.hypot(...g) || 1
      if (!r) { const d = cl(f(x, y, z), -h / 2, h / 2); for (let a = 0; a < 3; a++) pos[i + a] -= (g[a] / l) * d }
      else for (let a = 0; a < 3; a++) nor[i + a] = g[a] / l
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(nor, 3))
  g.setIndex(idx)
  return g
}

const Z = { FIX: 0, SKIN: 1, HAIR: 2, TOP: 3, BOTTOM: 4, SHOE: 5, ACCENT: 6 }
type Rig = 'kopf' | 'arm' | 'bein' | 'rock' | 'tasche'
const SHOULDER = 1.17, ELBOW = 0.93, HIP = 0.74, KNEE = 0.42
function rigged(g: BufferGeometry, rig: Rig, zone: number, col: (x: number, y: number, z: number) => P = () => [1, 1, 1]) {
  const p = g.attributes.position
  const r = new Float32Array(p.count * 4), c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
    let limb = 0, a = 0, b = 0
    if (rig === 'kopf') { limb = 6; a = ss(1.26, 1.34, y) }
    else if (rig === 'tasche') { limb = 7; a = 1; b = 1 }
    else if (rig === 'arm') { limb = x > 0 ? 1 : 2; a = ss(0.16, 0.215, Math.abs(x)); b = ss(ELBOW + 0.05, ELBOW - 0.05, y) * a }
    else { limb = rig === 'rock' ? 5 : x > 0 ? 3 : 4; a = ss(HIP + 0.07, HIP - 0.09, y) * (y > 0.62 && rig === 'bein' ? ss(0, 0.05, Math.abs(x)) : 1); b = rig === 'rock' ? 0 : ss(KNEE + 0.06, KNEE - 0.06, y) }
    r.set([limb, a, b, zone], i * 4)
    c.set(col(x, y, z), i * 3)
  }
  g.setAttribute('aRig', new BufferAttribute(r, 4))
  g.setAttribute('aCol', new BufferAttribute(c, 3))
  g.deleteAttribute('uv')
  return g
}
const two = (f: (s: number) => Sdf): Sdf => { const a = f(1); return (x, y, z) => a(Math.abs(x), y, z) }

interface Look { hair: 'kurz' | 'lang' | 'dutt' | 'muetze' | 'locken' | 'bart'; sleeve: 'kurz' | 'lang'; legs: 'hose' | 'shorts' | 'rock' | 'kleid'; apron?: boolean }
export const LOOKS: Look[] = [
  { hair: 'kurz', sleeve: 'kurz', legs: 'hose' },
  { hair: 'lang', sleeve: 'lang', legs: 'rock' },
  { hair: 'dutt', sleeve: 'kurz', legs: 'kleid' },
  { hair: 'muetze', sleeve: 'lang', legs: 'hose' },
  { hair: 'locken', sleeve: 'kurz', legs: 'shorts' },
  { hair: 'bart', sleeve: 'lang', legs: 'hose' },
  { hair: 'lang', sleeve: 'lang', legs: 'hose' },
  { hair: 'dutt', sleeve: 'lang', legs: 'hose', apron: true },
]
export const KEEPER = 7

function build(k: Look, h: number): BufferGeometry {
  const parts: BufferGeometry[] = []
  const dress = k.legs === 'rock' || k.legs === 'kleid'
  const H: P = [0, 1.48, 0]
  const head = join(0.05, ell(H, [0.17, 0.195, 0.18]), ell([0, 1.39, 0.03], [0.125, 0.115, 0.13]), two(() => ell([0.172, 1.46, -0.005], [0.022, 0.042, 0.032])), cap([0, 1.2, -0.01], [0, 1.36, -0.01], 0.062, 0.058))
  const face: Sdf = (x, y, z) => smin(head(x, y, z), ell([0, 1.445, 0.183], [0.018, 0.021, 0.02])(x, y, z), 0.014)
  parts.push(rigged(nets(face, [-0.23, 1.16, -0.23], [0.23, 1.71, 0.25], h), 'kopf', Z.SKIN, (x, y, z) => {
    const blush = z > 0.08 ? Math.exp(-(((Math.abs(x) - 0.1) / 0.035) ** 2) - ((y - 1.43) / 0.028) ** 2) : 0
    return [1, 1 - blush * 0.24, 1 - blush * 0.2]
  }))
  // Hände mit Fingern, Arme
  const S: P = [0.185, SHOULDER, 0], E: P = [0.24, ELBOW, 0], W: P = [0.268, 0.725, 0.015]
  const fingers = [-1.5, -0.5, 0.5, 1.5].map((i) => cap([0.274, 0.665, 0.018 + i * 0.0135], [0.27, 0.612 + Math.abs(i + 0.3) * 0.007, 0.024 + i * 0.0145], 0.0095, 0.0075))
  const hand = join(0.012, ell([0.273, 0.685, 0.018], [0.017, 0.04, 0.032]), cap([0.268, 0.7, 0.045], [0.258, 0.65, 0.066], 0.011, 0.009), ...fingers)
  const arm = join(0.03, cap(S, E, 0.05, 0.04), cap(E, W, 0.04, 0.027), hand)
  const armLo = k.sleeve === 'lang' ? 0.8 : 1.12
  parts.push(rigged(nets(two(() => (x, y, z) => smax(arm(x, y, z), y - armLo, 0.004)), [-0.34, 0.57, -0.09], [0.34, armLo + 0.03, 0.12], h * 0.8), 'arm', Z.SKIN))
  // Oberteil
  const waist = dress ? 0.128 : 0.142
  const torso = join(0.07, ell([0, 1.09, 0], [0.165, 0.15, 0.108]), ell([0, 0.93, 0], [waist, 0.17, 0.1]), ell([0, 0.79, 0], [dress ? 0.15 : 0.162, 0.1, 0.12]), cap([-0.12, 1.185, 0], [0.12, 1.185, 0], 0.056, 0.056))
  const slv = k.sleeve === 'lang' ? join(0.03, cap(S, E, 0.063, 0.053), cap(E, W, 0.053, 0.042)) : cap(S, E, 0.066, 0.064)
  const cut = k.sleeve === 'lang' ? 0.755 : 1.0
  const hem = dress ? 0.72 : 0.7
  const wrinkle = (x: number, y: number, z: number) => Math.sin(y * 62 + x * 21 + Math.sin(z * 30) * 1.5) * 0.0022 * ss(1.02, 0.86, y)
  const topSdf: Sdf = (x, y, z) => {
    const t = smax(torso(x, y, z), hem - y, 0.012)
    const s = smax(slv(Math.abs(x), y, z), cut - y, 0.006)
    const collar = Math.hypot(Math.hypot(x, z + 0.008) - 0.072, y - 1.232 - z * -0.12) - 0.014
    return smin(smin(t, s, 0.035), collar, 0.012) + wrinkle(x, y, z)
  }
  parts.push(rigged(nets(topSdf, [-0.36, 0.67, -0.15], [0.36, 1.28, 0.15], h), 'arm', Z.TOP, (x, y, z) => {
    // Knopfleiste und Bündchen leicht abgesetzt
    const btn = z > 0.06 && Math.abs(x) < 0.007 ? 0.82 : 1
    const cuff = y > 1.222 || (Math.abs(x) > 0.2 && y < cut + 0.022) ? 0.86 : 1
    return [btn * cuff, btn * cuff, btn * cuff]
  }))
  // Beine, Hose oder Rock
  const leg = (r0: number, r1: number, r2: number) => two(() => join(0.03, cap([0.083, HIP, 0], [0.09, KNEE, 0.004], r0, r1), cap([0.09, KNEE, 0.004], [0.092, 0.1, -0.008], r1, r2)))
  if (k.legs !== 'hose') {
    const top = k.legs === 'shorts' ? 0.5 : 0.6
    const s = leg(0.066, 0.046, 0.031)
    parts.push(rigged(nets((x, y, z) => smax(s(x, y, z), y - top, 0.004), [-0.17, 0.05, -0.09], [0.17, top + 0.03, 0.09], h * 0.9), 'bein', Z.SKIN))
  }
  if (dress) {
    const len = k.legs === 'kleid' ? 0.36 : 0.44
    const skirt: Sdf = (x, y, z) => {
      const t = cl((0.84 - y) / (0.84 - len))
      const a = Math.atan2(z, x)
      const R = 0.126 + 0.104 * Math.pow(t, 0.9) + Math.cos(a * 9) * 0.011 * t
      const r = Math.hypot(x, z * (1.28 - 0.2 * t))
      return smax(smax((r - R) * 0.8, len - y, 0.006), y - 0.86, 0.01)
    }
    parts.push(rigged(nets(skirt, [-0.27, len - 0.03, -0.26], [0.27, 0.89, 0.26], h), 'rock', k.legs === 'kleid' ? Z.TOP : Z.BOTTOM, (_x, y) => (y < len + 0.03 ? [0.88, 0.88, 0.88] : [1, 1, 1])))
  } else {
    const end = k.legs === 'shorts' ? 0.46 : 0.115
    const l = k.legs === 'shorts' ? leg(0.083, 0.082, 0.07) : leg(0.081, 0.063, 0.057)
    const hip = ell([0, 0.77, 0], [0.153, 0.085, 0.112])
    const pants: Sdf = (x, y, z) => smax(smin(l(x, y, z), hip(x, y, z), 0.035), end - y, 0.006) + Math.sin(y * 70 + z * 20) * 0.002 * ss(0.3, 0.14, y)
    parts.push(rigged(nets(pants, [-0.2, end - 0.03, -0.14], [0.2, 0.87, 0.14], h), 'bein', Z.BOTTOM, (_x, y) => (y < end + 0.025 ? [0.85, 0.85, 0.85] : [1, 1, 1])))
  }
  // Schuhe mit heller Sohle
  const shoe = two(() => (x, y, z) => smax(join(0.03, ell([0.094, 0.055, 0.05], [0.047, 0.045, 0.095]), cap([0.092, 0.06, -0.015], [0.092, 0.115, -0.012], 0.044, 0.04))(x, y, z), 0.022 - y, 0.004))
  const sole = two(() => (x, y, z) => smax(ell([0.094, 0.02, 0.04], [0.053, 0.05, 0.108])(x, y, z), Math.abs(y - 0.014) - 0.014, 0.004))
  parts.push(rigged(nets(shoe, [-0.17, 0, -0.09], [0.17, 0.18, 0.18], h * 0.85), 'bein', Z.SHOE))
  parts.push(rigged(nets(sole, [-0.17, -0.03, -0.1], [0.17, 0.06, 0.18], h * 0.85), 'bein', Z.FIX, () => [0.86, 0.83, 0.77]))

  // Haare
  const strands = (x: number, y: number, z: number) => Math.sin(Math.atan2(x, z + 0.02) * 26 + y * 14) * 0.0035
  const shell = ell([0, 1.505, -0.014], [0.193, 0.2, 0.198])
  const window = ell([0, 1.4, 0.2], [0.14, 0.17, 0.17])
  const cropped = (low: number): Sdf => (x, y, z) => smax(smax(shell(x, y, z), -window(x, y, z), 0.025), low - y - z * 0.45, 0.02) + strands(x, y, z)
  let hair: Sdf = cropped(1.39)
  let lo = 1.3
  if (k.hair === 'lang') {
    hair = join(0.04, cropped(1.38), (x, y, z) => smax(ell([0, 1.33, -0.085], [0.185, 0.25, 0.105])(x, y, z), z - 0.045, 0.03) + strands(x, y, z) * 1.4)
    lo = 1.05
  } else if (k.hair === 'dutt') hair = join(0.02, cropped(1.38), (x, y, z) => ell([0, 1.7, -0.09], [0.078, 0.07, 0.078])(x, y, z) + Math.sin(Math.atan2(y - 1.7, x) * 8 + z * 40) * 0.004)
  else if (k.hair === 'locken') hair = (x, y, z) => smax(smax(ell([0, 1.535, -0.02], [0.225, 0.215, 0.22])(x, y, z), -ell([0, 1.4, 0.2], [0.135, 0.165, 0.17])(x, y, z), 0.02), 1.36 - y, 0.03) + (Math.sin(x * 62) * Math.sin(y * 58) * Math.sin(z * 60)) * 0.02
  else if (k.hair === 'bart') hair = (x, y, z) => {
    const beard = smax(smax(ell([0, 1.375, 0.045], [0.14, 0.115, 0.135])(x, y, z), y - 1.43 - Math.abs(x) * 0.35, 0.012), -ell([0, 1.41, 0.19], [0.035, 0.012, 0.05])(x, y, z), 0.006)
    return Math.min(smax(cropped(1.42)(x, y, z), 0, 0.001), beard + strands(x, y * 3, z))
  }
  if (k.hair === 'bart' || k.hair === 'lang') lo = Math.min(lo, 1.22)
  parts.push(rigged(nets(hair, [-0.26, k.hair === 'lang' ? 1.05 : lo, -0.27], [0.26, 1.8, 0.24], h), 'kopf', Z.HAIR, (x, y) => { const s = 0.9 + 0.1 * Math.sin(x * 60 + y * 9); return [s, s, s] }))
  if (k.hair === 'muetze') {
    const beanie: Sdf = (x, y, z) => smin(smax(ell([0, 1.53, -0.018], [0.212, 0.23, 0.214])(x, y, z), 1.565 - y - z * -0.12, 0.012), Math.hypot(Math.hypot(x, z + 0.018) - 0.198, (y - 1.575 - z * 0.12) * 0.7) - 0.02, 0.012) + Math.sin(Math.atan2(x, z) * 34) * 0.003
    parts.push(rigged(nets(beanie, [-0.26, 1.5, -0.27], [0.26, 1.8, 0.24], h), 'kopf', Z.ACCENT))
    parts.push(rigged(nets(ell([0, 1.785, -0.018], [0.045, 0.045, 0.045]), [-0.08, 1.72, -0.1], [0.08, 1.85, 0.07], h), 'kopf', Z.FIX, () => [0.95, 0.93, 0.88]))
  }
  if (k.apron) {
    const body = join(0.05, torso, (x, y, z) => { const t = cl((0.84 - y) / 0.36); return Math.hypot(x, z * 1.2) - 0.15 - t * 0.03 })
    const plate: Sdf = (x, y, z) => smax(Math.abs(body(x, y, z) - 0.03) - 0.013, Math.max(0.015 - z, Math.abs(x) - (y > 0.93 ? 0.095 : 0.145), 0.47 - y, y - 1.13), 0.006)
    parts.push(rigged(nets(plate, [-0.19, 0.44, -0.02], [0.19, 1.17, 0.24], h * 0.7), 'rock', Z.ACCENT))
  }
  // Gesicht
  const ball = (r: P, p: P, zone: number, c: P, tilt = 0) => {
    const g = new SphereGeometry(1, h > 0.02 ? 8 : 18, h > 0.02 ? 6 : 14)
    g.applyMatrix4(new Matrix4().makeRotationZ(tilt).scale(new Vector3(...r)).setPosition(...p))
    parts.push(rigged(g, 'kopf', zone, () => c))
  }
  for (const s of [-1, 1]) {
    ball([0.027, 0.034, 0.012], [s * 0.064, 1.482, 0.161], Z.FIX, [0.93, 0.92, 0.9])
    ball([0.019, 0.026, 0.01], [s * 0.062, 1.481, 0.1675], Z.FIX, [0.035, 0.022, 0.02])
    ball([0.0065, 0.0075, 0.004], [s * 0.062 + 0.008, 1.491, 0.1765], Z.FIX, [1, 1, 1])
    ball([0.03, 0.0065, 0.008], [s * 0.066, 1.535, 0.166], Z.HAIR, [0.7, 0.7, 0.7], s * 0.05)
  }
  // Mund liegt genau auf der Hautfläche
  for (let i = -4; i <= 4; i++) { const x = i * 0.0095, y = 1.386 + i * i * 0.0011; let z = 0.24; while (z > 0.1 && head(x, y, z) > 0.001) z -= 0.001; ball([0.0085, 0.0052, 0.005], [x, y, z], Z.FIX, [0.42, 0.08, 0.07], i * 0.2) }
  // Einkaufstasche in der rechten Hand (−x)
  const bag: Sdf = (x, y, z) => {
    const q = [Math.abs(x + 0.274) - 0.05 - (y - 0.48) * 0.03, Math.abs(y - 0.48) - 0.105, Math.abs(z - 0.02) - 0.085]
    const box = Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(...q), 0) - 0.008
    const grip = Math.hypot(Math.hypot(y - 0.58, z - 0.02) - 0.052, Math.abs(x + 0.274) - 0.03) - 0.006
    return Math.min(box, grip)
  }
  parts.push(rigged(nets(bag, [-0.37, 0.34, -0.11], [-0.18, 0.66, 0.15], h * 0.7), 'tasche', Z.ACCENT, (_x, y) => (Math.abs(y - 0.48) < 0.025 ? [1.25, 1.25, 1.25] : [1, 1, 1])))
  return mergeGeometries(parts.map((g) => g.index ? g : g))!
}

const HEAD = /* glsl */ `
attribute vec4 aRig, iA, iB; attribute vec3 aCol, iSkin, iHair, iTop, iBottom; uniform float uClock;
vec3 rX(vec3 p,float a,float y){ float c=cos(a),s=sin(a); p.y-=y; p=vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z); p.y+=y; return p; }
vec3 pose(vec3 p,float k){
  float L=aRig.x, u=aRig.y, w=aRig.z, walk=iA.y, sit=iA.z, reach=iA.w, carry=iB.x;
  float side=(L==1.0||L==3.0)?1.0:-1.0, th=iA.x+(side>0.0?0.0:3.14159);
  if(L==7.0){ p=mix(vec3(-0.27,0.64,0.02)*k,p,carry); }
  if(L==1.0||L==2.0||L==7.0){
    if(L==7.0) th=iA.x+3.14159;
    float f=-sin(th)*0.5*walk+0.04*sin(uClock*1.7+iB.w); float el=0.16+0.3*walk+0.12*sin(th)*walk;
    if(L!=1.0){ f=mix(f,0.03+f*0.25,carry); el=mix(el,0.1,carry); }
    if(L!=1.0&&carry<0.5||L==1.0&&carry>=0.5){ f=mix(f,1.15+0.16*sin(uClock*2.6+iB.w),reach); el=mix(el,0.55+0.2*sin(uClock*2.6+iB.w),reach); }
    f=mix(f,0.5,sit*(1.0-reach)); el=mix(el,0.85,sit*(1.0-reach));
    float bagBack=L==7.0?1.0:0.0;
    p=rX(p,-el*w,${ELBOW}*k); p=rX(p,-f*u,${SHOULDER}*k);
    if(bagBack>0.5){ vec3 hnd=rX(rX(vec3(-0.27,0.64,0.02)*k,-el,${ELBOW}*k),-f,${SHOULDER}*k); p=rX(p-hnd,(el+f)*0.9,0.0)+hnd; }
  } else if(L==3.0||L==4.0){
    float f=sin(th)*0.52*walk, kn=max(0.0,cos(th))*0.95*walk+0.06*walk;
    f=mix(f,1.42,sit); kn=mix(kn,1.42,sit);
    p=rX(p,kn*w,${KNEE}*k); p=rX(p,-f*u,${HIP}*k);
  } else if(L==5.0){
    p.z*=1.0+0.22*walk*u*(0.6+0.4*abs(sin(iA.x))); p.x+=sin(iA.x)*0.012*walk*u*k;
    p=rX(p,-1.25*sit*u,${HIP}*k);
  } else if(L==6.0){
    float a=(iB.y+sin(uClock*0.7+iB.w)*0.12*(1.0-walk))*u, c=cos(a),s=sin(a);
    p.xz=vec2(c*p.x+s*p.z,-s*p.x+c*p.z); p=rX(p,0.18*reach*u+0.03*sin(iA.x*2.0)*walk*u,1.28*k);
  }
  return p;
}
`
export const peopleClock = { value: 0 }
const unpack = /* glsl */ `vec3 acc=vec3(floor(iB.z/65536.0),mod(floor(iB.z/256.0),256.0),mod(iB.z,256.0))/255.0; acc*=acc;`
function patch(s: { vertexShader: string; uniforms: Record<string, unknown> }, lit: boolean) {
  s.uniforms.uClock = peopleClock
  s.vertexShader = HEAD + s.vertexShader
    .replace('#include <begin_vertex>', `vec3 transformed=pose(position,1.0); transformed.y+=(abs(sin(iA.x))*0.022-0.01)*iA.y+sin(uClock*1.7+iB.w)*0.002*step(0.9,position.y); transformed=rX(transformed,0.05*iA.y,0.7);`)
  if (lit) s.vertexShader = s.vertexShader
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal=aRig.x==7.0?normal:pose(normal,0.0);')
    .replace('#include <color_vertex>', `#include <color_vertex>
      ${unpack} float zn=aRig.w; vColor.rgb=aCol*(zn<0.5?vec3(1.0):zn<1.5?iSkin:zn<2.5?iHair:zn<3.5?iTop:zn<4.5?iBottom:zn<5.5?mix(iBottom,vec3(0.09,0.06,0.05),0.7):acc);`)
}
let mats: { mat: MeshStandardMaterial; depth: MeshDepthMaterial } | null = null
function materials() {
  if (mats) return mats
  const mat = new MeshStandardMaterial({ roughness: 0.78, vertexColors: true })
  // vertexColors braucht das Attribut `color`; die Farbe kommt aber aus den Zonen
  mat.onBeforeCompile = (s) => patch(s, true)
  const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking })
  depth.onBeforeCompile = (s) => patch(s, false)
  return (mats = { mat, depth })
}
const cache = new Map<string, BufferGeometry>()
export type Detail = 'fern' | 'stadt' | 'raum'
const STEP = { fern: 0.052, stadt: 0.03, raum: 0.017 }
export function personGeometry(look: number, detail: Detail) {
  const k = `${look}${detail}`
  let g = cache.get(k)
  if (!g) {
    g = build(LOOKS[look], STEP[detail])
    g.setAttribute('color', g.attributes.aCol)
    cache.set(k, g)
  }
  return g
}

export interface Person {
  look: number; skin: Color; hair: Color; top: Color; bottom: Color; accent: number; scale: number; seed: number
  x: number; y: number; z: number; yaw: number; phase: number; walk: number; sit: number; reach: number; carry: number; turn: number; shown: number
}
const SKIN = ['#f6d3b8', '#eebf9b', '#d9a077', '#b97b52', '#8d5a3b', '#6b4230']
const HAIR = ['#2c211d', '#59382a', '#8d5a35', '#c99a55', '#e6cf98', '#a8442c', '#b9b4ad']
const TOPS = ['#e4785f', '#3f8f8b', '#f0c052', '#5a74b4', '#f3ede0', '#7fa968', '#c0597f', '#2f4858', '#e79fb0', '#d9743a']
const BOTTOMS = ['#3e5270', '#6b5a4c', '#2e3640', '#9a8b73', '#7a4650', '#4f6a58', '#d9cbb2']
export function makePerson(r: () => number, look = Math.floor(r() * 7)): Person {
  const pickOf = (l: string[]) => new Color(l[Math.floor(r() * l.length)])
  return { look, skin: pickOf(SKIN), hair: pickOf(HAIR), top: pickOf(TOPS), bottom: pickOf(BOTTOMS), accent: new Color(TOPS[Math.floor(r() * TOPS.length)]).getHex(), scale: r() < 0.2 && look !== KEEPER && look !== 5 ? 0.68 : 0.94 + r() * 0.1, seed: r() * 50,
    x: 0, y: 0, z: 0, yaw: 0, phase: 0, walk: 0, sit: 0, reach: 0, carry: 0, turn: 0, shown: 1 }
}

/** Zeichnet viele Figuren mit je einem Aufruf pro Aussehen. `unit` = Welteinheiten je Meter. */
export class Crowd {
  readonly meshes: InstancedMesh[]
  private m = new Matrix4()
  constructor(readonly max: number, detail: Detail, private unit: number, shadow: boolean) {
    const { mat, depth } = materials()
    this.meshes = LOOKS.map((_, i) => {
      const g = new BufferGeometry().copy(personGeometry(i, detail))
      for (const [n, s] of [['iA', 4], ['iB', 4], ['iSkin', 3], ['iHair', 3], ['iTop', 3], ['iBottom', 3]] as const) g.setAttribute(n, new InstancedBufferAttribute(new Float32Array(max * s), s))
      const m = new InstancedMesh(g, mat, max)
      m.customDepthMaterial = depth
      m.castShadow = shadow
      m.receiveShadow = true
      m.frustumCulled = false
      m.count = 0
      m.raycast = () => {}
      return m
    })
  }
  update(list: Person[]) {
    const n = this.meshes.map(() => 0)
    for (const p of list) {
      if (p.shown < 0.02 || n[p.look] >= this.max) continue
      const mesh = this.meshes[p.look]
      const i = n[p.look]++
      const s = p.scale * this.unit * p.shown
      const c = Math.cos(p.yaw) * s, q = Math.sin(p.yaw) * s
      mesh.setMatrixAt(i, this.m.set(c, 0, q, p.x, 0, s, 0, p.y, -q, 0, c, p.z, 0, 0, 0, 1))
      const a = mesh.geometry.attributes
      a.iA.setXYZW(i, p.phase, p.walk, p.sit, p.reach)
      a.iB.setXYZW(i, p.carry, p.turn, p.accent, p.seed)
      a.iSkin.setXYZ(i, p.skin.r, p.skin.g, p.skin.b)
      a.iHair.setXYZ(i, p.hair.r, p.hair.g, p.hair.b)
      a.iTop.setXYZ(i, p.top.r, p.top.g, p.top.b)
      a.iBottom.setXYZ(i, p.bottom.r, p.bottom.g, p.bottom.b)
    }
    this.meshes.forEach((m, i) => {
      m.count = n[i]
      m.visible = n[i] > 0
      if (!n[i]) return
      m.instanceMatrix.needsUpdate = true
      for (const k of ['iA', 'iB', 'iSkin', 'iHair', 'iTop', 'iBottom']) m.geometry.attributes[k].needsUpdate = true
    })
  }
  dispose() {
    this.meshes.forEach((m) => { m.geometry.dispose(); m.dispose() })
  }
}
