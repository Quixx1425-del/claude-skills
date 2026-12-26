import { bridgeFrom } from '../core/rules'
import type { World } from '../core/world'
import { MeshBuilder, type MeshData } from './MeshBuilder'
import { resort } from '../goldriff/build'
import { facades } from './facade'
import { plaza, quays } from './props'
import { type Extras, ground, houseRoof, houseWalls } from './shell'
import { bridge, stairs, supports } from './structure'

export const CHUNK = 6
export const chunkOf = (v: number) => Math.floor(v / CHUNK)
export const chunkKey = (cx: number, cz: number) => `${cx},${cz}`

export interface ChunkResult { mesh: MeshData; extras: Extras }

/** Erzeugt die komplette Geometrie eines 6×6-Zellen-Abschnitts in einem einzigen Mesh. */
export function buildChunk(w: World, cx: number, cz: number, birthOf?: (key: string, delay: number, x: number, z: number) => number): ChunkResult {
  let ox = 0
  let oz = 0
  const b = new MeshBuilder(birthOf ? (k, d) => birthOf(k, d, ox, oz) : undefined)
  const extras: Extras = { smokes: [], beacons: [], boats: [], helis: [] }
  for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++)
    for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) {
      ox = x
      oz = z
      for (let y = 0; y <= w.maxLevel; y++) {
        if (!w.filled(x, y, z)) continue
        if (w.mode === 'goldriff') {
          resort(b, w, x, y, z, extras)
          continue
        }
        ground(b, w, x, y, z)
        supports(b, w, x, y, z)
        if (w.house(x, y, z)) {
          houseWalls(b, w, x, y, z)
          facades(b, w, x, y, z)
          houseRoof(b, w, x, y, z, extras)
        } else {
          stairs(b, w, x, y, z)
          plaza(b, w, x, y, z)
          if (y === 0) quays(b, w, x, z, extras)
          for (const d of [0, 1] as const) {
            const br = bridgeFrom(w, x, y, z, d)
            if (br) bridge(b, br)
          }
        }
      }
    }
  return { mesh: b.finish(), extras }
}
