/** Möbelbaukasten: abgerundete Körper, Kissen, Drehteile und Rohre, zusammengefasst je Material. */
import { BoxGeometry, BufferAttribute, type BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide, Euler, LatheGeometry, type Material, Matrix4, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, SphereGeometry, TubeGeometry, Vector2, Vector3 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

export type Mat = 'holz' | 'holzv' | 'stoff' | 'lack' | 'keramik' | 'metall' | 'glas' | 'licht' | 'blatt' | 'matt'
const NOISE = /* glsl */ `float h3(vec3 p){p=fract(p*0.3183+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`
function detail<T extends Material>(m: T, code: string): T {
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;')
    s.fragmentShader = `varying vec3 vO;\n${NOISE}\n` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n${code}`)
  }
  m.customProgramCacheKey = () => code
  return m
}
const grain = (q: string) => `{ vec3 q=${q}; float w=n3(q*vec3(1.2,9.0,9.0)); float g=n3(vec3(q.x*2.0,q.yz*60.0)+w*3.0); float r=sin((w*2.0+q.y*3.0+q.z*3.0)*16.0)*0.5+0.5; diffuseColor.rgb*=0.8+0.17*g+0.13*r; }`
export const MATS: Record<Mat, Material> = {
  holz: detail(new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), grain('vO')),
  holzv: detail(new MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), grain('vO.yxz')),
  stoff: detail(new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.95, sheen: 0.55, sheenRoughness: 0.6, sheenColor: new Color('#fff4e6') }), `{ float w=sin(vO.x*420.0)*sin(vO.y*420.0+vO.z*420.0); diffuseColor.rgb*=0.93+0.05*w*(1.0-smoothstep(2.0,6.0,-vViewPosition.z*-1.0))+0.09*n3(vO*28.0); }`),
  lack: new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 0.45, clearcoatRoughness: 0.25 }),
  keramik: new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.16, clearcoat: 0.8, clearcoatRoughness: 0.08 }),
  metall: new MeshStandardMaterial({ vertexColors: true, roughness: 0.27, metalness: 0.55 }),
  glas: new MeshPhysicalMaterial({ color: '#dff4f4', roughness: 0.04, transparent: true, opacity: 0.24, depthWrite: false, side: DoubleSide }),
  licht: new MeshStandardMaterial({ vertexColors: true, emissive: '#ffd9a0', emissiveIntensity: 0.35, roughness: 0.7, side: DoubleSide }),
  blatt: new MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: DoubleSide }),
  matt: new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
}
export type Part = { mat: Mat; geo: BufferGeometry }

export class Kit {
  private list = new Map<Mat, BufferGeometry[]>()
  private m = new Matrix4()
  private mat: Mat = 'matt'
  private c = new Color()
  use(mat: Mat, color: string) {
    this.mat = mat
    this.c.set(color)
    return this
  }
  /** Teilgruppe verschieben/drehen */
  at(x: number, y: number, z: number, fn: () => void, ry = 0, rx = 0, rz = 0, s = 1) {
    const old = this.m.clone()
    this.m.multiply(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'YXZ')), new Vector3(s, s, s)))
    fn()
    this.m.copy(old)
  }
  put(g: BufferGeometry, x = 0, y = 0, z = 0) {
    if (g.index) g = g.toNonIndexed()
    g.translate(x, y, z).applyMatrix4(this.m)
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    const n = g.attributes.position.count
    const c = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) this.c.toArray(c, i * 3)
    g.setAttribute('color', new BufferAttribute(c, 3))
    if (!this.list.has(this.mat)) this.list.set(this.mat, [])
    this.list.get(this.mat)!.push(g)
  }
  /** Quader mit gerundeten Kanten; y ist die Unterkante */
  box(w: number, h: number, d: number, x = 0, y = 0, z = 0, r = 0.012) {
    const q = Math.min(r, w / 2.01, h / 2.01, d / 2.01)
    this.put(q > 0.003 ? new RoundedBoxGeometry(w, h, d, q > 0.03 ? 4 : 2, q) : new BoxGeometry(w, h, d), x, y + h / 2, z)
  }
  /** Prall gefülltes Kissen: in der Mitte dick, an den Nähten dünn */
  pillow(w: number, h: number, d: number, x = 0, y = 0, z = 0, puff = 0.5) {
    const g = new RoundedBoxGeometry(w, h, d, 6, Math.min(w, h, d) * 0.42)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) / w) * 2, v = (p.getZ(i) / d) * 2
      const k = Math.max(0, 1 - u * u) * Math.max(0, 1 - v * v)
      p.setY(i, p.getY(i) * (1 - puff * 0.5 + puff * Math.sqrt(k)))
    }
    g.computeVertexNormals()
    this.put(g, x, y + h / 2, z)
  }
  cyl(rt: number, rb: number, h: number, x = 0, y = 0, z = 0, seg = 24) {
    this.put(new CylinderGeometry(rt, rb, h, seg), x, y + h / 2, z)
  }
  ball(rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, seg = 20) {
    this.put(new SphereGeometry(1, seg, Math.round(seg * 0.7)).scale(rx, ry, rz), x, y, z)
  }
  /** Drehteil aus [Radius, Höhe] */
  lathe(pts: [number, number][], x = 0, y = 0, z = 0, seg = 32) {
    this.put(new LatheGeometry(pts.map(([r, q]) => new Vector2(Math.max(r, 0.0001), q)), seg), x, y, z)
  }
  tube(pts: [number, number, number][], r: number, seg = 0, closed = false) {
    this.put(new TubeGeometry(new CatmullRomCurve3(pts.map((p) => new Vector3(...p)), closed, 'catmullrom', 0.5), seg || pts.length * 5, r, 9, closed))
  }
  /** Gerader Stab */
  rod(a: [number, number, number], b: [number, number, number], r: number) {
    const A = new Vector3(...a), B = new Vector3(...b)
    const g = new CylinderGeometry(r, r, A.distanceTo(B), 12)
    g.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), B.clone().sub(A).normalize()))
    const c = A.add(B).multiplyScalar(0.5)
    this.put(g, c.x, c.y, c.z)
  }
  /** Gebogenes Blatt, wächst entlang +z und hängt am Ende */
  leaf(L: number, W: number, droop: number) {
    const n = 7
    const pos: number[] = []
    const P = (i: number, s: number): [number, number, number] => {
      const t = i / n
      const w = W * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.05)), 0.8) * 0.5
      return [s * w, L * 0.45 * t - droop * t * t + Math.abs(s) * w * 0.35, L * t * 0.9]
    }
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const [a, b, c, d] = [P(i, 0), P(i + 1, 0), P(i + 1, s), P(i, s)]
      pos.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
    const g = new BoxGeometry().toNonIndexed()
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    g.computeVertexNormals()
    this.put(g)
  }
  finish(): Part[] {
    return [...this.list].map(([mat, l]) => ({ mat, geo: mergeGeometries(l)! }))
  }
}
