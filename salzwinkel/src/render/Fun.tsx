import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, Color, CustomBlending, DoubleSide, Group, InstancedMesh, Mesh, MeshLambertMaterial, MeshStandardMaterial, Object3D, OneFactor, Points, ShaderMaterial, SrcAlphaFactor, Vector3, ZeroFactor } from 'three'
import { M, type MeshBuilder } from '../build/MeshBuilder'
import { celebrate, useGame } from '../state/useGame'
import { play } from '../ui/audio'
import { cityCentre, extras } from './City'
import { geometryFrom } from './Life'
import { NO_REFLECT } from './Water'
import { U } from './env'

const SHELLS = 16
const SPARKS = 130
/** Feuerwerk: jede Garbe ist ein Abschnitt eines einzigen Punktpuffers, bewegt auf der GPU. */
export function Fireworks() {
  const pts = useMemo(() => {
    const g = new BufferGeometry()
    for (const [n, s] of [['position', 3], ['vel', 4], ['tint', 3], ['birth', 1]] as const) g.setAttribute(n, new BufferAttribute(new Float32Array(SHELLS * SPARKS * s).fill(n === 'birth' ? -99 : 0), s))
    const m = new ShaderMaterial({
      transparent: true, depthWrite: false,
      // nur Farbe addieren: Ein Alphawert über 1 bringt die Nachbearbeitung aus dem Tritt
      blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, uniforms: { uTime: U.uTime, uNight: U.uNight },
      vertexShader: /* glsl */ `attribute vec4 vel; attribute vec3 tint; attribute float birth; uniform float uTime; varying vec3 vC; varying float vA;
        void main(){ float t=uTime-birth; float life=vel.w; float k=t/life; vA=(t>=0.0&&k<1.0)?pow(1.0-k,0.8)*(k>0.5?0.55+0.45*sin(uTime*40.0+vel.x*50.0):1.0):0.0;
          float tt=max(t,0.0); vec3 p=position+vel.xyz*(1.0-exp(-tt*2.1))/2.1-vec3(0.0,0.9*tt*tt,0.0); vC=mix(vec3(1.0),tint,smoothstep(0.0,0.18,k));
          vec4 mv=viewMatrix*vec4(p,1.0); gl_Position=vA>0.0?projectionMatrix*mv:vec4(2.0,2.0,2.0,1.0); gl_PointSize=clamp(420.0/-mv.z,2.0,14.0); }`,
      fragmentShader: /* glsl */ `varying vec3 vC; varying float vA; uniform float uNight; void main(){ float d=length(gl_PointCoord-0.5)*2.0; float a=pow(max(0.0,1.0-d),1.6)*vA; gl_FragColor=vec4(vC*mix(1.3,2.6,uNight),a);
        #include <colorspace_fragment>
      }`,
    })
    const p = new Points(g, m)
    p.frustumCulled = false
    p.renderOrder = 8
    p.raycast = () => {}
    p.visible = false
    return p
  }, [])
  const st = useMemo(() => ({ plan: [] as number[], i: 0, end: 0, c: new Color() }), [])
  useEffect(() => {
    celebrate.fn = () => {
      const t = U.uTime.value
      if (st.plan.length > 20) return
      for (let i = 0; i < 18; i++) st.plan.push(t + i * 0.42 + Math.random() * 0.3)
      for (let i = 0; i < 6; i++) st.plan.push(t + 8 + i * 0.12)
    }
    return () => void (celebrate.fn = null)
  }, [st])
  useFrame(() => {
    const t = U.uTime.value
    pts.visible = t < st.end
    while (st.plan.length && st.plan[0] <= t) {
      st.plan.shift()
      const { centre, radius } = cityCentre()
      const o = (st.i++ % SHELLS) * SPARKS
      const a = pts.geometry.attributes
      const R = radius * 0.9 * Math.sqrt(Math.random())
      const w = Math.random() * 6.28
      const [x, y, z] = [centre.x + Math.sin(w) * R, 8 + Math.random() * 7, centre.z + Math.cos(w) * R]
      const col = ['#ff5f6d', '#ffc65c', '#66e3ff', '#b38bff', '#7dffa8', '#ff8fd8'][Math.floor(Math.random() * 6)]
      const col2 = Math.random() < 0.5 ? '#fff2c4' : col
      const kind = Math.random()
      const sp = 5 + Math.random() * 3
      for (let i = 0; i < SPARKS; i++) {
        const u = kind < 0.3 ? (Math.random() - 0.5) * 0.12 : 1 - (2 * (i + 0.5)) / SPARKS
        const p = i * 2.39996
        const r = Math.sqrt(1 - u * u)
        const s = sp * (kind > 0.7 ? 0.45 + 0.55 * (i % 2) : 0.92 + Math.random() * 0.12)
        a.position.setXYZ(o + i, x, y, z)
        a.vel.setXYZW(o + i, Math.cos(p) * r * s, u * s, Math.sin(p) * r * s, 1.7 + Math.random() * 0.9)
        st.c.set(i % 3 ? col : col2)
        a.tint.setXYZ(o + i, st.c.r, st.c.g, st.c.b)
        a.birth.setX(o + i, t)
      }
      for (const k of ['position', 'vel', 'tint', 'birth']) a[k].needsUpdate = true
      st.end = t + 3
      play('boom')
    }
  })
  return <primitive object={pts} />
}

const ease = (t: number) => t * t * (3 - 2 * t)
/** Hubschrauber: fliegt nacheinander die Landeplätze an, wartet und hebt wieder ab. */
export function Helicopter() {
  const { group, rotor, tail } = useMemo(() => {
    const mat = new MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: DoubleSide })
    const mk = (d: Parameters<typeof geometryFrom>[0]) => {
      const m = new Mesh(geometryFrom(d), mat)
      m.raycast = () => {}
      return m
    }
    const body = mk((b, f) => {
      b.use('#f8f4ea', M.PAINT)
      b.blob(f, 0, 0.42, 0.1, 0.3, 0.29, 0.52, 0, 0)
      b.use('#24485c', M.PAINT)
      b.blob(f, 0, 0.45, 0.3, 0.26, 0.23, 0.36, 0, 0)
      b.use('#d9a441', M.PAINT)
      b.beam(f.p(0, 0.5, -0.3), f.p(0, 0.6, -1.15), 0.12, 0.13)
      b.box(f, 0, 0.74, -1.12, 0.035, 0.36, 0.2)
      b.box(f, 0, 0.6, -1.0, 0.42, 0.03, 0.12)
      b.use('#33424c', M.PAINT)
      b.beam(f.p(0, 0.65, 0.05), f.p(0, 0.83, 0.05), 0.07)
      for (const s of [-1, 1]) {
        b.beam(f.p(s * 0.24, 0.025, -0.35), f.p(s * 0.24, 0.025, 0.5), 0.045)
        for (const z of [-0.15, 0.3]) b.beam(f.p(s * 0.24, 0.03, z), f.p(s * 0.13, 0.24, z), 0.035)
      }
    })
    const blades = (n: number, L: number, w: number) => (b: MeshBuilder, f: import('../build/MeshBuilder').Frame) => {
      b.use('#33424c', M.PAINT)
      for (let i = 0; i < n; i++) b.box(f.turn((i / n) * Math.PI * 2), 0, 0, L / 2, w, 0.015, L)
    }
    const rotor = mk(blades(4, 1.05, 0.07))
    rotor.position.set(0, 0.84, 0.05)
    const tail = mk(blades(3, 0.2, 0.04))
    const pivot = new Group()
    pivot.position.set(0.05, 0.76, -1.12)
    pivot.rotation.z = Math.PI / 2
    pivot.add(tail)
    const group = new Group()
    group.add(body, rotor, pivot)
    group.visible = false
    return { group, rotor, tail }
  }, [])
  const st = useMemo(() => ({ t0: 0, phase: 'weg' as 'weg' | 'an' | 'steht' | 'ab', i: 0, pad: new Vector3(), far: new Vector3(), a: 0, wait: 5, prev: new Vector3(), power: 1 }), [])
  useFrame((_, dt) => {
    const t = U.uTime.value
    const k = t - st.t0
    if (st.phase === 'weg') {
      group.visible = false
      if (k < st.wait || !extras.helis.length) return
      st.i = (st.i + 1) % extras.helis.length
      st.pad.fromArray(extras.helis[st.i])
      st.a = Math.random() * 6.28
      st.far.set(st.pad.x + Math.sin(st.a) * 95, 24, st.pad.z + Math.cos(st.a) * 95)
      st.phase = 'an'
      st.t0 = t
      group.position.copy(st.far)
      group.rotation.y = st.a + Math.PI
      return
    }
    group.visible = true
    // Landeplatz abgerissen? Dann durchstarten.
    const alive = extras.helis.some((h) => Math.hypot(h[0] - st.pad.x, h[1] - st.pad.y, h[2] - st.pad.z) < 0.2)
    if (!alive && st.phase !== 'ab') {
      st.phase = 'ab'
      st.t0 = t
      st.prev.copy(group.position)
    }
    const hover = 5.5
    if (st.phase === 'an') {
      const p = Math.min(1, k / 11)
      const q = 1 - (1 - p) ** 2.4
      if (p < 1) {
        group.position.lerpVectors(st.far, st.pad, q)
        group.position.y = st.pad.y + hover + (st.far.y - st.pad.y - hover) * (1 - q)
        group.rotation.x = 0.16 * (1 - p)
      } else {
        const d = Math.min(1, (k - 11) / 4)
        group.position.set(st.pad.x, st.pad.y + hover * (1 - ease(d)), st.pad.z)
        group.rotation.x = 0
        if (d === 1) {
          st.phase = 'steht'
          st.t0 = t
        }
      }
    } else if (st.phase === 'steht') {
      group.position.copy(st.pad)
      if (k > 16) {
        st.phase = 'ab'
        st.t0 = t
        st.prev.copy(group.position)
      }
    } else {
      const up = ease(Math.min(1, k / 4))
      const go = Math.max(0, k - 2.5)
      const s = go * go * 0.9
      group.position.set(st.prev.x - Math.sin(st.a) * s, st.prev.y + up * hover + s * 0.16, st.prev.z - Math.cos(st.a) * s)
      group.rotation.x = Math.min(0.25, go * 0.06)
      if (s > 130) {
        st.phase = 'weg'
        st.t0 = t
        st.wait = 12 + Math.random() * 14
      }
    }
    const want = st.phase === 'steht' && k > 2 && k < 13 ? 0.06 : 1
    st.power += (want - st.power) * Math.min(1, dt * 1.2)
    rotor.rotation.y += dt * 26 * st.power
    tail.rotation.y += dt * 38 * st.power
  })
  return <primitive object={group} />
}

/** Delfine springen in kleinen Gruppen vor Goldriff. */
export function Dolphins() {
  const goldriff = useGame((s) => s.mode === 'goldriff')
  const mesh = useMemo(() => {
    const g = geometryFrom((b, f) => {
      b.use('#6f93a8', M.PAINT)
      b.blob(f, 0, 0, 0.1, 0.15, 0.17, 0.5, 0, 0)
      b.blob(f, 0, -0.02, 0.6, 0.05, 0.045, 0.17, 0, 0)
      b.blob(f, 0, 0, -0.42, 0.07, 0.08, 0.3, 0, 0)
      b.tri(f.p(0, 0.13, 0.12), f.p(0, 0.36, -0.12), f.p(0, 0.12, -0.16))
      for (const s of [-1, 1]) {
        b.tri(f.p(0, 0, -0.62), f.p(s * 0.24, 0.02, -0.86), f.p(0, 0, -0.74))
        b.tri(f.p(s * 0.1, -0.06, 0.28), f.p(s * 0.32, -0.16, 0.06), f.p(s * 0.1, -0.06, 0.1))
      }
      b.use('#dfe9ec', M.PAINT)
      b.blob(f, 0, -0.06, 0.12, 0.12, 0.13, 0.4, 0, 0)
    })
    const m = new InstancedMesh(g, new MeshLambertMaterial({ vertexColors: true, side: DoubleSide }), 3)
    m.frustumCulled = false
    m.visible = false
    m.raycast = () => {}
    m.layers.enable(NO_REFLECT)
    return m
  }, [])
  const st = useMemo(() => ({ next: 6, t0: 0, x: 0, z: 0, a: 0, o: new Object3D() }), [])
  useFrame(() => {
    const t = U.uTime.value
    if (!goldriff) {
      mesh.visible = false
      return
    }
    if (!mesh.visible) {
      if (t < st.next) return
      const { centre, radius } = cityCentre()
      const w = Math.random() * 6.28
      st.x = centre.x + Math.sin(w) * (radius + 5)
      st.z = centre.z + Math.cos(w) * (radius + 5)
      st.a = w + Math.PI / 2
      st.t0 = t
      mesh.visible = true
    }
    const k = t - st.t0
    for (let i = 0; i < 3; i++) {
      const q = k * 0.72 - i * 0.28
      const hop = q % 1
      const s = q * 3.1
      const o = st.o
      const on = q > 0 && q < 4
      o.position.set(st.x + Math.sin(st.a) * s + Math.cos(st.a) * i * 0.8, on ? -0.75 + Math.sin(hop * Math.PI) * 1.75 : -3, st.z + Math.cos(st.a) * s - Math.sin(st.a) * i * 0.8)
      o.rotation.set(-Math.cos(hop * Math.PI) * 0.95, st.a, 0, 'YXZ')
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
    if (k > 7) {
      mesh.visible = false
      st.next = t + 9 + Math.random() * 14
    }
  })
  return <primitive object={mesh} />
}
