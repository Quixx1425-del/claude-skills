/** Möbelmodelle in Metern. Vorderseite +z, Mitte der Grundfläche im Ursprung. */
import { Color } from 'three'
import { furniture } from '../core/furniture'
import { hash } from '../core/hash'
import { Kit, type Part } from './kit'

const OAK = '#b98a5e', DARK = '#5a3b2a', BRASS = '#d1a24a', STEEL = '#c3ccd1', IRON = '#2f3438', CREAM = '#f6f0e4', WHITE = '#fdfbf6'
const shade = (c: string, k: number) => { const o = new Color(c); k < 1 ? o.multiplyScalar(k) : o.lerp(new Color('#fff'), k - 1); return `#${o.getHexString()}` }
const BOOKS = ['#c4553f', '#3f6f7a', '#e0b04c', '#5b7a4f', '#8a4a63', '#efe4cf', '#39495f', '#d98a4e']
const PETAL = ['#ff7d8a', '#ffd45e', '#fff4f0', '#f29bd4', '#ff9a4d', '#a98cf0']
type F = (k: Kit, c: string) => void
const range = (n: number) => Array.from({ length: n }, (_, i) => i)

const legs4 = (k: Kit, w: number, d: number, h: number, r = 0.022, splay = 0.03) => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.at((x * w) / 2, 0, (z * d) / 2, () => k.cyl(r, r * 0.62, h), 0, z * -splay, x * splay)
}
function books(k: Kit, w: number, h: number, d: number, seed: number) {
  let x = -w / 2 + 0.01
  for (let i = 0; x < w / 2 - 0.05; i++) {
    const t = 0.022 + 0.026 * hash(i, seed, 1)
    if (hash(i, seed, 7) > 0.93) { x += 0.07; continue }
    const q = h * (0.68 + 0.27 * hash(i, seed, 2))
    k.use('lack', BOOKS[Math.floor(hash(i, seed, 3) * 8)])
    k.at(x + t / 2, 0, 0, () => {
      k.box(t, q, d * 0.8, 0, 0, 0.01, 0.005)
      if (hash(i, seed, 4) > 0.5) { k.use('metall', BRASS); k.box(t * 0.98, 0.012, 0.003, 0, q * 0.75, d * 0.4 + 0.011, 0) }
    }, 0, 0, hash(i, seed, 5) > 0.88 ? -0.1 : 0)
    x += t + 0.003
  }
}
const plantPot = (k: Kit, c: string, r: number, h: number) => {
  k.use('keramik', c)
  k.lathe([[0, 0], [r * 0.7, 0], [r * 0.78, 0.01], [r, h * 0.85], [r * 1.06, h * 0.9], [r * 1.06, h], [r * 0.93, h], [r * 0.9, h * 0.86], [0, h * 0.86]])
  k.use('matt', '#4b3528')
  k.cyl(r * 0.9, r * 0.9, 0.01, 0, h * 0.87)
}
function flower(k: Kit, x: number, y: number, z: number, s: number, col: string) {
  k.use('blatt', col)
  for (const i of range(6)) k.at(x, y, z, () => k.ball(0.36 * s, 0.09 * s, 0.24 * s, 0.38 * s, 0, 0, 8), i * 1.047, 0, 0.35)
  k.use('matt', '#e9b93c')
  k.ball(0.17 * s, 0.13 * s, 0.17 * s, x, y + 0.03 * s, z, 8)
}
function bouquet(k: Kit, n: number, h: number, spread: number, s: number, seed: number) {
  for (const i of range(n)) {
    const a = i * 2.4, r = spread * Math.sqrt((i + 0.4) / n)
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r]
    const y = h * (1 - 0.32 * (r / spread)) + 0.02 * hash(i, seed)
    k.use('blatt', '#5e9550')
    k.rod([x * 0.25, h * 0.25, z * 0.25], [x, y, z], 0.004)
    if (i % 2) k.at(x * 0.6, y * 0.62, z * 0.6, () => k.leaf(0.09, 0.035, 0.03), a)
    flower(k, x, y, z, s, PETAL[Math.floor(hash(i, seed, 2) * 6)])
  }
}
function cabinet(k: Kit, w: number, h: number, d: number, c: string, rows: number, cols: number, y0 = 0, knob = BRASS) {
  k.use('lack', c)
  k.box(w, h, d, 0, y0, 0, 0.012)
  const gw = w / cols, gh = h / rows
  for (const i of range(cols)) for (const j of range(rows)) {
    const [x, y] = [-w / 2 + gw * (i + 0.5), y0 + gh * j]
    k.use('lack', shade(c, 1.06))
    k.box(gw - 0.016, gh - 0.016, 0.02, x, y + 0.008, d / 2 + 0.006, 0.006)
    k.use('lack', shade(c, 0.95))
    k.box(gw - 0.1, Math.max(0.02, gh - 0.1), 0.008, x, y + 0.05, d / 2 + 0.015, 0.003)
    k.use('metall', knob)
    if (rows > cols || gh < 0.3) k.rod([x - 0.05, y + gh * 0.5, d / 2 + 0.035], [x + 0.05, y + gh * 0.5, d / 2 + 0.035], 0.006)
    else k.rod([x + (i % 2 ? -1 : 1) * (gw / 2 - 0.06), y + gh * 0.6, d / 2 + 0.035], [x + (i % 2 ? -1 : 1) * (gw / 2 - 0.06), y + gh * 0.76, d / 2 + 0.035], 0.006)
  }
}
const counter = (k: Kit, c: string, w: number) => {
  k.use('matt', shade(c, 0.45))
  k.box(w - 0.02, 0.09, 0.54, 0, 0, -0.02, 0.004)
  cabinet(k, w, 0.78, 0.58, c, 1, Math.round(w / 0.45), 0.09)
  k.use('holz', '#c99b68')
  k.box(w, 0.045, 0.64, 0, 0.875, 0, 0.01)
}
const cloth = (k: Kit, x: number, z: number, c: string, len: number, ry = 0) => k.at(x, 0, z, () => {
  k.use('stoff', c)
  k.pillow(0.4, 0.09, len, 0, 0, 0, 0.3)
  k.pillow(0.13, 0.075, 0.26, 0.23, 0.005, -len * 0.3, 0.3)
  k.pillow(0.13, 0.075, 0.26, -0.23, 0.005, -len * 0.3, 0.3)
}, ry, Math.PI / 2)
const shelf = (k: Kit, c: string, w: number, h: number, d: number, n: number, back = true) => {
  k.use('holzv', c)
  for (const s of [-1, 1]) k.box(0.035, h, d, s * (w / 2 - 0.0175), 0, 0, 0.006)
  k.use('holz', c)
  for (const i of range(n + 1)) k.box(w - 0.06, 0.028, d - 0.01, 0, 0.06 + (i * (h - 0.09)) / n, 0, 0.005)
  k.box(w, 0.035, d + 0.02, 0, h - 0.03, 0, 0.01)
  if (back) { k.use('holzv', shade(c, 0.78)); k.box(w - 0.05, h - 0.08, 0.012, 0, 0.05, -d / 2 + 0.008, 0) }
  return range(n).map((i) => 0.088 + (i * (h - 0.09)) / n)
}
const crate = (k: Kit, w: number, d: number) => {
  k.use('holz', '#cfa677')
  k.box(w - 0.02, 0.012, d - 0.02, 0, 0, 0, 0)
  for (const y of [0.02, 0.085]) {
    for (const s of [-1, 1]) { k.box(w, 0.05, 0.014, 0, y, (s * d) / 2, 0.003); k.box(0.014, 0.05, d, (s * w) / 2, y, 0, 0.003) }
  }
}
const FRUIT: ((k: Kit, x: number, y: number, z: number, i: number) => void)[] = [
  (k, x, y, z) => { k.use('lack', '#d8412f'); k.ball(0.043, 0.04, 0.043, x, y, z, 12); k.use('matt', '#5a3b2a'); k.rod([x, y + 0.034, z], [x + 0.008, y + 0.055, z], 0.003) },
  (k, x, y, z) => { k.use('matt', '#f08a2c'); k.ball(0.044, 0.042, 0.044, x, y, z, 12) },
  (k, x, y, z, i) => { k.use('lack', '#f0cf3e'); k.at(x, y, z, () => k.ball(0.055, 0.036, 0.036, 0, 0, 0, 12), i) },
  (k, x, y, z, i) => { k.use('lack', '#4d8a42'); k.at(x, y, z, () => { k.ball(0.055, 0.05, 0.055, 0, 0, 0, 10); k.use('blatt', '#7fb85a'); for (const j of range(5)) k.at(0, 0.02, 0, () => k.leaf(0.075, 0.07, 0.01), j * 1.256) }, i) },
  (k, x, y, z, i) => { k.use('lack', '#6d3f86'); k.at(x, y, z, () => { k.ball(0.035, 0.035, 0.065, 0, 0, 0, 12); k.use('blatt', '#6fa04e'); k.ball(0.022, 0.022, 0.012, 0, 0, -0.06, 8) }, i) },
  (k, x, y, z) => { k.use('lack', '#c9332c'); k.ball(0.038, 0.033, 0.038, x, y, z, 12); k.use('blatt', '#5e9550'); k.ball(0.014, 0.006, 0.014, x, y + 0.032, z, 6) },
]
function fruitCrate(k: Kit, w: number, d: number, kind: number) {
  crate(k, w, d)
  const nx = Math.floor(w / 0.09), nz = Math.floor(d / 0.09)
  for (const i of range(nx)) for (const j of range(nz)) FRUIT[kind % 6](k, (i - (nx - 1) / 2) * 0.088 + 0.008 * (hash(i, j, kind) - 0.5), 0.085 + 0.03 * hash(i, j, kind, 2) + (i > 0 && i < nx - 1 && j > 0 && j < nz - 1 ? 0.03 : 0), (j - (nz - 1) / 2) * 0.088, i * 3 + j)
}
const loaf = (k: Kit, x: number, y: number, z: number, L: number, r: number, ry: number) => k.at(x, y, z, () => {
  k.use('matt', '#c98743')
  k.ball(L, r, r * 1.15, 0, r * 0.75, 0, 16)
  k.use('matt', '#efcb92')
  for (const i of [-1, 0, 1]) k.at(i * L * 0.45, r * 1.6, 0, () => k.ball(0.012, 0.008, r * 0.75, 0, 0, 0, 8), 0.5)
}, ry)
function cake(k: Kit, x: number, y: number, z: number, i: number) {
  const icing = ['#f7b8c6', '#6b3f2a', '#fdf3df', '#bfe3c8', '#f2cc5c'][i % 5]
  k.at(x, y, z, () => {
    k.use('keramik', WHITE)
    k.lathe([[0, 0], [0.05, 0], [0.02, 0.015], [0.02, 0.05], [0.13, 0.062], [0.13, 0.07], [0, 0.07]], 0, 0, 0, 24)
    k.use('matt', '#d8a262')
    k.cyl(0.098, 0.098, 0.075, 0, 0.07)
    k.use('lack', icing)
    k.lathe([[0, 0.175], [0.095, 0.172], [0.106, 0.16], [0.104, 0.13], [0.1, 0.118], [0, 0.118]], 0, 0, 0, 24)
    for (const j of range(8)) k.ball(0.018, 0.016, 0.018, Math.sin(j * 0.785) * 0.078, 0.18, Math.cos(j * 0.785) * 0.078, 8)
    k.use('lack', '#d23b3b')
    for (const j of range(4)) k.ball(0.015, 0.016, 0.015, Math.sin(j * 1.57) * 0.078, 0.203, Math.cos(j * 1.57) * 0.078, 8)
  })
}
const teddy = (k: Kit, c: string, s: number) => {
  k.use('stoff', c)
  k.ball(0.085 * s, 0.095 * s, 0.075 * s, 0, 0.09 * s, 0, 16)
  k.ball(0.072 * s, 0.066 * s, 0.064 * s, 0, 0.225 * s, 0.01 * s, 16)
  for (const e of [-1, 1]) {
    k.ball(0.026 * s, 0.026 * s, 0.016 * s, e * 0.055 * s, 0.282 * s, 0, 10)
    k.at(e * 0.085 * s, 0.13 * s, 0.02 * s, () => k.ball(0.026 * s, 0.058 * s, 0.028 * s, 0, 0, 0, 10), 0, -0.5, e * 0.7)
    k.ball(0.036 * s, 0.032 * s, 0.062 * s, e * 0.06 * s, 0.032 * s, 0.07 * s, 10)
  }
  k.use('stoff', shade(c, 1.45))
  k.ball(0.034 * s, 0.028 * s, 0.026 * s, 0, 0.21 * s, 0.062 * s, 12)
  k.ball(0.05 * s, 0.056 * s, 0.02 * s, 0, 0.095 * s, 0.062 * s, 12)
  k.use('lack', '#221a18')
  k.ball(0.011 * s, 0.008 * s, 0.008 * s, 0, 0.222 * s, 0.088 * s, 8)
  for (const e of [-1, 1]) k.ball(0.008 * s, 0.008 * s, 0.006 * s, e * 0.028 * s, 0.243 * s, 0.067 * s, 8)
}
const lampShade = (k: Kit, c: string, y: number, r: number, h: number) => {
  k.use('licht', c)
  k.lathe([[r, y], [r * 0.68, y + h]], 0, 0, 0, 36)
  k.use('metall', BRASS)
  k.lathe([[r + 0.002, y], [r + 0.002, y + 0.008]], 0, 0, 0, 36)
}
const candle = (k: Kit, x: number, y: number, z: number, h: number) => { k.use('matt', CREAM); k.cyl(0.02, 0.02, h, x, y, z, 14); k.use('licht', '#ffc860'); k.ball(0.007, 0.016, 0.007, x, y + h + 0.014, z, 8) }
const doubleTop = (k: Kit, c: string, w: number, d: number, h: number, r = 0.02) => { k.use('holz', c); k.box(w, 0.038, d, 0, h - 0.038, 0, r); k.box(w - 0.14, 0.06, d - 0.14, 0, h - 0.098, 0, 0.006) }
function bed(k: Kit, c: string, w: number, d: number) {
  k.use('holzv', '#a97b52')
  k.box(w, 1.02, 0.07, 0, 0, -d / 2 + 0.035, 0.03)
  for (const i of range(Math.round(w / 0.2))) { k.use('holzv', '#96683f'); k.box(0.008, 0.72, 0.004, -w / 2 + 0.1 + i * 0.2, 0.24, -d / 2 + 0.072, 0) }
  k.use('holz', '#a97b52')
  k.box(w, 0.24, d - 0.07, 0, 0.09, 0.03, 0.02)
  for (const s of [-1, 1]) k.cyl(0.03, 0.022, 0.1, s * (w / 2 - 0.08), 0, d / 2 - 0.08)
  k.use('stoff', WHITE)
  k.pillow(w - 0.07, 0.2, d - 0.14, 0, 0.29, 0.03, 0.12)
  k.use('stoff', c)
  k.pillow(w + 0.02, 0.17, d * 0.62, 0, 0.375, d * 0.18, 0.16)
  k.use('stoff', shade(c, 1.35))
  k.pillow(w + 0.03, 0.18, 0.26, 0, 0.385, -d * 0.12, 0.16)
  const n = w > 1.3 ? 2 : 1
  for (const i of range(n)) {
    const x = n === 2 ? (i ? 0.41 : -0.41) : 0
    k.at(x, 0.45, -d / 2 + 0.33, () => { k.use('stoff', WHITE); k.pillow(0.68, 0.18, 0.42, 0, 0, 0, 0.7) }, 0, -0.32)
    k.at(x, 0.5, -d / 2 + 0.47, () => { k.use('stoff', shade(c, 0.8)); k.pillow(0.42, 0.14, 0.3, 0, 0, 0, 0.75) }, 0, -0.55)
  }
}
function seat(k: Kit, c: string, w: number) {
  const n = w > 1.5 ? 2 : 1
  k.use('holzv', DARK)
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.cyl(0.024, 0.016, 0.13, x * (w / 2 - 0.12), 0, z * 0.34)
  k.use('stoff', c)
  k.box(w - 0.08, 0.17, 0.82, 0, 0.12, 0, 0.05)
  for (const s of [-1, 1]) k.box(0.19, 0.46, 0.88, s * (w / 2 - 0.095), 0.13, 0, 0.085)
  k.at(0, 0.24, -0.33, () => k.box(w - 0.12, 0.6, 0.2, 0, 0, 0, 0.09), 0, -0.12)
  const cw = (w - 0.4) / n
  for (const i of range(n)) {
    const x = (i - (n - 1) / 2) * cw
    k.use('stoff', shade(c, 1.07))
    k.pillow(cw - 0.012, 0.19, 0.66, x, 0.27, 0.07, 0.26)
    k.at(x, 0.45, -0.2, () => k.pillow(cw - 0.02, 0.17, 0.42, 0, -0.08, 0, 0.5), 0, 1.33)
  }
  const acc = c === '#e2b04a' ? '#4f7f8b' : '#efc45c'
  k.at(-w / 2 + 0.36, 0.56, 0.0, () => { k.use('stoff', acc); k.pillow(0.38, 0.14, 0.38, 0, -0.07, 0, 0.8) }, 0.35, 1.2)
  if (n === 2) k.at(w / 2 - 0.38, 0.56, 0.0, () => { k.use('stoff', CREAM); k.pillow(0.36, 0.14, 0.36, 0, -0.07, 0, 0.8) }, -0.3, 1.2)
}
const chair = (k: Kit, c: string) => {
  k.use('holzv', c)
  for (const x of [-1, 1]) {
    k.at(x * 0.19, 0, 0.19, () => k.cyl(0.018, 0.013, 0.45), 0, -0.05, x * 0.05)
    k.rod([x * 0.21, 0, -0.23], [x * 0.185, 0.46, -0.19], 0.017)
    k.rod([x * 0.185, 0.46, -0.19], [x * 0.175, 0.86, -0.235], 0.015)
    k.rod([x * 0.195, 0.2, 0.195], [x * 0.2, 0.2, -0.21], 0.009)
  }
  k.use('holz', c)
  k.box(0.44, 0.03, 0.43, 0, 0.435, 0, 0.014)
  k.at(0, 0.77, -0.225, () => k.box(0.42, 0.1, 0.022, 0, 0, 0, 0.01), 0, -0.1)
  k.at(0, 0.62, -0.21, () => k.box(0.37, 0.045, 0.016, 0, 0, 0, 0.007), 0, -0.1)
  k.use('stoff', '#e9dcc2')
  k.pillow(0.4, 0.055, 0.39, 0, 0.457, 0.01, 0.4)
}

const MODELS: Record<string, F> = {
  sofa: (k, c) => seat(k, c, 2),
  sessel: (k, c) => seat(k, c, 0.95),
  couchtisch: (k, c) => {
    doubleTop(k, c, 1.1, 0.65, 0.4, 0.019)
    k.use('holzv', c); legs4(k, 0.94, 0.5, 0.33)
    k.use('holz', shade(c, 0.9)); k.box(0.86, 0.02, 0.42, 0, 0.14, 0, 0.008)
    k.use('lack', '#3f6f7a'); k.box(0.27, 0.02, 0.2, -0.18, 0.16, 0, 0.004); k.use('lack', '#e0b04c'); k.at(-0.17, 0.18, 0, () => k.box(0.24, 0.018, 0.18, 0, 0, 0, 0.004), 0.25)
  },
  esstisch: (k, c) => { doubleTop(k, c, 1.6, 0.9, 0.75, 0.019); k.use('holzv', c); legs4(k, 1.42, 0.72, 0.67, 0.034, 0.02) },
  stuhl: chair,
  regal: (k, c) => {
    const ys = shelf(k, c, 1.2, 2.05, 0.36, 5)
    ys.forEach((y, i) => {
      k.at(0, y, 0, () => {
        if (i === 2) {
          k.at(-0.27, 0, 0, () => books(k, 0.5, 0.33, 0.3, i))
          k.at(0.22, 0, 0.02, () => { plantPot(k, '#e2b04a', 0.065, 0.1); k.at(0, 0.08, 0, () => { k.use('blatt', '#5e9550'); for (const j of range(14)) k.at(0, 0, 0, () => k.leaf(0.17, 0.05, 0.13), j * 0.9) }) })
          k.use('keramik', '#4f7f8b'); k.lathe([[0, 0], [0.04, 0], [0.06, 0.06], [0.03, 0.14], [0.035, 0.17], [0.026, 0.17], [0, 0.1]], 0.45, 0, 0)
        } else if (i === 4) {
          k.at(0.24, 0, 0, () => books(k, 0.55, 0.3, 0.3, i))
          k.use('metall', BRASS); k.lathe([[0, 0], [0.06, 0], [0.06, 0.012], [0.01, 0.03], [0.01, 0.06], [0, 0.06]], -0.28, 0, 0)
          k.use('lack', '#5f9fb8'); k.ball(0.085, 0.085, 0.085, -0.28, 0.145, 0); k.use('matt', '#8dbb72'); k.ball(0.05, 0.045, 0.04, -0.25, 0.16, 0.052, 10); k.ball(0.03, 0.04, 0.03, -0.33, 0.13, 0.054, 10)
        } else books(k, 1.09, 0.34, 0.3, i + 3)
      })
    })
  },
  kommode: (k, c) => {
    k.use('holzv', DARK); legs4(k, 1.04, 0.34, 0.14)
    cabinet(k, 1.2, 0.65, 0.44, c, 3, 2, 0.13)
    k.use('holz', shade(c, 0.93)); k.box(1.22, 0.035, 0.48, 0, 0.785, 0, 0.012)
  },
  tv: (k, c) => {
    k.use('holzv', DARK); legs4(k, 1.4, 0.3, 0.12)
    cabinet(k, 1.6, 0.34, 0.42, c, 1, 3, 0.11)
    k.use('lack', '#17191c'); k.box(1.2, 0.7, 0.035, 0, 0.53, -0.04, 0.012); k.box(0.34, 0.012, 0.2, 0, 0.45, -0.03, 0.005); k.box(0.07, 0.1, 0.03, 0, 0.455, -0.05, 0.005)
    k.use('keramik', '#27455a'); k.box(1.16, 0.65, 0.004, 0, 0.555, -0.021, 0)
    k.use('licht', '#ff9d6b'); k.box(1.16, 0.16, 0.003, 0, 0.72, -0.0195, 0); k.use('licht', '#ffd98a'); k.at(0.2, 0.8, -0.018, () => k.cyl(0.07, 0.07, 0.003, 0, 0, 0), 0, Math.PI / 2)
    k.use('lack', '#25577a'); k.at(0, 0.555, -0.018, () => k.box(1.16, 0.17, 0.003, 0, 0, 0, 0))
    k.use('lack', '#33373c'); k.box(0.3, 0.05, 0.2, -0.6, 0.45, 0.02, 0.01)
  },
  kamin: (k, c) => {
    k.use('matt', c)
    k.box(0.28, 1.12, 0.48, -0.54, 0, -0.03, 0.012); k.box(0.28, 1.12, 0.48, 0.54, 0, -0.03, 0.012); k.box(0.86, 0.32, 0.48, 0, 0.8, -0.03, 0.012)
    k.use('holz', '#8a5a3a'); k.box(1.46, 0.08, 0.56, 0, 1.17, 0, 0.018)
    k.use('matt', shade(c, 0.8)); k.box(1.5, 0.05, 0.62, 0, 0, 0.0, 0.012); k.box(1.42, 0.05, 0.52, 0, 1.12, -0.01, 0.014)
    k.use('matt', '#2b2422'); k.box(0.84, 0.78, 0.06, 0, 0.04, -0.23, 0)
    for (const i of range(3)) { k.use('holz', '#7a5138'); k.at(-0.02 + (i - 1) * 0.13 * (i === 1 ? 0 : 1), 0.1 + (i === 1 ? 0.09 : 0), 0.02, () => k.cyl(0.05, 0.05, 0.5, 0, -0.25, 0, 12), 0.2 * (i - 1), 0, Math.PI / 2) }
    k.use('licht', '#ff8a2c'); for (const [x, s] of [[-0.12, 0.8], [0, 1.2], [0.13, 0.9]]) k.lathe([[0, 0], [0.06 * s, 0.05 * s], [0.045 * s, 0.14 * s], [0, 0.3 * s]], x, 0.17, 0.03, 12)
    k.use('licht', '#ffd36b'); for (const x of [-0.05, 0.07]) k.lathe([[0, 0], [0.035, 0.03], [0.022, 0.09], [0, 0.18]], x, 0.17, 0.07, 10)
    candle(k, -0.5, 1.25, 0, 0.13); candle(k, -0.42, 1.25, 0.03, 0.08)
  },
  klavier: (k, c) => {
    k.use('lack', c); k.box(1.45, 1.17, 0.32, 0, 0, -0.16, 0.014); k.box(1.45, 0.05, 0.4, 0, 1.17, -0.15, 0.014); k.box(1.45, 0.13, 0.32, 0, 0.6, 0.15, 0.014)
    for (const s of [-1, 1]) { k.box(0.08, 0.18, 0.33, s * 0.685, 0.64, 0.15, 0.02); k.box(0.07, 0.6, 0.07, s * 0.67, 0, 0.26, 0.015) }
    k.use('keramik', WHITE); for (const i of range(28)) k.box(0.043, 0.022, 0.15, -0.6 + i * 0.0444, 0.725, 0.2, 0.002)
    k.use('lack', '#18181b'); for (const i of range(27)) if (![2, 6].includes(i % 7)) k.box(0.024, 0.026, 0.09, -0.578 + i * 0.0444, 0.74, 0.168, 0.003)
    k.use('matt', CREAM); k.at(0, 0.88, 0.02, () => { k.box(0.24, 0.3, 0.004, -0.125, 0, 0, 0); k.box(0.24, 0.3, 0.004, 0.125, 0, 0, 0) }, 0, -0.18)
    k.use('metall', BRASS); for (const i of [-1, 0, 1]) k.box(0.035, 0.014, 0.1, i * 0.08, 0.06, 0.03, 0.005)
  },
  stehlampe: (k, c) => {
    k.use('metall', BRASS); k.lathe([[0, 0], [0.16, 0], [0.16, 0.012], [0.03, 0.03], [0.011, 0.06], [0.011, 1.3], [0, 1.3]])
    k.use('licht', '#fff0cc'); k.ball(0.045, 0.055, 0.045, 0, 1.38, 0, 14)
    lampShade(k, c, 1.24, 0.225, 0.32)
  },
  teppich: (k, c) => {
    k.use('stoff', c); k.box(2.4, 0.016, 1.6, 0, 0, 0, 0.006)
    k.use('stoff', CREAM)
    for (const s of [-1, 1]) { k.box(2.16, 0.018, 0.035, 0, 0, s * 0.67, 0); k.box(0.035, 0.018, 1.375, s * 1.065, 0, 0, 0); for (const i of range(26)) k.box(0.05, 0.008, 0.012, s * 1.215, 0, -0.75 + i * 0.06, 0) }
    for (const i of range(5)) k.at(-0.8 + i * 0.4, 0, 0, () => { k.use('stoff', i % 2 ? CREAM : shade(c, 0.62)); k.box(0.34, 0.019, 0.34, 0, 0, 0, 0); k.use('stoff', i % 2 ? shade(c, 0.62) : CREAM); k.box(0.17, 0.021, 0.17, 0, 0, 0, 0) }, Math.PI / 4)
  },
  rundteppich: (k, c) => { for (const [i, r] of [0.9, 0.74, 0.58, 0.42, 0.24].entries()) { k.use('stoff', i % 2 ? shade(c, 0.72) : i === 4 ? CREAM : c); k.cyl(r, r, 0.014 + i * 0.0012, 0, 0, 0, 56) } },
  bett: (k, c) => bed(k, c, 1.75, 2.1),
  einzelbett: (k, c) => bed(k, c, 1, 2.05),
  nachttisch: (k, c) => { k.use('holzv', c); legs4(k, 0.36, 0.28, 0.16, 0.016); cabinet(k, 0.44, 0.33, 0.38, c, 2, 1, 0.15); k.use('holz', c); k.box(0.48, 0.028, 0.42, 0, 0.492, 0, 0.01) },
  schrank: (k, c) => {
    k.use('holz', shade(c, 0.7)); k.box(1.46, 0.08, 0.55, 0, 0, -0.01, 0.004)
    k.use('holzv', c); k.box(1.5, 1.95, 0.58, 0, 0.08, -0.01, 0.012)
    for (const i of range(3)) { const x = (i - 1) * 0.49; k.use('holzv', shade(c, 1.05)); k.box(0.475, 1.88, 0.02, x, 0.115, 0.285, 0.006); k.use('holzv', shade(c, 0.88)); for (const [y, h] of [[0.2, 0.72], [1.0, 0.92]]) k.box(0.35, h, 0.01, x, y, 0.294, 0.004); k.use('metall', BRASS); k.rod([x + 0.2, 0.92, 0.318], [x + 0.2, 1.1, 0.318], 0.007) }
    k.use('holz', shade(c, 0.9)); k.box(1.56, 0.06, 0.63, 0, 2.03, 0, 0.018)
  },
  schreibtisch: (k, c) => {
    k.use('holz', c); k.box(1.35, 0.035, 0.65, 0, 0.715, 0, 0.012); k.use('holzv', c); legs4(k, 1.22, 0.52, 0.72, 0.024, 0.035)
    k.at(0.4, 0, 0, () => cabinet(k, 0.42, 0.15, 0.55, shade(c, 1.05), 1, 1, 0.565))
    k.use('metall', STEEL); k.box(0.34, 0.012, 0.23, -0.08, 0.75, 0.02, 0.005); k.at(-0.08, 0.76, -0.095, () => k.box(0.34, 0.22, 0.008, 0, 0, 0, 0.004), 0, -0.28)
    k.use('licht', '#cfe8ff'); k.at(-0.08, 0.762, -0.09, () => k.box(0.32, 0.2, 0.004, 0, 0.01, 0.003, 0), 0, -0.28)
    k.use('lack', '#3b4046'); for (const j of range(4)) k.box(0.28, 0.002, 0.024, -0.08, 0.762, -0.045 + j * 0.03, 0)
    k.use('metall', IRON); k.lathe([[0, 0], [0.07, 0], [0.07, 0.012], [0, 0.02]], -0.5, 0.75, -0.17); k.rod([-0.5, 0.76, -0.17], [-0.56, 1.02, -0.17], 0.007); k.rod([-0.56, 1.02, -0.17], [-0.4, 1.13, -0.08], 0.007)
    k.use('lack', '#d9795d'); k.at(-0.39, 1.12, -0.07, () => k.lathe([[0.075, -0.09], [0.025, 0], [0, 0.005]]), 0, 0.4)
    k.use('keramik', '#e2b04a'); k.cyl(0.035, 0.032, 0.09, 0.42, 0.75, -0.15); k.use('matt', '#c96f55'); for (const i of range(4)) k.rod([0.42, 0.78, -0.15], [0.42 + 0.03 * Math.sin(i * 2), 0.93, -0.15 + 0.03 * Math.cos(i * 2)], 0.004)
  },
  spiegel: (k, c) => k.at(0, 0, 0, () => {
    k.at(0, 0.02, 0.04, () => { k.use('holzv', c); k.box(0.6, 1.66, 0.035, 0, 0, 0, 0.016); k.use('keramik', '#cfe3ea'); k.box(0.5, 1.56, 0.004, 0, 0.05, 0.0185, 0); k.use('keramik', '#e9f5f8'); k.at(-0.04, 0.8, 0.021, () => { k.box(0.09, 0.7, 0.002, -0.05, -0.35, 0, 0); k.box(0.03, 0.7, 0.002, 0.05, -0.35, 0, 0) }, 0, 0, -0.5) }, 0, -0.13)
    k.use('holzv', c); for (const s of [-1, 1]) k.rod([s * 0.2, 0, -0.18], [s * 0.16, 1.15, -0.09], 0.013)
  }),
  kuechenzeile: (k, c) => {
    counter(k, c, 1.4)
    k.use('keramik', WHITE); k.box(0.6, 0.035, 0.44, -0.25, 0.9, 0.02, 0.016); k.use('metall', '#8d989e'); k.box(0.5, 0.005, 0.34, -0.25, 0.934, 0.02, 0.002)
    k.use('metall', BRASS); k.tube([[-0.25, 0.92, -0.19], [-0.25, 1.15, -0.19], [-0.25, 1.23, -0.12], [-0.25, 1.17, -0.04]], 0.013, 24); k.rod([-0.17, 0.92, -0.19], [-0.17, 0.98, -0.19], 0.012)
    k.use('holz', '#8a5a3a'); k.at(0.42, 0.92, -0.1, () => k.box(0.2, 0.3, 0.018, 0, 0, 0, 0.008), 0, -0.18)
    k.use('keramik', '#d9795d'); k.lathe([[0, 0], [0.05, 0], [0.06, 0.05], [0.05, 0.12], [0.043, 0.12], [0, 0.05]], 0.22, 0.92, -0.12); k.use('holzv', OAK); for (const i of range(3)) k.rod([0.22, 0.95, -0.12], [0.2 + i * 0.025, 1.14 + i * 0.015, -0.14], 0.007)
  },
  unterschrank: (k, c) => {
    counter(k, c, 0.7)
  },
  herd: (k, c) => {
    k.use('lack', c); k.box(0.7, 0.86, 0.62, 0, 0.03, -0.01, 0.02); k.use('metall', IRON); k.box(0.68, 0.035, 0.6, 0, 0.885, -0.01, 0.01)
    for (const x of [-1, 1]) for (const z of [-1, 1]) { k.use('metall', '#1f2225'); k.lathe([[0.085, 0], [0.1, 0.008], [0.085, 0.016], [0.07, 0.008], [0.085, 0]], x * 0.16, 0.92, z * 0.14 - 0.02, 24) }
    k.use('metall', STEEL); k.rod([-0.26, 0.68, 0.34], [0.26, 0.68, 0.34], 0.011); for (const i of range(5)) k.at(-0.24 + i * 0.12, 0.8, 0.3, () => k.cyl(0.024, 0.026, 0.03, 0, 0, 0, 16), 0, Math.PI / 2)
    k.use('keramik', '#20262b'); k.box(0.5, 0.33, 0.012, 0, 0.28, 0.3, 0.005); k.use('licht', '#ffb35c'); k.box(0.42, 0.02, 0.004, 0, 0.55, 0.306, 0)
    k.use('keramik', '#c94f44'); k.lathe([[0, 0], [0.11, 0], [0.115, 0.13], [0.12, 0.135], [0, 0.15]], -0.16, 0.935, 0.12); k.use('metall', BRASS); k.ball(0.016, 0.014, 0.016, -0.16, 1.095, 0.12, 10); k.use('keramik', '#c94f44'); for (const s of [-1, 1]) k.box(0.05, 0.016, 0.05, -0.16 + s * 0.13, 1.03, 0.12, 0.007)
  },
  kuehlschrank: (k, c) => {
    k.use('lack', c); k.box(0.72, 1.12, 0.64, 0, 0.04, -0.03, 0.07); k.box(0.72, 0.62, 0.64, 0, 1.17, -0.03, 0.07); k.box(0.68, 1.06, 0.06, 0, 0.07, 0.31, 0.028); k.box(0.68, 0.56, 0.06, 0, 1.2, 0.31, 0.028)
    k.use('metall', STEEL); k.tube([[0.27, 0.86, 0.34], [0.27, 0.88, 0.375], [0.27, 1.08, 0.375], [0.27, 1.1, 0.34]], 0.011, 20); k.tube([[0.27, 1.24, 0.34], [0.27, 1.26, 0.375], [0.27, 1.46, 0.375], [0.27, 1.48, 0.34]], 0.011, 20); k.box(0.2, 0.03, 0.005, -0.12, 1.62, 0.342, 0.002)
    for (const [i, q] of ['#fff', '#ffe28a', '#f7b8c6'].entries()) { k.use('matt', q); k.at(-0.15 + i * 0.12, 0.75 + (i % 2) * 0.1, 0.342, () => k.box(0.09, 0.11, 0.003, 0, 0, 0, 0), 0, 0, 0.1 * (i - 1)) }
  },
  barhocker: (k, c) => { k.use('holz', c); k.cyl(0.19, 0.18, 0.035, 0, 0.67, 0, 32); k.use('holzv', c); legs4(k, 0.22, 0.22, 0.68, 0.017, 0.12); k.use('metall', BRASS); k.lathe([[0.172, 0.245], [0.18, 0.252], [0.172, 0.26], [0.165, 0.252], [0.172, 0.245]]); k.use('stoff', '#e9dcc2'); k.lathe([[0, 0], [0.17, 0], [0.18, 0.015], [0.15, 0.04], [0, 0.045]], 0, 0.7, 0) },
  wanne: (k, c) => {
    const ring = (r: number, y: number): [number, number] => [r, y]
    const s = (pts: [number, number][], mat: 'keramik', col: string) => { k.use(mat, col); k.at(0, 0, 0, () => { const q = new Kit(); q.use(mat, col); q.lathe(pts, 0, 0, 0, 48); for (const p of q.finish()) k.put(p.geo.scale(2, 1, 1)) }) }
    s([ring(0, 0.1), ring(0.27, 0.1), ring(0.33, 0.16), ring(0.385, 0.55), ring(0.42, 0.59), ring(0.42, 0.61), ring(0.4, 0.62)], 'keramik', c)
    s([ring(0.4, 0.62), ring(0.37, 0.61), ring(0.355, 0.56), ring(0.3, 0.2), ring(0, 0.18)], 'keramik', WHITE)
    s([ring(0.35, 0.5), ring(0, 0.5)], 'keramik', '#8fd8e0')
    k.use('metall', BRASS); for (const x of [-1, 1]) for (const z of [-1, 1]) k.ball(0.045, 0.07, 0.045, x * 0.42, 0.07, z * 0.2, 12)
    k.tube([[-0.7, 0.6, -0.2], [-0.7, 0.8, -0.2], [-0.62, 0.84, -0.13], [-0.55, 0.78, -0.08]], 0.014, 24)
    k.use('matt', WHITE); for (const i of range(16)) k.ball(0.05 + 0.03 * hash(i, 3), 0.035 + 0.02 * hash(i, 4), 0.05 + 0.02 * hash(i, 5), 0.2 + 0.3 * hash(i, 1), 0.51, (hash(i, 2) - 0.5) * 0.36, 10)
    k.use('lack', '#f7c93e'); k.ball(0.05, 0.036, 0.038, -0.1, 0.535, 0.1, 12); k.ball(0.026, 0.026, 0.026, -0.065, 0.585, 0.1, 12); k.use('lack', '#ef7b2c'); k.ball(0.014, 0.006, 0.01, -0.036, 0.583, 0.1, 8)
  },
  waschtisch: (k, c) => {
    cabinet(k, 0.9, 0.5, 0.46, c, 1, 2, 0.28); k.use('holz', shade(c, 0.95)); k.box(0.9, 0.03, 0.5, 0, 0.78, 0, 0.01); k.use('holzv', c); legs4(k, 0.8, 0.36, 0.3)
    k.use('keramik', WHITE); k.lathe([[0, 0], [0.12, 0], [0.2, 0.1], [0.205, 0.115], [0.19, 0.115], [0.12, 0.03], [0, 0.025]], 0, 0.81, 0.02)
    k.use('metall', BRASS); k.tube([[0, 0.81, -0.2], [0, 1.02, -0.2], [0, 1.05, -0.15], [0, 1.02, -0.09]], 0.011, 24)
    k.use('keramik', '#cfe3ea'); k.at(0, 1.45, -0.215, () => k.cyl(0.32, 0.32, 0.008, 0, 0, 0, 48), 0, Math.PI / 2); k.use('metall', BRASS); k.at(0, 1.45, -0.21, () => k.lathe([[0.32, 0], [0.335, 0.008], [0.32, 0.016], [0.312, 0.008], [0.32, 0]], 0, 0, 0, 48), 0, Math.PI / 2)
    k.use('stoff', '#e58f6f'); k.pillow(0.1, 0.03, 0.2, 0.33, 0.81, 0); k.use('keramik', '#8fb8a8'); k.cyl(0.03, 0.03, 0.12, -0.32, 0.81, -0.05)
  },
  toilette: (k) => {
    k.use('keramik', WHITE); k.box(0.38, 0.38, 0.17, 0, 0.4, -0.24, 0.035); k.box(0.4, 0.035, 0.19, 0, 0.77, -0.24, 0.015)
    k.at(0, 0, 0.06, () => { const q = new Kit(); q.use('keramik', WHITE); q.lathe([[0, 0], [0.12, 0], [0.11, 0.12], [0.19, 0.36], [0.2, 0.4], [0.13, 0.4], [0, 0.25]], 0, 0, 0, 36); q.use('holz', '#b98a5e'); q.lathe([[0.125, 0.402], [0.2, 0.402], [0.206, 0.413], [0.2, 0.424], [0.125, 0.424], [0.12, 0.413], [0.125, 0.402]], 0, 0, 0, 36); for (const p of q.finish()) { k.use(p.mat, p.mat === 'holz' ? '#b98a5e' : WHITE); k.put(p.geo.scale(1, 1, 1.32)) } })
    k.box(0.24, 0.3, 0.2, 0, 0.05, -0.2, 0.05); k.use('metall', STEEL); k.cyl(0.025, 0.025, 0.012, 0, 0.805, -0.24)
  },
  dusche: (k, c) => {
    k.use('keramik', WHITE); k.box(0.95, 0.08, 0.95, 0, 0, 0, 0.02); k.use('metall', STEEL); k.cyl(0.05, 0.05, 0.004, 0, 0.081, 0)
    k.use('glas', '#fff'); k.box(0.92, 1.9, 0.012, 0, 0.09, 0.46, 0); k.box(0.012, 1.9, 0.92, 0.46, 0.09, 0, 0)
    k.use('metall', c); for (const [x, z] of [[-0.46, 0.46], [0.46, 0.46], [0.46, -0.46]]) k.box(0.022, 1.94, 0.022, x, 0.08, z, 0.004); k.box(0.94, 0.022, 0.022, 0, 2.0, 0.46, 0.004); k.box(0.022, 0.022, 0.94, 0.46, 2.0, 0, 0.004)
    k.tube([[-0.1, 1.05, -0.45], [-0.1, 2.02, -0.45], [-0.1, 2.08, -0.38], [-0.1, 2.08, -0.12]], 0.012, 30); k.cyl(0.13, 0.13, 0.014, -0.1, 2.05, -0.1, 32); k.at(-0.1, 1.1, -0.43, () => k.cyl(0.05, 0.05, 0.03), 0, Math.PI / 2)
  },
  pflanze: (k, c) => {
    plantPot(k, c, 0.2, 0.36)
    for (const i of range(15)) k.at(0, 0.3, 0, () => {
      const h = 0.35 + 0.62 * hash(i, 8), t = 0.12 + 0.2 * hash(i, 9)
      k.use('blatt', '#4f7f43'); k.tube([[0, 0, 0], [0, h * 0.6, t * 0.3], [0, h, t]], 0.007, 10)
      k.use('blatt', i % 3 ? '#4d8f50' : '#74ad5a'); k.at(0, h, t, () => k.leaf(0.34, 0.24, 0.2), 0, 0.15)
    }, i * 2.4)
  },
  blume: (k, c) => { plantPot(k, c, 0.075, 0.12); k.at(0, 0.1, 0, () => { for (const i of range(18)) { k.use('blatt', i % 2 ? '#5e9550' : '#86b862'); k.at(0, 0, 0, () => k.leaf(0.12 + 0.1 * hash(i, 1), 0.05, 0.04), i * 2.4, -0.7 * hash(i, 2)) } }) },
  vase: (k, c) => { k.use('keramik', c); k.lathe([[0, 0], [0.045, 0], [0.075, 0.07], [0.055, 0.14], [0.03, 0.18], [0.042, 0.205], [0.034, 0.205], [0.022, 0.18], [0, 0.14]]); k.at(0, 0.12, 0, () => bouquet(k, 9, 0.3, 0.11, 0.055, 5)) },
  tischlampe: (k, c) => { k.use('keramik', '#4f7f8b'); k.lathe([[0, 0], [0.06, 0], [0.065, 0.02], [0.075, 0.09], [0.03, 0.17], [0.012, 0.2], [0.012, 0.28], [0, 0.28]]); k.use('licht', '#fff0cc'); k.ball(0.028, 0.034, 0.028, 0, 0.31, 0, 12); lampShade(k, c, 0.25, 0.14, 0.18) },
  buecher: (k, c) => { for (const [i, q] of [c, '#efe4cf', '#3f5a6b'].entries()) k.at(-0.04, i * 0.032, 0, () => { k.use('lack', q); k.box(0.24 - i * 0.02, 0.03, 0.17, 0, 0, 0, 0.004); k.use('matt', WHITE); k.box(0.235 - i * 0.02, 0.022, 0.165, 0.005, 0.004, 0.004, 0) }, 0.2 * (i - 1)); k.use('keramik', '#f0c860'); k.lathe([[0, 0], [0.032, 0], [0.036, 0.075], [0.031, 0.075], [0.028, 0.012], [0, 0.012]], 0.125, 0, 0.04); k.at(0.162, 0.038, 0.04, () => k.lathe([[0.02, 0], [0.024, 0.004], [0.02, 0.008], [0.016, 0.004], [0.02, 0]], 0, 0, 0, 16), 0, Math.PI / 2); k.use('lack', '#4a2c1c'); k.cyl(0.03, 0.03, 0.002, 0.125, 0.062, 0.04) },
  katze: (k, c) => {
    k.use('stoff', c); k.ball(0.17, 0.1, 0.14, 0, 0.095, 0, 24); k.ball(0.1, 0.09, 0.09, -0.1, 0.1, 0.02, 20); k.ball(0.074, 0.064, 0.066, 0.12, 0.12, 0.09, 20)
    for (const s of [-1, 1]) k.at(0.12 + s * 0.04, 0.165, 0.085, () => k.lathe([[0.026, 0], [0.014, 0.028], [0, 0.045]], 0, 0, 0, 12), 0, 0, s * -0.25)
    k.tube([[-0.16, 0.05, -0.04], [-0.18, 0.045, 0.09], [-0.07, 0.04, 0.16], [0.05, 0.04, 0.165]], 0.024, 32); k.ball(0.024, 0.024, 0.024, 0.05, 0.04, 0.165, 10); k.ball(0.045, 0.024, 0.03, 0.09, 0.03, 0.13, 12)
    k.use('stoff', shade(c, 1.5)); k.ball(0.03, 0.022, 0.016, 0.122, 0.105, 0.148, 12); k.use('lack', '#e58f8f'); k.ball(0.007, 0.005, 0.004, 0.122, 0.114, 0.163, 8)
    k.use('lack', '#2a201d'); for (const s of [-1, 1]) k.tube([[0.122 + s * 0.02, 0.13, 0.15], [0.122 + s * 0.03, 0.126, 0.148], [0.122 + s * 0.041, 0.131, 0.141]], 0.0022, 8)
  },
  bild: (k, c) => {
    k.use('holz', OAK); for (const s of [-1, 1]) { k.box(1, 0.045, 0.04, 0, s > 0 ? 0.705 : 0, -0.03, 0.008); k.box(0.045, 0.75, 0.04, s * 0.4775, 0, -0.03, 0.008) }
    k.use('matt', CREAM); k.box(0.92, 0.67, 0.012, 0, 0.04, -0.04, 0)
    const p = (col: string, w: number, h: number, x: number, y: number, z: number) => { k.use('matt', col); k.box(w, h, 0.002, x, y, -0.031 + z * 0.002, 0) }
    p('#f7dcc0', 0.78, 0.53, 0, 0.11, 0); p(c, 0.78, 0.2, 0, 0.11, 1)
    k.use('matt', '#f2b84f'); k.at(0.16, 0.44, -0.028, () => k.cyl(0.085, 0.085, 0.002, 0, 0, 0, 32), 0, Math.PI / 2)
    k.use('matt', shade(c, 0.6)); k.at(-0.17, 0.12, -0.026, () => k.lathe([[0.2, 0], [0.13, 0.12], [0.05, 0.22], [0, 0.24]].map(([a, b]) => [a, b] as [number, number]), 0, 0, 0, 3), 0, 0, 0, 0.001)
    k.at(-0.17, 0.27, -0.026, () => k.cyl(0.15, 0.15, 0.002, 0, 0, 0, 3), 0, Math.PI / 2); p('#fff7e8', 0.16, 0.018, 0.14, 0.24, 3); p('#fff7e8', 0.1, 0.014, 0.05, 0.19, 3)
  },
  uhr: (k, c) => k.at(0, 0.225, -0.04, () => {
    k.use('holz', c); k.at(0, 0, 0, () => k.lathe([[0, -0.01], [0.225, -0.01], [0.225, 0.03], [0.205, 0.04], [0.195, 0.02], [0, 0.02]], 0, 0, 0, 48), 0, Math.PI / 2)
    k.use('keramik', CREAM); k.at(0, 0, 0.02, () => k.cyl(0.196, 0.196, 0.003, 0, 0, 0, 48), 0, Math.PI / 2)
    k.use('lack', IRON); for (const i of range(12)) k.at(0, 0, 0.026, () => k.box(i % 3 ? 0.007 : 0.014, 0.03, 0.003, 0, 0.15, 0, 0), 0, 0, i * 0.5236)
    k.at(0, 0, 0.029, () => k.box(0.012, 0.11, 0.003, 0, -0.01, 0, 0), 0, 0, 0.9); k.at(0, 0, 0.031, () => k.box(0.009, 0.155, 0.003, 0, -0.015, 0, 0), 0, 0, -1.05); k.use('metall', BRASS); k.ball(0.012, 0.012, 0.006, 0, 0, 0.034, 10)
  }),
  wandregal: (k, c) => {
    k.use('holz', c); k.box(1, 0.032, 0.23, 0, 0.05, -0.01, 0.01); k.use('metall', IRON); for (const s of [-1, 1]) { k.rod([s * 0.38, 0.0, -0.11], [s * 0.38, 0.05, 0.07], 0.007); k.rod([s * 0.38, 0, -0.115], [s * 0.38, 0.1, -0.115], 0.007) }
    k.at(-0.24, 0.082, -0.01, () => books(k, 0.36, 0.26, 0.18, 21)); k.at(0.1, 0.082, 0, () => MODELS.blume(k, '#f4efe6'), 0, 0, 0, 0.9); k.use('keramik', '#d9795d'); k.lathe([[0, 0], [0.04, 0], [0.055, 0.05], [0.02, 0.11], [0.028, 0.14], [0.02, 0.14], [0, 0.1]], 0.34, 0.082, 0)
  },
  wandlampe: (k, c) => { k.use('metall', BRASS); k.at(0, 0.14, -0.12, () => k.cyl(0.05, 0.05, 0.014), 0, Math.PI / 2); k.tube([[0, 0.14, -0.11], [0, 0.12, -0.03], [0, 0.15, 0.01], [0, 0.2, 0.01]], 0.008, 20); k.use('licht', '#fff0cc'); k.ball(0.028, 0.035, 0.028, 0, 0.23, 0.01, 12); k.at(0, 0, 0.01, () => lampShade(k, c, 0.17, 0.11, 0.16)) },
  theke: (k, c) => {
    k.use('lack', c); k.box(1.66, 0.92, 0.56, 0, 0.05, 0, 0.02); k.use('matt', '#3a302a'); k.box(1.6, 0.06, 0.5, 0, 0, 0, 0)
    for (const i of range(9)) { k.use('lack', shade(c, i % 2 ? 1.12 : 0.92)); k.box(0.165, 0.76, 0.02, -0.72 + i * 0.18, 0.12, 0.285, 0.009) }
    k.use('holz', '#c99b68'); k.box(1.72, 0.05, 0.66, 0, 0.97, 0, 0.018)
    k.at(0.42, 1.02, -0.04, () => {
      k.use('metall', BRASS); k.box(0.36, 0.11, 0.32, 0, 0, 0, 0.02); k.at(0, 0.1, -0.03, () => k.box(0.34, 0.17, 0.16, 0, 0, 0, 0.03), 0, 0.28); k.use('keramik', '#26312f'); k.at(0, 0.2, 0.1, () => k.box(0.26, 0.07, 0.01, 0, 0, 0, 0.004), 0, 0.0)
      k.use('keramik', CREAM); for (const i of range(4)) for (const j of range(3)) k.at(-0.09 + i * 0.06, 0.12 + j * 0.045, -0.14 - j * 0.004, () => k.cyl(0.018, 0.018, 0.02, 0, 0, 0, 12), 0, -Math.PI / 2)
    })
    k.at(-0.55, 1.02, 0.06, () => { k.use('keramik', WHITE); k.lathe([[0, 0], [0.05, 0], [0.02, 0.02], [0.02, 0.07], [0.14, 0.09], [0.145, 0.1], [0, 0.095]]); for (const i of range(6)) { k.use('matt', ['#c98743', '#a9683a'][i % 2]); k.ball(0.036, 0.018, 0.036, Math.sin(i * 1.047) * 0.08, 0.112, Math.cos(i * 1.047) * 0.08, 12) } })
    k.use('glas', '#fff'); k.at(-0.55, 1.12, 0.06, () => k.lathe([[0.14, 0], [0.14, 0.05], [0.1, 0.12], [0, 0.145]])); k.use('metall', BRASS); k.ball(0.014, 0.014, 0.014, -0.55, 1.275, 0.06, 10)
    k.lathe([[0, 0], [0.04, 0], [0.042, 0.01], [0.03, 0.03], [0.006, 0.042], [0.006, 0.052], [0, 0.054]], 0.05, 1.02, 0.18)
  },
  vitrine: (k, c) => {
    k.use('holz', c); k.box(1.4, 0.56, 0.6, 0, 0.05, 0, 0.02); k.use('matt', '#3a302a'); k.box(1.34, 0.06, 0.54, 0, 0, 0, 0); for (const i of range(3)) { k.use('holz', shade(c, 0.85)); k.box(0.42, 0.42, 0.012, -0.46 + i * 0.46, 0.12, 0.302, 0.005) }
    k.use('keramik', WHITE); k.box(1.36, 0.02, 0.56, 0, 0.62, 0, 0.005); k.use('glas', '#fff'); k.box(1.32, 0.008, 0.38, 0, 0.92, -0.06, 0)
    k.box(1.38, 0.62, 0.008, 0, 0.64, 0.285, 0); for (const s of [-1, 1]) k.box(0.008, 0.62, 0.56, s * 0.686, 0.64, 0, 0); k.use('metall', BRASS); for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.02, 0.64, 0.02, x * 0.69, 0.63, z * 0.285, 0.003); k.box(1.4, 0.025, 0.6, 0, 1.265, 0, 0.008)
    k.use('licht', '#ffe2ad'); k.box(1.3, 0.012, 0.03, 0, 1.25, 0.2, 0)
    for (const i of range(4)) cake(k, -0.48 + i * 0.32, 0.64, 0.04, i); for (const i of range(9)) { const x = -0.56 + i * 0.14; if (i % 3 === 0) { k.use('lack', '#c98743'); k.at(x, 0.955, -0.06, () => k.lathe([[0.022, 0], [0.045, 0.012], [0.05, 0.03], [0.035, 0.045], [0.02, 0.03], [0.022, 0]])) ; k.use('lack', '#f7b8c6'); k.lathe([[0.02, 0.98], [0.045, 0.975], [0.047, 0.985], [0.033, 0.997], [0.02, 0.984]], x, -0.0, -0.06) } else { k.use('matt', '#d08a42'); k.at(x, 0.955, -0.06, () => k.tube([[-0.045, 0, 0.02], [-0.02, 0, -0.015], [0.02, 0, -0.015], [0.045, 0, 0.02]], 0.018, 16), i) } }
  },
  brotregal: (k, c) => {
    const ys = shelf(k, c, 1.3, 1.9, 0.46, 4)
    ys.forEach((y, j) => { if (j === 0) { for (const s of [-0.32, 0.32]) k.at(s, y, 0, () => { crate(k, 0.5, 0.36); for (const i of range(6)) loaf(k, -0.18 + i * 0.07, 0.06, 0, 0.15, 0.035, 1.4) }) } else if (j === 3) for (const i of range(4)) loaf(k, -0.45 + i * 0.3, y, 0.02, 0.115, 0.078, 0.2) ; else for (const i of range(7)) loaf(k, -0.5 + i * 0.165, y, 0.02, j === 1 ? 0.16 : 0.07, j === 1 ? 0.045 : 0.05, j === 1 ? 1.45 : i) })
    k.use('lack', '#33403b'); k.box(0.7, 0.2, 0.02, 0, 1.68, 0.24, 0.006); k.use('matt', CREAM); for (const i of range(3)) k.box(0.4 - i * 0.08, 0.012, 0.003, 0, 1.82 - i * 0.045, 0.251, 0)
  },
  warenregal: (k, c) => {
    const ys = shelf(k, c, 1.3, 1.75, 0.43, 4)
    ys.forEach((y, j) => { for (const i of range(9)) { const x = -0.53 + i * 0.132, col = BOOKS[(i * 3 + j * 5) % 8]; const t = (i + j) % 3
      if (t === 0) { k.use('glas', '#fff'); k.cyl(0.045, 0.045, 0.13, x, y, 0.08, 18); k.use('lack', col); k.cyl(0.04, 0.04, 0.1, x, y + 0.006, 0.08, 16); k.use('metall', BRASS); k.cyl(0.047, 0.047, 0.022, x, y + 0.13, 0.08, 18) }
      else if (t === 1) { k.use('lack', col); k.lathe([[0, 0], [0.036, 0], [0.036, 0.14], [0.012, 0.19], [0.012, 0.24], [0, 0.24]], x, y, 0.06, 18); k.use('matt', CREAM); k.lathe([[0.037, 0.04], [0.037, 0.105]], x, y, 0.06, 18) }
      else { k.use('lack', col); k.box(0.1, 0.2, 0.07, x, y, 0.06, 0.006); k.use('matt', CREAM); k.box(0.07, 0.07, 0.002, x, y + 0.08, 0.096, 0) } } })
  },
  kleiderstange: (k, c) => {
    k.use('metall', c); for (const s of [-1, 1]) { k.rod([s * 0.62, 0.02, 0], [s * 0.62, 1.5, 0], 0.014); k.rod([s * 0.62, 0.02, -0.25], [s * 0.62, 0.02, 0.25], 0.014) } k.rod([-0.66, 1.5, 0], [0.66, 1.5, 0], 0.014); k.rod([-0.62, 0.22, 0], [0.62, 0.22, 0], 0.01)
    const col = ['#d9795d', '#f3ede0', '#3f8f8b', '#f0c052', '#5a74b4', '#c0597f', '#2f4858', '#a3b07a', '#e79fb0']
    for (const i of range(9)) k.at(-0.5 + i * 0.125, 1.38, 0, () => { k.use('metall', STEEL); k.tube([[0, 0.02, 0], [0, 0.09, 0], [0, 0.125, 0.018], [0, 0.135, 0]], 0.004, 14); k.at(0, -0.36, 0, () => cloth(k, 0, 0, col[i], i % 3 ? 0.62 : 0.86, 0), Math.PI / 2 + 0.12 * (hash(i, 2) - 0.5)) })
    k.use('holz', OAK); k.box(1.2, 0.02, 0.3, 0, 0.12, 0, 0.006); for (const i of range(3)) { k.use('lack', ['#c94f44', '#30353b', '#e2b04a'][i]); for (const s of [-1, 1]) k.at(-0.4 + i * 0.4 + s * 0.05, 0.14, 0.02, () => { k.ball(0.036, 0.034, 0.1, 0, 0.032, 0, 14) }) }
  },
  puppe: (k, c) => {
    k.use('metall', BRASS); k.cyl(0.18, 0.19, 0.016, 0, 0, 0, 36); k.cyl(0.013, 0.013, 0.8, 0, 0, 0)
    const s = (pts: [number, number][], z: number, mat: 'stoff' | 'lack', col: string) => { const q = new Kit(); q.use(mat, col); q.lathe(pts, 0, 0, 0, 36); for (const p of q.finish()) { k.use(mat, col); k.put(p.geo.scale(1, 1, z)) } }
    s([[0.235, 0.62], [0.2, 0.78], [0.165, 0.95], [0.13, 1.08], [0.15, 1.2], [0.185, 1.32], [0.17, 1.42], [0.06, 1.47]], 0.72, 'stoff', c); s([[0.06, 1.46], [0.05, 1.5], [0.052, 1.54], [0, 1.555]], 1, 'lack', CREAM)
    k.use('holz', OAK); k.lathe([[0.02, 1.55], [0.035, 1.57], [0.012, 1.6], [0.025, 1.63], [0, 1.65]]); k.use('lack', DARK); k.at(0, 1.075, 0, () => { const q = new Kit(); q.lathe([[0.137, -0.018], [0.137, 0.018]], 0, 0, 0, 36); for (const p of q.finish()) k.put(p.geo.scale(1, 1, 0.75)) })
    k.use('stoff', shade(c, 1.5)); k.at(0.02, 1.4, 0.09, () => k.tube([[-0.13, 0.06, -0.08], [-0.06, 0, 0.03], [0.02, -0.02, 0.045], [0.12, 0.05, -0.06]], 0.026, 24)); k.pillow(0.07, 0.03, 0.3, 0, 0, 0); k.at(0.03, 1.24, 0.135, () => k.pillow(0.075, 0.03, 0.28, 0, 0, 0, 0.4), 0, Math.PI / 2)
  },
  blumenstand: (k, c) => {
    for (const [i, y] of [0.12, 0.42, 0.72].entries()) { k.use('holz', c); k.box(1.3, 0.03, 0.26, 0, y, 0.24 - i * 0.24, 0.008); for (const s of [-1, 1]) { k.use('holzv', c); k.box(0.035, y, 0.05, s * 0.6, 0, 0.24 - i * 0.24, 0.005) }
      for (const j of range(4)) k.at(-0.48 + j * 0.32, y + 0.03, 0.24 - i * 0.24, () => { k.use('metall', '#a9b8ba'); k.lathe([[0, 0], [0.07, 0], [0.095, 0.17], [0.1, 0.175], [0.09, 0.17], [0, 0.13]]); k.at(0, 0.05, 0, () => bouquet(k, 11, 0.32, 0.13, 0.06, i * 4 + j)) }) }
  },
  obststand: (k, c) => {
    k.use('holzv', c); for (const s of [-1, 1]) { k.box(0.05, 0.62, 0.05, s * 0.64, 0, 0.32, 0.008); k.box(0.05, 1.02, 0.05, s * 0.64, 0, -0.34, 0.008) } k.use('holz', c); k.box(1.32, 0.05, 0.04, 0, 0.5, 0.33, 0.006)
    for (const j of range(2)) for (const i of range(3)) k.at(-0.43 + i * 0.43, 0.58 + j * 0.17, 0.17 - j * 0.38, () => fruitCrate(k, 0.41, 0.36, i + j * 3), 0, 0.32)
    k.use('lack', '#33403b'); for (const i of range(3)) k.at(-0.43 + i * 0.43, 0.55, 0.37, () => k.box(0.13, 0.08, 0.008, 0, 0, 0, 0.003), 0, -0.2)
  },
  buchtisch: (k, c) => {
    doubleTop(k, c, 1.3, 0.8, 0.75); k.use('holzv', c); legs4(k, 1.14, 0.64, 0.66, 0.03, 0.01)
    for (const i of range(4)) for (const j of range(2)) k.at(-0.46 + i * 0.31, 0.75, -0.19 + j * 0.36, () => { const n = 2 + Math.floor(hash(i, j, 3) * 4); for (const q of range(n)) { k.use('lack', BOOKS[(i * 3 + j + q * (q % 2)) % 8]); k.at(0, q * 0.03, 0, () => k.box(0.17, 0.028, 0.24, 0, 0, 0, 0.003), 0.12 * (hash(i, j, q) - 0.5)) } k.use('matt', CREAM); k.box(0.1, 0.002, 0.05, 0, n * 0.03, -0.03, 0); if (i % 2 === j) { k.use('lack', BOOKS[(i + 5) % 8]); k.at(0, n * 0.03, 0, () => k.box(0.16, 0.23, 0.024, 0, 0, 0, 0.003), 0, -0.25) } })
  },
  eistheke: (k, c) => {
    k.use('lack', c); k.box(1.5, 0.82, 0.68, 0, 0.05, 0, 0.05); k.use('matt', '#3a302a'); k.box(1.4, 0.06, 0.58, 0, 0, 0, 0); k.use('keramik', WHITE); k.box(1.52, 0.05, 0.7, 0, 0.86, 0, 0.02); for (const i of range(7)) { k.use('keramik', i % 2 ? WHITE : shade(c, 0.85)); k.box(0.2, 0.5, 0.012, -0.63 + i * 0.21, 0.18, 0.341, 0.005) }
    const ice = ['#f7b8c6', '#6b3f2a', '#fdf3df', '#bfe3c8', '#f2cc5c', '#c98ac0', '#f09a5a', '#9fd0e8']
    for (const i of range(4)) for (const j of range(2)) k.at(-0.525 + i * 0.35, 0.905, -0.15 + j * 0.3, () => { k.use('metall', STEEL); k.box(0.32, 0.02, 0.27, 0, 0, 0, 0.006); k.use('matt', ice[i + j * 4]); for (const q of range(5)) k.ball(0.075, 0.05, 0.08, (hash(q, i, j) - 0.5) * 0.16, 0.035, (hash(q, j, i, 2) - 0.5) * 0.11, 14) })
    k.use('glas', '#fff'); k.at(0, 0.91, 0.32, () => k.box(1.46, 0.32, 0.008, 0, 0, 0, 0), 0, -0.45); for (const i of range(3)) { k.use('matt', '#d79a52'); k.at(-0.6 + i * 0.09, 1.0, -0.3, () => k.lathe([[0, 0], [0.035, 0.12], [0, 0.12]], 0, 0, 0, 16)); k.use('matt', ice[i]); k.ball(0.04, 0.038, 0.04, -0.6 + i * 0.09, 1.145, -0.3, 14) }
  },
  spielzeug: (k, c) => {
    const ys = shelf(k, c, 1.3, 1.6, 0.43, 3); const at = (x: number, j: number, f: () => void, s = 1, ry = 0) => k.at(x, ys[j], 0.04, f, ry, 0, 0, s)
    at(-0.42, 1, () => teddy(k, '#b07a48', 1.2)); at(0.45, 2, () => teddy(k, '#e6d2ae', 1.05), 1, -0.3); at(-0.05, 0, () => teddy(k, '#8c8f94', 1.3))
    at(0.02, 1, () => { k.use('lack', '#d9483b'); k.box(0.3, 0.08, 0.11, 0, 0.05, 0, 0.02); k.cyl(0.04, 0.04, 0.09, 0.09, 0.12, 0); k.box(0.1, 0.13, 0.11, -0.09, 0.12, 0, 0.015); k.use('lack', '#30353b'); for (const x of [-0.1, 0, 0.1]) for (const z of [-1, 1]) k.at(x, 0.04, z * 0.06, () => k.cyl(0.04, 0.04, 0.015, 0, -0.007, 0), 0, Math.PI / 2); k.use('metall', BRASS); k.cyl(0.024, 0.016, 0.05, 0.1, 0.2, 0) })
    for (const i of range(6)) at(0.36 + (i % 3) * 0.095 + (i === 5 ? -0.05 : 0), 1, () => { k.use('lack', ['#e0b04c', '#3f8fb0', '#d9483b', '#6aa05a'][i % 4]); k.at(0, i > 2 ? 0.09 : 0, 0, () => k.box(0.085, 0.085, 0.085, 0, 0, 0, 0.009), i * 0.2) })
    at(-0.42, 0, () => { k.use('lack', '#3f8fb0'); k.ball(0.13, 0.13, 0.13, 0, 0.13, 0, 24); k.use('lack', '#ffe28a'); k.lathe([[0.131, 0.1], [0.1315, 0.13], [0.131, 0.16]], 0, 0, 0, 32) }); at(0.4, 0, () => { for (const [i, r] of [0.11, 0.095, 0.08, 0.062, 0.045].entries()) { k.use('lack', ['#d9483b', '#f08a2c', '#f0cf3e', '#6aa05a', '#3f8fb0'][i]); k.lathe([[0.02, 0], [r, 0], [r + 0.012, 0.022], [r, 0.045], [0.02, 0.045]], 0, i * 0.046, 0) } k.ball(0.03, 0.03, 0.03, 0, 0.255, 0, 14) })
    at(-0.3, 2, () => { k.use('holz', OAK); k.box(0.26, 0.03, 0.12, 0, 0.02, 0, 0.01); k.use('stoff', CREAM); k.ball(0.09, 0.055, 0.05, 0, 0.15, 0, 16); k.at(0.09, 0.2, 0, () => k.ball(0.05, 0.034, 0.03, 0.02, 0.02, 0, 14), 0, 0, 0.7); for (const x of [-0.05, 0.05]) for (const z of [-0.03, 0.03]) k.rod([x * 1.6, 0.04, z], [x, 0.13, z], 0.011); k.use('stoff', '#c94f44'); k.box(0.07, 0.012, 0.09, -0.01, 0.2, 0, 0.005) }); at(0.08, 2, () => { k.use('lack', '#6b9fc4'); k.box(0.2, 0.2, 0.2, 0, 0, 0, 0.012); k.use('lack', '#f0c052'); k.box(0.205, 0.03, 0.03, 0, 0.2, 0, 0.006); k.box(0.204, 0.204, 0.03, 0, -0.001, 0, 0.003) })
  },
  bistro: (k, c) => { k.use('metall', IRON); k.lathe([[0, 0], [0.2, 0], [0.2, 0.014], [0.03, 0.04], [0.018, 0.1], [0.018, 0.71], [0.06, 0.72], [0, 0.72]]); k.use('keramik', c); k.lathe([[0, 0.72], [0.34, 0.72], [0.35, 0.735], [0.34, 0.75], [0, 0.75]], 0, 0, 0, 48); k.use('metall', BRASS); k.lathe([[0.348, 0.726], [0.354, 0.735], [0.348, 0.744]], 0, 0, 0, 48) },
}

const cache = new Map<string, Part[]>()
export const hasModel = (id: string) => id in MODELS
export function model(id: string, col: number): Part[] {
  const key = `${id}|${col}`
  let p = cache.get(key)
  if (!p) {
    const k = new Kit()
    MODELS[id](k, furniture(id)!.colors[col] ?? furniture(id)!.colors[0])
    p = k.finish()
    for (const q of p) { q.geo.computeBoundingBox(); q.geo.computeBoundingSphere() }
    cache.set(key, p)
  }
  return p
}
