import { DX, DZ } from './grid'
import { stairAt } from './rules'
import { CLUB, DECK, DRIVE, HELI, JETTY, LAWN, SAND, type World, cellKey } from './world'

export interface Shop { id: string; name: string; color: string; accent: string; /** Einrichtung */ stock: string[] }
/** Kennungen sind Teil des Speicherformats: nur anhängen. */
export const SHOPS: Shop[] = [
  { id: 'baeckerei', name: 'Bäckerei', color: '#c9733f', accent: '#fff1d6', stock: ['theke', 'vitrine', 'brotregal', 'brotregal', 'bistro'] },
  { id: 'cafe', name: 'Café', color: '#6f4b3a', accent: '#f3dcc0', stock: ['theke', 'vitrine', 'bistro', 'stuhl', 'bistro', 'regal'] },
  { id: 'blumen', name: 'Blumenladen', color: '#4f8a5b', accent: '#ffd9e2', stock: ['theke', 'blumenstand', 'blumenstand', 'pflanze', 'pflanze'] },
  { id: 'buecher', name: 'Buchladen', color: '#3f5f86', accent: '#f6e4bd', stock: ['theke', 'regal', 'regal', 'buchtisch', 'sessel'] },
  { id: 'mode', name: 'Boutique', color: '#b4557a', accent: '#fff0f2', stock: ['theke', 'kleiderstange', 'kleiderstange', 'puppe', 'spiegel'] },
  { id: 'obst', name: 'Feinkost', color: '#5f8a35', accent: '#fff3c4', stock: ['theke', 'obststand', 'warenregal', 'obststand', 'warenregal'] },
  { id: 'eis', name: 'Eisdiele', color: '#e07f95', accent: '#e2fbf4', stock: ['eistheke', 'theke', 'bistro', 'stuhl', 'warenregal'] },
  { id: 'spielzeug', name: 'Spielzeugladen', color: '#d9483b', accent: '#ffe28a', stock: ['theke', 'spielzeug', 'spielzeug', 'spielzeug', 'rundteppich'] },
]
export const shopOf = (id: string | undefined) => SHOPS.find((s) => s.id === id)
export const isWalkable = (v: number) => v === DECK || v === SAND || v === LAWN || v === DRIVE || v === JETTY || v === HELI
export const isOpenFront = (w: World, x: number, y: number, z: number, d: number) => {
  const v = w.get(x + DX[d], y, z + DZ[d])
  return isWalkable(v) && !stairAt(w, x + DX[d], y, z + DZ[d])
}
/** Kante mit der Ladentür: bevorzugt dort, wo man davorstehen kann. -1 = ringsum zugebaut */
export function shopDoor(w: World, x: number, y: number, z: number): number {
  let any = -1
  for (let d = 0; d < 4; d++) {
    if (isOpenFront(w, x, y, z, d)) return d
    const v = w.get(x + DX[d], y, z + DZ[d])
    if (any < 0 && v < 0 && v !== CLUB && !stairAt(w, x + DX[d], y, z + DZ[d])) any = d
  }
  return any
}
/** Kommt Kundschaft zu Fuß hin? */
export const reachable = (w: World, x: number, y: number, z: number) => [0, 1, 2, 3].some((d) => isOpenFront(w, x, y, z, d))
export const shopAt = (w: World, x: number, y: number, z: number) => shopOf(w.shops.get(cellKey(x, y, z)))
