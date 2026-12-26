import { BASE, CELL, FLOOR, floorY, toLattice } from './grid'
import { STILT } from '../goldriff/items'
import { hash } from './hash'
import { isLighthouse, towerSpan } from './rules'
import { EMPTY, ROCK, type World, YACHT, isValidCell } from './world'

export type Cell = { x: number; y: number; z: number }
export interface Hit {
  /** getroffener Block oder null (Wasser) */
  block: Cell | null
  /** Zelle, in die gebaut würde, oder null */
  place: Cell | null
  /** Trefferpunkt in Weltkoordinaten */
  point: [number, number, number]
}

/** Ungefähre Dachhöhe über der Zelle, damit auch das Anklicken von Dachflächen sitzt. */
function roofHeight(w: World, x: number, y: number, z: number, u: number, v: number) {
  if (w.get(x, y, z) === ROCK) return 0
  const edge = Math.min(u, 1 - u, v, 1 - v)
  if (w.mode === 'goldriff' && w.get(x, y, z) !== STILT) return 0.06
  const span = towerSpan(w, x, y, z)
  if (isLighthouse(span)) return edge > 0.2 ? 1.9 : 0.15
  return (span ? 3.6 + hash(x, z, 7) : 1.9) * edge
}

/**
 * Strahlverfolgung direkt im Zellgitter statt gegen die Meshes: unabhängig von der Polygonzahl
 * und damit auch auf dem iPad bei jeder Zeigerbewegung billig.
 */
export function pick(w: World, o: [number, number, number], d: [number, number, number]): Hit | null {
  const top = floorY(w.maxLevel + 1) + 2.6
  let t = 0
  if (o[1] > top) {
    if (d[1] >= 0) return null
    t = (top - o[1]) / d[1]
  }
  const step = 0.06
  let pc: Cell | null = null
  for (let i = 0; i < 6000; i++, t += step) {
    const px = o[0] + d[0] * t
    const py = o[1] + d[1] * t
    const pz = o[2] + d[2] * t
    if (d[1] > 0 && py > top) return null
    const l = toLattice(px, pz, 6)
    const x = Math.floor(l.x)
    const z = Math.floor(l.z)
    const y = Math.floor((py - BASE) / FLOOR)
    const point: Hit['point'] = [px, py, pz]
    if (py <= 0) {
      const c = { x, y: 0, z }
      return { block: null, place: isValidCell(x, 0, z) && !w.filled(x, 0, z) ? c : null, point }
    }
    const from = pc
    const cur = { x, y, z }
    if (y < 0) {
      // Kaimauer
      if (w.filled(x, 0, z)) return resolve(w, { x, y: 0, z }, from, point)
    } else {
      const v = w.get(x, y, z)
      if (v >= 0 || v === ROCK || (v === YACHT && py - BASE < 0.8)) return resolve(w, cur, from, point)
      if (v !== EMPTY && v !== YACHT && py - floorY(y) < 0.07) return { block: cur, place: cur, point }
      if (v === EMPTY && w.house(x, y - 1, z)) {
        const h = roofHeight(w, x, y - 1, z, l.x - x, l.z - z)
        if (py - floorY(y) < h) return { block: { x, y: y - 1, z }, place: isValidCell(x, y, z) ? cur : null, point }
      }
      // Turmdach ragt über ein Geschoss hinaus
      if (v === EMPTY && w.get(x, y - 1, z) === EMPTY && w.house(x, y - 2, z) && py - floorY(y - 1) < roofHeight(w, x, y - 2, z, l.x - x, l.z - z))
        return { block: { x, y: y - 2, z }, place: isValidCell(x, y - 1, z) ? { x, y: y - 1, z } : null, point }
    }
    pc = cur
    if (t > 900 * CELL) return null
  }
  return null
}

function resolve(w: World, block: Cell, from: Cell | null, point: Hit['point']): Hit {
  if (!from) return { block, place: null, point }
  let place: Cell
  if (from.x !== block.x || from.z !== block.z) {
    // Seitenwand: Nachbarzelle auf gleicher Höhe; bei diagonalem Übertritt die nähere Achse
    place = { x: from.x, y: block.y, z: from.z }
    if (from.x !== block.x && from.z !== block.z) place = { x: from.x, y: block.y, z: block.z }
  } else place = { x: block.x, y: from.y < block.y ? block.y - 1 : block.y + 1, z: block.z }
  const v = w.get(place.x, place.y, place.z)
  const ok = isValidCell(place.x, place.y, place.z) && v < 0 && v !== ROCK
  return { block, place: ok ? place : null, point }
}
