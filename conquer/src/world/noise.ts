/** Kachelbares Value-Noise für Texturen und Stofffalten. Deterministisch, damit die Welt immer gleich aussieht. */
export function hash(x: number, y: number, seed = 0): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const mod = (a: number, n: number) => ((a % n) + n) % n;
export function noise(x: number, y: number, period: number, seed = 0): number {
  const xi = Math.floor(x); const yi = Math.floor(y);
  const fx = x - xi; const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx); const v = fy * fy * (3 - 2 * fy);
  const x0 = mod(xi, period); const x1 = mod(xi + 1, period); const y0 = mod(yi, period); const y1 = mod(yi + 1, period);
  const a = hash(x0, y0, seed); const b = hash(x1, y0, seed); const c = hash(x0, y1, seed); const d = hash(x1, y1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x: number, y: number, period: number, octaves = 4, seed = 0): number {
  let sum = 0; let amp = 0.5;
  for (let i = 0; i < octaves; i++) { sum += amp * noise(x, y, period, seed + i); x *= 2; y *= 2; period *= 2; amp *= 0.5; }
  return sum;
}
export function series(seed: number) { let i = 0; return (lo = 0, hi = 1) => lo + hash(++i, 17, seed) * (hi - lo); }
