import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, HalfFloatType, LinearFilter, Matrix4, Mesh, PerspectiveCamera, Plane,
  RedFormat, ShaderMaterial, ShadowMaterial, UnsignedByteType, Vector3, Vector4, WebGLRenderTarget,
} from 'three'
import { CELL, WARP_GLSL, WORLD_R, toLattice } from '../core/grid'
import { JETTY } from '../core/world'
import { STILT } from '../goldriff/items'
import { city } from '../state/city'
import { useGame } from '../state/useGame'
import { controls } from './controls'
import { U } from './env'

/** Objekte auf dieser Ebene erscheinen nicht im Spiegelbild. */
export const NO_REFLECT = 1

// ───────────── Ufernähe als Textur (für Schaum und Untiefen) ─────────────
const RES = 512
const EXT = (WORLD_R + 6) * CELL
class Shore {
  data = new Uint8Array(RES * RES)
  tex = new DataTexture(this.data, RES, RES, RedFormat, UnsignedByteType)
  private lat = new Float32Array(RES * RES * 2)
  constructor() {
    this.tex.magFilter = this.tex.minFilter = LinearFilter
    this.tex.wrapS = this.tex.wrapT = ClampToEdgeWrapping
    this.tex.unpackAlignment = 1
    for (let j = 0; j < RES; j++)
      for (let i = 0; i < RES; i++) {
        const p = toLattice(((i + 0.5) / RES) * 2 * EXT - EXT, ((j + 0.5) / RES) * 2 * EXT - EXT, 7)
        this.lat[(j * RES + i) * 2] = p.x
        this.lat[(j * RES + i) * 2 + 1] = p.z
      }
  }
  update() {
    this.data.fill(0)
    const reach = 1.7
    const px = (2 * EXT) / RES
    for (const [x, y, z, v] of city.world.toTuples()) {
      if (y > 0) break
      if (v <= JETTY || (city.world.mode === 'goldriff' && v === STILT)) continue
      const c = (v: number) => Math.round((v * CELL + EXT) / px)
      const n = Math.ceil(((reach + 1.1) * CELL) / px)
      const ci = c(x + 0.5)
      const cj = c(z + 0.5)
      for (let j = Math.max(0, cj - n); j < Math.min(RES, cj + n); j++)
        for (let i = Math.max(0, ci - n); i < Math.min(RES, ci + n); i++) {
          const k = j * RES + i
          const dx = Math.max(x - this.lat[k * 2], this.lat[k * 2] - x - 1, 0)
          const dz = Math.max(z - this.lat[k * 2 + 1], this.lat[k * 2 + 1] - z - 1, 0)
          const d = Math.hypot(dx, dz)
          if (d >= reach) continue
          const v = 255 * (1 - d / reach)
          if (v > this.data[k]) this.data[k] = v
        }
    }
    this.tex.needsUpdate = true
  }
}

/** Kreisgitter mit nach außen wachsenden Ringen: fein vor der Kamera, bis zum Horizont. */
function radialGrid(seg: number, rings: number) {
  const pos: number[] = [0, 0, 0]
  const idx: number[] = []
  for (let r = 1; r <= rings; r++) {
    const R = 90 * (r / rings) + 1500 * (r / rings) ** 7
    for (let s = 0; s < seg; s++) pos.push(Math.cos((s / seg) * 2 * Math.PI) * R, 0, Math.sin((s / seg) * 2 * Math.PI) * R)
  }
  for (let s = 0; s < seg; s++) idx.push(0, 1 + ((s + 1) % seg), 1 + s)
  for (let r = 0; r < rings - 1; r++)
    for (let s = 0; s < seg; s++) {
      const a = 1 + r * seg + s, b = 1 + r * seg + ((s + 1) % seg)
      idx.push(a, b, a + seg, b, b + seg, a + seg)
    }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(idx)
  return g
}

const WAVES = /* glsl */ `
float swell(vec2 p,float t){
  return sin(p.x*0.42+p.y*0.23+t*0.7)*0.030+sin(p.x*-0.31+p.y*0.55+t*0.9)*0.026+sin(p.x*0.9-p.y*0.75+t*1.35)*0.012;
}`

function makeMaterial(shore: Shore) {
  return new ShaderMaterial({
    uniforms: {
      ...U,
      uShore: { value: shore.tex },
      uReflect: { value: null },
      uReflOn: { value: 0 },
      uTexM: { value: new Matrix4() },
      uFogNear: { value: 60 },
      uFogFar: { value: 300 },
      uDist: { value: 30 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform vec2 uCenter; varying vec3 vP; ${WAVES}
      void main(){
        vec3 p=position; p.xz+=uCenter;
        p.y=swell(p.xz,uTime)*smoothstep(110.0,40.0,length(position.xz));
        vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP;
      uniform float uTime,uNight,uReflOn,uFogNear,uFogFar,uDist;
      uniform vec3 uSunDir,uSunCol,uTop,uHorizon,uDeep,uShallow,uCursor;
      uniform sampler2D uShore,uReflect; uniform mat4 uTexM;
      ${WAVES}${WARP_GLSL}
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float ripple(vec2 p){
        return n(p*1.15+vec2(uTime*0.22,uTime*0.13))*0.6+n(p*2.3-vec2(uTime*0.2,-uTime*0.27))*0.3+n(p*5.1+vec2(-uTime*0.35,uTime*0.3))*0.12;
      }
      void main(){
        vec3 V=cameraPosition-vP; float dist=length(V); V/=dist;
        float e=0.07; float fade=1.0/(1.0+dist*0.018);
        float r0=ripple(vP.xz);
        vec2 g=vec2(ripple(vP.xz+vec2(e,0.0))-r0,ripple(vP.xz+vec2(0.0,e))-r0)/e*0.115;
        vec2 s=vec2(swell(vP.xz+vec2(0.4,0.0),uTime)-swell(vP.xz-vec2(0.4,0.0),uTime),swell(vP.xz+vec2(0.0,0.4),uTime)-swell(vP.xz-vec2(0.0,0.4),uTime))/0.8;
        vec3 N=normalize(vec3(-(g.x+s.x)*fade,1.0,-(g.y+s.y)*fade));

        float shore=texture2D(uShore,vP.xz/${(2 * EXT).toFixed(1)}+0.5).r;
        float bed=n(vP.xz*0.055+3.0)*0.6+n(vP.xz*0.13)*0.4;
        vec3 col=mix(uDeep,uShallow,clamp(smoothstep(0.0,1.0,shore)*0.72+smoothstep(0.35,0.85,bed)*0.3,0.0,1.0));
        // helle Kringel an der Oberfläche
        float c1=n(vP.xz*0.9+vec2(uTime*0.16,-uTime*0.1)+r0*1.5), c2=n(vP.xz*0.9-vec2(uTime*0.13,uTime*0.15)+7.0);
        float web=1.0-smoothstep(0.0,0.05,abs(c1-c2));
        col+=uShallow*web*0.15*(0.35+shore)*smoothstep(150.0,20.0,dist);

        float fr=0.05+0.75*pow(1.0-max(dot(N,V),0.0),4.0);
        vec3 R=reflect(-V,N); R.y=abs(R.y);
        vec3 sky=mix(uHorizon,uTop,pow(smoothstep(0.0,0.75,R.y),0.7));
        if(uReflOn>0.5){
          vec4 q=uTexM*vec4(vP.x,0.0,vP.z,1.0); vec2 uv=q.xy/q.w+N.xz*vec2(0.35,0.5)*min(1.0,14.0/dist+0.12);
          vec4 rf=texture2D(uReflect,clamp(uv,0.001,0.999));
          sky=mix(sky,rf.rgb,rf.a);
          // Bauten spiegeln sich etwas kräftiger als der Himmel
          fr=mix(fr,min(1.0,fr*1.6+0.16),rf.a);
        }
        col=mix(col,sky,fr);
        vec3 H=normalize(V+uSunDir);
        float sp=pow(max(dot(N,H),0.0),420.0)*2.2+pow(max(dot(N,H),0.0),60.0)*0.12;
        col+=uSunCol*sp*(1.0-0.45*uNight);

        // Schaumlinien, die sanft ans Ufer laufen
        float d=1.0-shore; float wob=n(vP.xz*1.7+uTime*0.12)*0.09;
        float line=smoothstep(0.05,0.0,abs(d-0.07-wob*0.6-0.025*sin(uTime*0.8+vP.x*0.4)));
        float t2=fract(uTime*0.055+n(vP.xz*0.2)*0.4); float ring=smoothstep(0.03,0.0,abs(d-0.6+t2*0.5+wob))*t2*(1.0-t2)*2.4*smoothstep(0.42,0.62,n(vP.xz*1.1));
        float foam=clamp(step(0.01,shore)*(line*0.75+ring*0.6),0.0,0.85);
        col=mix(col,mix(vec3(1.0),uHorizon,0.3)*mix(1.0,0.42,uNight),foam);

        // Baugitter rund um den Zeiger
        if(uCursor.z>0.001){
          float cd=length(vP.xz-uCursor.xy);
          if(cd<9.0){
            vec2 l=toLattice(vP.xz); vec2 a=abs(fract(l-0.5)-0.5); vec2 w=max(fwidth(l),vec2(1e-4));
            float gl=1.0-min(min(a.x/(w.x*1.1+0.012),a.y/(w.y*1.1+0.012)),1.0);
            col=mix(col,vec3(1.0),gl*uCursor.z*0.5*smoothstep(7.5,1.0,cd)*(1.0-0.5*uNight));
          }
        }
        col=mix(col,uHorizon,smoothstep(uFogNear,uFogFar,dist));
        gl_FragColor=vec4(col,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

export function Water() {
  const level = useGame((s) => s.level)
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const { mesh, shadow, shore, material } = useMemo(() => {
    const shore = new Shore()
    const geo = radialGrid(96, 70)
    const material = makeMaterial(shore)
    const mesh = new Mesh(geo, material)
    const sm = new ShadowMaterial({ opacity: 0.2, transparent: true, depthWrite: false, fog: true })
    sm.color.set('#04354a')
    const flat = new BufferGeometry()
    flat.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1]), 3))
    flat.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3))
    flat.setIndex([0, 1, 2, 0, 2, 3])
    const shadow = new Mesh(flat, sm)
    shadow.receiveShadow = true
    shadow.position.y = 0.085
    shadow.scale.set(85, 1, 85)
    shadow.renderOrder = 1
    for (const m of [mesh, shadow]) {
      m.frustumCulled = false
      m.layers.set(NO_REFLECT)
      m.raycast = () => {}
    }
    return { mesh, shadow, shore, material }
  }, [])
  const refl = useMemo(() => ({ cam: new PerspectiveCamera(), rt: new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: 2 }), plane: new Plane(), v: new Vector3(), q: new Vector4(), clip: new Vector4() }), [])

  useEffect(() => {
    let raf = 0
    const sig = () => {
      let s = 0
      for (const [k, v] of city.world.cells) if (k % 32 === 0) s = (s * 31 + k + (v <= JETTY ? 1 : 0)) | 0
      return s
    }
    let last = NaN
    const up = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const s = sig()
        if (s !== last) shore.update()
        last = s
      })
    }
    up()
    const off = city.listen(up)
    return () => {
      off()
      cancelAnimationFrame(raf)
    }
  }, [shore])
  useEffect(() => {
    const k = level === 'hoch' ? 0.6 : 0.36
    refl.rt.setSize(Math.max(4, Math.round(size.width * k)), Math.max(4, Math.round(size.height * k)))
  }, [refl, size, level])
  useEffect(() => () => { refl.rt.dispose(); mesh.geometry.dispose(); material.dispose(); shore.tex.dispose() }, [refl, mesh, material, shore])

  useFrame(({ camera, scene }) => {
    const u = material.uniforms
    U.uCenter.value.set(controls.target.x, controls.target.z)
    shadow.position.x = controls.target.x
    shadow.position.z = controls.target.z
    ;(shadow.material as ShadowMaterial).opacity = 0.24 * (1 - 0.35 * U.uNight.value)
    u.uFogNear.value = 60 + controls.dist * 0.8
    u.uFogFar.value = 300 + controls.dist * 2
    u.uReflOn.value = level === 'niedrig' ? 0 : 1
    if (level === 'niedrig') return
    // Spiegelkamera unter der Wasserlinie (planare Reflexion mit schräger Clipping-Ebene)
    const cam = camera as PerspectiveCamera
    cam.updateMatrixWorld()
    const { cam: m, rt, v, plane, clip, q } = refl
    m.position.set(cam.position.x, -cam.position.y, cam.position.z)
    m.up.set(0, 1, 0).applyQuaternion(cam.quaternion)
    m.up.y *= -1
    v.set(0, 0, -1).applyQuaternion(cam.quaternion)
    v.y *= -1
    m.lookAt(v.add(m.position))
    m.far = cam.far
    m.updateMatrixWorld()
    m.projectionMatrix.copy(cam.projectionMatrix)
    u.uTexM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse)
    plane.setComponents(0, 1, 0, 0.02).applyMatrix4(m.matrixWorldInverse)
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
    const p = m.projectionMatrix.elements
    q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14])
    clip.multiplyScalar(2 / clip.dot(q))
    p[2] = clip.x
    p[6] = clip.y
    p[10] = clip.z + 1
    p[14] = clip.w
    const prev = gl.getRenderTarget()
    const bg = scene.background
    const sky = scene.getObjectByName('sky')
    if (sky) sky.visible = false
    const alpha = gl.getClearAlpha()
    gl.setClearAlpha(0)
    gl.setRenderTarget(rt)
    gl.clear()
    gl.render(scene, m)
    gl.setRenderTarget(prev)
    gl.setClearAlpha(alpha)
    if (sky) sky.visible = true
    scene.background = bg
    u.uReflect.value = rt.texture
  })
  return (
    <>
      <primitive object={mesh} />
      <primitive object={shadow} />
    </>
  )
}
