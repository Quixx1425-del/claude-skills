import { Box3, DirectionalLight, Group, HemisphereLight, Mesh, NeutralToneMapping, PMREMGenerator, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { FURNITURE } from '../core/furniture'
import { MATS } from './kit'
import { model } from './models'

/** Vorschaubilder der Möbel: einmal gerendert, danach nur noch Bilder. */
const done = new Map<string, string>()
const wait = new Set<() => void>()
let running = false
export const thumb = (id: string) => done.get(id)
export function onThumbs(fn: () => void) {
  wait.add(fn)
  if (!running && done.size < FURNITURE.length) void run()
  return () => void wait.delete(fn)
}
async function run() {
  running = true
  const S = 144
  const r = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
  r.setSize(S, S, false)
  r.toneMapping = NeutralToneMapping
  const scene = new Scene()
  const pm = new PMREMGenerator(r)
  scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.55
  const sun = new DirectionalLight('#fff0d8', 2.6)
  sun.position.set(2, 4, 3)
  scene.add(sun, new HemisphereLight('#fff8ee', '#d9c6ac', 0.9))
  const cam = new PerspectiveCamera(24, 1, 0.1, 50)
  for (const f of FURNITURE) {
    if (done.has(f.id)) continue
    const g = new Group()
    for (const p of model(f.id, 0)) g.add(new Mesh(p.geo, MATS[p.mat]))
    scene.add(g)
    const b = new Box3().setFromObject(g)
    const c = b.getCenter(new Vector3())
    const R = b.getSize(new Vector3()).length() / 2
    const d = R / Math.sin((12 * Math.PI) / 180)
    cam.position.set(c.x + d * 0.5, c.y + d * (f.rug ? 0.85 : 0.38), c.z + d * 0.78)
    cam.lookAt(c)
    r.render(scene, cam)
    done.set(f.id, r.domElement.toDataURL('image/png'))
    scene.remove(g)
    if (done.size % 3 === 0) { wait.forEach((w) => w()); await new Promise((q) => setTimeout(q, 0)) }
  }
  pm.dispose()
  r.dispose()
  r.forceContextLoss()
  running = false
  wait.forEach((w) => w())
}
