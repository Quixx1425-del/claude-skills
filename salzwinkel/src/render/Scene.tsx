import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, addAfterEffect, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing'
import gsap from 'gsap'
import { ToneMappingMode } from 'postprocessing'
import { useEffect, useRef, useState } from 'react'
import { NeutralToneMapping, type PerspectiveCamera, Vector2, Vector3 } from 'three'
import { pick } from '../core/picking'
import { city } from '../state/city'
import { act, tint, useGame } from '../state/useGame'
import { unlockAudio } from '../ui/audio'
import { CityMesh, cityCentre, cityStats } from './City'
import { Cursor, aimState } from './Cursor'
import { Beacons, Boats, Bursts, Gulls, Smoke, burst } from './Life'
import { Dolphins, Fireworks, Helicopter } from './Fun'
import { People, peopleStats } from './People'
import { Lights, Sky } from './Sky'
import { NO_REFLECT, Water } from './Water'
import { controls } from './controls'
import { U, env, setHour } from './env'

/** Schnittstelle der Szene für die Oberfläche */
export const stage = {
  capture: null as null | (() => Promise<Blob | null>),
  resetCamera(animate = true, phi?: number) {
    const { centre, radius } = cityCentre()
    controls.frame(centre.x, centre.z, radius, animate, phi)
  },
}

function Input() {
  const { gl, camera, size } = useThree()
  const sizeRef = useRef(size)
  sizeRef.current = size
  useEffect(() => {
    const ndc = new Vector2()
    const v = new Vector3()
    const hitAt = (x: number, y: number) => {
      const s = sizeRef.current
      ndc.set((x / s.width) * 2 - 1, 1 - (y / s.height) * 2)
      camera.updateMatrixWorld()
      v.set(ndc.x, ndc.y, 0.5).unproject(camera).sub(camera.position).normalize()
      return pick(city.world, camera.position.toArray(), v.toArray())
    }
    let last: [number, number] | null = null
    const run = (x: number, y: number, erase: boolean) => {
      unlockAudio()
      if (useGame.getState().photo || useGame.getState().menu || useGame.getState().room) return
      const c = act(hitAt(x, y), erase)
      if (c.length) burst(c, tint)
      if (last) aimState.hit = hitAt(...last)
    }
    return controls.attach(gl.domElement, {
      hover: (x, y) => {
        last = [x, y]
        aimState.hit = hitAt(x, y)
      },
      leave: () => {
        last = null
        aimState.hit = null
      },
      primary: (x, y) => run(x, y, false),
      secondary: (x, y) => run(x, y, true),
    })
  }, [gl, camera])
  return null
}

function Clock() {
  const hour = useGame((s) => s.hour)
  const cycle = useGame((s) => s.dayCycle)
  const h = useRef({ v: hour })
  useEffect(() => {
    if (cycle) return
    // auf dem kürzesten Weg über die Uhr
    let to = hour
    while (to - h.current.v > 12) to -= 24
    while (to - h.current.v < -12) to += 24
    const tw = gsap.to(h.current, { v: to, duration: Math.min(1.8, 0.25 + Math.abs(to - h.current.v) * 0.22), ease: 'sine.out', onUpdate: () => setHour(h.current.v), onComplete: () => void (h.current.v = env.hour) })
    return () => void tw.kill()
  }, [hour, cycle])
  useEffect(() => {
    h.current.v = hour
    setHour(hour)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const { camera } = useThree()
  const tick = useRef(0)
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1)
    U.uTime.value += dt
    if (cycle) {
      h.current.v = (h.current.v + dt * 0.12) % 24
      tick.current += dt
      if (tick.current > 0.12) {
        tick.current = 0
        setHour(h.current.v)
      }
    }
    controls.update(camera as PerspectiveCamera, dt)
  }, -10)
  useEffect(() => {
    camera.layers.enable(NO_REFLECT)
  }, [camera])
  return null
}

/** Stimmung der Welt, langsamer Schwenk im Startmenü, Kamera beim Wechsel einrahmen */
function WorldMood() {
  const mode = useGame((s) => s.mode)
  const menu = useGame((s) => s.menu)
  const id = useGame((s) => s.cityId)
  const room = useGame((s) => !!s.room)
  useEffect(() => {
    env.tropic = mode === 'goldriff'
    setHour(env.hour)
  }, [mode])
  useEffect(() => {
    controls.spin = menu
    controls.enabled = !menu && !room
  }, [menu, room])
  const first = useRef(true)
  useEffect(() => {
    if (first.current) first.current = false
    else stage.resetCamera()
  }, [id, menu])
  return null
}

function Capture() {
  const { gl, setDpr } = useThree()
  const get = useThree((s) => s.get)
  useEffect(() => {
    stage.capture = () =>
      new Promise((resolve) => {
        const before = get().viewport.dpr
        const px = gl.domElement.clientWidth * gl.domElement.clientHeight
        setDpr(Math.min(3, Math.max(before, Math.sqrt(8.3e6 / px))))
        let n = 0
        const off = addAfterEffect(() => {
          // zwei Bilder warten, bis alle Puffer die neue Größe haben, dann im selben Tick kopieren
          if (++n < 3) return
          off()
          const c = document.createElement('canvas')
          c.width = gl.domElement.width
          c.height = gl.domElement.height
          c.getContext('2d')!.drawImage(gl.domElement, 0, 0)
          setDpr(before)
          c.toBlob(resolve, 'image/png')
        })
      })
    return () => void (stage.capture = null)
  }, [gl, setDpr, get])
  return null
}

function Effects() {
  const [night, setNight] = useState(U.uNight.value > 0.3)
  useFrame(() => {
    const n = U.uNight.value > 0.3
    if (n !== night) setNight(n)
  })
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={1.1} distanceFalloff={0.9} intensity={2.1} color="#2b2348" halfRes quality="medium" />
      <Bloom mipmapBlur intensity={night ? 0.75 : 0.12} luminanceThreshold={night ? 0.95 : 1.4} luminanceSmoothing={0.3} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <SMAA />
    </EffectComposer>
  )
}

export function Scene() {
  const level = useGame((s) => s.level)
  const paused = useGame((s) => !!s.room)
  const auto = useGame((s) => s.quality === 'auto')
  const max = level === 'hoch' ? 2 : level === 'mittel' ? 1.75 : 1.25
  const [scale, setScale] = useState(1)
  useEffect(() => setScale(1), [level])
  const dpr = Math.min(typeof devicePixelRatio === 'number' ? devicePixelRatio : 1, max) * scale
  return (
    <Canvas
      shadows="percentage"
      frameloop={paused ? 'never' : 'always'}
      dpr={dpr}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping, toneMappingExposure: 1 }}
      camera={{ fov: 32, near: 0.5, far: 1800, position: [20, 18, 24] }}
      onCreated={({ gl }) => {
        stage.resetCamera(false)
        if (import.meta.env.DEV || location.hash === '#debug') Object.assign(window, { __spiel: { gl, city, controls, useGame, stats: cityStats, people: peopleStats, U, stage } })
      }}
      aria-label="Spielfeld: Klicken baut, Ziehen dreht die Ansicht"
    >
      {auto && !paused && (
        <PerformanceMonitor
          bounds={() => [38, 57]}
          flipflops={4}
          onDecline={() => {
            // erst Auflösung, dann Effekte zurücknehmen
            if (scale > 0.8) setScale(0.75)
            else if (level !== 'niedrig') useGame.setState({ level: level === 'hoch' ? 'mittel' : 'niedrig' })
          }}
        />
      )}
      <Clock />
      <Input />
      <Capture />
      <Sky />
      <Lights />
      <CityMesh />
      <Boats />
      <Gulls />
      <Smoke />
      <People />
      <Beacons />
      <Bursts />
      <Fireworks />
      <Helicopter />
      <Dolphins />
      <WorldMood />
      <Cursor />
      <Water />
      {level === 'hoch' && <Effects />}
    </Canvas>
  )
}
