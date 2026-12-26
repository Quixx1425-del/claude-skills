import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, Group, Mesh, Sphere, Vector3 } from 'three'
import { CHUNK, buildChunk, chunkKey, chunkOf } from '../build/chunk'
import type { Feature, MeshData } from '../build/MeshBuilder'
import type { Extras } from '../build/shell'
import { toWorld } from '../core/grid'
import { REACH } from '../core/rules'
import { city } from '../state/city'
import { dying, live } from './cityMaterial'
import { U, touchShadows } from './env'

/** Sammelpunkt für animierte Zusatzobjekte (Rauch, Leuchtfeuer, Boote) aller Abschnitte. */
export const extras = {
  helis: [] as Extras['helis'], version: 0, smokes: [] as Extras['smokes'], beacons: [] as Extras['beacons'], boats: [] as Extras['boats'] }
export const cityStats = { triangles: 0, chunks: 0, lastBuildMs: 0 }

interface Chunk { mesh: Mesh; data: MeshData; extras: Extras }

function toGeometry(d: MeshData) {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(d.position, 3))
  g.setAttribute('normal', new BufferAttribute(d.normal, 4, true))
  g.setAttribute('aCol', new BufferAttribute(d.color, 4, true))
  g.setAttribute('aMat', new BufferAttribute(d.mat, 4))
  g.setAttribute('aAnim', new BufferAttribute(d.anim, 4))
  g.setIndex(new BufferAttribute(d.index, 1))
  g.computeBoundingSphere()
  g.boundingSphere!.radius += 0.5
  return g
}

/** Kopiert verschwundene Details in ein eigenes Mesh, das weich zusammenschrumpft. */
function extract(d: MeshData, gone: Feature[], now: number): MeshData {
  const nv = gone.reduce((s, f) => s + f.v1 - f.v0, 0)
  const ni = gone.reduce((s, f) => s + f.i1 - f.i0, 0)
  const o: MeshData = { position: new Float32Array(nv * 3), normal: new Int8Array(nv * 4), color: new Uint8Array(nv * 4), mat: new Float32Array(nv * 4), anim: new Float32Array(nv * 4), index: new Uint32Array(ni), features: [] }
  let v = 0
  let i = 0
  for (const f of gone) {
    o.position.set(d.position.subarray(f.v0 * 3, f.v1 * 3), v * 3)
    o.normal.set(d.normal.subarray(f.v0 * 4, f.v1 * 4), v * 4)
    o.color.set(d.color.subarray(f.v0 * 4, f.v1 * 4), v * 4)
    o.mat.set(d.mat.subarray(f.v0 * 4, f.v1 * 4), v * 4)
    o.anim.set(d.anim.subarray(f.v0 * 4, f.v1 * 4), v * 4)
    for (let k = v; k < v + f.v1 - f.v0; k++) o.anim[k * 4 + 3] = now
    for (let k = f.i0; k < f.i1; k++) o.index[i++] = d.index[k] - f.v0 + v
    v += f.v1 - f.v0
  }
  return o
}

class CityRenderer {
  readonly group = new Group()
  readonly chunks = new Map<string, Chunk>()
  private births = new Map<string, number>()
  private queue = new Set<string>()
  private dead: { mesh: Mesh; until: number }[] = []
  private stagger: { x: number; z: number; start: number } | null = null

  markAll(centre: { x: number; z: number }) {
    this.stagger = { ...centre, start: U.uTime.value + 0.15 }
    const keys = new Set(this.chunks.keys())
    for (const [x, , z] of city.world.toTuples()) keys.add(chunkKey(chunkOf(x), chunkOf(z)))
    const dist = (k: string) => {
      const [a, b] = k.split(',').map(Number)
      return Math.hypot((a + 0.5) * CHUNK - centre.x, (b + 0.5) * CHUNK - centre.z)
    }
    ;[...keys].sort((a, b) => dist(a) - dist(b)).forEach((k) => this.queue.add(k))
  }
  mark(x: number, z: number) {
    for (let cx = chunkOf(x - REACH); cx <= chunkOf(x + REACH); cx++)
      for (let cz = chunkOf(z - REACH); cz <= chunkOf(z + REACH); cz++) this.queue.add(chunkKey(cx, cz))
  }
  /** Direkt betroffene Abschnitte sofort, die übrigen mit Zeitbudget über die nächsten Bilder. */
  flush(budget: number, urgent: string[] = []) {
    const t0 = performance.now()
    let changed = false
    for (const k of urgent) if (this.queue.delete(k)) changed = this.rebuild(k) || changed
    for (const k of this.queue) {
      if (performance.now() - t0 > budget) break
      this.queue.delete(k)
      changed = this.rebuild(k) || changed
    }
    if (!this.queue.size) this.stagger = null
    if (changed) {
      this.collect()
      touchShadows(this.stagger || U.uTime.value < 4 ? 3.5 : 1.4)
      cityStats.lastBuildMs = performance.now() - t0
    }
  }
  private rebuild(key: string): boolean {
    const [cx, cz] = key.split(',').map(Number)
    const now = U.uTime.value
    const old = this.chunks.get(key)
    const st = this.stagger
    const res = buildChunk(city.world, cx, cz, (k, delay, x, z) => {
      let b = this.births.get(k)
      if (b === undefined) {
        b = (st ? Math.max(now, st.start + Math.hypot(x - st.x, z - st.z) * 0.07) : now) + delay
        this.births.set(k, b)
      }
      return b
    })
    const next = new Set(res.mesh.features.map((f) => f.key))
    if (old) {
      const gone = old.data.features.filter((f) => !next.has(f.key))
      gone.forEach((f) => this.births.delete(f.key))
      if (gone.length) {
        const m = this.makeMesh(extract(old.data, gone, now), true)
        this.dead.push({ mesh: m, until: now + 0.3 })
      }
      this.group.remove(old.mesh)
      old.mesh.geometry.dispose()
      this.chunks.delete(key)
    }
    if (!res.mesh.index.length) return !!old
    this.chunks.set(key, { mesh: this.makeMesh(res.mesh, false), data: res.mesh, extras: res.extras })
    return true
  }
  private makeMesh(d: MeshData, isDying: boolean) {
    const m = new Mesh(toGeometry(d), isDying ? dying.material : live.material)
    m.customDepthMaterial = isDying ? dying.depth : live.depth
    m.castShadow = m.receiveShadow = true
    m.matrixAutoUpdate = false
    m.raycast = () => {}
    this.group.add(m)
    return m
  }
  private collect() {
    extras.smokes = []
    extras.beacons = []
    extras.helis = []
    extras.boats = []
    cityStats.triangles = 0
    for (const c of this.chunks.values()) {
      extras.smokes.push(...c.extras.smokes)
      extras.beacons.push(...c.extras.beacons)
      extras.helis.push(...c.extras.helis)
      extras.boats.push(...c.extras.boats)
      cityStats.triangles += c.data.index.length / 3
    }
    cityStats.chunks = this.chunks.size
    extras.version++
  }
  get busy() {
    return this.queue.size > 0
  }
  tick() {
    const now = U.uTime.value
    this.dead = this.dead.filter((d) => {
      if (now < d.until) return true
      this.group.remove(d.mesh)
      d.mesh.geometry.dispose()
      return false
    })
  }
  dispose() {
    for (const c of this.chunks.values()) c.mesh.geometry.dispose()
    for (const d of this.dead) d.mesh.geometry.dispose()
    this.group.clear()
    this.chunks.clear()
    this.dead = []
  }
}

/** Zugriff auf die fertige Geometrie, damit Passanten um Möbel, Bäume und Autos herumgehen */
export const cityChunks: { get: () => Map<string, { data: MeshData }>; busy: () => boolean } = { get: () => new Map(), busy: () => true }

export function CityMesh() {
  const r = useMemo(() => new CityRenderer(), [])
  cityChunks.get = () => r.chunks
  cityChunks.busy = () => r.busy
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const all = () => {
      const b = city.bounds()
      r.markAll(b ? { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 } : { x: 0, z: 0 })
    }
    all()
    const off = city.listen((e) => {
      if (e.type === 'reset') return all()
      const seen = e.changes.filter((c) => c.meta?.layer !== 'room')
      if (!seen.length) return
      for (const c of seen) r.mark(c.x, c.z)
      r.flush(0, [...new Set(seen.map((c) => chunkKey(chunkOf(c.x), chunkOf(c.z))))].slice(0, 6))
    })
    return () => {
      off()
      r.dispose()
    }
  }, [r])
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
  }, [gl])
  useFrame(() => {
    r.flush(7)
    r.tick()
  })
  return <primitive object={r.group} />
}

export function cityCentre(): { centre: Vector3; radius: number } {
  const b = city.bounds()
  if (!b) return { centre: new Vector3(), radius: 10 }
  const s = new Sphere()
  const pts = [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]].map(([x, z]) => {
    const p = toWorld(x, z)
    return new Vector3(p.x, 0, p.z)
  })
  s.setFromPoints(pts)
  return { centre: s.center, radius: Math.max(5, s.radius) }
}
