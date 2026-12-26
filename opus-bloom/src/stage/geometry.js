import * as THREE from 'three'

// Petal layers, outermost first: [petals, length, half width, angular offset].
// Length and width mirror the tables in shaders.js; they weight the sampling.
const LAYERS = [
  [6, 1.75, 0.85, 0.0],
  [6, 1.6, 0.8, 0.5],
  [5, 1.35, 0.7, 0.2],
  [5, 1.1, 0.6, 0.75],
  [4, 0.85, 0.5, 0.3],
  [3, 0.62, 0.4, 0.9],
  [6, 0.72, 0.24, 0.5], // golden calyx
]
const AMBIENT = 7

const PHI2 = 1.32471795724474602596
const R1 = 1 / PHI2
const R2 = 1 / (PHI2 * PHI2)
const frac = (x) => x - Math.floor(x)

// Same outline as petalWidth() in the shader.
export function petalWidth(v) {
  const s = Math.min(1, v / 0.62)
  const grow = 0.16 + 0.84 * s * s * (3 - 2 * s)
  const cap = Math.max(0, (v - 0.5) / 0.5)
  return grow * Math.sqrt(Math.max(0, 1 - Math.pow(cap, 2.6)))
}

// Inverse CDF so particles are spread evenly over the petal area.
function buildWidthLut(size = 512) {
  const cdf = new Float32Array(size + 1)
  for (let i = 0; i < size; i++) cdf[i + 1] = cdf[i] + petalWidth((i + 0.5) / size)
  const total = cdf[size]
  return (x) => {
    const target = x * total
    let lo = 0
    let hi = size
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (cdf[mid] <= target) lo = mid
      else hi = mid
    }
    return (lo + (target - cdf[lo]) / (cdf[hi] - cdf[lo])) / size
  }
}

function sampleTitle(text) {
  const w = 1400
  const h = 300
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d', { willReadFrequently: true })
  g.font = '800 240px "Helvetica Neue", Helvetica, Arial, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#fff'
  g.fillText(text, w / 2, h / 2, w - 20)
  const px = g.getImageData(0, 0, w, h).data
  const hits = []
  let x0 = w, x1 = 0, y0 = h, y1 = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[(y * w + x) * 4 + 3] < 128) continue
      hits.push(x, y)
      x0 = Math.min(x0, x); x1 = Math.max(x1, x)
      y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    }
  }
  const unit = TITLE_WIDTH / (x1 - x0)
  return { hits, unit, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }
}

export const TITLE_WIDTH = 3.5

export function buildParticles(count) {
  const seed = new Float32Array(count * 4)
  const petal = new Float32Array(count * 4)
  const title = new Float32Array(count * 4)
  const ring = new Float32Array(count * 2)
  const position = new Float32Array(count * 3)

  const petals = []
  let area = 0
  LAYERS.forEach(([n, len, wid, off], layer) => {
    for (let k = 0; k < n; k++) {
      // Slight irregularity keeps the flower from looking machined.
      const wobble = Math.sin(k * 12.9 + layer * 4.7) * 0.1
      const a = len * wid * (layer === 6 ? 1.4 : 1)
      area += a
      petals.push({ layer, az: ((k + off + wobble) / n) * Math.PI * 2, end: area, n: 0 })
    }
  })

  const lut = buildWidthLut()
  const glyphs = sampleTitle('OPUS 5.6')
  const pick = () => (Math.random() * (glyphs.hits.length / 2)) | 0

  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 4; k++) seed[i * 4 + k] = Math.random()

    if (i % 400 === 0) {
      petal[i * 4 + 3] = AMBIENT
    } else {
      const r = Math.random() * area
      const p = petals.find((q) => r <= q.end) ?? petals[petals.length - 1]
      p.n++
      petal[i * 4] = frac(0.5 + p.n * R1) * 2 - 1
      petal[i * 4 + 1] = lut(frac(0.5 + p.n * R2))
      petal[i * 4 + 2] = p.az
      petal[i * 4 + 3] = p.layer
    }

    ring[i * 2] = frac(0.5 + i * R1)
    ring[i * 2 + 1] = frac(0.5 + i * R2)

    const j = pick()
    const x = (glyphs.hits[j * 2] + Math.random() - glyphs.cx) * glyphs.unit
    const y = -(glyphs.hits[j * 2 + 1] + Math.random() - glyphs.cy) * glyphs.unit
    title.set([x, y, (Math.random() - 0.5) * 0.12, Math.random() < 0.3 ? 1 : 0], i * 4)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4))
  geometry.setAttribute('aPetal', new THREE.BufferAttribute(petal, 4))
  geometry.setAttribute('aTitle', new THREE.BufferAttribute(title, 4))
  geometry.setAttribute('aRing', new THREE.BufferAttribute(ring, 2))
  return geometry
}

// 8 x 8 glyph sheet: 0-13 the running phrase, 14-23 a density ramp, 24-63 code.
export function buildGlyphAtlas() {
  const chars = 'opus in bloom ' + ':;ilxsxo%&' + '{}[]()<>=+-*/;:_01&|!?#$abcdefxyz2456789'
  const tw = 48
  const th = 80
  const canvas = document.createElement('canvas')
  canvas.width = tw * 8
  canvas.height = th * 8
  const g = canvas.getContext('2d')
  g.fillStyle = '#000'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.fillStyle = '#fff'
  g.font = '700 70px Menlo, "SF Mono", Consolas, "DejaVu Sans Mono", monospace'
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  for (let i = 0; i < 64; i++) {
    g.fillText(chars[i], (i % 8) * tw + tw / 2, ((i / 8) | 0) * th + 60, tw - 4)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.flipY = false
  texture.generateMipmaps = true
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.magFilter = THREE.LinearFilter
  return texture
}
