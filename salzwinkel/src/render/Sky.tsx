import { useFrame, useThree } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BackSide, Color, type DirectionalLight, Fog, type HemisphereLight, type Mesh, Object3D, ShaderMaterial, Vector3 } from 'three'
import { useGame } from '../state/useGame'
import { controls } from './controls'
import { U, env, shadowsActive, touchShadows } from './env'

export function Sky() {
  const ref = useRef<Mesh>(null)
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: U,
        vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `
        varying vec3 vD; uniform float uTime,uNight; uniform vec3 uSunDir,uSunCol,uTop,uHorizon;
        float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float fbm(vec2 p){ float a=0.5,s=0.0; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+7.1; a*=0.5; } return s; }
        void main(){
          vec3 d=normalize(vD); float y=max(d.y,0.0);
          vec3 c=mix(uHorizon,uTop,pow(smoothstep(0.0,0.75,y),0.7));
          float s=max(dot(d,uSunDir),0.0);
          c+=uSunCol*(pow(s,6.0)*0.16+pow(s,60.0)*0.25)*(1.0-0.75*uNight);
          c+=uSunCol*smoothstep(mix(0.9988,0.9991,uNight),0.9994,s)*mix(1.6,0.9,uNight);
          if(d.y>0.02){
            vec2 q=d.xz/(d.y+0.16);
            float f=fbm(q*0.9+uTime*0.006); float cl=smoothstep(0.5,0.78,f)*smoothstep(0.02,0.22,d.y);
            float lit=smoothstep(0.75,0.45,fbm(q*0.9+uTime*0.006+uSunDir.xz*0.12));
            vec3 cc=mix(mix(uHorizon,uTop,0.35),mix(vec3(1.0),uSunCol,0.35)*mix(1.0,0.32,uNight),0.45+0.5*lit);
            c=mix(c,cc,cl*0.75);
            vec2 g=d.xz/(d.y+0.5)*70.0; vec2 id=floor(g); float r=h(id);
            float st=step(0.965,r)*smoothstep(0.32,0.0,length(fract(g)-0.5))*(0.6+0.4*sin(uTime*(1.0+r*2.0)+r*50.0));
            c+=vec3(0.9,0.95,1.0)*st*uNight*(1.0-cl)*smoothstep(0.05,0.3,d.y);
          }
          gl_FragColor=vec4(c,1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
      }),
    [],
  )
  // Funktioniert für Haupt- und Spiegelkamera
  return (
    <mesh ref={ref} name="sky" renderOrder={-10} frustumCulled={false} material={mat} onBeforeRender={(_r, _s, cam) => { ref.current!.matrixWorld.makeTranslation(cam.matrixWorld.elements[12], cam.matrixWorld.elements[13], cam.matrixWorld.elements[14]); ref.current!.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, ref.current!.matrixWorld) }}>
      <sphereGeometry args={[50, 32, 20]} />
    </mesh>
  )
}

export function Lights() {
  const sun = useRef<DirectionalLight>(null)
  const hemi = useRef<HemisphereLight>(null)
  const target = useMemo(() => new Object3D(), [])
  const quality = useGame((s) => s.level)
  const { scene, gl } = useThree()
  const fog = useMemo(() => new Fog(new Color(), 90, 420), [])
  const last = useRef({ x: 1e9, z: 1e9, r: 0 })
  const v = useMemo(() => new Vector3(), [])
  const size = quality === 'hoch' ? 4096 : quality === 'mittel' ? 2048 : 1024

  useFrame(() => {
    const l = sun.current!
    scene.fog = fog
    fog.color.copy(U.uHorizon.value)
    fog.near = 60 + controls.dist * 0.8
    fog.far = 300 + controls.dist * 2
    if (env.dirty) {
      l.color.copy(U.uSunCol.value)
      l.intensity = env.sunIntensity
      hemi.current!.color.copy(env.hemiSky)
      hemi.current!.groundColor.copy(env.hemiGround)
      hemi.current!.intensity = env.hemi
      env.dirty = false
      touchShadows(0.1)
      last.current.r = 0
    }
    // Schattenausschnitt folgt dem Blick in groben Schritten, damit Kanten nicht flimmern
    const r = Math.min(75, Math.max(13, Math.ceil((controls.dist * 0.8) / 8) * 8))
    const grid = r / 5
    const x = Math.round(controls.target.x / grid) * grid
    const z = Math.round(controls.target.z / grid) * grid
    if (x !== last.current.x || z !== last.current.z || r !== last.current.r) {
      last.current = { x, z, r }
      target.position.set(x, 0, z)
      target.updateMatrixWorld()
      l.position.copy(target.position).add(v.copy(U.uSunDir.value).multiplyScalar(110))
      const c = l.shadow.camera
      c.left = c.bottom = -r
      c.right = c.top = r
      c.near = 10
      c.far = 220
      c.updateProjectionMatrix()
      l.shadow.normalBias = 0.02 + r * 0.0011
      touchShadows(0.1)
    }
    if (shadowsActive()) gl.shadowMap.needsUpdate = true
  })
  return (
    <>
      <hemisphereLight ref={hemi} />
      <primitive object={target} />
      <directionalLight key={size} ref={sun} castShadow target={target} shadow-mapSize-width={size} shadow-mapSize-height={size} shadow-bias={-0.0004} shadow-radius={2.2} />
    </>
  )
}
