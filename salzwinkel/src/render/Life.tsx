import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, ConeGeometry, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh,
  Matrix4, Mesh, MeshLambertMaterial, Object3D, Quaternion, RingGeometry, ShaderMaterial, Vector3,
} from 'three'
import { Frame, M, MeshBuilder } from '../build/MeshBuilder'
import { boatColor } from '../build/props'
import type { Change } from '../core/world'
import { floorY, toWorld } from '../core/grid'
import { cityCentre, extras } from './City'
import { NO_REFLECT } from './Water'
import { U } from './env'

const swell = (x: number, z: number, t: number) => Math.sin(x * 0.42 + z * 0.23 + t * 0.7) * 0.03 + Math.sin(x * -0.31 + z * 0.55 + t * 0.9) * 0.026 + Math.sin(x * 0.9 - z * 0.75 + t * 1.35) * 0.012

export function geometryFrom(draw: (b: MeshBuilder, f: Frame) => void) {
  const b = new MeshBuilder()
  b.begin('x', 0, [0, 0, 0])
  draw(b, new Frame([0, 0, 0]))
  const d = b.finish()
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(d.position, 3))
  g.setAttribute('normal', new BufferAttribute(d.normal, 4, true))
  const c = new Float32Array((d.color.length / 4) * 3)
  const k = new Color()
  for (let i = 0; i < d.color.length / 4; i++) k.setRGB(d.color[i * 4] / 255, d.color[i * 4 + 1] / 255, d.color[i * 4 + 2] / 255, 'srgb').toArray(c, i * 3)
  g.setAttribute('color', new BufferAttribute(c, 3))
  g.setIndex(new BufferAttribute(d.index, 1))
  return g
}

/** Rumpf aus Spanten */
function hull(b: MeshBuilder, f: Frame, L: number, W: number, H: number, inner: string) {
  const n = 9
  const pt = (i: number, s: number, y: number, k = 1): [number, number, number] => {
    const t = (i / (n - 1)) * 2 - 1
    const w = W * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.4)), 0.7) * k * (0.55 + 0.45 * (y / H))
    return f.p(s * w, y - 0.1 + Math.abs(t) ** 3 * 0.12, (t * L) / 2)
  }
  const quad = (a: [number, number, number], c: [number, number, number], d: [number, number, number], e: [number, number, number], flip: boolean) => (flip ? b.quad(e, d, c, a) : b.quad(a, c, d, e))
  b.use('#ffffff', M.PAINT)
  for (const s of [-1, 1])
    for (let i = 0; i < n - 1; i++) {
      quad(pt(i, s, 0), pt(i, s, H), pt(i + 1, s, H), pt(i + 1, s, 0), s < 0)
    }
  b.use(inner, M.PAINT)
  for (const s of [-1, 1])
    for (let i = 0; i < n - 1; i++) {
      quad(pt(i, s, H * 0.45, 0.8), pt(i, s, H, 0.86), pt(i + 1, s, H, 0.86), pt(i + 1, s, H * 0.45, 0.8), s > 0)
      quad(pt(i, s, H, 0.86), pt(i, s, H), pt(i + 1, s, H), pt(i + 1, s, H, 0.86), s > 0)
      b.quad(...((s > 0 ? [pt(i, 0, H * 0.45), pt(i + 1, 0, H * 0.45), pt(i + 1, 1, H * 0.45, 0.8), pt(i, 1, H * 0.45, 0.8)] : [pt(i, -1, H * 0.45, 0.8), pt(i + 1, -1, H * 0.45, 0.8), pt(i + 1, 0, H * 0.45), pt(i, 0, H * 0.45)]) as [any, any, any, any]))
    }
  b.use('#c2905e', M.PAINT)
  for (const z of [-0.2, 0.18]) b.box(f, 0, H * 0.62, z * L, W * 1.5, 0.035, 0.13)
}

const MAX_BOATS = 80
const SAILS = 4

export function Boats() {
  const { row, sail } = useMemo(() => {
    const mat = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
    const rowGeo = geometryFrom((b, f) => {
      hull(b, f, 1.15, 0.27, 0.27, '#b98457')
      b.use('#e3c090', M.PAINT)
      for (const s of [-1, 1]) b.beam(f.p(s * 0.12, 0.2, -0.35), f.p(s * 0.16, 0.22, 0.4), 0.03)
    })
    const sailGeo = geometryFrom((b, f) => {
      hull(b, f, 2, 0.42, 0.42, '#c99a6a')
      b.use('#8a5f42', M.PAINT)
      b.beam(f.p(0, 0.1, 0.25), f.p(0, 2.7, 0.25), 0.06)
      b.beam(f.p(0, 0.55, 0.25), f.p(0, 0.55, -0.85), 0.045)
      b.use('#fff4de', M.PAINT)
      b.tri(f.p(0.02, 0.62, 0.2), f.p(0.12, 0.62, -0.8), f.p(0.02, 2.55, 0.2))
      b.use('#e9785f', M.PAINT)
      b.tri(f.p(0.02, 0.5, 0.95), f.p(0.1, 0.6, 0.32), f.p(0.02, 2.2, 0.28))
    })
    const mk = (g: BufferGeometry, n: number) => {
      const m = new InstancedMesh(g, mat, n)
      m.frustumCulled = false
      m.count = 0
      m.raycast = () => {}
      return m
    }
    return { row: mk(rowGeo, MAX_BOATS), sail: mk(sailGeo, SAILS) }
  }, [])
  const st = useMemo(() => ({ version: -1, o: new Object3D(), c: new Color(), centre: new Vector3(), radius: 12, scale: 0 }), [])
  useFrame((_, dt) => {
    const t = U.uTime.value
    const { o } = st
    if (st.version !== extras.version) {
      st.version = extras.version
      row.count = Math.min(MAX_BOATS, extras.boats.length)
      extras.boats.slice(0, MAX_BOATS).forEach((b, i) => row.setColorAt(i, st.c.set(boatColor(b.seed))))
      if (row.instanceColor) row.instanceColor.needsUpdate = true
      const c = cityCentre()
      st.centre.copy(c.centre)
      st.radius = c.radius
      sail.count = SAILS
      for (let i = 0; i < SAILS; i++) sail.setColorAt(i, st.c.set(['#2f8f94', '#d8475a', '#fbf4e6', '#5b9ccb'][i]))
      sail.instanceColor!.needsUpdate = true
    }
    extras.boats.slice(0, MAX_BOATS).forEach((b, i) => {
      const x = b.x + Math.sin(t * 0.35 + b.seed * 9) * 0.05
      o.position.set(x, swell(b.x, b.z, t) * 1.3 + 0.03, b.z)
      o.rotation.set(Math.sin(t * 0.9 + b.seed * 20) * 0.035, b.yaw + Math.sin(t * 0.3 + b.seed * 7) * 0.05, Math.sin(t * 1.1 + b.seed * 30) * 0.05)
      o.scale.setScalar(1)
      o.updateMatrix()
      row.setMatrixAt(i, o.matrix)
    })
    row.instanceMatrix.needsUpdate = true
    // Segler kreuzen in weitem Bogen um die Stadt, der Radius wächst sanft mit
    st.scale += (st.radius - st.scale) * Math.min(1, dt * (st.scale ? 0.25 : 99))
    for (let i = 0; i < SAILS; i++) {
      const dir = i % 2 ? 1 : -1
      const R = st.scale + 9 + i * 7
      const a = (dir * t * 0.55) / R + i * 1.9
      const wob = 1 + 0.07 * Math.sin(a * 3 + i)
      const x = st.centre.x + Math.sin(a) * R * wob
      const z = st.centre.z + Math.cos(a) * R * wob
      o.position.set(x, swell(x, z, t) + 0.02, z)
      o.rotation.set(Math.sin(t * 0.8 + i) * 0.03, a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2), 0.09 + Math.sin(t * 0.7 + i * 2) * 0.04)
      o.scale.setScalar(1.15)
      o.updateMatrix()
      sail.setMatrixAt(i, o.matrix)
    }
    sail.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <primitive object={row} />
      <primitive object={sail} />
    </>
  )
}

const FLOCK = 9
/** Möwen ziehen in lockeren Abständen als Schwarm über die Stadt. */
export function Gulls() {
  const mesh = useMemo(() => {
    const g = new BufferGeometry()
    // Körper + zwei zweigliedrige Flügel; w = Spannweitenposition für den Flügelschlag
    const p: number[] = []
    const w: number[] = []
    const c: number[] = []
    const tri = (v: number[][], s: number[], col: number[]) => v.forEach((q, i) => { p.push(...q); w.push(s[i]); c.push(...col) })
    const W = [1, 1, 1], G = [0.62, 0.68, 0.74], D = [0.2, 0.2, 0.24]
    tri([[0, 0, 0.34], [0.06, 0.02, 0], [-0.06, 0.02, 0]], [0, 0, 0], W)
    tri([[0.06, 0.02, 0], [0, 0, -0.34], [-0.06, 0.02, 0]], [0, 0, 0], W)
    tri([[0, 0, 0.34], [0, -0.07, 0.02], [0.06, 0.02, 0]], [0, 0, 0], W)
    tri([[0, 0, 0.34], [-0.06, 0.02, 0], [0, -0.07, 0.02]], [0, 0, 0], W)
    tri([[0, 0, -0.3], [0.08, 0, -0.45], [-0.08, 0, -0.45]], [0, 0, 0], W)
    tri([[0, 0, 0.42], [0.02, 0, 0.32], [-0.02, 0, 0.32]], [0, 0, 0], [0.95, 0.6, 0.15])
    for (const s of [-1, 1]) {
      tri([[0, 0.02, 0.12], [s * 0.42, 0.02, 0.14], [0, 0.02, -0.1]], [0, 0.42, 0], G)
      tri([[s * 0.42, 0.02, 0.14], [s * 0.42, 0.02, -0.06], [0, 0.02, -0.1]], [0.42, 0.42, 0], G)
      tri([[s * 0.42, 0.02, 0.14], [s * 0.78, 0.02, 0], [s * 0.42, 0.02, -0.06]], [0.42, 0.78, 0.42], G)
      tri([[s * 0.78, 0.02, 0], [s * 0.92, 0.02, -0.06], [s * 0.68, 0.02, -0.02]], [0.78, 0.92, 0.68], D)
    }
    g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3))
    g.setAttribute('color', new BufferAttribute(new Float32Array(c), 3))
    g.setAttribute('wing', new BufferAttribute(new Float32Array(w), 1))
    g.computeVertexNormals()
    const phase = new Float32Array(FLOCK).map((_, i) => i * 1.7)
    g.setAttribute('phase', new InstancedBufferAttribute(phase, 1))
    const m = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide })
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = U.uTime
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float wing; attribute float phase; uniform float uTime;')
        .replace('#include <begin_vertex>', `vec3 transformed=position; float gl0=smoothstep(-0.2,0.5,sin(uTime*0.6+phase)); float fl=sin(uTime*8.5+phase*3.0)*gl0*0.55+0.16; transformed.y+=wing*fl+wing*wing*(sin(uTime*8.5+phase*3.0-0.9)*gl0*0.3-0.12);`)
    }
    const im = new InstancedMesh(g, m, FLOCK)
    im.frustumCulled = false
    im.visible = false
    im.raycast = () => {}
    return im
  }, [])
  const st = useMemo(() => ({ next: 7, start: 0, dur: 0, dir: new Vector3(), from: new Vector3(), side: new Vector3(), o: new Object3D(), n: FLOCK }), [])
  useFrame(() => {
    const t = U.uTime.value
    if (!mesh.visible) {
      if (t < st.next) return
      const { centre, radius } = cityCentre()
      const a = Math.random() * Math.PI * 2
      const R = radius + 75
      st.dir.set(Math.sin(a), 0, Math.cos(a))
      st.side.set(st.dir.z, 0, -st.dir.x)
      st.from.copy(centre).addScaledVector(st.dir, -R).addScaledVector(st.side, (Math.random() - 0.5) * radius)
      st.from.y = 11 + Math.random() * 5
      st.start = t
      st.dur = (R * 2) / 5.2
      st.n = 5 + Math.floor(Math.random() * (FLOCK - 4))
      mesh.count = st.n
      mesh.visible = true
    }
    const k = t - st.start
    if (k > st.dur) {
      mesh.visible = false
      st.next = t + 14 + Math.random() * 26
      return
    }
    for (let i = 0; i < st.n; i++) {
      const o = st.o
      const row = Math.ceil(i / 2) * (i % 2 ? 1 : -1)
      const bank = Math.sin(k * 0.35 + i * 0.4)
      o.position.copy(st.from).addScaledVector(st.dir, k * 5.2 - Math.abs(row) * 1.3).addScaledVector(st.side, row * 1.5 + bank * 1.7)
      o.position.y += Math.sin(k * 0.5 + i) * 0.7
      o.rotation.set(0, Math.atan2(st.dir.x, st.dir.z) + Math.cos(k * 0.35 + i * 0.4) * 0.12, bank * -0.25, 'YXZ')
      const s = Math.min(1, k * 0.5, (st.dur - k) * 0.5)
      o.scale.setScalar(1.15 * s)
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} />
}

const PUFFS = 6
const MAX_SMOKE = 60
/** Rauchfahnen: komplett auf der GPU animierte Billboards */
export function Smoke() {
  const mesh = useMemo(() => {
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('base', new InstancedBufferAttribute(new Float32Array(MAX_SMOKE * PUFFS * 4), 4))
    g.instanceCount = 0
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: U,
      vertexShader: /* glsl */ `attribute vec4 base; uniform float uTime; varying vec2 vUv; varying float vA;
        void main(){ float k=fract(uTime*0.13+base.w); float s=fract(base.w*37.0);
          vec3 p=base.xyz+vec3(k*k*1.15+sin(uTime*0.7+base.w*30.0)*0.1*k,k*1.9,k*k*0.5+cos(uTime*0.5+base.w*20.0)*0.1*k);
          vUv=position.xy; vA=smoothstep(0.0,0.12,k)*(1.0-k)*(0.75+0.25*s);
          vec4 mv=viewMatrix*vec4(p,1.0); mv.xy+=position.xy*(0.09+k*0.3); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying float vA; uniform float uNight; uniform vec3 uHorizon;
        void main(){ float d=length(vUv); if(d>1.0) discard; float a=smoothstep(1.0,0.1,d)*vA*0.5;
          gl_FragColor=vec4(mix(vec3(0.97,0.95,0.93),uHorizon,0.3)*mix(1.0,0.4,uNight),a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const o = new Mesh(g, m)
    o.frustumCulled = false
    o.layers.set(NO_REFLECT)
    o.renderOrder = 4
    o.raycast = () => {}
    return o
  }, [])
  const v = useRef(-1)
  useFrame(() => {
    if (v.current === extras.version) return
    v.current = extras.version
    const g = mesh.geometry as InstancedBufferGeometry
    const a = g.attributes.base as InstancedBufferAttribute
    const list = extras.smokes.slice(0, MAX_SMOKE)
    list.forEach((p, i) => {
      for (let k = 0; k < PUFFS; k++) a.setXYZW(i * PUFFS + k, p[0], p[1], p[2], (k + ((p[0] * 7.3 + p[2] * 3.1) % 1)) / PUFFS)
    })
    a.needsUpdate = true
    g.instanceCount = list.length * PUFFS
  })
  return <primitive object={mesh} />
}

/** Lichtkegel der Leuchttürme, nur in der Dämmerung und nachts */
export function Beacons() {
  const group = useMemo(() => new Group(), [])
  const { geo, mat } = useMemo(() => {
    const geo = new ConeGeometry(2.4, 26, 20, 1, true)
    geo.translate(0, -13, 0)
    geo.rotateX(-Math.PI / 2)
    const mat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { uNight: U.uNight },
      vertexShader: `varying float vL; varying vec3 vN; varying vec3 vV; void main(){ vL=length(position)/26.0; vec4 m=modelViewMatrix*vec4(position,1.0); vN=normalMatrix*normal; vV=-m.xyz; gl_Position=projectionMatrix*m; }`,
      fragmentShader: `varying float vL; varying vec3 vN; varying vec3 vV; uniform float uNight; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),1.6); gl_FragColor=vec4(vec3(1.0,0.86,0.55),pow(1.0-vL,1.5)*0.42*f*smoothstep(0.35,0.9,uNight)); }`,
    })
    return { geo, mat }
  }, [])
  const v = useRef(-1)
  useFrame(() => {
    if (v.current !== extras.version) {
      v.current = extras.version
      while (group.children.length > extras.beacons.length) group.remove(group.children[group.children.length - 1])
      extras.beacons.forEach((p, i) => {
        let g = group.children[i]
        if (!g) {
          g = new Group()
          for (const r of [0, Math.PI]) {
            const m = new Mesh(geo, mat)
            m.rotation.y = r
            m.renderOrder = 6
            m.raycast = () => {}
            g.add(m)
          }
          group.add(g)
        }
        g.position.set(p[0], p[1], p[2])
      })
    }
    group.visible = U.uNight.value > 0.35
    group.children.forEach((g, i) => (g.rotation.y = U.uTime.value * 0.55 + i * 1.3))
  })
  return <primitive object={group} />
}

// ───────────── Staub & Spritzer beim Bauen ─────────────
const PARTS = 240
const RINGS = 8
const burstQueue: { x: number; y: number; z: number; color: string; water: boolean; up: boolean }[] = []
export function burst(changes: Change[], color: (v: number) => string) {
  for (const c of changes.slice(0, 12)) {
    const p = toWorld(c.x + 0.5, c.z + 0.5)
    const added = c.to >= -1 && c.from === -2
    burstQueue.push({ x: p.x, y: floorY(c.y), z: p.z, color: color(c.to >= 0 ? c.to : c.from), water: c.y === 0 && (c.from === -2 || c.to === -2), up: added })
  }
}
export function Bursts() {
  const { mesh, rings } = useMemo(() => {
    const g = new InstancedBufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    for (const [n, s] of [['pos', 4], ['vel', 4], ['tint', 3]] as const) g.setAttribute(n, new InstancedBufferAttribute(new Float32Array(PARTS * s).fill(n === 'pos' ? -99 : 0), s))
    g.instanceCount = PARTS
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: U.uTime },
      vertexShader: /* glsl */ `attribute vec4 pos,vel; attribute vec3 tint; uniform float uTime; varying vec2 vUv; varying float vA; varying vec3 vC;
        void main(){ float a=(uTime-pos.w)/vel.w; vUv=position.xy; vC=tint; vA=a>=0.0&&a<1.0?1.0-a*a:0.0;
          float t=max(0.0,uTime-pos.w); vec3 p=pos.xyz+vel.xyz*(1.0-exp(-t*3.0))/3.0*2.2; p.y-=t*t*1.6; p.y=max(p.y,0.05);
          vec4 mv=viewMatrix*vec4(p,1.0); mv.xy+=position.xy*(vA>0.0?0.13*(0.5+a):0.0); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying float vA; varying vec3 vC; void main(){ float d=length(vUv); if(d>1.0||vA<=0.0) discard; gl_FragColor=vec4(vC,vA*smoothstep(1.0,0.55,d)*0.85);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })
    const mesh = new Mesh(g, m)
    mesh.frustumCulled = false
    mesh.layers.set(NO_REFLECT)
    mesh.renderOrder = 7
    mesh.raycast = () => {}
    const rg = new RingGeometry(0.9, 1, 48)
    rg.rotateX(-Math.PI / 2)
    const rm = new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime },
      vertexShader: `varying float vA; uniform float uTime; void main(){ vec3 o=instanceMatrix[3].xyz; float k=clamp((uTime-o.y)/1.5,0.0,1.0); vA=(1.0-k)*step(0.0,uTime-o.y)*step(k,0.999); vec3 p=position*(1.0+3.2*(1.0-pow(1.0-k,2.0))); gl_Position=projectionMatrix*viewMatrix*vec4(p.x+o.x,0.11,p.z+o.z,1.0); }`,
      fragmentShader: `varying float vA; void main(){ if(vA<=0.0) discard; gl_FragColor=vec4(1.0,1.0,1.0,vA*0.55); }`,
    })
    const rings = new InstancedMesh(rg, rm, RINGS)
    const mm = new Matrix4().makeTranslation(0, -99, 0)
    for (let i = 0; i < RINGS; i++) rings.setMatrixAt(i, mm)
    rings.frustumCulled = false
    rings.layers.set(NO_REFLECT)
    rings.renderOrder = 3
    rings.raycast = () => {}
    return { mesh, rings }
  }, [])
  const st = useMemo(() => ({ i: 0, r: 0, c: new Color(), m: new Matrix4(), q: new Quaternion() }), [])
  useFrame(() => {
    if (!burstQueue.length) return
    const t = U.uTime.value
    const g = mesh.geometry
    const pos = g.attributes.pos as InstancedBufferAttribute
    const vel = g.attributes.vel as InstancedBufferAttribute
    const tint = g.attributes.tint as InstancedBufferAttribute
    for (const b of burstQueue.splice(0)) {
      const n = 13
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + Math.random() * 0.5
        const i = st.i++ % PARTS
        const sp = 1.1 + Math.random() * 1.5
        pos.setXYZW(i, b.x + Math.sin(a) * 0.85, b.y + 0.1 + (b.up ? 0 : Math.random()), b.z + Math.cos(a) * 0.85, t)
        vel.setXYZW(i, Math.sin(a) * sp, 0.9 + Math.random() * 1.6, Math.cos(a) * sp, 0.55 + Math.random() * 0.4)
        st.c.set(b.water ? '#eafcf8' : k % 2 ? '#fff3df' : b.color)
        tint.setXYZ(i, st.c.r, st.c.g, st.c.b)
      }
      if (b.water) {
        rings.setMatrixAt(st.r++ % RINGS, st.m.makeTranslation(b.x, t, b.z))
        rings.instanceMatrix.needsUpdate = true
      }
    }
    pos.needsUpdate = vel.needsUpdate = tint.needsUpdate = true
  })
  return (
    <>
      <primitive object={mesh} />
      <primitive object={rings} />
    </>
  )
}
