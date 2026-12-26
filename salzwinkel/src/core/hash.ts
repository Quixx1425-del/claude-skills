/** Deterministische Zufallswerte: gleiche Zelle → immer gleiches Ergebnis (wichtig für Speichern/Laden). */
export function hash(a: number, b = 0, c = 0, d = 0): number {
  let h = 0x9e3779b9 ^ Math.imul(a | 0, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13) ^ (b | 0), 0xc2b2ae35)
  h = Math.imul(h ^ (h >>> 16) ^ (c | 0), 0x27d4eb2f)
  h = Math.imul(h ^ (h >>> 15) ^ (d | 0), 0x165667b1)
  h ^= h >>> 13
  h = Math.imul(h, 0x9e3779b1)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** Kleiner Zufallsgenerator für die Inselerzeugung. */
export function rng(seed: number) {
  let i = 0
  return () => hash(seed, ++i, 77)
}

export const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
