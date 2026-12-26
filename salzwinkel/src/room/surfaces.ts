import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { hash } from '../core/hash'
/** Tapeten und Böden, im Code gemalt. Eine Kachel = 2 m Wand bzw. 2 m Boden. */
type Draw = (g: CanvasRenderingContext2D, S: number) => void
const fill = (g: CanvasRenderingContext2D, c: string, S: number) => { g.fillStyle = c; g.fillRect(0, 0, S, S) }
const plaster = (c: string): Draw => (g, S) => {
  fill(g, c, S)
  for (let i = 0; i < 420; i++) { g.fillStyle = i % 2 ? '#ffffff07' : '#5a3a1a04'; const r = 20 + 70 * hash(i, 1); g.beginPath(); g.ellipse(hash(i, 2) * S, hash(i, 3) * S, r, r * 0.5, hash(i, 4) * 3, 0, 7); g.fill() }
}
const planks = (cols: string[]): Draw => (g, S) => {
  const n = 8
  for (let i = 0; i < n; i++) {
    const cut = hash(i, 5) * S
    for (const s of [0, 1]) {
      g.fillStyle = cols[Math.floor(hash(i, s, 6) * cols.length)]
      g.fillRect(s ? cut : 0, (i * S) / n, s ? S - cut : cut, S / n)
    }
    for (let k = 0; k < 26; k++) { g.strokeStyle = k % 3 ? '#2a150812' : '#ffffff14'; g.lineWidth = 1 + 2 * hash(i, k); const y = ((i + 0.05 + 0.9 * hash(i, k, 2)) * S) / n; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(S * 0.3, y + 5 * (hash(i, k, 3) - 0.5), S * 0.7, y + 5 * (hash(i, k, 4) - 0.5), S, y); g.stroke() }
    g.fillStyle = '#1a0c0466'; g.fillRect(0, (i * S) / n, S, 2.5); g.fillRect(cut, (i * S) / n, 2.5, S / n)
  }
}
const checker = (a: string, b: string, n: number): Draw => (g, S) => {
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = (i + j) % 2 ? a : b; g.fillRect((i * S) / n, (j * S) / n, S / n, S / n); g.fillStyle = `rgba(0,0,0,${0.05 * hash(i, j)})`; g.fillRect((i * S) / n, (j * S) / n, S / n, S / n) }
  g.strokeStyle = '#00000022'; g.lineWidth = 3
  for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo((i * S) / n, 0); g.lineTo((i * S) / n, S); g.moveTo(0, (i * S) / n); g.lineTo(S, (i * S) / n); g.stroke() }
}
const WALLP: Draw[] = [
  plaster('#f5ecdd'), plaster('#a9bd9f'), plaster('#d99a78'),
  (g, S) => { fill(g, '#f7ead2', S); for (let i = 0; i < 8; i++) { g.fillStyle = '#e6b8a2'; g.fillRect((i * S) / 8, 0, S / 16, S); g.fillStyle = '#c98a72'; g.fillRect((i * S) / 8 + S / 16 + 5, 0, 2, S) } },
  (g, S) => { fill(g, '#dfe8d6', S); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.save(); g.translate(((i + 0.5 + (j % 2) * 0.5) * S) / 4 % S, ((j + 0.5) * S) / 4); g.rotate((hash(i, j) - 0.5) * 0.9); for (const q of [-2, -1, 0, 1, 2]) for (const s of [-1, 1]) { g.fillStyle = (q + s) % 2 ? '#6f9a74' : '#8fb58a'; g.beginPath(); g.ellipse(s * 17, q * 19, 19, 7.5, s * -0.6, 0, 7); g.fill() } g.strokeStyle = '#56805d'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -48); g.lineTo(0, 54); g.stroke(); g.restore() } },
  (g, S) => { fill(g, '#eee3d0', S); g.fillStyle = '#7fa3a1'; g.fillRect(0, S * 0.0, S, S * 0.42); g.fillStyle = '#f7f1e4'; g.fillRect(0, S * 0.55, S, S * 0.45); for (let i = 0; i < 6; i++) { g.fillStyle = '#00000018'; g.fillRect(((i + 0.14) * S) / 6, S * 0.61, S / 6.9, S * 0.3); g.fillStyle = '#fbf7ee'; g.fillRect(((i + 0.14) * S) / 6 + 4, S * 0.61 + 4, S / 6.9 - 4, S * 0.3 - 4) } g.fillStyle = '#7fa3a1'; g.fillRect(0, 0, S, S * 0.52); g.fillStyle = '#d9cbb0'; g.fillRect(0, S * 0.525, S, 7) },
  (g, S) => { fill(g, '#cfd8d4', S); const n = 10; for (let i = 0; i < n; i++) for (let j = 0; j < n * 2; j++) { const v = Math.floor(236 + 16 * hash(i, j)); g.fillStyle = `rgb(${v - 8},${v},${v - 3})`; const o = j % 2 ? 0.5 : 0; for (const w of [0, n]) g.fillRect(((i + o - w) * S) / n + 1.5, (j * S) / n / 2 + 1.5, S / n - 3, S / n / 2 - 3) } },
  (g, S) => { plaster('#33475f')(g, S); for (let i = 0; i < 26; i++) { g.fillStyle = '#e8c87a'; const x = hash(i, 1) * S, y = hash(i, 2) * S, r = 2 + 4 * hash(i, 3); g.beginPath(); for (let k = 0; k < 8; k++) g.lineTo(x + Math.sin(k * 0.785) * (k % 2 ? r * 0.4 : r * 1.6), y + Math.cos(k * 0.785) * (k % 2 ? r * 0.4 : r * 1.6)); g.fill() } },
]
const FLOORP: Draw[] = [
  planks(['#cfa06d', '#c79561', '#d8ac7a', '#c08c58']),
  (g, S) => { fill(g, '#a87548', S); const w = S / 8, L = S / 2; for (let c = -1; c < 3; c++) for (let i = -2; i < 14; i++) for (const s of [0, 1]) { g.save(); g.translate((c * S) / 2 + (s ? S / 4 : S / 4), (i * S) / 8); g.rotate(s ? Math.PI / 4 : (Math.PI * 3) / 4); g.fillStyle = ['#b98455', '#c4935f', '#ab7547', '#cf9f6c'][Math.floor(hash(((c + 2) % 2) * 2 + s, (i + 8) % 8) * 4)]; g.fillRect(1.5, s ? -w * 0.71 : 0, L * 0.71, w * 0.71 - 2); g.restore() } },
  checker('#f4efe4', '#5f7f80', 4), checker('#cf8159', '#c4734c', 6),
  (g, S) => { fill(g, '#ece5da', S); const c = ['#c98f74', '#7f9a94', '#d8b77c', '#8a8078', '#f7f3ea', '#b56b57']; for (let i = 0; i < 1500; i++) { g.fillStyle = c[i % 6]; const x = hash(i, 1) * S, y = hash(i, 2) * S, r = 2 + 7 * hash(i, 3) ** 2; g.beginPath(); for (let k = 0; k < 5; k++) g.lineTo(x + Math.sin(k * 1.257 + i) * r * (0.6 + 0.6 * hash(i, k)), y + Math.cos(k * 1.257 + i) * r * (0.6 + 0.6 * hash(i, k, 2))); g.fill() } },
  planks(['#5e3d2a', '#6b4631', '#533524', '#745039']),
]
const cache = new Map<string, HTMLCanvasElement>()
export function swatchCanvas(kind: 'wand' | 'boden', i: number) {
  const k = kind + i
  let c = cache.get(k)
  if (!c) {
    c = document.createElement('canvas')
    c.width = c.height = 768
    ;(kind === 'wand' ? WALLP : FLOORP)[i](c.getContext('2d')!, 768)
    cache.set(k, c)
  }
  return c
}
export function texture(kind: 'wand' | 'boden', i: number) {
  const t = new CanvasTexture(swatchCanvas(kind, i))
  t.colorSpace = SRGBColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  t.anisotropy = 8
  return t
}
