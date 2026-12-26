import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, DynamicDrawUsage, Group, Mesh, MeshBasicMaterial } from 'three'
import { FLOOR, floorY } from '../core/grid'
import type { Hit } from '../core/picking'
import { CORNER_R, type Radii } from '../core/rules'
import { cellEdge } from '../build/shape'
import { aimAt, itemValue, tint, useGame } from '../state/useGame'
import { shopOf } from '../core/shops'
import { city } from '../state/city'
import { NO_REFLECT } from './Water'
import { U } from './env'

/** Zuletzt gezielte Stelle; wird von der Eingabe gesetzt. */
export const aimState: { hit: Hit | null; erase: boolean; dirty: boolean } = { hit: null, erase: false, dirty: true }

const MAX = 36
const R: Radii = [CORNER_R, CORNER_R, CORNER_R, CORNER_R]

/** Vorschau: leuchtender Umriss der Zelle plus zarter Körper, der langsam atmet. */
export function Cursor() {
  const { group, line, body, lineMat, bodyMat } = useMemo(() => {
    const mk = (verts: number) => {
      const g = new BufferGeometry()
      const a = new BufferAttribute(new Float32Array(verts * 3), 3)
      a.setUsage(DynamicDrawUsage)
      g.setAttribute('position', a)
      return g
    }
    const lineMat = new MeshBasicMaterial({ transparent: true, side: DoubleSide, depthWrite: false, fog: false, toneMapped: false })
    const bodyMat = new MeshBasicMaterial({ transparent: true, side: DoubleSide, depthWrite: false, blending: AdditiveBlending, fog: false, toneMapped: false })
    const line = new Mesh(mk(MAX * 4 * 6 * 6 * 2), lineMat)
    const body = new Mesh(mk(MAX * 4 * 6 * 6), bodyMat)
    const group = new Group()
    for (const m of [line, body]) {
      m.frustumCulled = false
      m.layers.set(NO_REFLECT)
      m.renderOrder = 5
      group.add(m)
    }
    return { group, line, body, lineMat, bodyMat }
  }, [])
  const col = useMemo(() => new Color(), [])
  const st = useMemo(() => ({ alpha: 0, sig: '' }), [])

  useFrame((_, dt) => {
    const { photo, menu, tool, color, brush, symmetry, mode, item, villa, shop, room } = useGame.getState()
    const aim = photo || menu || room ? null : aimAt(aimState.hit, aimState.erase)
    const show = !!aim?.ok
    st.alpha += ((show ? 1 : 0) - st.alpha) * (1 - Math.exp(-dt * 16))
    group.visible = st.alpha > 0.01
    const w = aimState.hit
    const cur = U.uCursor.value
    const onWater = w && !photo && !menu && tool !== 'farbe' && tool !== 'abriss' && tool !== 'innen' && tool !== 'laden' ? 1 : 0
    cur.z += (onWater - cur.z) * (1 - Math.exp(-dt * 9))
    if (w) {
      cur.x += (w.point[0] - cur.x) * (1 - Math.exp(-dt * 18))
      cur.y += (w.point[2] - cur.y) * (1 - Math.exp(-dt * 18))
    }
    const pulse = 0.5 + 0.5 * Math.sin(U.uTime.value * 4)
    lineMat.opacity = st.alpha * 0.95
    bodyMat.opacity = st.alpha * (0.13 + pulse * 0.07)
    if (!aim?.ok) return
    const sig = aim.mode + tool + color + mode + item + villa + shop + brush + symmetry + aim.cells.map((c) => `${c.x},${c.y},${c.z}`).join('|')
    if (sig === st.sig) return
    st.sig = sig
    col.set(aim.mode === 'abriss' ? '#ff5a4a' : aim.mode === 'innen' ? '#ffd27a' : aim.mode === 'laden' ? shopOf(shop)!.color : mode === 'goldriff' ? (item === 'villa' ? tint(villa) : '#fff2cf') : tool === 'platz' ? '#fff2cf' : tint(color))
    bodyMat.color.copy(col)
    lineMat.color.set(aim.mode === 'abriss' ? '#ff5a4a' : '#ffffff')

    const lp = line.geometry.attributes.position as BufferAttribute
    const bp = body.geometry.attributes.position as BufferAttribute
    let li = 0
    let bi = 0
    const quad = (at: BufferAttribute, i: number, a: number[], b: number[], c: number[], d: number[]) => {
      for (const p of [a, b, c, a, c, d]) at.setXYZ(i++, p[0], p[1], p[2])
      return i
    }
    for (const c of aim.cells.slice(0, MAX)) {
      const deck = aim.mode === 'bauen' ? (mode === 'goldriff' ? itemValue(item) < 0 && item !== 'fels' : tool === 'platz') : aim.mode !== 'laden' && city.world.get(c.x, c.y, c.z) < 0
      const y0 = floorY(c.y) + 0.045
      const y1 = deck ? y0 + 0.22 : y0 + FLOOR
      const grow = aim.mode === 'bauen' ? 0.02 : 0.09
      for (let d = 0; d < 4; d++) {
        const e = cellEdge(c.x, c.z, d, R).pts
        for (let i = 0; i < e.length - 1; i++) {
          const P = (k: number, o: number, y: number) => [e[k].x + e[k].nx * o, y, e[k].z + e[k].nz * o]
          bi = quad(bp, bi, P(i, grow, y0), P(i + 1, grow, y0), P(i + 1, grow, y1), P(i, grow, y1))
          for (const y of [y0, y1]) li = quad(lp, li, P(i, grow - 0.035, y), P(i + 1, grow - 0.035, y), P(i + 1, grow + 0.04, y), P(i, grow + 0.04, y))
        }
      }
    }
    lp.needsUpdate = bp.needsUpdate = true
    line.geometry.setDrawRange(0, li)
    body.geometry.setDrawRange(0, bi)
  })
  return <primitive object={group} />
}
