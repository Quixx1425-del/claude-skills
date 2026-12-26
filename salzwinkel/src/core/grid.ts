/**
 * Das "Strömungsgitter": ein unendliches Quadratgitter, das durch eine glatte Funktion verbogen wird.
 * Dadurch wirken Gassen organisch, während Nachbarschaften einfach ganzzahlig bleiben.
 * Dieselbe Formel existiert in GLSL (siehe WARP_GLSL) für das Raster auf dem Wasser.
 */
export const CELL = 2
export const FLOOR = 1.5
export const BASE = 0.42
export const MAX_LEVEL = 24
export const WORLD_R = 60
export const SEABED = -0.8

const warpX = (x: number, z: number) => 0.34 * Math.sin(0.62 * z + 0.21 * x + 0.7) + 0.16 * Math.sin(1.13 * z - 0.47 * x + 2.1)
const warpZ = (x: number, z: number) => 0.34 * Math.sin(0.57 * x - 0.18 * z + 1.9) + 0.16 * Math.sin(1.21 * x + 0.39 * z + 4.2)

export const WARP_GLSL = /* glsl */ `
vec2 warpOffset(vec2 p){
  return vec2(
    0.34*sin(0.62*p.y+0.21*p.x+0.7)+0.16*sin(1.13*p.y-0.47*p.x+2.1),
    0.34*sin(0.57*p.x-0.18*p.y+1.9)+0.16*sin(1.21*p.x+0.39*p.y+4.2));
}
vec2 toLattice(vec2 w){
  vec2 q=w/${CELL.toFixed(1)}; vec2 p=q;
  for(int i=0;i<7;i++) p=q-warpOffset(p);
  return p;
}`

export type P2 = { x: number; z: number }

/** Gitter → Welt */
export function toWorld(x: number, z: number): P2 {
  return { x: CELL * (x + warpX(x, z)), z: CELL * (z + warpZ(x, z)) }
}

/** Welt → Gitter (Fixpunkt-Iteration, konvergiert, da die Verzerrung kontrahierend ist) */
export function toLattice(wx: number, wz: number, iterations = 9): P2 {
  const qx = wx / CELL
  const qz = wz / CELL
  let x = qx
  let z = qz
  for (let i = 0; i < iterations; i++) {
    const nx = qx - warpX(x, z)
    z = qz - warpZ(x, z)
    x = nx
  }
  return { x, z }
}

/** Transformiert eine Gitter-Normale korrekt in die Welt (inverse Transponierte der Jacobi-Matrix). */
export function normalToWorld(x: number, z: number, nx: number, nz: number): P2 {
  const e = 1e-3
  const a = 1 + (warpX(x + e, z) - warpX(x - e, z)) / (2 * e)
  const b = (warpX(x, z + e) - warpX(x, z - e)) / (2 * e)
  const c = (warpZ(x + e, z) - warpZ(x - e, z)) / (2 * e)
  const d = 1 + (warpZ(x, z + e) - warpZ(x, z - e)) / (2 * e)
  const ox = d * nx - c * nz
  const oz = -b * nx + a * nz
  const l = Math.hypot(ox, oz) || 1
  return { x: ox / l, z: oz / l }
}

export const floorY = (y: number) => BASE + y * FLOOR

/** Richtungen: 0 +x, 1 +z, 2 -x, 3 -z */
export const DX = [1, 0, -1, 0] as const
export const DZ = [0, 1, 0, -1] as const

export const inWorld = (x: number, z: number) => x * x + z * z <= WORLD_R * WORLD_R
