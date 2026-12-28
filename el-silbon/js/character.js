// El Silbón: original cartoon design after the Llanos folk legend. Fully procedural.
// Limbs, neck and hands are smooth tubes re-posed on the CPU each step (no joint gaps);
// head, hat, torso, feet and sack are rigid vertex-coloured meshes in Groups.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { PAL, toon, flat, rng } from './style.js';

const { sin, cos, PI, abs, min, max, hypot, exp, sqrt, floor } = Math;
const TAU = PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const gauss = (d, w) => exp(-(d * d) / (w * w));
const C = (c, dark = 0, to = PAL.ink) => new THREE.Color(c).lerp(new THREE.Color(to), dark);

/** Smooth interpolation in a table [[x, a, b, ...], ...]; returns column `col`. */
function curve(tab, x, col = 1) {
  if (x <= tab[0][0]) return tab[0][col];
  for (let i = 1; i < tab.length; i++) if (x <= tab[i][0]) {
    const p = tab[max(0, i - 2)], a = tab[i - 1], b = tab[i], n = tab[min(tab.length - 1, i + 1)];
    const h = b[0] - a[0], k = (x - a[0]) / h, k2 = k * k, k3 = k2 * k;
    const m0 = (b[col] - p[col]) / (b[0] - p[0] || 1) * h, m1 = (n[col] - a[col]) / (n[0] - a[0] || 1) * h;
    return (2 * k3 - 3 * k2 + 1) * a[col] + (k3 - 2 * k2 + k) * m0 + (3 * k2 - 2 * k3) * b[col] + (k3 - k2) * m1;
  }
  return tab[tab.length - 1][col];
}

/* ---------- colours ---------- */
const COL = {
  skin: C(PAL.skin, 0.4, 0xb4cf6e), skinD: C(PAL.skin, 0.45, 0x355a3a), skinL: C(PAL.skin, 0.55, 0xe6f0a4),
  knuckle: C(PAL.skin, 0.5, 0xb87a78), socket: C(0x2b1f3d), nail: C(0x4b3c38),
  straw: C(PAL.straw), strawD: C(PAL.straw, 0.45, 0x8a5a24), strawL: C(PAL.straw, 0.4, 0xffeeb0), under: C(PAL.straw, 0.62, 0x43294a),
  band: C(0x9e2230), shirt: C(PAL.shirt, 0.3, 0xffefc8), shirtD: C(PAL.shirt, 0.35, 0x7d6c74),
  pants: C(PAL.pants), pantsD: C(PAL.pants, 0.45, 0x251a34), rope: C(0xd8b878),
  sack: C(PAL.sack), sackD: C(PAL.sack, 0.45, 0x553046), sackL: C(PAL.sack, 0.35, 0xe2b57c),
  patchA: C(0x7c4a63), patchB: C(0xc99a4e), bone: C(PAL.bone), boneD: C(PAL.bone, 0.35, 0xa88a6a),
  sole: C(0xc79a55), strap: C(0x8a2c30), hair: C(0x2a2138), lip: C(0xa4707a), ink: C(PAL.ink)
};
const ramp2 = (a, b, k) => a.clone().lerp(b, clamp(k));

/* ---------- geometry helpers ---------- */
function clean(g) { // weld seams, fresh normals
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', g.attributes.position); if (g.attributes.color) o.setAttribute('color', g.attributes.color);
  o.setIndex(g.index);
  const m = mergeVertices(o, 1e-5); m.computeVertexNormals(); return m;
}
function setColors(g, fn) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3), v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = fn.isColor ? fn : fn(v, i); c.set([k.r, k.g, k.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
/** Sphere whose unit direction is mapped through `f` (mutates the vector). */
function blob(ws, hs, f, color) {
  let g = clean(new THREE.SphereGeometry(1, ws, hs));
  const p = g.attributes.position, v = V();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return setColors(g, color);
}
const ball = (x, y, z, rx, ry = rx, rz = rx, color = COL.bone, seg = 10) =>
  blob(seg, max(6, seg - 2), v => v.set(x + v.x * rx, y + v.y * ry, z + v.z * rz), color);
/** Closed sheet: f(u, v, out) for the outer side, thickness inwards (0 = single-sided). wrap = closed in u. */
function shell(nu, nv, f, thick, color, wrap = false) {
  const pos = [], idx = [], col = [], U = nu + 1, a = V(), b = V(), c = V(), n = V();
  const dir = (u, v) => { f(u, v, a); f(min(1, u + 1e-3), v, b); f(max(0, u - 1e-3), v, c); const du = b.clone().sub(c);
    f(u, min(1, v + 1e-3), b); f(u, max(0, v - 1e-3), c); return n.crossVectors(du, b.clone().sub(c)).normalize(); };
  const two = thick > 0;
  for (let s = 0; s < (two ? 2 : 1); s++) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, d = dir(wrap && i === nu ? 0.0011 : u, v); f(wrap && i === nu ? 0 : u, v, a);
    if (s) a.addScaledVector(d, -thick); pos.push(a.x, a.y, a.z);
    const k = color.isColor ? color : color(u, v, s, a); col.push(k.r, k.g, k.b);
  }
  const N = U * (nv + 1), q = (A, B, D, E) => idx.push(A, B, D, B, E, D);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * U + i; q(k, k + 1, k + U, k + U + 1); if (two) q(N + k + 1, N + k, N + k + U + 1, N + k + U); }
  if (two) for (let i = 0; i < nu; i++) { q(N + i, N + i + 1, i, i + 1); const k = nv * U + i; q(k, k + 1, N + k, N + k + 1); }
  if (two && !wrap) for (let j = 0; j < nv; j++) { const k = j * U, m = k + nu; q(N + k + U, N + k, k + U, k); q(N + m, N + m + U, m, m + U); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return clean(g);
}

/* A tube definition: rings [{s, r(a), d(a), c}] ; r = radius or [front/back, side], d = shift along the tube. */
function tubeDef(segs, rings) {
  const n = rings.length * segs, r = new Float32Array(n * 2), d = new Float32Array(n), c = new Float32Array(n * 3), call = (f, a) => typeof f === 'function' ? f(a) : f;
  rings.forEach((g, i) => { for (let j = 0; j < segs; j++) {
    const a = j / segs * TAU, k = i * segs + j, rr = call(g.r, a), cc = call(g.c, a);
    r[k * 2] = rr.length ? rr[0] : rr; r[k * 2 + 1] = rr.length ? rr[1] : rr; d[k] = call(g.d ?? 0, a); c.set([cc.r, cc.g, cc.b], k * 3);
  } });
  return { segs, s: rings.map(g => g.s), r, d, c, n };
}
/** Several tubes in one geometry; write(i, pathFn, hint) re-poses tube i. Angle 0 points along the hint. */
class Tubes {
  constructor(defs, mirror = false) {
    this.defs = defs; const idx = [], col = []; let o = 0;
    for (const d of defs) {
      d.o = o; const S = d.segs, R = d.s.length, tri = (a, b, c) => mirror ? idx.push(a, c, b) : idx.push(a, b, c);
      for (let i = 0; i < R - 1; i++) for (let j = 0; j < S; j++) { const a = o + i * S + j, b = o + i * S + (j + 1) % S; tri(a, b, a + S); tri(b, b + S, a + S); }
      for (let j = 1; j < S - 1; j++) { tri(o, o + j + 1, o + j); const e = o + (R - 1) * S; tri(e, e + j, e + j + 1); }
      col.push(...d.c); o += d.n;
    }
    this.mirror = mirror; this.pos = new Float32Array(o * 3);
    this.geo = new THREE.BufferGeometry(); this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); this.geo.setIndex(idx);
  }
  write(i, path, hint) {
    const d = this.defs[i], S = d.segs, P = V(), Q = V(), T = V(), N = hint.clone(), B = V(); let k = d.o;
    for (let r = 0; r < d.s.length; r++) {
      const s = d.s[r]; path(s + 0.004, Q); path(s - 0.004, T); T.subVectors(Q, T).normalize(); path(s, P);
      N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N);
      for (let j = 0; j < S; j++, k++) {
        const a = j / S * TAU, q = k - d.o, u = cos(a) * d.r[q * 2], w = sin(a) * d.r[q * 2 + 1], e = d.d[q];
        const x = P.x + N.x * u + B.x * w + T.x * e;
        this.pos[k * 3] = this.mirror ? -x : x;
        this.pos[k * 3 + 1] = P.y + N.y * u + B.y * w + T.y * e; this.pos[k * 3 + 2] = P.z + N.z * u + B.z * w + T.z * e;
      }
    }
  }
  done() { this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals(); this.geo.attributes.normal.needsUpdate = true; return this.geo; }
}
/** Static tube through points. r(s), c(s) or constants. */
function tube(pts, r, c, { segs = 7, rings = 14, hint = V(0.13, 0.2, 1), closed = false } = {}) {
  const cv = new THREE.CatmullRomCurve3(pts, closed), R = [];
  for (let i = 0; i <= rings; i++) { const s = i / rings; R.push({ s, r: typeof r === 'function' ? r(s) : r, c: typeof c === 'function' && !c.isColor ? c(s) : c }); }
  const T = new Tubes([tubeDef(segs, R)]);
  T.write(0, (s, o) => { if (closed) return cv.getPoint((s + 1) % 1, o); if (s < 0) return cv.getPoint(0, o).addScaledVector(cv.getTangent(0), s); if (s > 1) return cv.getPoint(1, o).addScaledVector(cv.getTangent(1), s - 1); return cv.getPoint(s, o); }, hint.clone());
  return T.done();
}
/** Ink pen stroke, thick in the middle, pointed at both ends. */
const stroke = (pts, w = 0.006) => tube(pts, s => w * (0.12 + 0.88 * sin(PI * clamp(s, 0.02, 0.98)) ** 0.7), COL.ink, { segs: 3, rings: pts.length > 4 ? 7 : 5 });
const move = (g, p, r, s = 1) => g.applyMatrix4(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(r || new THREE.Euler()), V(s, s, s)));
/** Function giving the outermost surface point of a geometry seen from direction `from` towards `to`. */
function caster(geo) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), rc = new THREE.Raycaster();
  return (from, to, off = 0) => { const d = to.clone().sub(from).normalize(); rc.set(from, d); const h = rc.intersectObject(m)[0];
    return h ? h.point.clone().addScaledVector(d, -off) : to.clone(); };
}
function flipX(s, g) { if (s > 0) return g; const p = g.attributes.position, i = g.index.array; for (let k = 0; k < p.count; k++) p.setX(k, -p.getX(k)); for (let k = 0; k < i.length; k += 3) { const q = i[k]; i[k] = i[k + 1]; i[k + 1] = q; } g.computeVertexNormals(); return g; }
const boneGeo = (len, r = 0.024) => mergeGeometries([
  tube([V(-len / 2, 0, 0), V(0, 0.006, 0), V(len / 2, 0, 0)], s => r * (0.85 + 1.1 * abs(s - 0.5) ** 2 * 2), COL.bone, { segs: 8, rings: 8 }),
  ...[-1, 1].flatMap(x => [-1, 1].map(y => ball(x * (len / 2 + r * 0.5), y * r * 0.95, 0, r * 1.35, r * 1.25, r * 1.2, COL.bone, 9)))]);

/* ---------- proportions ---------- */
const LEG = 1.15, ARM_U = 0.76, ARM_L = 0.78, ANKLE = 0.12, HEAD_SCALE = 1.38, HAND_SCALE = 1.2, SACK_H = 1.08;
const HIP = V(0.125, -0.06, 0), WAIST = V(0, 0.08, 0), SHOULDER = V(0.235, 0.75, -0.02), NECK = V(0, 0.84, 0.02);
const GRIP = V(0, 0.185, 0.062).multiplyScalar(HAND_SCALE); // where a held rod runs through the fist (along hand X)

const STRIDE = 0.68, STANCE = 0.58, CYCLE = 2.0;
/** Ground speed that matches the stance foot sliding backwards in 'walk'. */
export const WALK_SPEED = 2 * STRIDE / (STANCE * CYCLE);

/* ---------- body parts ---------- */
const TORSO = [ // y, half width, half depth, centre z
  [-0.2, 0.13, 0.09, 0.0], [-0.02, 0.118, 0.085, -0.005], [0.12, 0.115, 0.082, -0.03], [0.32, 0.165, 0.12, -0.065],
  [0.52, 0.2, 0.145, -0.075], [0.7, 0.215, 0.135, -0.045], [0.8, 0.165, 0.11, -0.01], [0.87, 0.085, 0.075, 0.02], [0.9, 0.045, 0.045, 0.03]];
const torsoPt = (a, y, off, o) => { const w = curve(TORSO, y, 1) + off, d = curve(TORSO, y, 2) + off; return o.set(sin(a) * w, y, curve(TORSO, y, 3) + cos(a) * d); };
const RIBS = [0.24, 0.33, 0.42, 0.51];

function buildTorso() {
  const skin = blob(22, 26, v => { const y = mix(-0.2, 0.9, (v.y + 1) / 2), a = Math.atan2(v.x, v.z), k = min(1, hypot(v.x, v.z) * 2.4);
    let rib = 0; for (const r of RIBS) rib += gauss(y - r - 0.05 * abs(sin(a)), 0.022);
    torsoPt(a, y, 0.012 * rib, v); const c = curve(TORSO, y, 3); v.x *= k; v.z = c + (v.z - c) * k; },
    v => ramp2(COL.skin, COL.skinD, 0.75 * smooth(0.2, 0.02, v.y)));
  // open undershirt: u goes around the back from one front edge to the other
  const R = rng(5), teeth = Array.from({ length: 15 }, () => R());
  const zig = u => { const x = u * 14, i = floor(x), f = x - i; return mix(teeth[i], teeth[min(14, i + 1)], f) * 0.09 + (abs(f - 0.5) * 2) * 0.075; };
  const shirtFn = (off) => (u, v, o) => {
    const y = mix(0.075 - zig(u), 0.86, v), open = curve([[0, 0.72], [0.3, 0.5], [0.62, 0.42], [0.86, 0.75]], y);
    const a = mix(-PI * 2 + open, -open, u) + PI * 2; // counter-clockwise seen from above so that normals face out
    const fold = 0.012 * sin(a * 9 + y * 5) * (1 - v), edge = 0.02 * (smooth(0.06, 0, u) + smooth(0.94, 1, u));
    return torsoPt(a, y, off + 0.05 * (1 - v) ** 1.6 + fold + edge, o);
  };
  const shirt = shell(56, 11, shirtFn(0.028), 0.014, (u, v, s) => s ? COL.shirtD : ramp2(COL.shirt, COL.shirtD, smooth(0.22, 0, v) * 0.75 + 0.4 * gauss(v - 0.52, 0.04) * gauss(u - 0.3, 0.05)));
  const on = shirtFn(0.034), P = (u, v) => on(u, v, V());
  const lines = [];
  for (const y of RIBS) for (const s of [-1, 1]) lines.push(stroke([0.1, 0.24, 0.42].map(a => torsoPt(a * s * 1.4, y + 0.045 * a - 0.018, 0.0045, V())), 0.0055));
  lines.push(stroke([V(0, 0.6, 0), V(0, 0.42, 0), V(0, 0.27, 0)].map(p => torsoPt(0, p.y, 0.003, p)), 0.005));
  lines.push(stroke([torsoPt(-0.12, 0.09, 0.002, V()), torsoPt(0, 0.075, 0.002, V()), torsoPt(0.12, 0.09, 0.002, V())], 0.007));
  for (const [u, a, b] of [[0.05, 0.12, 0.5], [0.95, 0.1, 0.42], [0.2, 0.03, 0.3], [0.78, 0.05, 0.36], [0.4, 0.04, 0.45], [0.62, 0.05, 0.3]]) lines.push(stroke([P(u, a), P(u + 0.008, (a + b) / 2), P(u, b)], 0.0055));
  // patch with stitches on his right breast and on the back
  const patches = [];
  for (const [u0, v0, w, h, c] of [[0.86, 0.5, 0.045, 0.11, COL.patchB], [0.36, 0.42, 0.06, 0.14, COL.patchA]]) {
    patches.push(shell(9, 6, (u, v, o) => shirtFn(0.045)(u0 + (u - 0.5) * 2 * w + 0.01 * (v - 0.5), v0 + (v - 0.5) * 2 * h, o), 0.012, c));
    for (let i = 0; i < 12; i++) { const k = i / 12 * 4, e = floor(k), f = (k - e) * 2 - 0.8; const [x, y, dx, dy] = [[f, -1, 0, 0.25], [1, f, 0.25, 0], [-f, 1, 0, 0.25], [-1, -f, 0.25, 0]][e];
      const q = (a, b) => shirtFn(0.05)(u0 + a * w, v0 + b * h, V()); lines.push(stroke([q(x - dx, y - dy), q(x, y), q(x + dx, y + dy)], 0.005)); }
  }
  return { solid: mergeGeometries([skin, shirt, ...patches]), ink: mergeGeometries(lines) };
}

function buildPelvis() {
  const seat = blob(24, 16, v => { const w = 0.215 - 0.03 * smooth(-0.2, 1, v.y); const r = min(1, hypot(v.x, v.z) * 1.5) / max(1e-4, hypot(v.x, v.z)); v.set(v.x * r * w, v.y < 0 ? v.y * 0.2 : v.y * 0.085, v.z * r * 0.148 + 0.004); },
    v => ramp2(COL.pants, COL.pantsD, smooth(-0.02, -0.17, v.y)));
  const ring = (y, rr, ph) => tube(Array.from({ length: 14 }, (_, i) => { const a = i / 14 * TAU; return V(sin(a) * 0.194, y + 0.012 * sin(a * 2 + ph), 0.004 + cos(a) * 0.142); }), rr, COL.rope, { segs: 6, rings: 30, closed: true, hint: V(0, 1, 0) });
  const knot = ball(-0.045, 0.03, 0.158, 0.038, 0.032, 0.028, COL.rope);
  const end = (x, y) => tube([V(-0.045, 0.03, 0.16), V(-0.045 + x * 0.6, 0.0, 0.2), V(-0.045 + x, y * 0.55, 0.198), V(-0.045 + x * 1.2, y, 0.17)], s => 0.013 + 0.012 * smooth(0.82, 0.95, s), s => s > 0.8 ? COL.shirt : COL.rope, { segs: 6 });
  const lines = []; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, p = (e, dy) => V(sin(a + e) * 0.212, 0.034 + 0.012 * sin(a * 2) + dy, 0.004 + cos(a + e) * 0.16); lines.push(stroke([p(-0.045, -0.016), p(0, 0), p(0.045, 0.016)], 0.004)); }
  return { solid: mergeGeometries([seat, ring(0.044, 0.0165, 0), ring(0.022, 0.0165, 0.3), knot, end(-0.05, -0.2), end(0.035, -0.27)]), ink: mergeGeometries(lines) };
}

/* Head space: origin = face centre. */
const FACE = [ // ny, half width, front depth, back depth, exponent-ish roundness is shared
  [-1, 0.07, 0.19, 0.02], [-0.8, 0.095, 0.205, 0.05], [-0.5, 0.125, 0.185, 0.1], [-0.2, 0.158, 0.19, 0.16], [0.1, 0.198, 0.2, 0.2], [0.45, 0.2, 0.205, 0.21], [1, 0.19, 0.19, 0.2]];
const EYES = [{ x: 0.092, y: 0.03, r: 0.083 }, { x: -0.082, y: 0.022, r: 0.06 }]; // his left is the big one
function faceShape(puff) {
  return v => {
    const ny = v.y, k = Math.pow(max(0, 1 - ny * ny), 0.38) / max(1e-5, hypot(v.x, v.z)), front = v.z > 0;
    v.x *= k * curve(FACE, ny, 1); v.z *= k * curve(FACE, ny, front ? 2 : 3); v.y = ny < 0 ? ny * 0.375 : ny * 0.26;
    if (ny < -0.6) v.z += 0.03 * smooth(-0.6, -1, ny);
    if (!front) return;
    for (const e of EYES) v.z -= 0.062 * gauss(hypot((v.x - e.x) / 1.05, v.y - e.y), e.r * 1.0);
    v.z += 0.026 * gauss(v.y - 0.125, 0.035) * gauss(v.x, 0.16);
    const s = Math.sign(v.x), ch = gauss(hypot(abs(v.x) - 0.125, v.y + 0.14), 0.085);
    v.x += s * ch * (puff ? 0.075 : -0.034); v.z += ch * (puff ? 0.045 : -0.028);
    const bone = gauss(hypot(abs(v.x) - 0.15, (v.y + 0.045) * 1.6), 0.05); v.x += s * 0.016 * bone; v.z += 0.026 * bone;
  };
}
function buildHead(inkOut) {
  const tint = v => {
    let c = ramp2(COL.skin, COL.skinD, 0.85 * gauss(hypot(abs(v.x) - 0.125, (v.y + 0.15) * 0.8), 0.06) + 0.7 * smooth(0.08, 0.2, v.y));
    c.lerp(COL.skinL, 0.55 * gauss(hypot(abs(v.x) - 0.145, (v.y + 0.05) * 1.8), 0.045) + 0.5 * gauss(hypot(v.x, v.y + 0.35), 0.05));
    if (v.z > 0) for (const e of EYES) c.lerp(COL.socket, 0.96 * smooth(1.52, 1.2, hypot((v.x - e.x) / 1.05, (v.y - e.y + 0.008) / 1.02) / e.r));
    return c;
  };
  const head = blob(50, 42, faceShape(false), tint), puffed = blob(50, 42, faceShape(true), tint);
  const cast = caster(head), on = (x, y, off = 0) => cast(V(x, y, 1), V(x, y, 0), off);
  const extra = [];
  // long crooked nose
  extra.push(tube([V(0.004, 0.095, 0.14), V(0.012, 0.03, 0.226), V(0.036, -0.012, 0.278), V(0.028, -0.055, 0.315), V(-0.006, -0.1, 0.348), V(-0.022, -0.13, 0.34)],
    s => curve([[0, 0.018], [0.2, 0.03], [0.42, 0.045], [0.62, 0.036], [0.83, 0.05], [0.94, 0.034], [1, 0.006]], s), s => ramp2(COL.skin, COL.knuckle, smooth(0.45, 0.95, s) * 0.85 + 0.25 * gauss(s - 0.4, 0.1)), { segs: 12, rings: 22 }));
  for (const s of [-1, 1]) extra.push(ball(-0.004 + s * 0.036, -0.1, 0.312, 0.024, 0.022, 0.03, C(COL.skin, 0.4, 0xb87a78)));
  // ears
  for (const s of [1, -1]) extra.push(flipX(s, blob(16, 14, v => { const y = v.y, x = v.x; const dish = 0.35 * gauss(hypot(v.x - 0.1, v.y), 0.55); v.set((0.196 + 0.036 * x + 0.05 * (x > 0 ? x : 0) + 0.03 * y * y), y * 0.078 - 0.01 * x + 0.03 * max(0, x), -0.02 + v.z * 0.028 - 0.05 * max(0, x) + (v.z > 0 ? -dish * 0.05 : 0)); },
    v => ramp2(COL.skin, COL.knuckle, abs(v.x) > 0.235 ? 0.5 : 0))));
  // lank hair, tucked under the hat
  const R = rng(11), hair = [];
  for (let i = 0; i < 13; i++) {
    const a = (i % 2 ? 1 : -1) * mix(0.44, 0.98, floor(i / 2) / 6) * PI, L = 0.2 + 0.26 * R(), k = 0.014 + 0.012 * R(), x = sin(a), z = cos(a), w = 0.03 * (R() - 0.5);
    hair.push(tube([V(x * 0.18, 0.17, z * 0.19), V(x * 0.212, 0.06, z * 0.2 - 0.012), V(x * 0.222 + w, -L * 0.55, z * 0.2 - 0.02), V(x * 0.2 + 2 * w, -L, z * 0.19 - 0.01)], s => k * (1 - s) ** 0.55 + 0.001, COL.hair, { segs: 5, rings: 9 }));
  }
  // chin whiskers
  for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.017; hair.push(tube([on(x, -0.33, -0.006), on(x, -0.35, 0.01).add(V(0, -0.02, 0)), V(x * 1.5 + 0.012, -0.43 - 0.02 * (i % 2), 0.235)], s => 0.0075 * (1 - s) + 0.0008, COL.hair, { segs: 4, rings: 6 })); }
  const S = (w, ...p) => inkOut.push(stroke(p.map(q => on(q[0], q[1], 0.0035)), w));
  const earAt = caster(extra[3]), earIn = caster(extra[4]);
  for (const [c, s] of [[earAt, 1], [earIn, -1]]) inkOut.push(stroke([[0.214, 0.05], [0.236, 0.034], [0.234, -0.005], [0.216, -0.04]].map(([x, y]) => c(V(s * x, y, 1), V(s * x, y, 0), 0.003)), 0.006));
  for (const e of EYES) { const s = Math.sign(e.x); // eye bags
    S(0.006, [e.x - e.r * 0.9, e.y - e.r * 1.28], [e.x, e.y - e.r * 1.72], [e.x + e.r * 0.95, e.y - e.r * 1.22]);
    S(0.007, [s * 0.15, -0.075], [s * 0.118, -0.13], [s * 0.112, -0.185]); }
  S(0.0055, [-0.02, 0.105], [-0.013, 0.13], [-0.016, 0.155]); S(0.0055, [0.026, 0.1], [0.018, 0.13], [0.022, 0.16]);
  S(0.005, [-0.028, -0.3], [0, -0.292], [0.03, -0.303]);
  inkOut.push(ball(-0.034, -0.125, 0.318, 0.01, 0.008, 0.014, COL.ink, 6), ball(0.03, -0.123, 0.314, 0.01, 0.008, 0.014, COL.ink, 6));
  return { head, puffed, extra: mergeGeometries([...extra, ...hair]), on };
}

function buildGrin(on) {
  const X0 = -0.118, X1 = 0.142, mid = x => -0.252 + 2.9 * x * x + 0.17 * x, half = u => 0.034 * sin(PI * clamp(u, 0.001, 0.999)) ** 0.55 * (1 + 0.25 * u);
  const at = (u, k, off) => { const x = mix(X0, X1, u); return on(x, mid(x) + k * half(u), off); };
  const hole = shell(26, 4, (u, v, o) => o.copy(at(u, v * 2 - 1, 0.0035)), 0.006, COL.ink);
  const R = rng(3), teeth = [];
  const ts = [[0.13, 0.75, 1], [0.25, 0.95, 1], [0.375, 1.15, 1], [0.515, 1.25, 1], [0.65, 0.8, 1], [0.775, 1.2, 1], [0.89, 0.75, 1], [0.2, 0.6, -1], [0.44, 0.8, -1], [0.585, 0.65, -1], [0.83, 0.7, -1]];
  for (const [u, h, up] of ts) { const p = at(u, up * 0.42, 0.004), hh = half(u) * h * (up > 0 ? 0.72 : 0.52), w = 0.0155 + 0.003 * R(), tilt = (R() - 0.5) * 0.45, n = at(u + 0.03, up * 0.4, 0).sub(at(u - 0.03, up * 0.4, 0)), yaw = Math.atan2(-n.z, n.x);
    teeth.push(move(blob(8, 7, v => { const q = 0.62; v.set(Math.sign(v.x) * abs(v.x) ** q * w, Math.sign(v.y) * abs(v.y) ** q * hh, v.z * 0.011); }, v => ramp2(COL.bone, C(0xc9a04a), up * v.y > 0 ? 0.55 : 0.05)), p, new THREE.Euler(0, yaw, tilt))); }
  // lips as a rolled rim
  const rim = []; for (let i = 0; i <= 12; i++) rim.push(at(i / 12, 1.12, 0.002)); for (let i = 11; i > 0; i--) rim.push(at(i / 12, -1.12, 0.002));
  const lips = tube(rim, 0.0105, C(PAL.skin, 0.45, 0x7a4c60), { segs: 6, rings: 40, closed: true });
  const crease = [stroke([at(1, 1.1, 0.003).add(V(-0.004, 0.028, 0)), at(1, 0, 0.004).add(V(0.006, 0, 0)), at(0.97, 0, 0.003).add(V(0, -0.03, 0.002))], 0.007), stroke([at(0, 0, 0.004).add(V(0, 0.022, 0)), at(0, 0, 0.004).add(V(-0.005, 0, 0)), at(0.03, 0, 0.003).add(V(0, -0.024, 0.002))], 0.006)];
  return { solid: mergeGeometries([...teeth, lips]), ink: mergeGeometries([hole, ...crease]) };
}
function buildPucker() { // local: +Z out of the face
  const prof = [[0, 0.085, -0.05], [0.2, 0.058, 0.004], [0.4, 0.037, 0.034], [0.58, 0.043, 0.056], [0.74, 0.036, 0.076], [0.88, 0.02, 0.074], [1, 0.014, 0.05]];
  const lips = shell(30, 12, (u, v, o) => { const a = u * TAU, r = curve(prof, v, 1) * (1 + 0.07 * cos(a * 6) * smooth(0.1, 0.4, v)); return o.set(cos(a) * r, sin(a) * r * 1.08, curve(prof, v, 2)); }, 0,
    (u, v) => ramp2(ramp2(COL.skin, COL.lip, smooth(0.35, 0.55, v)), COL.ink, smooth(0.86, 0.95, v)), true);
  const ink = [ball(0, 0, 0.064, 0.021, 0.022, 0.006, COL.ink, 10)];
  return { solid: lips, ink: mergeGeometries(ink) };
}

function buildHat() { // origin: centre of the head opening
  const R = rng(21), nick = Array.from({ length: 40 }, () => R() ** 5 * 0.07);
  const edge = a => 0.66 + 0.022 * sin(3 * a + 1) + 0.014 * sin(7 * a) + 0.05 * abs(sin(a)) - nick[floor(((a / TAU) % 1) * 40)] - 0.1 * gauss(a - 0.95, 0.075) - 0.07 * gauss(a - 4.0, 0.06);
  const brimY = (a, k) => k * k * (-0.02 + 0.03 * cos(a) + 0.05 * sin(2 * a + 2.1) + 0.028 * sin(3 * a + 0.4) + 0.075 * sin(a) ** 2) + 0.0035 * sin(k * 8 * TAU);
  const brim = shell(68, 10, (u, v, o) => { const a = u * TAU, r = mix(0.13, edge(a), 1 - v), k = clamp((r - 0.13) / 0.55); return o.set(sin(a) * r, brimY(a, k), cos(a) * r); }, 0.02,
    (u, v, s, p) => { const r = hypot(p.x, p.z), ring = floor(r * 24), chk = ring % 2; return s ? ramp2(COL.under, COL.ink, smooth(0.5, 0.15, r) * 0.45) : ramp2(chk ? COL.straw : COL.strawL, COL.strawD, (ring % 3 === 0 ? 0.75 : 0) + smooth(0.27, 0.19, r) * 0.6); }, true);
  const CT = [[0, 0.224, -0.02], [0.25, 0.214, 0.1], [0.5, 0.2, 0.215], [0.68, 0.182, 0.3], [0.8, 0.148, 0.345], [0.9, 0.085, 0.352], [1, 0.002, 0.33]];
  const crown = (u, v, o) => { const a = u * TAU, r = curve(CT, v, 1), h = curve(CT, v, 2), x = sin(a) * r, z = cos(a) * r * 1.08; const k = smooth(0.1, 0.33, h);
    const pinch = 1 - 0.26 * k * gauss(z - 0.13, 0.1) - 0.05 * k * sin(3 * a); return o.set(x * pinch + 0.03 * k, h - 0.055 * k * gauss(x, 0.06) + 0.035 * k * -z * 2 + 0.007 * sin(v * 9 * TAU) * (1 - v), z - 0.02 * k); };
  const crownG = shell(34, 22, crown, 0, (u, v) => { const ring = floor(v * 11 + 0.01), chk = ring % 2; return ramp2(chk ? COL.straw : COL.strawL, COL.strawD, ring % 3 === 0 ? 0.7 : 0); }, true);
  const bandG = shell(30, 3, (u, v, o) => { crown(u, mix(0.1, 0.37, v), o); const f = 1.055 + 0.03 * sin(v * PI) + 0.01 * sin(u * TAU * 5); o.x *= f; o.z *= f; o.y += 0.006 * sin(u * TAU * 3); return o; }, 0.012, (u, v) => ramp2(COL.band, COL.ink, 0.25 * gauss(v - 0.1, 0.12)), true);
  const tails = [0, 1].map(i => shell(3, 9, (u, v, o) => { const w = (u - 0.5) * 0.05, q = 1 - v; return o.set(-0.225 - q * (0.13 + 0.05 * i) , 0.05 + 0.045 * sin(q * 4 + i) + w * 0.9 + 0.02 * q * i, -0.05 - q * (0.1 + 0.13 * i) + w * 0.4); }, 0.01, COL.band));
  const straws = [], lines = [], P = (a, r) => V(sin(a) * r, brimY(a, clamp((r - 0.13) / 0.55)) - 0.008, cos(a) * r);
  for (let i = 0; i < 30; i++) { const a = R() * TAU, e = edge(a), L = 0.05 + 0.13 * R(), t = (R() - 0.5) * 0.5, p0 = P(a, e - 0.05), p1 = P(a + t * 0.05, e + L * 0.5), p2 = P(a + t * L * 2, e + L); p2.y += (R() - 0.55) * 0.1;
    straws.push(tube([p0, p1, p2], s => 0.0075 * (1 - 0.7 * s), R() < 0.5 ? COL.strawL : COL.straw, { segs: 3, rings: 5 })); }
  for (let i = 0; i < 9; i++) { const u = R(), p = crown(u, 0.78 + 0.1 * R(), V()), d = V(p.x, 0.12, p.z).normalize(); straws.push(tube([p.clone().addScaledVector(d, -0.02), p.clone().addScaledVector(d, 0.05).add(V(0, 0.02, 0)), p.clone().addScaledVector(d, 0.09 + 0.05 * R()).add(V(0, 0.06 * (R() - 0.2), 0.02 * R()))], s => 0.007 * (1 - 0.7 * s), COL.strawL, { segs: 4, rings: 5 })); }
  for (let i = 0; i < 30; i++) { const a = R() * TAU, r = 0.29 + 0.055 * (i % 6), w = 0.06 + 0.12 * R(), up = V(0, 0.0115, 0); lines.push(stroke([-1, -0.5, 0, 0.5, 1].map(k => P(a + k * w, r).add(up)), 0.0045)); }
  for (let i = 0; i < 22; i++) { const a = R() * TAU, r = 0.3 + 0.06 * (i % 5), w = 0.1 + 0.14 * R(), dn = V(0, -0.0245, 0); lines.push(stroke([-1, -0.5, 0, 0.5, 1].map(k => P(a + k * w, r).add(dn)), 0.0045)); } // underside
  for (let i = 0; i < 30; i++) { const row = i % 5, u = (floor(i / 5) + 0.5 * (row % 2) + 0.2 * R()) / 6, v = 0.43 + row * 0.075; // woven dashes on the crown
    lines.push(stroke([-1, 0, 1].map(k => { const p = crown((u + k * 0.033 + 1) % 1, v, V()); return p.add(V(p.x, 0.02, p.z).normalize().multiplyScalar(0.0035)); }), 0.0042)); }
  return { brim, solid: mergeGeometries([crownG, bandG, ...tails]), straws: mergeGeometries(straws), ink: mergeGeometries(lines) };
}

function buildFoot(side) { // origin = ankle joint, sole at -ANKLE
  const g = [], F = [[-0.11, 0.04, 0.075], [-0.05, 0.058, 0.115], [0.04, 0.055, 0.12], [0.14, 0.072, 0.085], [0.24, 0.085, 0.055], [0.31, 0.07, 0.04]];
  const top = -ANKLE + 0.034;
  g.push(blob(14, 14, v => { const z = mix(-0.115, 0.31, (v.z + 1) / 2), k = min(1, hypot(v.x, v.y) * 1.8) / max(1e-4, hypot(v.x, v.y)); v.set(v.x * k * curve(F, z, 1), top + 0.002 + (v.y * k * 0.5 + 0.5) * curve(F, z, 2), z); }, v => ramp2(COL.skin, COL.skinD, smooth(-0.04, -0.085, v.y) * 0.5)));
  g.push(ball(0, 0, 0, 0.052, 0.06, 0.055, COL.skin), ball(0.043, 0.0, -0.005, 0.02, 0.022, 0.022, COL.knuckle, 7), ball(-0.043, 0.006, -0.005, 0.02, 0.022, 0.022, COL.knuckle, 7));
  const toes = [[-0.062, 0.33, 0.034], [-0.018, 0.345, 0.024], [0.018, 0.335, 0.022], [0.048, 0.318, 0.02], [0.075, 0.295, 0.019]];
  for (const [x, z, r] of toes) { g.push(ball(side * x, top + r * 0.9, z, r * 0.95, r, r * 1.7, C(PAL.skin, 0.25, 0xb87a78), 9)); g.push(ball(side * x, top + r * 1.55, z + r * 0.95, r * 0.55, r * 0.35, r * 0.65, COL.nail, 6)); }
  const outline = z => curve([[-0.15, 0.02], [-0.13, 0.055], [-0.05, 0.075], [0.06, 0.07], [0.2, 0.1], [0.3, 0.105], [0.37, 0.075], [0.4, 0.02]], z);
  g.push(blob(24, 6, v => { const z = 0.125 + 0.275 * Math.sign(v.z) * abs(v.z) ** 0.9, x = Math.sign(v.x) * outline(z) * min(1, hypot(v.x, v.y) * 9 * abs(v.x) / max(1e-3, hypot(v.x, v.y))); v.set(x, -ANKLE + 0.018 + clamp(v.y * 2.6, -1, 1) * 0.018, z); }, COL.sole));
  // woven front cover + heel strap
  g.push(shell(12, 6, (u, v, o) => { const z = mix(0.27, 0.12, v), a = mix(-0.12, 1.12, u) * PI, w = curve(F, z, 1) + 0.016, h = curve(F, z, 2) + 0.022; return o.set(cos(a) * w, top - 0.01 + max(-0.012, sin(a) * h), z + 0.03 * sin(a)); }, 0.012, (u, v) => (floor(v * 5) % 2 ? COL.shirt : COL.strap)));
  g.push(tube([V(-0.07, top, 0.09), V(-0.066, -0.04, 0.02), V(-0.046, -0.02, -0.07), V(0, -0.015, -0.1), V(0.046, -0.02, -0.07), V(0.066, -0.04, 0.02), V(0.07, top, 0.09)], 0.013, COL.strap, { segs: 6, rings: 20 }));
  return mergeGeometries(g);
}

function buildSack() { // origin at the tied top, hangs down to -SACK_H
  const PR = [[0, 0.055, 0], [0.06, 0.09, 0], [0.16, 0.22, 0], [0.32, 0.36, 0], [0.55, 0.45, 0], [0.76, 0.45, 0], [0.9, 0.37, 0], [0.97, 0.24, 0], [1, 0.02, 0]];
  const bump = [[0.35, -0.5, 0.33, 0.13, 0.05], [-0.4, -0.62, 0.2, 0.15, 0.055], [-0.1, -0.8, 0.4, 0.17, 0.05], [0.1, -0.5, -0.4, 0.17, 0.06], [-0.3, -0.75, -0.3, 0.14, 0.05], [0.38, -0.8, -0.1, 0.15, 0.05]];
  const surf = v => { const k = (1 - v.y) / 2, h = Math.acos(clamp(v.y, -1, 1)) / PI, a = Math.atan2(v.x, v.z), r = curve(PR, h, 1), f = smooth(0.42, 0.05, h);
    const rr = r * (1 + 0.13 * f * sin(a * 9) + 0.03 * sin(a * 3 + h * 7)); v.set(sin(a) * rr, -SACK_H * (0.02 + 0.98 * mix(h, k, 0.25)), cos(a) * rr * 0.9);
    const o = v.clone(); for (const [x, y, z, w, d] of bump) { const q = d * gauss(o.distanceTo(V(x, y, z)), w); const l = hypot(o.x, o.z) || 1; v.x += o.x / l * q; v.z += o.z / l * q; } };
  const body = blob(36, 26, surf, v => ramp2(ramp2(COL.sack, COL.sackL, 0.7 * gauss(v.y + 0.42, 0.14) * (0.5 + 0.5 * sin(v.x * 12))), COL.sackD, 0.85 * smooth(-0.8, -1.06, v.y) + 0.55 * smooth(-0.16, 0, v.y)));
  const cast = caster(body), ctr = V(0, -0.58, 0), solid = [body], ink = [];
  const at = (a, e, off) => { const d = V(sin(a) * cos(e), sin(e), cos(a) * cos(e)); return cast(ctr.clone().addScaledVector(d, 2), ctr, off); };
  const patch = (a0, e0, w, h, c, tilt) => { const q = (x, y, off) => { const ct = cos(tilt), st = sin(tilt); return at(a0 + (x * ct - y * st) * w, e0 + (x * st + y * ct) * h, off); };
    solid.push(shell(6, 6, (u, v, o) => { const x = u * 2 - 1, y = v * 2 - 1; return o.copy(q(x * (1 + 0.07 * sin(y * 5)), y * (1 + 0.08 * sin(x * 4 + 1)), 0.012)); }, 0.02, c));
    for (let e = 0; e < 4; e++) for (let i = 0; i < 3; i++) { const f = -0.66 + i * 0.66, s = 0.17, pts = [-1, 0, 1].map(k => [[f + 0.05 * k, -1 + s * k], [1 + s * k, f + 0.05 * k], [f + 0.05 * k, 1 + s * k], [-1 + s * k, f + 0.05 * k]][e]).map(p => q(p[0], p[1], 0.017)); ink.push(stroke(pts, 0.009)); } };
  patch(-0.55, -0.12, 0.33, 0.26, COL.patchA, 0.15); patch(2.6, 0.02, 0.36, 0.3, COL.patchB, -0.2); patch(1.75, -0.42, 0.28, 0.22, COL.patchA, 0.3); patch(-2.1, -0.25, 0.27, 0.24, COL.strap, 0.1); patch(0.35, -0.5, 0.24, 0.17, COL.patchB, -0.25);
  // long sewn-up tear
  for (let i = 0; i < 9; i++) { const k = i / 8, a = -1.35 - 0.35 * k, e = 0.35 - 0.75 * k; ink.push(stroke([at(a - 0.07, e + 0.03, 0.006), at(a, e, 0.008), at(a + 0.07, e - 0.03, 0.006)], 0.009)); }
  ink.push(stroke(Array.from({ length: 7 }, (_, i) => at(-1.35 - 0.35 * i / 6, 0.37 - 0.79 * i / 6, 0.006)), 0.009));
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.2; ink.push(stroke([at(a, 1.12, 0.005), at(a + 0.03, 0.9, 0.005), at(a, 0.62 + 0.1 * sin(i * 3), 0.005)], 0.009)); }
  // ragged hole, upper outer front, with skull and bones
  const ha = 0.62, he = 0.5, hole = [], N = 14, hv = (k, r, off) => at(ha + cos(k / N * TAU) * r * 0.62, he + sin(k / N * TAU) * r * 0.46, off);
  const dark = shell(N * 2, 4, (u, v, o) => o.copy(hv(u * N, (0.03 + 0.97 * (1 - v)) * 0.98, 0.006)), 0.012, COL.ink, true);
  for (let i = 0; i < N; i++) { const a = hv(i, 1.12, 0.004), b = hv(i + 1, 1.12, 0.004), c = hv(i + 0.5, 1.22 + 0.34 * abs(sin(i * 2.7 + 1)), 0.05), m = hv(i + 0.5, 0.82, 0.02); // folded-out flaps
    hole.push(shell(3, 2, (u, v, o) => { const x = u * 2 - 1, q = a.clone().lerp(b, u).lerp(m, 0.35 * (1 - x * x)); return o.copy(q).lerp(c, v * 0.95); }, 0.012, COL.sackL)); }
  ink.push(dark); solid.push(...hole);
  const n = at(ha, he, 0).sub(V(0, -0.75, 0)).normalize(), hc = at(ha, he, 0);
  // skull
  const sk = blob(20, 16, v => { const y = v.y; const j = smooth(-0.1, -0.7, y); v.x *= 0.15 * (1 - 0.34 * j); v.z *= 0.15 * (1 - 0.1 * j); v.y = y * 0.148 - 0.03 * j; if (v.z > 0) for (const s of [-1, 1]) v.z -= 0.035 * gauss(hypot(v.x - s * 0.058, v.y + 0.012), 0.04); }, v => ramp2(COL.bone, COL.boneD, smooth(0.02, -0.16, v.y)));
  const sc = caster(sk), so = (x, y, off = 0.003) => sc(V(x, y, 1), V(x, y, 0), off), skInk = [];
  for (const [s, r] of [[-1, 0.036], [1, 0.044]]) skInk.push(shell(16, 3, (u, v, o) => o.copy(so(s * 0.06 + cos(u * TAU) * r * (0.02 + 0.98 * (1 - v)), -0.012 + sin(u * TAU) * r * 1.1 * (0.02 + 0.98 * (1 - v)), 0.004)), 0.004, COL.ink, true));
  skInk.push(stroke([so(0, -0.05), so(-0.004, -0.068), so(-0.013, -0.084)], 0.009), stroke([so(0, -0.05), so(0.006, -0.068), so(0.014, -0.084)], 0.009));
  skInk.push(stroke([-0.075, -0.035, 0, 0.035, 0.075].map(x => so(x, -0.125 + 1.6 * x * x)), 0.007)); for (const x of [-0.05, -0.025, 0, 0.025, 0.05]) skInk.push(stroke([so(x, -0.108 + x * x), so(x, -0.125), so(x, -0.143 + x * x)], 0.0055));
  skInk.push(stroke([so(0.05, 0.12), so(0.062, 0.09), so(0.045, 0.075), so(0.058, 0.05)], 0.006));
  const sm = new THREE.Matrix4().compose(hc.clone().addScaledVector(n, 0.035).add(V(0.0, 0.0, 0.03)), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.05, 0.3, -0.22)), V(1.02, 1.02, 1.02));
  sk.applyMatrix4(sm); skInk.forEach(g => g.applyMatrix4(sm)); ink.push(...skInk);
  const bones = [sk], putBone = (base, dir, len, r) => { const g = boneGeo(len, r), q = new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), dir.normalize()); g.applyMatrix4(new THREE.Matrix4().compose(base, q, V(1, 1, 1))); bones.push(g); };
  putBone(hc.clone().add(V(0.16, 0.03, -0.09)), V(0.75, 0.85, -0.1), 0.46, 0.03); putBone(hc.clone().add(V(-0.07, 0.14, -0.05)), V(0.12, 1, 0.12), 0.4, 0.027);
  putBone(at(-0.35, 0.33, -0.06), V(-0.35, 0.55, 0.75), 0.36, 0.026);
  return { solid: mergeGeometries(solid), bones: mergeGeometries(bones), ink: mergeGeometries(ink), hole: hc };
}

/* ---------- tube profiles for limbs ---------- */
const span = (a, b, n) => Array.from({ length: n }, (_, i) => mix(a, b, i / (n - 1)));
function limbDef(tab, knob, n = 32) {
  return tubeDef(12, [...span(0, 1, n)].map(s => ({ s, r: a => curve(tab, s) + knob * gauss(s - 0.5, 0.045) * (0.35 + 0.75 * max(0, cos(a)) ** 2) + 0.35 * knob * gauss(s - 0.535, 0.02) * max(0, cos(a)),
    c: a => ramp2(ramp2(COL.skin, COL.knuckle, 0.75 * gauss(s - 0.5, 0.045) * max(0, cos(a))), COL.skinD, 0.3 * gauss(s - 0.8, 0.12) * max(0, -cos(a))) })));
}
function cloth(s0, s1, r0, r1, inner, c, cD, seed, patch) { // tube with a zigzag hem folded back inside
  const R = rng(seed), segs = 22, h = Array.from({ length: segs }, (_, j) => (j % 2 ? 1 : 0) * (0.045 + 0.055 * R()) + 0.02 * R()), at = a => h[Math.round(a / TAU * segs) % segs];
  const rings = span(s0, s1, 12).map((s, i) => { const k = i / 11, w = a => mix(r0, r1, k) * (1 + 0.05 * sin(a * 4 + k * 7) * k) * (i ? 1 : 0.6); return { s, r: w, d: a => k ** 6 * at(a), c: ramp2(c, cD, k ** 5 * 0.6) }; });
  rings.push({ s: s1, r: r1 - 0.012, d: a => at(a) - 0.004, c: cD }, { s: s1 - 0.03, r: inner, d: 0, c: cD }, { s: s1 - 0.07, r: inner * 0.9, d: 0, c: cD });
  const defs = [tubeDef(segs, rings)];
  if (patch) defs.push(tubeDef(segs, span(patch[0], patch[1], 6).map((s, i) => { const k = (s - s0) / (s1 - s0), e = i === 0 || i === 5; // patch: pokes out of the cloth inside an angular window
    return { s, r: a => { const j = Math.round(a / TAU * segs), q = j >= patch[2] && j <= patch[2] + 4, b = mix(r0, r1, k) * (1 + 0.05 * sin(a * 4 + k * 7) * k); return b + (q && !e ? 0.011 : -0.03); }, d: a => 0.012 * sin(a * 5), c: patch[3] }; })));
  return defs;
}

/* hand: palm + 5 fingers, all one mesh; fingers along +Y, palm faces +Z, right-hand thumb at +X */
const FINGERS = [ // base x, y, z, length, side lean
  [0.056, 0.178, 0, 0.345, 0.09], [0.02, 0.19, -0.004, 0.375, 0.02], [-0.018, 0.185, -0.003, 0.35, -0.05], [-0.052, 0.168, 0, 0.28, -0.13], [0.05, 0.06, 0.012, 0.24, 0.85]];
function handDefs() {
  const d = [tubeDef(12, [[-0.14, 0.02, 0.02], [-0.05, 0.0265, 0.0265], [0.02, 0.031, 0.034], [0.1, 0.04, 0.052], [0.3, 0.044, 0.068], [0.6, 0.04, 0.077], [0.85, 0.034, 0.074], [0.97, 0.024, 0.06], [1, 0.006, 0.02]].map(([s, a, b]) => ({ s, r: [a, b], c: COL.skin })))];
  FINGERS.forEach((f, i) => { const w = i === 4 ? 1.12 : i === 3 ? 0.9 : 1;
    d.push(tubeDef(8, [0, 0.05, 0.12, 0.22, 0.32, 0.38, 0.44, 0.54, 0.64, 0.7, 0.76, 0.85, 0.9, 0.955, 1].map(s => ({ s, r: w * (curve([[0, 0.02], [0.1, 0.0235], [0.24, 0.0175], [0.38, 0.0245], [0.54, 0.0165], [0.7, 0.0215], [0.84, 0.0165], [0.93, 0.013], [1, 0.002]], s)),
      c: s > 0.87 ? COL.nail : ramp2(COL.skin, COL.knuckle, 0.8 * (gauss(s - 0.38, 0.05) + gauss(s - 0.7, 0.05)) + 0.4 * gauss(s, 0.08)) })))); });
  return d;
}
function poseHand(T, h) { // h: 15 numbers, [base bend, curl, spread] per finger
  const pts = [V(), V(), V(), V()], cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), X = V();
  T.write(0, (s, o) => o.set(0, s * 0.205, -0.004 * s), V(0, 0, 1));
  FINGERS.forEach((f, i) => {
    const b = h[i * 3], c = h[i * 3 + 1], lean = f[4] + h[i * 3 + 2], L = f[3], S = [0.4, 0.33, 0.27]; let ang = b; pts[0].set(f[0], f[1], f[2]);
    // thumb bends across the palm, other fingers towards it
    for (let k = 0; k < 3; k++) { if (k) ang += c * (k === 1 ? 1 : 0.75); const y = cos(ang), z = sin(ang), l = L * S[k];
      if (i === 4) { const a = lean - ang * 0.55; pts[k + 1].set(pts[k].x + sin(a) * l * cos(b * 0.7), pts[k].y + cos(a) * l * cos(b * 0.7), pts[k].z + sin(0.25 + b * 0.7) * l); }
      else pts[k + 1].set(pts[k].x + sin(lean) * y * l, pts[k].y + cos(lean) * y * l, pts[k].z + z * l); }
    const e = V().subVectors(pts[3], pts[2]);
    T.write(i + 1, (s, o) => s > 1 ? o.copy(pts[3]).addScaledVector(e, s - 1) : s < 0 ? o.copy(pts[0]).addScaledVector(X.subVectors(pts[1], pts[0]), s) : cv.getPoint(s, o), V(0, -0.3, -1));
  });
  T.done();
}
const HAND = {
  relaxed: [0.25, 0.42, 0.02, 0.32, 0.46, 0, 0.42, 0.5, 0, 0.5, 0.55, -0.02, 0.3, 0.25, -0.15],
  claw: [0.05, 0.62, 0.1, 0.12, 0.66, 0.02, 0.2, 0.7, -0.06, 0.25, 0.72, -0.14, 0.25, 0.4, 0.1],
  grip: [0.75, 1.5, -0.08, 0.78, 1.5, 0, 0.8, 1.5, 0.05, 0.85, 1.5, 0.1, 0.95, 0.75, -0.1],
  point: [0.04, 0.07, -0.06, 1.35, 1.45, 0, 1.45, 1.45, 0.03, 1.5, 1.45, 0.08, 1.0, 0.7, -0.15],
  pinch: [0.6, 0.62, 0, 0.75, 0.75, 0, 0.7, 0.55, 0, 0.6, 0.4, -0.08, 0.85, 0.45, 0]
};

/* ---------- posing maths ---------- */
/** Two-bone IK. Returns joint + reached end, bending towards `pole`. */
function ik(A, target, l1, l2, pole) {
  const d = V().subVectors(target, A), L = clamp(d.length(), abs(l1 - l2) + 0.02, (l1 + l2) * 0.9985); d.normalize();
  const n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = sqrt(max(0, l1 * l1 - x * x));
  return { A, K: A.clone().addScaledVector(d, x).addScaledVector(n, h), E: A.clone().addScaledVector(d, L), n };
}
/** Path 0..1 along the bent limb with a rounded joint at 0.5. */
function limbPath({ A, K, E }, w = 0.055) {
  const a = V(), b = V(), at = (s, o) => s < 0.5 ? o.copy(A).lerp(K, s * 2) : o.copy(K).lerp(E, s * 2 - 1);
  return (s, o) => { if (abs(s - 0.5) >= w) return at(s, o); const k = (s - 0.5 + w) / (2 * w); at(0.5 - w, a).lerp(K, k); at(0.5 + w, b); b.lerp(K, 1 - k); return o.copy(a).lerp(b, k); };
}
const basis = (f, p) => { const y = f.clone().normalize(), z = p.clone().addScaledVector(y, -p.dot(y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(y, z), y, z)); };

/* Every action returns plain numbers (blended linearly) + hand targets (blended in group space). */
const BASE = {
  px: 0, py: 2.24, pz: -0.06, pitch: 0.04, yaw: 0, roll: 0, cPitch: 0.16, cYaw: 0, cRoll: 0,
  hx: 0, hy: 0.4, hz: 0.47, hPitch: 0.05, hYaw: 0, hRoll: 0, gazeX: 0, gazeY: 0, breath: 0,
  lx: 0.24, ly: 0, lz: 0.1, lp: 0, lYaw: 0.5, rx: -0.19, ry: 0, rz: 0.02, rp: 0, rYaw: -0.2, kneeOut: 0.22, kneeUp: 0,
  pucker: 0, grin: 1, browL: 0, browR: 0, tiltL: 0, tiltR: 0, lid: 0.56, sackX: 0, sackZ: 0, ground: 0, elbowR: 0, strap: -1
};
const slungL = () => ({ space: 'chest', pos: V(0.41, 0.6, 0.35), f: V(-0.12, 0.95, 0.2), p: V(-0.9, -0.05, -0.4), fingers: HAND.grip });

const ACTIONS = {
  idle(t) {
    const b = sin(t * TAU / 3.2), s = sin(t * TAU / 6.4), tilt = smooth(4.4, 4.75, t % 8) * smooth(6.6, 6.2, t % 8);
    const tw = k => { const q = (t + k * 0.37) % 2.9; return q < 0.5 ? sin(q / 0.5 * PI) * 0.5 : 0; };
    const f = HAND.claw.slice(); for (let i = 0; i < 4; i++) { f[i * 3] += 0.06 * sin(t * 1.7 + i) + tw(i) * 0.5; f[i * 3 + 1] += tw(i) * 0.6; }
    return { px: 0.045 * s - 0.05, py: 2.22 + 0.008 * b, pz: -0.12, pitch: 0.1, hz: 0.5, roll: 0.05 + 0.025 * s, cRoll: -0.1 - 0.055 * s, cPitch: 0.3 + 0.012 * b, cYaw: 0.05 * s, breath: b, hx: 0.05 * s, hPitch: 0.04 + 0.03 * b, hYaw: 0.1 * sin(t * TAU / 6.4 + 1), hRoll: -0.06 - 0.06 * s + 0.42 * tilt,
      gazeX: 0.25 * Math.sign(sin(t * TAU / 5.3)) * (1 - tilt), browL: 0.012 * tilt + 0.004, browR: -0.004, tiltL: 0.12, tiltR: 0.2 * (1 - tilt), sackZ: 0.05 * sin(t * TAU / 6.4 - 0.7), sackX: 0.02 * b,
      R: { space: 'group', pos: V(-0.47 + 0.03 * s, 1.83 + 0.01 * b, 0.2 + 0.02 * b), f: V(0.06, -1, 0.14), p: V(0.75, 0.05, -0.6), fingers: f }, L: slungL() };
  },
  walk(t) {
    const ph = ((t / CYCLE) % 1 + 1) % 1, w = ph * TAU;
    const foot = q => { q = (q + 1) % 1;
      if (q < STANCE) { const k = q / STANCE; return [STRIDE * (1 - 2 * k), 0, -0.3 * smooth(0.12, 0, k) + 0.62 * smooth(0.68, 1, k) ** 1.3]; }
      const k = (q - STANCE) / (1 - STANCE), e = k * k * (3 - 2 * k); // slow peel, high creepy knee, reach
      return [mix(-STRIDE, STRIDE, e) + 0.07 * sin(PI * k) ** 2 * k, 0.42 * sin(PI * k ** 0.85) ** 1.4, mix(0.62, -0.3, smooth(0.15, 0.95, k)) + 0.25 * sin(PI * k)]; };
    const L = foot(ph), R = foot(ph + 0.5), arm = cos(w), r = HAND.claw.slice(); for (let i = 0; i < 4; i++) r[i * 3] += 0.12 * sin(w + i * 0.5);
    // L lands at ph = 0, R at 0.5: body lowest just after each landing
    const bob = cos(2 * (w - 0.55));
    return { lx: 0.13, rx: -0.13, lz: L[0], ly: L[1], lp: L[2], rz: R[0], ry: R[1], rp: R[2], lYaw: 0.12, rYaw: -0.12, kneeOut: 0.12, px: 0.055 * sin(w + 0.35), py: 2.15 - 0.045 * bob, pz: 0, pitch: 0.12, yaw: -0.16 * arm, roll: 0.05 * sin(w + 0.35),
      cPitch: 0.28 - 0.03 * bob, cYaw: 0.26 * arm, cRoll: -0.09 * sin(w + 0.35), hy: 0.38 + 0.025 * cos(2 * w - 2.2), hz: 0.5, hPitch: 0.02 + 0.05 * cos(2 * w - 2.4), hRoll: 0.07 * sin(w), hYaw: 0.05 * arm, breath: 0.3 * bob,
      tiltL: 0.2, tiltR: 0.24, browL: -0.004, browR: -0.004, lid: 0.6, sackX: 0.08 + 0.09 * cos(2 * w - 2.4), sackZ: 0.15 * sin(w - 0.75),
      R: { space: 'group', pos: V(-0.45 - 0.05 * sin(w), 1.8 + 0.1 * arm * arm, 0.12 + 0.5 * cos(w - 0.25)), f: V(0.05, -1, 0.05 + 0.35 * cos(w - 0.9)), p: V(0.85, 0.05, -0.5), fingers: r }, L: slungL() };
  },
  whistle(t) {
    const b = sin(t * TAU / 2.4), n = sin(t * TAU / 1.2);
    return { py: 2.12 + 0.012 * b, pz: -0.3, pitch: 0.4, cPitch: 0.26 + 0.02 * b, cRoll: 0.05 * sin(t * TAU / 4.8), cYaw: 0.12, yaw: 0.0, hy: 0.33, hz: 0.46 + 0.012 * b, hx: 0.03, hPitch: -0.04 + 0.025 * n, hRoll: 0.14 + 0.035 * sin(t * TAU / 4.8), hYaw: -0.05, breath: 1 + 0.4 * b,
      rz: 0.32, lz: -0.12, rx: -0.2, pucker: 1 + 0.06 * n, grin: 0, browL: 0.026 + 0.004 * n, browR: 0.018, tiltL: -0.16, tiltR: -0.1, lid: 0.38 + 0.05 * b, sackX: 0.2 + 0.03 * b, sackZ: 0.04 * sin(t * TAU / 4.8), elbowR: 1,
      R: { space: 'head', pos: V(-0.27, -0.52 + 0.008 * n, 0.47), f: V(0.09, 1, 0.02), p: V(0.75, 0, -0.65), fingers: HAND.point.map((x, i) => i === 1 ? x + 0.07 * n : x) }, L: slungL() };
  },
  count(t) {
    const q = ((t % 5) + 5) % 5, inn = smooth(0.1, 0.85, q) * smooth(1.8, 1.15, q) + smooth(4.0, 4.5, q) * smooth(5.0, 4.75, q), up = smooth(1.15, 1.9, q) * smooth(4.4, 3.9, q), has = q > 0.95 && q < 4.55 ? 1 : 0;
    const look = up * sin((q - 1.9) * 2.4), b = sin(t * TAU / 2.5);
    const rest = V(-0.62, 1.02, 0.7), into = V(-0.2, 1.04, 0.98), high = V(-0.8, 1.52 + 0.02 * b, 0.8), pos = rest.lerp(into, inn).lerp(high, up);
    const f = V(0.35, -0.25, 0.8).lerp(V(0.7, -0.7, 0.1), inn).lerp(V(0.25, 0.35, 0.9), up), p = V(0.7, -0.6, 0).lerp(V(0.1, -0.7, -0.7), inn).lerp(V(0.9 , 0, -0.3 + 0.5 * look), up);
    return { py: 0.5 + 0.01 * b, pz: -0.42, pitch: 0.5, cPitch: 0.16 + 0.05 * inn, cYaw: -0.08 + 0.18 * inn, cRoll: 0.04, breath: b, hy: 0.46, hz: 0.3, hx: -0.05 - 0.05 * up, hPitch: mix(0.2, -0.02, up), hYaw: mix(0.22, -0.42, up), hRoll: -0.05 - 0.28 * up * (0.6 + 0.4 * look),
      gazeX: mix(0.2, -0.45, up), gazeY: mix(-0.5, -0.12, up), lx: 0.42, rx: -0.42, lz: 0.16, rz: 0.16, lYaw: 0.6, rYaw: -0.6, kneeOut: 0.72, kneeUp: 1, lid: mix(0.6, 0.25, up), browL: 0.02 * up, browR: 0.008 * up, tiltL: 0.12 - 0.25 * up, tiltR: 0.15, ground: 1, bone: has, elbowR: 0.6, strap: 1,
      R: { space: 'group', pos, f, p, fingers: HAND.claw.map((x, i) => mix(x, HAND.grip[i], has)) }, L: { space: 'group', pos: V(0.4, 1.17, 0.68), f: V(0.0, -0.15, 1), p: V(-0.95, 0.1, 0), fingers: HAND.grip } };
  }
};
const SACK_GROUND = V(0.33, SACK_H + 0.002, 0.95);

/* ---------- assembly ---------- */
export function createSilbon() {
  const group = new THREE.Group(); group.name = 'ElSilbon';
  const M = toon(0xffffff, { vertexColors: true }), thin = toon(0xffffff, { vertexColors: true, outline: 0.002 }), fine = toon(0xffffff, { vertexColors: true, outline: 0.0014, rim: 0.3 });
  const ink = flat(PAL.ink), eyeM = flat(PAL.eye, { outline: 0.002 });
  const mesh = (parent, geo, mat, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = false; parent.add(m); return m; };
  const G = parent => { const g = new THREE.Group(); parent.add(g); return g; };
  const dyn = (T, mat, parent = group) => { const m = mesh(parent, T.geo, mat); m.frustumCulled = false; return m; };

  const pelvis = G(group), chest = G(pelvis), breathe = G(chest), head = G(group), hat = G(head), sack = G(group);
  chest.position.copy(WAIST); head.scale.setScalar(HEAD_SCALE); head.name = 'head';
  { const p = buildPelvis(); mesh(pelvis, p.solid, M); mesh(pelvis, p.ink, ink, false); }
  { const p = buildTorso(); mesh(breathe, p.solid, M); mesh(breathe, p.ink, ink, false); }

  // head
  const faceInk = [], H = buildHead(faceInk), skull = mesh(head, H.head, M), base = H.head.attributes.position.array.slice(), puffed = H.puffed.attributes.position.array;
  mesh(head, H.extra, thin); mesh(head, mergeGeometries(faceInk), ink, false);
  const grin = G(head), grinC = H.on(0.01, -0.24); grin.position.copy(grinC);
  { const g = buildGrin(H.on), o = grinC.clone().negate(); mesh(grin, g.solid.translate(o.x, o.y, o.z), fine, false); mesh(grin, g.ink.translate(o.x, o.y, o.z), ink, false); }
  const pucker = G(head); pucker.position.copy(H.on(0.004, -0.232)); { const g = buildPucker(); mesh(pucker, g.solid, thin, false); mesh(pucker, g.ink, ink, false); }
  const mouth = new THREE.Object3D(); mouth.name = 'mouth'; mouth.position.copy(pucker.position).add(V(0, 0, 0.095)); head.add(mouth);
  const eyes = EYES.map((e, i) => {
    const g = G(head), r = e.r, s = i ? -1 : 1; g.position.copy(H.on(e.x, e.y)).add(V(0, 0, -r * 0.42)); g.rotation.y = s * 0.1;
    mesh(g, ball(0, 0, 0, r, r, r, COL.bone, 18), eyeM, false);
    const pupil = mesh(g, mergeGeometries([ball(0, 0, r * 0.985, r * 0.17, r * 0.19, r * 0.06, COL.ink, 10)]), ink, false);
    const lidTop = G(g), lidLow = G(g), lg = () => { // half-sphere cap that swings around X
      return shell(14, 9, (u, v, o) => { const a = u * PI, b = v * PI; const q = r * 1.085; return o.set(cos(a) * q, sin(a) * sin(b) * q, sin(a) * cos(b) * q); }, 0.005, (u, v) => ramp2(COL.skinD, COL.socket, 0.25)); };
    mesh(lidTop, lg(), fine, false); const low = mesh(lidLow, lg(), fine, false); low.rotation.x = PI;
    const brow = G(head), by = e.y + r * 1.28, bp = [-1.05, -0.5, 0.1, 0.7, 1.25].map((k, j) => H.on(e.x + s * k * r * 1.02, by + [0, 0.016, 0.022, 0.012, -0.012][j], 0.012)), c = bp[2].clone(); brow.position.copy(c);
    const tufts = [tube(bp.map(p => p.clone().sub(c)), q => curve([[0, 0.012], [0.12, 0.024], [0.4, 0.022], [0.8, 0.013], [1, 0.002]], q), COL.hair, { segs: 7, rings: 14 })];
    for (let j = 0; j < 5; j++) { const p = bp[0].clone().lerp(bp[3], j / 4 * 0.9).sub(c); p.y += 0.012 * sin(j / 4 * PI); tufts.push(tube([p, p.clone().add(V(s * 0.012, 0.018, 0.008)), p.clone().add(V(s * 0.034, 0.036 - 0.003 * j, 0.012))], q => 0.009 * (1 - q) + 0.001, COL.hair, { segs: 4, rings: 5 })); }
    mesh(brow, mergeGeometries(tufts), fine, false);
    return { g, pupil, lidTop, lidLow, brow, c, s };
  });
  // hat
  hat.position.set(0, 0.182, -0.03); { const h = buildHat(); mesh(hat, h.brim, toon(0xffffff, { vertexColors: true, rim: 0 })); mesh(hat, h.solid, M); mesh(hat, h.straws, fine, false); mesh(hat, h.ink, ink, false); }

  // limbs
  const legTab = [[0, 0.085], [0.2, 0.072], [0.42, 0.05], [0.5, 0.062], [0.59, 0.044], [0.71, 0.055], [0.88, 0.035], [1, 0.043]], armTab = [[0, 0.066], [0.1, 0.06], [0.3, 0.046], [0.5, 0.042], [0.65, 0.046], [0.85, 0.032], [1, 0.034]];
  const sides = [1, -1].map((s, i) => {
    const leg = new Tubes([limbDef(legTab, 0.05)]), trouser = new Tubes(cloth(0, 0.4, 0.112, 0.15, 0.07, COL.pants, COL.pantsD, 31 + i, i ? [0.2, 0.3, 1, COL.patchB] : [0.12, 0.21, 17, COL.strap])), arm = new Tubes([limbDef(armTab, 0.038)]), sleeve = new Tubes(cloth(-0.045, 0.13, 0.088, 0.105, 0.05, COL.shirt, COL.shirtD, 41 + i));
    dyn(leg, M); dyn(trouser, M); dyn(arm, M); dyn(sleeve, M);
    const foot = G(group), hand = G(group), fingers = new Tubes(handDefs(), s > 0); mesh(foot, buildFoot(s), thin); dyn(fingers, thin, hand);
    hand.scale.setScalar(HAND_SCALE); foot.scale.set(1.18, 1, 1.12);
    return { s, leg, trouser, arm, sleeve, foot, hand, fingers };
  });
  const [left, right] = sides;
  const neck = new Tubes([tubeDef(14, span(-0.12, 1.1, 24).map(s => ({ s, r: a => curve([[-0.12, 0.09], [0.05, 0.075], [0.3, 0.056], [0.7, 0.054], [1, 0.062], [1.1, 0.05]], s) + 0.021 * gauss(s - 0.55, 0.09) * max(0, cos(a)) ** 3 + 0.01 * (gauss(abs(a - PI) - 2.2, 0.22)), c: a => ramp2(COL.skin, COL.skinD, 0.55 * smooth(0.6, 1, s)) }))) ]);
  dyn(neck, M);

  // sack
  const SK = buildSack(); mesh(sack, SK.solid, M); mesh(sack, SK.bones, thin); mesh(sack, SK.ink, ink, false);
  const fold = (r, k) => a => r * (1 + k * sin(a * 6));
  const strap = new Tubes([tubeDef(18, span(0, 1, 26).map(s => [s, curve([[0, 0.12], [0.04, 0.115], [0.16, 0.06], [0.26, 0.035], [0.41, 0.035], [0.52, 0.055], [0.7, 0.068], [0.88, 0.085], [1, 0.085]], s), curve([[0, 0.3], [0.12, 0.24], [0.24, 0.05], [0.42, 0.05], [0.55, 0.14], [0.85, 0.16], [1, 0.08]], s)]).map(([s, r, k], i) => ({ s, r: i ? fold(r, k) : 0.03, d: i === 1 || i === 2 ? a => 0.022 * sin(a * 9) : i ? 0 : 0.07, c: i ? ramp2(COL.sack, COL.sackL, 0.5 * gauss(s - 0.5, 0.2)) : COL.sackD })))]);
  dyn(strap, M);
  const tieG = tube(Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU; return V(sin(a) * 0.088, -0.055 + 0.01 * sin(a * 2), cos(a) * 0.08); }), 0.017, COL.rope, { segs: 6, rings: 24, closed: true, hint: V(0, 1, 0) }); mesh(sack, tieG, thin, false);
  const heldBone = mesh(right.hand, boneGeo(0.4, 0.024), thin); heldBone.position.copy(GRIP).divideScalar(HAND_SCALE);

  /* ----- update ----- */
  const names = Object.keys(ACTIONS), weight = { idle: 1, walk: 0, whistle: 0, count: 0 }; let lastT = null, lastPuff = -1, countAt = 0;
  const E = new THREE.Euler(0, 0, 0, 'YXZ'), qq = new THREE.Quaternion();
  const placeFoot = (S, x, y, z, pitch, yaw) => { // roll over ball (pitch > 0) or heel so the sole never sinks
    const pv = pitch > 0 ? V(0, -ANKLE, 0.42) : V(0, -ANKLE, -0.15), off = pv.clone().applyEuler(E.set(pitch, 0, 0)), o = V(0, pv.y - off.y, pv.z - off.z).applyEuler(E.set(0, yaw, 0));
    S.foot.position.set(x + o.x, y + ANKLE + o.y, z + o.z); S.foot.rotation.set(pitch, yaw, 0, 'YXZ');
  };
  function update(t, { action = 'idle', look = 0 } = {}) {
    if (!ACTIONS[action]) action = 'idle';
    const dt = lastT === null ? 1 : max(0, t - lastT); lastT = t; // first call snaps to the action
    if (action === 'count' && !weight.count) countAt = t; // the bone cycle starts from its beginning
    let sum = 0; for (const n of names) { weight[n] = clamp(weight[n] + (n === action ? 1 : -1) * dt / 0.4); sum += smooth(0, 1, weight[n]); }
    const P = {}, act = []; for (const k in BASE) P[k] = 0; P.bone = 0;
    for (const n of names) { const w = smooth(0, 1, weight[n]) / (sum || 1); if (w <= 0) continue; const a = ACTIONS[n](n === 'count' ? t - countAt : t); act.push([w, a]); for (const k in P) P[k] += w * (a[k] ?? BASE[k] ?? 0); }

    // body
    pelvis.position.set(P.px, P.py, P.pz); pelvis.rotation.set(P.pitch, P.yaw, P.roll, 'YXZ');
    chest.rotation.set(P.cPitch, P.cYaw, P.cRoll, 'YXZ'); breathe.scale.set(1 + 0.012 * P.breath, 1, 1 + 0.03 * P.breath);
    pelvis.updateMatrixWorld(true); const inv = group.matrixWorld.clone().invert(), pm = inv.clone().multiply(pelvis.matrixWorld), cm = inv.clone().multiply(chest.matrixWorld);
    const nb = NECK.clone().applyMatrix4(cm); head.position.set(nb.x + P.hx, nb.y + P.hy, nb.z + P.hz); head.rotation.set(P.hPitch, P.hYaw + look * 0.75, P.hRoll, 'YXZ');
    hat.rotation.set(-0.04 - 0.24 * P.ground + 0.012 * sin(t * 2), 0, 0.07 - 0.15 * P.hRoll); head.updateMatrix();
    { const h0 = V(0, -0.1, -0.13).applyMatrix4(head.matrix), up = V(0, 0.2, 0.03).transformDirection(cm), hb = V(0, 0.8, 0.45).applyEuler(head.rotation).normalize(), d = nb.distanceTo(h0), c1 = nb.clone().addScaledVector(up, d * 0.42), c2 = h0.clone().addScaledVector(hb, -d * 0.42), cv = new THREE.CubicBezierCurve3(nb, c1, c2, h0);
      neck.write(0, (s, o) => s < 0 ? o.copy(nb).addScaledVector(up, s * d) : s > 1 ? o.copy(h0).addScaledVector(hb, (s - 1) * d) : cv.getPoint(s, o), V(0, 0, 1)); neck.done(); }

    // legs
    placeFoot(left, P.lx, P.ly, P.lz, P.lp, P.lYaw); placeFoot(right, P.rx, P.ry, P.rz, P.rp, P.rYaw);
    for (const S of sides) {
      const hip = V(HIP.x * S.s, HIP.y, HIP.z).applyMatrix4(pm), k = ik(hip, S.foot.position.clone(), LEG, LEG, V(S.s * P.kneeOut, 1.2 * P.kneeUp, 1)), path = limbPath(k);
      const ext = (s, o) => s > 1 ? path(1, o).addScaledVector(V().subVectors(k.E, k.K), (s - 1) * 2) : path(s, o);
      S.leg.write(0, ext, k.n.clone()); S.leg.done(); S.trouser.write(0, ext, k.n.clone()); S.trouser.write(1, ext, k.n.clone()); S.trouser.done();
    }

    // hands
    for (const [S, key] of [[left, 'L'], [right, 'R']]) {
      const pos = V(), q = new THREE.Quaternion(0, 0, 0, 0), fg = new Array(15).fill(0); let first = null;
      for (const [w, a] of act) { const h = a[key], m = h.space === 'chest' ? cm : h.space === 'head' ? head.matrix : null, p = h.pos.clone(), f = h.f.clone(), n = h.p.clone();
        if (m) { p.applyMatrix4(m); f.transformDirection(m); n.transformDirection(m); }
        pos.addScaledVector(p, w); const b = basis(f, n); if (first && first.dot(b) < 0) b.set(-b.x, -b.y, -b.z, -b.w); first = first || b.clone(); q.set(q.x + b.x * w, q.y + b.y * w, q.z + b.z * w, q.w + b.w * w); h.fingers.forEach((x, i) => { fg[i] += x * w; }); }
      q.normalize(); const sh = V(SHOULDER.x * S.s, SHOULDER.y, SHOULDER.z).applyMatrix4(cm);
      const pole = S.s > 0 ? V(0, -1, 0.15).transformDirection(cm).lerp(V(1, -1, -0.35), P.ground) : V(-0.5 - 0.2 * P.elbowR, -0.5 * P.elbowR, mix(-1, -0.2, P.elbowR));
      const k = ik(sh, pos, ARM_U, ARM_L, pole), path = limbPath(k, 0.05), out = V(S.s, 0.25, 0).transformDirection(cm);
      const ext = (s, o) => { if (s < 0.1) { path(max(s, 0), o); const e = (0.1 - s) / 0.1; return o.addScaledVector(out, -0.05 * e * e); } return s > 1 ? path(1, o).addScaledVector(V().subVectors(k.E, k.K), (s - 1) * 2) : path(s, o); };
      S.arm.write(0, ext, k.n.clone()); S.arm.done(); S.sleeve.write(0, ext, k.n.clone()); S.sleeve.done();
      S.hand.position.copy(k.E); S.hand.quaternion.copy(q); S.hand.updateMatrix(); poseHand(S.fingers, fg);
    }
    heldBone.visible = P.bone > 0.5;

    // sack: pivot behind the shoulder, or standing on the ground
    const slung = V(0.53, 0.6, -0.66).applyMatrix4(cm), piv = slung.clone().lerp(SACK_GROUND, P.ground); piv.y += 0.25 * sin(PI * P.ground); piv.z += 0.35 * sin(PI * P.ground); piv.x += 0.35 * sin(PI * P.ground);
    sack.position.copy(piv); sack.rotation.set(mix(P.sackX + 0.06, 0, P.ground), mix(P.yaw * 0.5 + 0.08, 0.1, P.ground), P.sackZ + mix(0.07, 0, P.ground), 'YXZ'); sack.updateMatrix();
    { const g = GRIP.clone().applyMatrix4(left.hand.matrix), x = V(1, 0, 0).applyQuaternion(left.hand.quaternion).normalize().multiplyScalar(P.strap), over = V(0.29, 0.89, -0.05).applyMatrix4(cm), down = V(0, -1, 0).applyQuaternion(sack.quaternion);
      over.lerp(g.clone().addScaledVector(x, 0.06).lerp(piv, 0.35), P.ground);
      const pts = [g.clone().addScaledVector(x, -0.17), g.clone().addScaledVector(x, -0.09), g, g.clone().addScaledVector(x, 0.09), over, piv.clone().addScaledVector(down, -0.01), piv.clone().addScaledVector(down, 0.1)];
      if (P.ground > 0.5) pts.splice(3, 1); const n = pts.length - 1, cv = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      strap.write(0, (s, o) => s < 0 ? o.copy(pts[0]).addScaledVector(x, s) : s > 1 ? o.copy(pts[n]).addScaledVector(down, s - 1) : cv.getPoint(s, o), V(0.7, 0.2, 0.7)); strap.done(); }

    // face
    const puff = clamp(P.pucker, 0, 1.1); if (abs(puff - lastPuff) > 1e-3) { lastPuff = puff; const a = H.head.attributes.position; for (let i = 0; i < base.length; i++) a.array[i] = mix(base[i], puffed[i], puff); a.needsUpdate = true; H.head.computeVertexNormals(); H.head.attributes.normal.needsUpdate = true; }
    pucker.visible = P.pucker > 0.3; pucker.scale.setScalar(max(0.01, P.pucker * 1.15)); grin.visible = P.grin > 0.3; grin.scale.set(max(0.05, P.grin), mix(0.5, 1, P.grin), 1);
    const bt = ((t % 3.75) + 3.75) % 3.75, blink = bt < 0.16 || (bt > 0.33 && bt < 0.42) ? 1 : 0;
    eyes.forEach((e, i) => { const lid = blink ? 1 : P.lid + (i ? 0.1 : 0); // 0 open .. 1 closed
      e.lidTop.rotation.x = mix(-1.45, 0.16, lid); e.lidLow.rotation.x = mix(1.15, -0.06, blink ? 1 : 0.18 + (i ? 0.15 : 0)); e.lidTop.rotation.z = e.s * (0.16 + (i ? P.tiltR : P.tiltL) * 0.6);
      e.pupil.rotation.set(-P.gazeY, P.gazeX, 0); const up = (i ? P.browR : P.browL) - blink * 0.008; e.brow.position.set(e.c.x, e.c.y + up, e.c.z + 0.004); e.brow.rotation.z = e.s * ((i ? P.tiltR : P.tiltL) + 0.04); });
  }
  update(0, { action: 'idle' }); lastT = null;
  return { group, height: 4.4, head, mouth, update };
}
