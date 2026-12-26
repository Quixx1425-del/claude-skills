import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { useEffect, useMemo, useRef } from 'react'
import { BoxGeometry, Color, type DirectionalLight, DoubleSide, type Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, PCFShadowMap, PMREMGenerator, type PerspectiveCamera, Plane, Raycaster, Shape, ShapeGeometry, Vector2, Vector3 } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { DX, DZ } from '../core/grid'
import { type Furniture } from '../core/furniture'
import { type Item, ROOM, type Room, type RoomSide, type Spot, fits, halfSize, kindOf, facing, snap, topAt } from '../core/rooms'
import { shopOf } from '../core/shops'
import { Crowd, peopleClock } from '../people/model'
import { U } from '../render/env'
import { Kit, MATS } from './kit'
import { model } from './models'
import { Folk } from './folk'
import { texture } from './surfaces'

const H = 2.7
const T = 0.14
export interface Hold { def: Furniture; col: number; rot: number; fixed: boolean; from?: Item }
export interface RoomProps {
  room: Room; items: Item[]; hold: Hold | null; selected: Item | null; level: 'hoch' | 'mittel' | 'niedrig'
  onPlace: (s: Spot) => void; onPick: (i: Item | null) => void; onMove: (i: Item, s: Spot) => void
}
const NO = () => {}

/** Wandstück 4 m breit mit Öffnung, x entlang der Wand, z nach außen */
function wallShape(w: number, hole?: [number, number, number, number]) {
  const s = new Shape([new Vector2(-w / 2, 0), new Vector2(w / 2, 0), new Vector2(w / 2, H), new Vector2(-w / 2, H)])
  if (hole) { const [x, y, hw, h] = hole; s.holes.push(new Shape([new Vector2(x - hw, y), new Vector2(x - hw, y + h), new Vector2(x + hw, y + h), new Vector2(x + hw, y)])) }
  const g = new ShapeGeometry(s)
  const p = g.attributes.position, uv = g.attributes.uv
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 2, p.getY(i) / 2.7)
  return g
}
function fittings(side: RoomSide, room: Room) {
  const k = new Kit()
  const shop = shopOf(room.shop)
  const trim = '#fbf7ee'
  if (side.kind === 'fenster') {
    const [hw, y, h] = shop ? [1.55, 0.55, 1.7] : [0.75, 0.9, 1.35]
    k.use('lack', trim)
    k.box(hw * 2 + 0.16, 0.08, T + 0.08, 0, y + h, 0, 0.01)
    k.box(hw * 2 + 0.3, 0.05, T + 0.24, 0, y - 0.05, -0.05, 0.015)
    for (const s of [-1, 1]) k.box(0.08, h, T + 0.08, s * (hw + 0.04), y, 0, 0.01)
    for (const i of shop ? [-0.33, 0.33] : [0]) k.box(0.045, h, 0.05, i * hw * 2, y, 0.03, 0.006)
    if (!shop) k.box(hw * 2, 0.04, 0.05, 0, y + h * 0.68, 0.03, 0.006)
    k.use('glas', '#fff')
    k.box(hw * 2, h, 0.01, 0, y, 0.03, 0)
    if (!shop) {
      k.use('metall', '#d1a24a'); k.rod([-hw - 0.32, y + h + 0.2, -0.14], [hw + 0.32, y + h + 0.2, -0.14], 0.013)
      for (const s of [-1, 1]) { k.ball(0.028, 0.028, 0.028, s * (hw + 0.33), y + h + 0.2, -0.14, 12); k.use('stoff', '#f1e3cc'); for (let i = 0; i < 6; i++) k.at(s * (hw + 0.26 - i * 0.068), y - 0.3, -0.14 + (i % 2) * 0.03, () => k.cyl(0.04, 0.046, h + 0.49, 0, 0, 0, 12)); k.use('metall', '#d1a24a') }
    }
  } else if (side.kind === 'tuer') {
    const col = shop?.color ?? '#3f7f83'
    k.use('lack', trim); k.box(1.16, 0.09, T + 0.08, 0, 2.1, 0, 0.01); for (const s of [-1, 1]) k.box(0.09, 2.1, T + 0.08, s * 0.535, 0, 0, 0.01)
    k.use('lack', col); for (const s of [-1, 1]) k.box(0.13, 2.08, 0.05, s * 0.425, 0.01, 0.02, 0.008); k.box(0.75, 0.13, 0.05, 0, 1.96, 0.02, 0.008); k.box(0.75, 0.75, 0.05, 0, 0.01, 0.02, 0.008); k.box(0.52, 0.5, 0.07, 0, 0.13, 0.02, 0.02)
    k.use('glas', '#fff'); k.box(0.74, 1.2, 0.012, 0, 0.76, 0.02, 0); k.use('lack', col); k.box(0.035, 1.2, 0.04, 0, 0.76, 0.02, 0.004); k.box(0.74, 0.035, 0.04, 0, 1.35, 0.02, 0.004)
    k.use('metall', '#d1a24a'); k.cyl(0.028, 0.028, 0.01, 0.4, 1.0, -0.02); k.rod([0.4, 1.02, -0.01], [0.4, 1.02, -0.07], 0.01); k.rod([0.4, 1.02, -0.07], [0.29, 1.02, -0.07], 0.012)
    k.use('stoff', '#a8754f'); k.box(0.85, 0.018, 0.5, 0, 0.001, -0.42, 0.006); k.use('stoff', '#8a5c3d'); k.box(0.73, 0.02, 0.38, 0, 0.001, -0.42, 0.006)
  }
  return k.finish()
}

function Shell({ room }: { room: Room }) {
  const groups = useRef<(Group | null)[]>([])
  const wallTex = useMemo(() => texture('wand', room.wall), [room.wall])
  const floorTex = useMemo(() => texture('boden', room.floor), [room.floor])
  useEffect(() => () => wallTex.dispose(), [wallTex])
  useEffect(() => () => floorTex.dispose(), [floorTex])
  const built = useMemo(() => [0, 1, 2, 3].map((d) => room.sides.filter((s) => s.d === d).map((s) => {
    const shop = !!room.shop
    const hole: [number, number, number, number] | undefined = s.kind === 'fenster' ? (shop ? [0, 0.55, 1.55, 1.7] : [0, 0.9, 0.75, 1.35]) : s.kind === 'tuer' ? [0, 0, 0.5, 2.1] : undefined
    const parts = fittings(s, room)
    const k = new Kit()
    k.use('lack', '#fbf7ee')
    // Sockelleiste und Deckenprofil, an der Tür unterbrochen
    for (const [a, b] of s.kind === 'tuer' ? [[-2, -0.58], [0.58, 2]] : [[-2, 2]]) k.box(b - a, 0.11, 0.025, (a + b) / 2, 0, -T / 2 - 0.012, 0.005)
    k.box(4, 0.07, 0.05, 0, H - 0.07, -T / 2 - 0.02, 0.012)
    return { s, key: `${s.x},${s.z}`, inner: wallShape(ROOM, hole), parts: [...parts, ...k.finish()], pos: [(s.x - room.x0 + 0.5) * ROOM + DX[d] * (ROOM / 2 + T / 2), 0, (s.z - room.z0 + 0.5) * ROOM + DZ[d] * (ROOM / 2 + T / 2)] as [number, number, number], ry: Math.atan2(DX[d], DZ[d]) }
  })), [room])
  const plinth = useMemo(() => new BoxGeometry(ROOM + T * 2, 0.34, T), [])
  const mats = useMemo(() => ({ out: new MeshStandardMaterial({ color: '#efe5d3', roughness: 0.9 }), base: new MeshStandardMaterial({ color: '#d9cbb4', roughness: 0.9 }) }), [])
  const v = useMemo(() => new Vector3(), [])
  useFrame(({ camera }) => {
    v.copy(camera.position).sub(new Vector3((room.nx * ROOM) / 2, 0, (room.nz * ROOM) / 2)).setY(0).normalize()
    groups.current.forEach((g, d) => { if (g) g.visible = v.x * DX[d] + v.z * DZ[d] < 0.12 })
  })
  return (
    <group>
      {room.cells.map((c) => (
        <mesh key={`${c.x},${c.z}`} receiveShadow rotation-x={-Math.PI / 2} position={[(c.x - room.x0 + 0.5) * ROOM, 0, (c.z - room.z0 + 0.5) * ROOM]}>
          <planeGeometry args={[ROOM, ROOM]} />
          <meshStandardMaterial map={floorTex} map-repeat={[2, 2]} roughness={room.floor === 4 || room.floor === 2 ? 0.28 : 0.5} />
        </mesh>
      ))}
      {built.map((l, d) => (
        <group key={d}>
          {l.map((p) => <mesh key={p.key} geometry={plinth} material={mats.base} position={[p.pos[0], -0.172, p.pos[2]]} rotation-y={p.ry} receiveShadow />)}
          <group ref={(g) => void (groups.current[d] = g)}>
            {l.map((p) => (
              <group key={p.key} position={p.pos} rotation-y={p.ry}>
                <mesh geometry={p.inner} position-z={-T / 2} receiveShadow>
                  <meshStandardMaterial map={wallTex} roughness={room.wall === 6 ? 0.25 : 0.88} side={DoubleSide} />
                </mesh>
                <mesh geometry={p.inner} position-z={T / 2} material={mats.out} />
                <mesh position={[0, H + 0.02, 0]} material={mats.out}><boxGeometry args={[ROOM + T, 0.04, T]} /></mesh>
                {p.parts.map((q) => <mesh key={q.mat + q.geo.id} geometry={q.geo} material={MATS[q.mat]} castShadow={q.mat !== 'glas'} receiveShadow />)}
              </group>
            ))}
          </group>
        </group>
      ))}
    </group>
  )
}

function Model({ id, col, tint }: { id: string; col: number; tint?: MeshBasicMaterial }) {
  return model(id, col).map((p) => <mesh key={p.mat} geometry={p.geo} material={tint ?? MATS[p.mat]} castShadow={!tint && p.mat !== 'glas'} receiveShadow={!tint} raycast={NO} />)
}

const boxGeo = new BoxGeometry(1, 1, 1)
const hidden = new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, colorWrite: false })

function Piece({ item, room, hideable }: { item: Item; room: Room; hideable: boolean }) {
  const g = useRef<Group>(null)
  const t = useRef(0)
  useFrame(({ camera }, dt) => {
    if (!g.current) return
    t.current = Math.min(1, t.current + dt * 3.2)
    const k = t.current
    g.current.scale.setScalar(k >= 1 ? 1 : 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2)
    if (hideable) {
      const out = [-Math.round(Math.sin((item.rot * Math.PI) / 2)), -Math.round(Math.cos((item.rot * Math.PI) / 2))]
      const x = camera.position.x - (room.nx * ROOM) / 2, z = camera.position.z - (room.nz * ROOM) / 2
      g.current.visible = (x * out[0] + z * out[1]) / Math.hypot(x, z) < 0.12
    }
  })
  return (
    <group ref={g} position={[item.x, item.y, item.z]} rotation-y={(item.rot * Math.PI) / 2} scale={0.001}>
      <Model id={item.def.id} col={item.col} />
      <mesh geometry={boxGeo} material={hidden} userData={{ item }} position-y={item.def.rug ? 0.01 : item.def.h / 2} scale={[item.def.w, item.def.rug ? 0.02 : item.def.h, item.def.d]} />
    </group>
  )
}

function World(p: RoomProps) {
  const { gl, scene, camera, size } = useThree()
  const sun = useRef<DirectionalLight>(null)
  const orbit = useRef<{ enabled: boolean; target: Vector3; update: () => void } | null>(null)
  const { room, items } = p
  const night = U.uNight.value
  const cx = (room.nx * ROOM) / 2, cz = (room.nz * ROOM) / 2
  const span = Math.max(room.nx, room.nz) * ROOM

  useEffect(() => {
    const pm = new PMREMGenerator(gl)
    const env = pm.fromScene(new RoomEnvironment(), 0.04)
    scene.environment = env.texture
    scene.environmentIntensity = night > 0.5 ? 0.24 : 0.46
    scene.background = new Color(night > 0.5 ? '#26324f' : '#bfe0e2')
    ;(MATS.licht as MeshStandardMaterial).emissiveIntensity = night > 0.5 ? 1.7 : 0.35
    pm.dispose()
    return () => env.dispose()
  }, [gl, scene, night])
  useEffect(() => {
    const portrait = size.width < size.height ? 1.75 : 1
    const d = (span * 1.25 + 4.6) * portrait
    // Blickrichtung wählen, aus der die meisten Möbel ihre Vorderseite zeigen
    let best = 0, top = -1e9
    for (let q = 0; q < 4; q++) {
      const [vx, vz] = [q === 0 || q === 3 ? 1 : -1, q < 2 ? 1 : -1]
      const s = items.reduce((a, i) => { const [fx, fz] = facing(i.rot); return a + (fx * vx + fz * vz) * i.def.h * i.def.w }, q ? 0 : 0.1) + room.sides.reduce((a, e) => a - (e.kind === 'wand' ? 0 : 0.7) * (DX[e.d] * vx + DZ[e.d] * vz), 0)
      if (s > top) { top = s; best = q }
    }
    camera.position.set(cx + d * 0.62 * (best === 0 || best === 3 ? 1 : -1), d * 0.78, cz + d * 0.72 * (best < 2 ? 1 : -1))
    // Licht über die Schulter, damit die sichtbaren Wände hell sind
    sun.current?.position.set(cx + (span * 0.55 + 2) * (best === 0 || best === 3 ? 1 : -1), span * 0.9 + 6, cz + (span * 0.45 + 2) * (best < 2 ? 1 : -1))
    if (orbit.current) { orbit.current.target.set(cx, 0.7, cz); orbit.current.update() }
    // nur beim Betreten einrahmen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.x0, room.z0, room.y, room.nx, room.nz])

  // Platz für die Möbelleiste: Raum etwas nach oben rücken
  useEffect(() => {
    const c = camera as PerspectiveCamera
    c.setViewOffset(size.width, size.height, 0, Math.min(110, size.height * 0.13), size.width, size.height)
    return () => c.clearViewOffset()
  }, [camera, size])

  // Figuren
  const folk = useMemo(() => new Folk(room), [room])
  useEffect(() => folk.update(items), [folk, items])
  const crowd = useMemo(() => new Crowd(6, 'raum', 1, true), [])
  useEffect(() => () => crowd.dispose(), [crowd])
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05)
    peopleClock.value += d
    folk.tick(d)
    crowd.update(folk.people)
  })

  // Eingabe: Ziehen verschiebt Möbel, Tippen wählt oder setzt
  const live = useRef(p)
  live.current = p
  const ghost = useRef<Group>(null)
  const st = useRef<{ spot: Spot | null; ok: boolean; drag: Item | null; down: [number, number] | null; moved: boolean }>({ spot: null, ok: false, drag: null, down: null, moved: false })
  const good = useMemo(() => new MeshBasicMaterial({ color: '#4fd6b2', transparent: true, opacity: 0.55, depthWrite: false }), [])
  const bad = useMemo(() => new MeshBasicMaterial({ color: '#ff5a4a', transparent: true, opacity: 0.55, depthWrite: false }), [])
  useEffect(() => {
    const el = gl.domElement
    const ray = new Raycaster()
    const ndc = new Vector2()
    const floor = new Plane(new Vector3(0, 1, 0), 0)
    const at = new Vector3()
    const aim = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2)
      ray.setFromCamera(ndc, camera)
    }
    const hit = (): Item | null => {
      const l: Mesh[] = []
      scene.traverseVisible((o) => { if (o.userData.item) l.push(o as Mesh) })
      const h = ray.intersectObjects(l, false)
      // Teppiche nur, wenn nichts darauf getroffen wird
      return ((h.find((q) => !(q.object.userData.item as Item).def.rug) ?? h[0])?.object.userData.item as Item) ?? null
    }
    const spotFor = (def: Furniture, rot: number, fixed: boolean, skip?: Item) => {
      const { room, items } = live.current
      // Wandschmuck in Wandhöhe zielen, Kleines auf Tischhöhe
      const k = kindOf(def)
      let h = k === 'wall' ? def.wall! + def.h / 2 : 0
      const cast = () => ray.ray.intersectPlane(floor.set(new Vector3(0, 1, 0), -h), at)
      if (!cast()) return false
      const others = items.filter((i) => i !== skip)
      if (k === 'small') { const t = hit(); if (t?.def.top) { h = t.def.top; cast() } }
      let s = snap(room, def, at.x, at.z, rot, fixed)
      if (k === 'small') s = { x: Math.round(at.x / 0.25) * 0.25, z: Math.round(at.z / 0.25) * 0.25, rot }
      st.current.spot = s
      st.current.ok = fits(room, others, def, s.x, s.z, s.rot, skip)
      const g = ghost.current
      if (g) { g.visible = true; g.position.set(s.x, k === 'wall' ? def.wall! : k === 'small' ? topAt(others, s.x, s.z) : 0.004, s.z); g.rotation.y = (s.rot * Math.PI) / 2; g.traverse((o) => { if (o instanceof Mesh && o.userData.frame) o.material = st.current.ok ? good : bad }) }
      return true
    }
    const down = (e: PointerEvent) => {
      if (!e.isPrimary || e.button) return
      aim(e)
      const s = st.current
      s.down = [e.clientX, e.clientY]
      s.moved = false
      const i = live.current.hold ? null : hit()
      s.drag = i && i === live.current.selected ? i : null
      if (s.drag && orbit.current) orbit.current.enabled = false
    }
    const move = (e: PointerEvent) => {
      if (!e.isPrimary) return
      const s = st.current
      if (s.down && Math.hypot(e.clientX - s.down[0], e.clientY - s.down[1]) > 7) s.moved = true
      aim(e)
      const { hold } = live.current
      if (hold && !(s.down && s.moved)) spotFor(hold.def, hold.rot, hold.fixed)
      else if (s.drag && s.moved) spotFor(s.drag.def, s.drag.rot, false, s.drag)
      else if (!hold) el.style.cursor = hit() ? 'pointer' : 'grab'
    }
    const up = (e: PointerEvent) => {
      if (!e.isPrimary) return
      const s = st.current
      const was = s.down
      s.down = null
      if (orbit.current) orbit.current.enabled = true
      const { hold } = live.current
      if (s.drag && s.moved) { if (s.spot && s.ok) live.current.onMove(s.drag, s.spot); if (ghost.current) ghost.current.visible = false }
      else if (was && !s.moved) {
        aim(e)
        if (hold) { if (spotFor(hold.def, hold.rot, hold.fixed) && s.spot && s.ok) live.current.onPlace(s.spot); if (e.pointerType !== 'mouse' && ghost.current) ghost.current.visible = false }
        else live.current.onPick(hit())
      }
      s.drag = null
    }
    const cancel = () => { st.current.down = null; st.current.drag = null; if (orbit.current) orbit.current.enabled = true; if (ghost.current) ghost.current.visible = false }
    el.addEventListener('pointerdown', down, true)
    el.addEventListener('pointermove', move)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', cancel)
    return () => { el.removeEventListener('pointerdown', down, true); el.removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel) }
  }, [gl, camera, scene, good, bad])
  useEffect(() => { if (ghost.current) ghost.current.visible = false }, [p.hold?.def, p.selected])

  useEffect(() => { sun.current?.target.position.set(cx, 0, cz); sun.current?.target.updateMatrixWorld() }, [cx, cz])
  const lamps = items.filter((i) => i.def.light).slice(0, 5)
  const shown = p.hold ? { def: p.hold.def, col: p.hold.col } : p.selected ? { def: p.selected.def, col: p.selected.col } : null
  return (
    <>
      <hemisphereLight args={[night > 0.5 ? '#8d9cd6' : '#fdf6ea', night > 0.5 ? '#6b5a66' : '#d6bfa3', night > 0.5 ? 0.6 : 0.95]} />
      <directionalLight ref={sun} castShadow color={night > 0.5 ? '#a9bcff' : '#ffeccb'} intensity={night > 0.5 ? 0.6 : 2.5} shadow-mapSize={p.level === 'niedrig' ? [1024, 1024] : [2048, 2048]} shadow-bias={-0.0003} shadow-normalBias={0.025} shadow-radius={5}
        shadow-camera-left={-span * 0.8 - 1} shadow-camera-right={span * 0.8 + 1} shadow-camera-top={span * 0.8 + 1} shadow-camera-bottom={-span * 0.8 - 1} shadow-camera-far={span * 3 + 20} />
      {night > 0.5 && <pointLight position={[cx, 2.5, cz]} color="#ffd6a0" intensity={7 + span} distance={span + 5} decay={1.6} />}
      {lamps.map((i, n) => <pointLight key={n} position={[i.x, i.y - (i.def.wall ?? 0) + i.def.light! + 0.1, i.z]} color={i.def.id === 'kamin' ? '#ff9a4a' : '#ffcf8c'} intensity={night > 0.5 ? 5 : 1.1} distance={5} decay={1.7} />)}
      <Shell room={room} />
      {items.map((i) => <Piece key={`${i.cell.x},${i.cell.z}|${i.raw.join()}`} item={i} room={room} hideable={kindOf(i.def) === 'wall'} />)}
      {p.selected && <Ring item={p.selected} />}
      <group ref={ghost} visible={false}>
        {shown && <><Model id={shown.def.id} col={shown.col} /><mesh userData={{ frame: true }} raycast={NO} geometry={boxGeo} material={good} position-y={shown.def.h / 2} scale={[shown.def.w + 0.02, shown.def.h + 0.02, shown.def.d + 0.02]} /></>}
      </group>
      {crowd.meshes.map((m) => <primitive key={m.uuid} object={m} />)}
      <OrbitControls ref={orbit as never} makeDefault enableDamping dampingFactor={0.12} minDistance={3} maxDistance={span * 2.4 + 9} minPolarAngle={0.15} maxPolarAngle={1.42} enablePan panSpeed={0.7} />
      {p.level === 'hoch' && (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <N8AO halfRes aoRadius={0.5} distanceFalloff={0.6} intensity={2.4} color="#3a2418" />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
          <SMAA />
        </EffectComposer>
      )}
    </>
  )
}
function Ring({ item }: { item: Item }) {
  const m = useMemo(() => new MeshBasicMaterial({ color: '#12a3ad', transparent: true, depthTest: false, toneMapped: false }), [])
  useFrame(({ clock }) => { m.opacity = 0.7 + 0.25 * Math.sin(clock.elapsedTime * 5) })
  const [x, z] = halfSize(item.def, item.rot)
  const bars: [number, number, number, number][] = [[0, z + 0.05, x * 2 + 0.14, 0.035], [0, -z - 0.05, x * 2 + 0.14, 0.035], [x + 0.05, 0, 0.035, z * 2 + 0.14], [-x - 0.05, 0, 0.035, z * 2 + 0.14]]
  return <group position={[item.x, item.y + 0.02, item.z]}>{bars.map((b, i) => <mesh key={i} raycast={NO} renderOrder={9} geometry={boxGeo} material={m} position={[b[0], 0, b[1]]} scale={[b[2], 0.02, b[3]]} />)}</group>
}

export function RoomCanvas(p: RoomProps) {
  return (
    <Canvas key={p.level} shadows={{ type: PCFShadowMap }} dpr={[1, p.level === 'niedrig' ? 1 : p.level === 'mittel' ? 1.5 : 2]} camera={{ fov: 32, near: 0.1, far: 200 }} gl={{ antialias: p.level !== 'hoch', toneMapping: NeutralToneMapping, powerPreference: 'high-performance' }}
      onCreated={({ gl, scene, camera }) => { if (import.meta.env.DEV || location.hash === '#debug') Object.assign(window, { __raum: { gl, scene, camera } }) }} aria-label="Raum: Tippen setzt oder wählt Möbel, Ziehen dreht die Ansicht">
      <World {...p} />
    </Canvas>
  )
}
