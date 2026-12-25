import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { fbm, noise, series } from './noise';

const cache = new Map<string, THREE.BufferGeometry>();
export function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = cache.get(key);
  if (!g) { g = make(); cache.set(key, g); }
  return g;
}

/** Projiziert UVs entlang der dominanten Normalen in Metern. Texturen haben so überall denselben Maßstab. */
export function boxUv(g: THREE.BufferGeometry, grainAxis: 'x' | 'y' | 'z' = 'x') {
  const geo = g.index ? g.toNonIndexed() : g;
  const p = geo.attributes.position; const n = geo.attributes.normal; const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i += 3) {
    const ax = Math.abs(n.getX(i) + n.getX(i + 1) + n.getX(i + 2)); const ay = Math.abs(n.getY(i) + n.getY(i + 1) + n.getY(i + 2)); const az = Math.abs(n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2));
    const drop = ax > ay && ax > az ? 'x' : ay > az ? 'y' : 'z';
    const axes = (['x', 'y', 'z'] as const).filter((a) => a !== drop);
    if (axes[1] === grainAxis) axes.reverse();
    for (let k = i; k < i + 3; k++) {
      const c = { x: p.getX(k), y: p.getY(k), z: p.getZ(k) };
      uv[k * 2] = c[axes[0]]; uv[k * 2 + 1] = c[axes[1]];
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

export const rounded = (w: number, h: number, d: number, r = 0.008, grain: 'x' | 'y' | 'z' = 'x') =>
  cached(`r${w}|${h}|${d}|${r}|${grain}`, () => boxUv(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), grain));

export const lathe = (key: string, pts: [number, number][], seg = 40) =>
  cached(`l${key}`, () => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(pts.length * 6), seg));
/** Drehkörper mit harten Kanten zwischen den Punkten. */
export const latheHard = (key: string, pts: [number, number][], seg = 40) =>
  cached(`h${key}`, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg));

export const tube = (key: string, pts: [number, number, number][], r: number, seg = 48, radial = 10) =>
  cached(`t${key}`, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'centripetal'), seg, r, radial));

/** Rechteck mit runden Ecken, extrudiert mit Fase. Liegt in XY, Tiefe entlang Z. */
export const slab = (w: number, h: number, depth: number, r: number, bevel = 0.004) =>
  cached(`s${w}|${h}|${depth}|${r}|${bevel}`, () => {
    const s = new THREE.Shape(); const x = w / 2 - bevel; const y = h / 2 - bevel; const k = Math.max(0.001, r - bevel);
    s.moveTo(-x + k, -y); s.lineTo(x - k, -y); s.absarc(x - k, -y + k, k, -Math.PI / 2, 0); s.lineTo(x, y - k); s.absarc(x - k, y - k, k, 0, Math.PI / 2);
    s.lineTo(-x + k, y); s.absarc(-x + k, y - k, k, Math.PI / 2, Math.PI); s.lineTo(-x, -y + k); s.absarc(-x + k, -y + k, k, Math.PI, Math.PI * 1.5);
    const g = new THREE.ExtrudeGeometry(s, { depth: depth - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 10 });
    g.translate(0, 0, -(depth - bevel * 2) / 2);
    return g;
  });

/** Gewölbtes Polster: dichtes Gitter mit Krümmung über beide Achsen. */
export function cushion(key: string, w: number, d: number, h: number, opts: { dish?: number; waterfall?: number; bendX?: number } = {}) {
  return cached(`c${key}`, () => {
    const g = new RoundedBoxGeometry(w, h, d, 8, Math.min(h * 0.48, 0.05));
    const dense = new THREE.BoxGeometry(w, h, d, 28, 6, 28); g.dispose();
    const p = dense.attributes.position; const r = Math.min(h * 0.49, 0.045);
    const v = new THREE.Vector3(); const core = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      core.set(THREE.MathUtils.clamp(v.x, -w / 2 + r, w / 2 - r), THREE.MathUtils.clamp(v.y, -h / 2 + r, h / 2 - r), THREE.MathUtils.clamp(v.z, -d / 2 + r, d / 2 - r));
      const dir = v.clone().sub(core); if (dir.lengthSq() > 1e-9) v.copy(core).add(dir.normalize().multiplyScalar(r));
      const nx = v.x / (w / 2); const nz = v.z / (d / 2);
      if (v.y > 0) v.y += (1 - nx * nx) * (1 - nz * nz) * h * 0.18;
      v.y += (opts.dish ?? 0) * nx * nx - (opts.waterfall ?? 0) * Math.max(0, nz - 0.4) ** 2;
      v.y += (opts.bendX ?? 0) * nz * nz;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    dense.computeVertexNormals();
    return boxUv(dense);
  });
}

/** Kissen: zwei Kuppeln mit eingezogenen Rändern und Knitterfalten. */
export function pillow(key: string, w: number, d: number, t: number, seed: number) {
  return cached(`p${key}`, () => {
    const n = 36; const parts = [1, -1].map((side) => {
      const g = new THREE.PlaneGeometry(2, 2, n, n); const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i); const v = p.getY(i);
        const puff = Math.pow(Math.max(0, (1 - u ** 4) * (1 - v ** 4)), 0.55);
        const crease = (fbm(u * 3 + 8, v * 3 + 8, 64, 3, seed) - 0.45) * 0.16 * puff;
        p.setXYZ(i, (u * w) / 2 * (1 - 0.07 * (1 - v * v) * u * u), side * (puff + crease) * t / 2, (v * d) / 2 * (1 - 0.09 * (1 - u * u) * v * v));
      }
      if (side === 1) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } }
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
      g.computeVertexNormals(); return g;
    });
    return mergeGeometries(parts);
  });
}

/** Decke, die über drei Bettkanten fällt. Ursprung: Oberkante Matratze, Fußende bei +z. */
export function duvet(key: string, w: number, l: number, hang: number, thick: number, seed: number) {
  return cached(`d${key}`, () => {
    const g = new THREE.PlaneGeometry(1, 1, 90, 100); const p = g.attributes.position; const uv = g.attributes.uv; const r = 0.07;
    const drape = (s: number, half: number): [number, number] => {
      const a = Math.abs(s); const flat = half - r; const sign = Math.sign(s);
      if (a <= flat) return [s, 0];
      const arc = (a - flat) / r;
      if (arc < Math.PI / 2) return [sign * (flat + Math.sin(arc) * r), -(1 - Math.cos(arc)) * r];
      return [sign * half, -r - (a - flat - (r * Math.PI) / 2)];
    };
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * (w + 2 * hang); const v = (0.5 - p.getY(i)) * (l + hang);
      const [x, dx] = drape(u, w / 2 + thick * 0.6); const [z, dz] = drape(v - l / 2, l / 2);
      const down = Math.min(1, -(dx + dz) / 0.12);
      const puff = (fbm(u * 5 + 20, v * 5 + 20, 256, 4, seed) - 0.45) * 0.085 + Math.sin(u * 11 + noise(v * 4, u * 3, 64, seed) * 6) * 0.007;
      const folds = Math.sin((Math.abs(dx) > Math.abs(dz) ? v : u) * 26 + noise(u * 3 + 9, v * 3 + 9, 64, seed) * 5) * 0.016 * down;
      p.setXYZ(i, x + (Math.abs(dx) > 0.01 ? Math.sign(u) * folds : 0), Math.max(-hang, dx + dz) + thick + puff * (1 - down * 0.7), z + (dz < -0.01 ? folds : 0));
      uv.setXY(i, u, v);
    }
    g.computeVertexNormals(); return g;
  });
}

/** Vorhangbahn mit weichen, oben gerafften Falten. */
export function curtain(key: string, w: number, h: number, folds: number, seed: number) {
  return cached(`v${key}`, () => {
    const g = new THREE.PlaneGeometry(w, h, folds * 14, 24); const p = g.attributes.position; const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i); const v = uv.getY(i);
      const phase = u * folds * Math.PI * 2 + (noise(u * 7, v * 2, 64, seed) - 0.5) * 2.2 * (1 - v);
      p.setZ(i, Math.sin(phase) * (0.028 + 0.02 * (1 - v)) + Math.sin(phase * 0.5 + 1) * 0.012);
      p.setX(i, p.getX(i) * (1 - 0.06 * Math.sin(v * Math.PI)) + Math.cos(phase) * 0.008);
      uv.setXY(i, u * w * 2, v * h);
    }
    g.computeVertexNormals(); return g;
  });
}

export function merged(key: string, make: () => THREE.BufferGeometry[]) { return cached(`m${key}`, () => mergeGeometries(make().map((g) => (g.index ? g.toNonIndexed() : g)))); }
export function moved(g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  return g.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
}
export function tint(g: THREE.BufferGeometry, color: string) {
  const c = new THREE.Color(color); const n = g.attributes.position.count; const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}

const SPINES = ['#d8cdb8', '#a34a33', '#24423f', '#c7983f', '#3d4a58', '#e7dfcf', '#6d3b2c', '#7f9183', '#1f2426', '#b7a07d'];
/** Buchreihe entlang x, Rücken nach +z. Eine Geometrie mit Vertexfarben, also ein Draw Call. */
export const bookRow = (key: string, length: number, maxH: number, seed: number) => merged(`books${key}`, () => {
  const r = series(seed); const out: THREE.BufferGeometry[] = [];
  for (let x = 0; x < length; ) {
    const t = r(0.014, 0.042); const h = maxH * r(0.68, 1); const d = r(0.12, 0.17); const color = SPINES[Math.floor(r(0, SPINES.length))];
    if (x + t > length) break;
    const lean = r() < 0.08 ? -0.14 : 0;
    const add = (g: THREE.BufferGeometry, c: string, dx = 0, dy = 0, dz = 0) => out.push(tint(moved(g.index ? g.toNonIndexed() : g, x + t / 2 + dx, h / 2 + dy, d / 2 - 0.17 + dz, 0, 0, lean), c));
    add(new RoundedBoxGeometry(t, h, d, 2, 0.003), color);
    add(new THREE.BoxGeometry(t * 0.76, 0.002, d * 0.94), '#efe8d8', 0, h / 2, -0.004);
    if (t > 0.022) { add(new THREE.BoxGeometry(t * 0.7, 0.004, 0.001), '#e9dcb8', 0, h * 0.28, d / 2 + 0.0004); add(new THREE.BoxGeometry(t * 0.7, h * 0.16, 0.001), '#e9dcb8', 0, h * 0.1, d / 2 + 0.0004); }
    x += t + 0.0012 + (lean ? 0.03 : 0);
  }
  return out;
});

/** Monsterablatt mit Einschnitten, leicht gewölbt. Stiel sitzt im Ursprung, Spitze zeigt nach +y. */
export const monsteraLeaf = () => cached('monstera', () => {
  const s = new THREE.Shape(); const outline = (a: number) => 0.5 * Math.pow(Math.sin(a), 0.75) * (1 - 0.22 * Math.cos(a));
  const pts: THREE.Vector2[] = []; const n = 74;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI; const cut = Math.max(0, Math.sin(a * 11)) ** 5 * (a > 0.5 && a < 2.5 ? 0.62 : 0);
    pts.push(new THREE.Vector2(outline(a) * (1 - cut), 0.5 - Math.cos(a) * 0.55 - (a < 0.5 ? (0.5 - a) * 0.12 : 0)));
  }
  s.setFromPoints([...pts, ...pts.slice(1, -1).reverse().map((q) => new THREE.Vector2(-q.x, q.y))]);
  const g = new THREE.ShapeGeometry(s, 4); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); const y = p.getY(i); p.setZ(i, -Math.abs(x) * 0.28 + x * x * 0.3 - (y - 0.3) ** 2 * 0.42); }
  g.computeVertexNormals(); return g;
});
export const smallLeaf = () => cached('smallLeaf', () => {
  const g = new THREE.CircleGeometry(0.5, 14); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); const y = p.getY(i) + 0.5; const w = Math.pow(Math.sin(Math.min(1, Math.max(0, y)) * Math.PI), 0.4); p.setXYZ(i, x * 0.78 * w, y, -Math.abs(x) * 0.35 - (y - 0.4) ** 2 * 0.3); }
  g.computeVertexNormals(); return g;
});
