// Llanos savanna at night. Everything is procedural; `scroll` (metres walked) slides the ground
// toward -Z on a loop of LOOP metres, while sky, moon and horizon are drawn at infinity.
import * as THREE from 'three';
import { PAL, toon, flat, rng, shared } from './style.js';

const LOOP = 120, CHUNKS = 8, CHUNK = LOOP / CHUNKS, HALF = LOOP / 2;
const RAD = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0);
const MOON = new THREE.Vector3(Math.sin(3 * RAD), Math.tan(11 * RAD), -Math.cos(3 * RAD)).normalize();
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrap = z => ((z + HALF) % LOOP + LOOP) % LOOP - HALF;
// x, z (loop metres), radius x, radius z
const PUDDLES = [[-1.5, 9, .75, 1.3], [1.7, 31, .6, 1.1], [-2.3, 47, 1.1, 1.7], [.9, 66, .5, .8], [2.2, 84, .9, 1.6], [-1.3, 104, .7, 1.2]];
const HUT = [-15.5, 58], LOG = [-4.6, 21];

/** Collects many small coloured shapes into one indexed geometry (= one draw call). */
class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; }
  vert(p, n, c) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c.r, c.g, c.b); return this.p.length / 3 - 1; }
  add(geo, matrix, color) {
    const { position: gp, normal: gn } = geo.attributes, c = new THREE.Color(color), base = this.p.length / 3;
    const nm = new THREE.Matrix3().getNormalMatrix(matrix), a = V(), b = V();
    for (let k = 0; k < gp.count; k++) this.vert(a.fromBufferAttribute(gp, k).applyMatrix4(matrix), b.fromBufferAttribute(gn, k).applyMatrix3(nm).normalize(), c);
    if (geo.index) for (const k of geo.index.array) this.i.push(base + k); else for (let k = 0; k < gp.count; k++) this.i.push(base + k);
  }
  /** Closed tapered tube through points; smooth normals keep the ink outline free of gaps. */
  tube(pts, radii, sides, color, caps = radii[0] > .02) {
    const c = new THREE.Color(color), base = this.p.length / 3, last = pts.length - 1, dir = V(), u = V(1, 0, 0), v = V(), n = V();
    for (let k = 0; k <= last; k++) {
      dir.subVectors(pts[Math.min(k + 1, last)], pts[Math.max(k - 1, 0)]).normalize();
      if (Math.abs(dir.dot(u)) > .9) u.set(0, .3, 1);
      u.addScaledVector(dir, -u.dot(dir)).normalize(); v.crossVectors(dir, u);
      for (let s = 0; s < sides; s++) {
        const a = s / sides * 2 * Math.PI;
        n.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
        this.vert(n.clone().multiplyScalar(radii[k]).add(pts[k]), n, c);
        if (k < last) { const q = base + k * sides, e = (s + 1) % sides; this.i.push(q + s, q + e, q + sides + e, q + s, q + sides + e, q + sides + s); }
      }
    }
    if (caps) for (const [k, w] of [[0, -1], [last, 1]]) {
      dir.subVectors(pts[Math.min(k + 1, last)], pts[Math.max(k - 1, 0)]).normalize().multiplyScalar(w);
      const m = this.vert(pts[k].clone().addScaledVector(dir, radii[k] * .3), dir, c), q = base + k * sides;
      for (let s = 0; s < sides; s++) { const e = (s + 1) % sides; w > 0 ? this.i.push(m, q + s, q + e) : this.i.push(m, q + e, q + s); }
    }
  }
  tri(a, b, d, color) { const n = V(0, 0, 1); this.i.push(this.vert(a, n, color), this.vert(b, n, color), this.vert(d, n, color)); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    return g;
  }
}

const ballGeo = new THREE.IcosahedronGeometry(1, 1), nutGeo = new THREE.IcosahedronGeometry(1, 0), boxGeo = new THREE.BoxGeometry(1, 1, 1);
nutGeo.setAttribute('normal', nutGeo.attributes.position.clone()); // smooth, so outlines stay closed
const at = (x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));

// ---------- props ----------

/** Moriche: ringed trunk, ball of folded fan leaves, dry skirt and orange fruit strings. */
function palm(b, r, x, z, h) {
  const lx = (r() - .5) * 1.6, lz = (r() - .5) * 1.2, pts = [], rad = [];
  for (let k = 0; k <= 8; k++) { const f = k / 8; pts.push(V(x + lx * f * f, h * f - .1, z + lz * f * f)); rad.push((.27 - .1 * f) * (k ? 1 : 1.45)); }
  b.tube(pts, rad, 7, 0x6f5a80);
  for (let k = 2; k < 8; k++) b.tube([pts[k].clone().addScaledVector(UP, -.05), pts[k].clone().addScaledVector(UP, .05)], [rad[k] * 1.16, rad[k] * 1.1], 7, 0x4b3b62, false);
  const top = pts[8], leaves = 15, dir = V(), nor = V(), side = V(), P = V();
  for (let k = 0; k < leaves; k++) {
    const dry = k >= 12, el = dry ? -1.05 : 1.35 - (k / 11) * 1.75, az = k * 2.4 + r() * .4;
    dir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    nor.copy(UP).addScaledVector(dir, -UP.dot(dir)).normalize(); side.crossVectors(dir, nor);
    const L = (dry ? .5 : .95) + r() * .25, R = (dry ? .7 : 1.15) + r() * .25;
    const hub = top.clone().addScaledVector(dir, L);
    if (!dry) b.tube([top.clone(), hub.clone()], [.05, .035], 3, 0x4f8a62);
    const col = new THREE.Color(dry ? 0xa3784f : [0x4f9a72, 0x3d8268, 0x68ab6c][k % 3]), dark = col.clone().multiplyScalar(.62);
    const f = b.vert(hub.clone().addScaledVector(nor, .13), nor, dark), g = b.vert(hub.clone().addScaledVector(nor, -.13), nor.clone().negate(), dark), base = b.p.length / 3, N = 17;
    for (let s = 0; s < N; s++) {
      const a = (s / (N - 1) - .5) * 4.5, q = R * (s % 2 ? .66 : 1) * (1 - .18 * Math.abs(a) / 2.25);
      P.copy(hub).addScaledVector(dir, Math.cos(a) * q).addScaledVector(side, Math.sin(a) * q).addScaledVector(nor, -.34 * q * q);
      b.vert(P, V().subVectors(P, hub).normalize().addScaledVector(nor, .7).normalize(), col);
      if (s) b.i.push(f, base + s, base + s - 1, g, base + s - 1, base + s);
    }
    b.i.push(f, base, base + N - 1, g, base + N - 1, base);
  }
  for (let k = 0; k < 2; k++) {
    const a = r() * 6.3, p = top.clone().add(V(Math.cos(a) * .42, -.35, Math.sin(a) * .42));
    for (let j = 0; j < 3; j++) b.add(nutGeo, at(p.x + (j % 2) * .12, p.y - j * .24, p.z, .19 - j * .03, .19, .19 - j * .03), 0xe0803a);
  }
}

/** Leafless, kinked tree. */
function bareTree(b, r, x, z, h) {
  const grow = (p, d, len, rad, depth) => {
    const pts = [p.clone()], radii = [depth === 4 ? rad * 1.5 : rad], segs = depth > 2 ? 4 : 3;
    for (let k = 1; k <= segs; k++) {
      d.add(V((r() - .5) * .75, (r() - .3) * .35, (r() - .5) * .75)).normalize();
      pts.push(pts[k - 1].clone().addScaledVector(d, len / segs)); radii.push(rad * (1 - .5 * k / segs) * (depth === 1 && k === segs ? .3 : 1));
    }
    b.tube(pts, radii, depth > 2 ? 6 : 4, depth > 2 ? 0x74597f : 0x65507a);
    if (depth > 1) for (let k = 0; k < (depth === 4 ? 4 : 2); k++) {
      const a = r() * 1.2 + k * (depth === 4 ? 1.57 : 3.14);
      grow(pts[segs - (k > 1 ? 1 : 0)], d.clone().multiplyScalar(.55).add(V(Math.cos(a) * .85, .25, Math.sin(a) * .85)).normalize(), len * (.58 + r() * .16), rad * .5, depth - 1);
    }
  };
  grow(V(x, -.15, z), V((r() - .5) * .5, 1, (r() - .5) * .5).normalize(), h * .45, h * .055, 4);
}

/** Leafy shrub: closed, folded blades fanning out of a dark heart. */
function bush(b, r, x, z, s) {
  const pick = Math.floor(r() * 3), dir = V(), side = V(), nor = V(), tones = [0x4f9a72, 0x3a7d74, 0x6fa865].map(h => new THREE.Color(h));
  b.add(nutGeo, at(x, s * .3, z, s * .55, s * .5, s * .55), 0x27505a);
  for (let k = 0; k < 17; k++) {
    const az = k * 2.4 + r() * .5, el = .1 + 1.3 * (k / 16) ** .8, L = s * (1.05 + r() * .5), w = s * .2;
    dir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)); nor.copy(UP).addScaledVector(dir, -dir.y).normalize(); side.crossVectors(dir, nor);
    const o = V(x, s * .12, z), c = tones[(pick + (k % 4 === 0)) % 3], dark = c.clone().multiplyScalar(.6), mid = o.clone().addScaledVector(dir, L * .55);
    const v = [b.vert(o, nor, dark), b.vert(mid.clone().addScaledVector(side, w), side.clone(), c), b.vert(o.clone().addScaledVector(dir, L).addScaledVector(UP, -L * .16), dir, c), b.vert(mid.clone().addScaledVector(side, -w), side.clone().negate(), c), b.vert(mid.clone().addScaledVector(nor, w * .35), nor, c), b.vert(mid.clone().addScaledVector(nor, -w * .6), nor.clone().negate(), dark)];
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0]]) b.i.push(v[4], v[i], v[j], v[5], v[j], v[i]);
  }
}

function hut(b, glow, x, z) {
  b.add(boxGeo, at(x, 1.15, z, 3.2, 2.3, 4.2), 0x8b7391);
  b.add(boxGeo, at(x + 1.63, .95, z + .95, .08, 1.9, .95), 0x3b2b48);
  for (const s of [-1, 1]) for (const e of [-1, 1]) b.tube([V(x + s * 1.75, 0, z + e * 2.2), V(x + s * 1.72, 2.4, z + e * 2.15)], [.1, .08], 5, 0x5a4364);
  // thatch: three stacked, slightly crooked courses, ridge along z
  for (let k = 0; k < 3; k++) {
    const w = 2.75 - k * .75, y = 2.15 + k * .72, l = 2.85 - k * .12, H = 1.15 - k * .1, t = k * .05, c = [0x8a6a4e, 0xa98154, 0xc49a5c][k], q = new THREE.BufferGeometry();
    const A = [-w, y, -l, w, y, -l, w, y, l, -w, y, l, t, y + H, -l * .82, t, y + H, l * .82];
    q.setAttribute('position', new THREE.Float32BufferAttribute([[1, 2, 5], [1, 5, 4], [3, 0, 4], [3, 4, 5], [2, 3, 5], [0, 1, 4], [0, 3, 2], [0, 2, 1]].flat().flatMap(j => A.slice(j * 3, j * 3 + 3)), 3));
    for (let j = 0, a = q.attributes.position.array; j < a.length; j += 9) { // ensure outward winding
      const m = [0, 1, 2].map(d => (a[j + d] + a[j + 3 + d] + a[j + 6 + d]) / 3), e1 = V(a[j + 3] - a[j], a[j + 4] - a[j + 1], a[j + 5] - a[j + 2]), e2 = V(a[j + 6] - a[j], a[j + 7] - a[j + 1], a[j + 8] - a[j + 2]);
      if (e1.cross(e2).dot(V(m[0], m[1] - y - H * .3, m[2])) < 0) for (let d = 0; d < 3; d++) [a[j + 3 + d], a[j + 6 + d]] = [a[j + 6 + d], a[j + 3 + d]];
    }
    q.computeVertexNormals(); b.add(q, at(x, 0, z, 1, 1, 1), c);
  }
  // lit window on the path side and on the +z gable, with bars, plus the light it throws on the ground
  glow.add(boxGeo, at(x + 1.62, 1.35, z - .85, .06, .85, .95), 0xffb445);
  glow.add(boxGeo, at(x + 1.66, 1.35, z - .85, .06, .85, .07), 0x4a2a30);
  glow.add(boxGeo, at(x + 1.66, 1.35, z - .85, .06, .07, .95), 0x4a2a30);
  glow.add(boxGeo, at(x + .2, 1.35, z + 2.12, .95, .85, .06), 0xffb445);
  glow.add(boxGeo, at(x + .2, 1.35, z + 2.16, .07, .85, .06), 0x4a2a30);
}

function fallenLog(b, r, x, z) {
  b.tube([V(x - 1.5, .26, z - .7), V(x - .5, .3, z - .3), V(x + .5, .27, z + .2), V(x + 1.4, .3, z + .5)], [.24, .3, .28, .33], 8, 0x775c80);
  b.tube([V(x + 1.42, .3, z + .51), V(x + 1.52, .305, z + .555)], [.25, .25], 8, 0xd0a374);
  b.tube([V(x + 1.5, .305, z + .55), V(x + 1.56, .307, z + .575)], [.12, .12], 7, 0x8d6552);
  b.tube([V(x - .3, .4, z - .2), V(x - .45, .85, z - .1), V(x - .8, 1.15, z - .25)], [.12, .08, .03], 5, 0x65507a);
  b.tube([V(x + .6, .45, z + .2), V(x + .85, .8, z)], [.1, .03], 5, 0x65507a);
  for (const [dx, dz, s] of [[-.9, -.15, .13], [-.7, -.05, .1]]) { // two warm mushrooms
    b.tube([V(x + dx, .45, z + dz), V(x + dx, .68, z + dz)], [.035, .03], 5, 0xf3e8c8); b.add(ballGeo, at(x + dx, .7, z + dz, s, s * .6, s), 0xd8653a);
  }
}

/** One post every 2.5 m; periodic in the loop so the wire never breaks at a chunk border. */
function fence(chunks) {
  const N = LOOP / 2.5, r = rng(77), posts = [], wire = 0x8c86a8;
  for (let k = 0; k < N; k++) posts.push({ x: 5.5 + Math.sin(k / N * 6 * Math.PI) * .45, z: k * 2.5 + .6, h: 1.1 + r() * .4, a: (r() - .5) * .45, c: (r() - .5) * .4 });
  const tip = (p, f, dz) => V(p.x + p.a * p.h * f, p.h * f, p.z + dz + p.c * p.h * f);
  posts.forEach((p, k) => {
    const ci = Math.floor(p.z / CHUNK), o = -(ci + .5) * CHUNK, b = chunks[ci], q = posts[(k + 1) % N], oq = o + (k === N - 1 ? LOOP : 0);
    b.tube([tip(p, -.1, o), tip(p, .5, o).add(V(.04, 0, .03)), tip(p, 1, o)], [.1, .085, .075], 6, [0x7b6086, 0x6a5279, 0x886a80][k % 3]);
    for (const f of [.45, .82]) {
      if (k % 11 === 7 && f > .5) { b.tube([tip(p, f, o), tip(p, f, o).add(V(.25, -.25, .5)), tip(p, f, o).add(V(.1, -.8, .8))], [.013, .013, .013], 3, wire); continue; } // snapped wire
      const A = tip(p, f, o), Z = tip(q, f, oq), M = A.clone().lerp(Z, .5); M.y -= .13;
      b.tube([A, A.clone().lerp(Z, .25).setY(A.y * .5 + M.y * .5 - .03), M, A.clone().lerp(Z, .75).setY(Z.y * .5 + M.y * .5 - .03), Z], [.013, .013, .013, .013, .013], 3, wire);
      for (const s of [.25, .5, .75]) {
        const m = A.clone().lerp(Z, s); m.y -= s === .5 ? .13 : .095;
        b.tube([m.clone().add(V(.05, .07, .04)), m.clone().add(V(-.05, -.07, -.04))], [.012, .012], 3, wire); b.tube([m.clone().add(V(-.05, .07, .03)), m.clone().add(V(.05, -.07, -.03))], [.012, .012], 3, wire);
      }
    }
  });
}

// ---------- sky and horizon, drawn at infinity ----------

const INF_VERT = 'gl_Position = (projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.)).xyww;';
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const skyMat = (vertexShader, fragmentShader, uniforms) => {
  const m = new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false });
  m.userData.outlineParameters = { visible: false };
  return m;
};
const infinite = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; return m; };

function skyDome(uTime) {
  const col = h => ({ value: new THREE.Color(h) });
  return infinite(new THREE.SphereGeometry(10, 32, 16), skyMat(`varying vec3 vD; void main() { vD = position; ${INF_VERT} }`, `
    uniform float uTime, uDot; uniform vec3 uTop, uLow, uMoon, uMoonDir; varying vec3 vD;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
    void main() {
      vec3 d = normalize(vD); float el = degrees(asin(clamp(d.y, -1., 1.))), az = degrees(atan(d.x, -d.z));
      vec2 hp = mat2(.7071, -.7071, .7071, .7071) * gl_FragCoord.xy / (uDot * 1.3);
      float dotR = length(fract(hp) - .5);                       // halftone cell: 0 centre, .7 corner
      // stepped gradient, bands melt into each other through halftone dots
      float g = clamp(1. - (el + sin(az * .07) * 1.5) / 62., 0., 1.); g = g * g * 6.; 
      float band = floor(g) + step(dotR, smoothstep(.45, 1., fract(g)) * .72);
      vec3 c = mix(uTop, uLow, clamp(band / 5., 0., 1.));
      // stars, some of them four-pointed
      vec2 sc = vec2(az * .42 * max(cos(radians(floor(el / 6.) * 6.)), .15), el * .5), id = floor(sc), f = fract(sc) - .5;
      float h = hash(id + 7.);
      vec3 right = normalize(cross(uMoonDir, vec3(0., 1., 0.))), up = cross(right, uMoonDir);
      vec2 m = vec2(dot(d, right), dot(d, up)) / .122; float mr = dot(d, uMoonDir) > 0. ? length(m) : 99.;
      if (h > .5 && el > 5. && mr > 2.) {
        f -= (vec2(hash(id + 3.), hash(id + 5.)) - .5) * .6; float s = .03 + .035 * hash(id + 9.), tw = .8 + .2 * sin(uTime * 2. + h * 90.);
        float star = h > .88 ? step(pow(abs(f.x), .5) + pow(abs(f.y), .5), sqrt(s * 4.2 * tw)) : step(length(f), s);
        c = mix(c, h > .8 ? vec3(1., .86, .6) : vec3(.62, .72, 1.), star * (h > .88 ? 1. : .75));
      }
      // stepped halo, then the moon itself
      float wob = mr + .012 * sin(atan(m.y, m.x) * 24. + uTime * .3);
      vec3 warm = vec3(.72, .42, .42);
      c = mix(c, warm, .1 * step(wob, 2.) + .13 * step(wob, 1.58) + .22 * step(wob, 1.24));
      if (mr < 1.) {
        c = uMoon * 1.04;
        float shade = length(m - vec2(-.16, .14));
        if (shade > .98) c = mix(uMoon, vec3(.93, .58, .33), .55); else if (shade > .87) c = mix(uMoon, vec3(.93, .58, .33), .25);
        vec4 k[7]; k[0] = vec4(-.42, .42, .2, 0.); k[1] = vec4(.38, .5, .13, 0.); k[2] = vec4(.5, -.1, .23, 0.); k[3] = vec4(-.58, -.12, .11, 0.); k[4] = vec4(-.12, -.6, .17, 0.); k[5] = vec4(.05, .74, .08, 0.); k[6] = vec4(-.2, .06, .07, 0.);
        for (int i = 0; i < 7; i++) {
          vec2 q = m - k[i].xy; float a = length(q) + .05 * k[i].z * sin(atan(q.y, q.x) * 3. + float(i));
          if (a < k[i].z) c = mix(uMoon, vec3(.9, .55, .32), length(q - vec2(.22, -.22) * k[i].z) < k[i].z * .86 ? .3 : .55);
        }
      } else if (mr < 1.035) c = mix(c, vec3(.98, .72, .42), .8);
      gl_FragColor = vec4(c, 1.); ${OUT} }`,
  { uTime, uDot: shared.uDot, uTop: col(PAL.skyTop), uLow: col(PAL.skyLow), uMoon: col(PAL.moon), uMoonDir: { value: MOON } }), -100);
}

/** Position on the sky sphere from azimuth (0 = -Z, + = right) and elevation in degrees. */
const sky = (az, el) => V(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), -Math.cos(az * RAD) * Math.cos(el * RAD)).multiplyScalar(10);
function disc(b, az, el, rx, ry, c, half = false) {
  const N = half ? 9 : 14, m = sky(az, el), k = 1 / Math.cos(el * RAD), a = j => j / N * (half ? 1 : 2) * Math.PI;
  for (let j = 0; j < N; j++) b.tri(m, sky(az + Math.cos(a(j)) * rx * k, el + Math.sin(a(j)) * ry), sky(az + Math.cos(a(j + 1)) * rx * k, el + Math.sin(a(j + 1)) * ry), c);
}
function quad(b, p, q, c) { const [a, d, e, f] = [sky(...p[0]), sky(...p[1]), sky(...q[0]), sky(...q[1])]; b.tri(a, d, e, c); b.tri(d, f, e, c); }

function clouds() {
  const b = new Builder(), r = rng(5), [rim, body, low] = [0x97a0e4, 0x515cae, 0x414b9b].map(h => new THREE.Color(h));
  const cloud = (az, el, w) => {
    const n = 5, puffs = [];
    for (let k = 0; k < n; k++) { const f = (k + .5) / n * 2 - 1; puffs.push([az + f * w, (1 - f * f * .75) * w * .42 * (.75 + r() * .45)]); }
    for (const [a, s] of puffs) disc(b, a, el, s * 1.25 + .16, s + .2, rim, true);
    for (const [a, s] of puffs) disc(b, a + s * .07, el, s * 1.2, s - .1, body, true);
    for (const [a, s] of puffs) disc(b, a + s * .2, el, s * .95, s * .5, low, true);
    disc(b, az + w * .1, el, w * 1.25, w * .1, low);
  };
  [[-17, 13.5, 4.2], [13.5, 15.5, 3], [32, 11, 5.5], [-42, 20, 7], [58, 19, 7], [84, 12, 5], [108, 21, 8], [140, 13, 5.5], [166, 18, 6], [195, 12, 5], [222, 20, 7.5], [250, 13, 5], [282, 17, 6.5], [-8, 27, 6], [24, 28, 7], [180, 32, 8], [95, 36, 8], [265, 34, 8]].forEach(a => cloud(...a));
  for (let k = 0; k < 14; k++) { const a = k * 25.7 + r() * 8, e = 5.6 + r() * 3.4, w = 2.6 + r() * 2.5; disc(b, a, e, w, .24, rim); disc(b, a + w * .5, e - .4, w * .8, .2, body); } // thin wisps
  return b.geometry();
}

function horizon() {
  const b = new Builder(), r = rng(12), L = new THREE.Color(PAL.skyLow), F = new THREE.Color(PAL.fog);
  const tone = f => L.clone().lerp(F, f), mist = new THREE.Color(0x4e5cae), hills = tone(.3), far = tone(.58), mid = tone(.8), near = tone(1);
  const strip = (fn, c, step = 3) => { for (let a = 0; a < 360; a += step) quad(b, [[a, -9], [a, fn(a)]], [[a + step, -9], [a + step, fn(a + step)]], c); };
  const S = (a, k, p) => Math.sin(a * RAD * k + p);
  const pal = (az, base, h, s, c) => {
    const lean = (r() - .5) * h * .22, x = f => az + lean * f * f, N = 4;
    for (let k = 0; k < N; k++) { const f = k / N, g = (k + 1) / N, w = .15 * s; quad(b, [[x(f) - w, base + h * f], [x(f) + w, base + h * f]], [[x(g) - w * .8, base + h * g], [x(g) + w * .8, base + h * g]], c); }
    const cx = x(1), cy = base + h;
    for (let k = 0; k < 11; k++) { // fan leaves: stalk + ragged wedge
      const a = -.55 + k / 10 * 4.24, l = s * (.95 + r() * .3), dx = Math.cos(a), dy = Math.sin(a), hx = cx + dx * l * .55, hy = cy + dy * l * .55;
      quad(b, [[cx - dy * .05, cy + dx * .05], [cx + dy * .05, cy - dx * .05]], [[hx - dy * .05, hy + dx * .05], [hx + dy * .05, hy - dx * .05]], c);
      for (let j = 0; j < 5; j++) { const q = a + (j - 2) * .52, e = l * .72, p1 = q - .3, p2 = q + .3; b.tri(sky(hx, hy), sky(hx + Math.cos(p1) * e * .62, hy + Math.sin(p1) * e * .62), sky(hx + Math.cos(q) * e, hy + Math.sin(q) * e - .12 * s), c); b.tri(sky(hx, hy), sky(hx + Math.cos(q) * e, hy + Math.sin(q) * e - .12 * s), sky(hx + Math.cos(p2) * e * .62, hy + Math.sin(p2) * e * .62), c); }
    }
  };
  const band = (n, el, w) => { for (let k = 0; k < n; k++) { const a = (k + r()) / n * 360; disc(b, a, el + r() * .5, w * (1 + r()), .2, mist); } };
  strip(a => 3.1 + 1.1 * S(a, 3, 1) + .7 * S(a, 8, 2) + .3 * S(a, 19, 0), hills);
  strip(a => 1.7 + .5 * S(a, 5, 4), far);
  for (let k = 0; k < 90; k++) { const a = k * 4 + r() * 2; disc(b, a, 1.5 + .5 * S(a, 5, 4), 1.6 + r(), .7 + r() * .9, far, true); }
  for (let k = 0; k < 24; k++) pal(k * 15 + 4 + r() * 8, 1.4, 2.6 + r() * 1.8, .95, far);
  band(16, 1.5, 6);
  strip(a => .9 + .4 * S(a, 7, 1), mid);
  for (let k = 0; k < 80; k++) { const a = k * 4.5 + r() * 3; disc(b, a, .8 + .4 * S(a, 7, 1), 1.3 + r() * 1.2, .5 + r() * .9, mid, true); }
  for (const [a, h] of [[-7.6, 6.6], [-5.6, 4.6], [10.5, 5.6], [19, 7], [21.5, 5], [-19, 6], [-27, 7.4], [33, 5], [47, 7], [50, 5.4], [71, 6.5], [90, 7.4], [94, 5.6], [115, 6], [133, 7], [155, 5], [171, 7.2], [175, 5.4], [189, 6.4], [207, 7], [229, 5.5], [247, 7.3], [251, 5.2], [266, 6], [287, 7], [306, 5.6]]) pal(a, .6, h, 1.45, mid);
  band(12, .5, 5);
  strip(a => .25 + .25 * S(a, 11, 0), near);
  for (let k = 0; k < 100; k++) { const a = k * 3.6 + r() * 2; disc(b, a, .1, .8 + r() * 1.3, .3 + r() * .65, near, true); }
  return b.geometry();
}

// ---------- scrolling instanced layers ----------

/** Unlit instanced shader layer. aPos = x, z (loop metres), size, random 0..1. */
function layer(geo, data, uniforms, vert, frag, extra = {}) {
  const g = new THREE.InstancedBufferGeometry();
  for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  g.index = geo.index; g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(data), 4)); g.instanceCount = data.length / 4;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniforms }, fog: true, ...extra,
    vertexShader: `uniform float uTime, uScroll; attribute vec4 aPos; varying vec2 vUv; varying float vR, vK;
      #include <fog_pars_vertex>
      void main() { vUv = uv; vR = aPos.w; vK = 1.;
        vec3 o = vec3(aPos.x, 0., mod(aPos.y - uScroll + ${HALF}., ${LOOP}.) - ${HALF}.), p = position;
        float edge = 1. - smoothstep(50., 59., abs(o.z)); vec4 mvPosition;
        ${vert}
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vR, vK;
      #include <fog_pars_fragment>
      void main() { ${frag} ${OUT} #include <fog_fragment>\n }`.replace('#include <fog_fragment>', '\n#include <fog_fragment>')
  });
  m.userData.outlineParameters = { visible: false };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false;
  return mesh;
}

function grass(uniforms) {
  const r = rng(31), g = new THREE.BufferGeometry(), p = [], uv = [], n = [];
  for (let k = 0; k < 7; k++) { // blades: wide foot, bent tip
    const a = k * 2.4 + r(), lean = .12 + .3 * (k / 7) + r() * .1, h = 1 - .5 * (k / 7) * r() - .06 * k, w = .062, c = Math.cos(a), s = Math.sin(a), x0 = c * .12 * (k / 7), z0 = s * .12 * (k / 7);
    const P = (f, e) => [x0 + c * lean * f * f - s * e, h * f, z0 + s * lean * f * f + c * e], q = [[P(0, -w * .7), 0], [P(0, w * .7), 0], [P(.55, w), .55], [P(.55, -w), .55], [P(1, 0), 1]];
    for (const j of k < 5 ? [0, 1, 2, 0, 2, 3, 3, 2, 4] : [0, 1, 4]) { p.push(...q[j][0]); uv.push(k / 7, q[j][1] * h); n.push(0, 1, 0); }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  const d = [];
  while (d.length < 2500 * 4) {
    const s = r() < .5 ? -1 : 1, x = s * (2.05 + 25 * r() ** 2.1), z = r() * LOOP, clump = Math.sin(z * .42 + x * .9) + Math.sin(z * .17 - x * .5);
    if (clump < -1.1 && r() < .75) continue;
    if (PUDDLES.some(q => ((x - q[0]) / (q[2] + .3)) ** 2 + ((z - q[1]) / (q[3] + .3)) ** 2 < 1)) continue;
    if (Math.abs(x - HUT[0]) < 3 && Math.abs(z - HUT[1]) < 3.4 || Math.abs(x - LOG[0]) < 1.6 && Math.abs(z - LOG[1]) < .7) continue;
    d.push(x, z, (.42 + r() * .3 + Math.min((Math.abs(x) - 2) * .07, .6)) * (1 + clump * .1), r());
  }
  return layer(g, d, uniforms, `
    float s = aPos.z * edge * smoothstep(1.8, 6., distance(cameraPosition, o + vec3(0., .5, 0.))), a = aPos.w * 40.;   // shrinks next to the lens
    p = vec3(p.x * cos(a) - p.z * sin(a), p.y, p.x * sin(a) + p.z * cos(a)) * vec3(s * 1.15, s, s * 1.15);
    float w = sin(uTime * 1.5 + aPos.x * .45 + aPos.y * .38) + .4 * sin(uTime * 3.7 + aPos.w * 30.);
    p.xz += vec2(.13, .06) * w * uv.y * uv.y * s;
    mvPosition = viewMatrix * vec4(o + p, 1.);`, `
    vec3 tone = vR < .42 ? vec3(.055, .185, .2) : vR < .8 ? vec3(.085, .245, .2) : vec3(.24, .26, .15);
    if (vR > .93) tone = vec3(.42, .3, .13);
    float h = vUv.y + .12 * step(.5, fract(vUv.x * 3.6));
    gl_FragColor = vec4(tone * (h < .3 ? .42 : h < .72 ? .85 : 1.45), 1.);`, { side: THREE.DoubleSide });
}

function mistBands(uniforms) {
  const r = rng(8), d = [];
  for (let k = 0; k < 34; k++) d.push((k % 2 ? 1 : -1) * (6 + r() * 20), r() * LOOP, 3 + r() * 4, r());
  const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), m = layer(g, d, uniforms, `
    p *= vec3(aPos.z, 1., aPos.z * .55); p.x += sin(uTime * .12 + aPos.w * 20.) * 1.2; p.y = .25 + aPos.w * .45; vK = edge;
    mvPosition = viewMatrix * vec4(o + p, 1.);`, `
    vec2 q = vUv * 2. - 1.; float a = atan(q.y, q.x), e = length(q) + .09 * sin(a * 3. + vR * 40.) + .05 * sin(a * 7. + vR * 9.);
    if (e > .88) discard;
    gl_FragColor = vec4(.17, .23, .55, (e < .6 ? .5 : .28) * vK);`, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.renderOrder = 2;
  return m;
}

function fireflies(uniforms) {
  const r = rng(19), d = [];
  for (let k = 0; k < 90; k++) d.push((r() < .5 ? -1 : 1) * (2.4 + 12 * r() ** 1.5), r() * LOOP, .3 + r() * 1.9, r());
  const m = layer(new THREE.PlaneGeometry(1, 1), d, uniforms, `
    float f = aPos.w * 60.; o += vec3(sin(uTime * .5 + f) * .7, aPos.z + sin(uTime * .8 + f * 2.) * .25, cos(uTime * .4 + f) * .7);
    vK = smoothstep(-.2, .5, sin(uTime * (.9 + aPos.w) + f * 3.));
    mvPosition = viewMatrix * vec4(o, 1.); mvPosition.xy += p.xy * min(.24, -mvPosition.z * .02) * edge * vK;`, `
    float e = length(vUv - .5); if (e > .5) discard;
    gl_FragColor = e < .17 ? vec4(1., .92, .45, 1.) : e < .32 ? vec4(1., .68, .15, .5) : vec4(1., .55, .1, .18);`, { transparent: true, depthWrite: false });
  m.renderOrder = 3;
  return m;
}

function ground(uniforms) {
  const m = toon(0xffffff, { rim: 0, dots: .45, outline: 0 }), base = m.onBeforeCompile, K = (2 * Math.PI / LOOP).toFixed(8);
  const lin = h => { const c = new THREE.Color(h); return `vec3(${[c.r, c.g, c.b].map(v => v.toFixed(4))})`; };
  m.onBeforeCompile = s => {
    base(s);
    s.uniforms.uScroll = uniforms.uScroll; s.uniforms.uMoonDir = { value: MOON };
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = `varying vec3 vW; uniform float uScroll; uniform vec3 uMoonDir;
      float h2(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      // brush dabs: one rounded stroke per cell, periodic in z
      float dabs(vec2 p, vec2 cell, float seed, float amount) {
        vec2 q = p / cell, id = floor(q); id.y = mod(id.y, ${LOOP}. / cell.y); float r = h2(id + seed);
        vec2 f = fract(q) - .5 - (vec2(h2(id + seed + 3.), h2(id + seed + 8.)) - .5) * .35;
        return step(length(f * vec2(1., 1.5) + vec2(0., f.x * f.x)), .27 * (.5 + r)) * step(1. - amount, r); }\n` +
      s.fragmentShader.replace('#include <color_fragment>', `
      float z = mod(vW.z + uScroll, ${LOOP}.), k = z * ${K}, x = vW.x;
      float edge = abs(x + .14 * sin(k * 9.)) + .13 * sin(k * 23. + sign(x)) + .08 * sin(k * 61. + x) + .04 * sin(k * 137.);
      vec3 g = ${lin(0x2b5064)};
      g = mix(g, ${lin(0x24435c)}, step(.35, sin(k * 14. + x * .8) + sin(k * 31. - x * .5) * .6));
      g = mix(g, ${lin(0x3a6b6c)}, dabs(vec2(x, z), vec2(1.2, .75), 1., .4));
      g = mix(g, ${lin(0x203a52)}, dabs(vec2(x + 5., z), vec2(.9, .5), 4., .25));
      vec3 d = ${lin(0x8d6d7c)};
      d = mix(d, ${lin(0x74597a)}, step(1.12, edge));
      d = mix(d, ${lin(0xa9838a)}, step(edge, .5 + .1 * sin(k * 43.)));
      d = mix(d, ${lin(0x664d6e)}, dabs(vec2(x, z), vec2(.8, .3), 11., .3));
      d = mix(d, ${lin(0xc09a90)}, dabs(vec2(x + 9., z), vec2(.6, .25), 17., .2));
      g = mix(g, ${lin(0x1c2c48)}, step(edge, 1.98));
      vec3 c = mix(g, d, step(edge, 1.75));
      float glow = 0.; vec3 wet = vec3(0.);
      vec4 pd[${PUDDLES.length}]; ${PUDDLES.map((p, i) => `pd[${i}] = vec4(${p.map(v => v.toFixed(3))});`).join(' ')}
      for (int i = 0; i < ${PUDDLES.length}; i++) {
        vec2 q = vec2(x - pd[i].x, mod(z - pd[i].y + ${HALF}., ${LOOP}.) - ${HALF}.) / pd[i].zw; float a = atan(q.y, q.x), e = length(q) + .09 * sin(a * 3. + float(i)) + .05 * sin(a * 5.);
        if (e < 1.13) { c = ${lin(0x3b2c4c)}; }
        if (e < 1.) { // flat mirror: sky tone, plus the moon where the reflected view ray meets it
          vec3 R = reflect(normalize(vW - cameraPosition), vec3(0., 1., 0.)); R.x += .02 * sin(vW.z * 9.); R = normalize(R); float mo = dot(R, uMoonDir);
          glow = 1.; wet = mo > .991 ? ${lin(PAL.moon)} : mo > .972 ? ${lin(0xd98f6a)} : e > .84 ? ${lin(0x8f9be6)} : ${lin(0x4453a8)};
          if (abs(q.y * .8 + q.x * .3 - .25) < .05 && abs(q.x) < .5) wet = ${lin(0x9fabee)};
        }
      }
      diffuseColor.rgb = c;`).replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, wet * (.55 + .45 * step(.5, lum)), glow);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'world-ground';
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(95, 40).rotateX(-Math.PI / 2), m);
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- assembly ----------

export function createWorld(scene) {
  scene.background = new THREE.Color(PAL.fog);
  scene.fog = new THREE.Fog(PAL.fog, 15, 56);

  const keyLight = new THREE.DirectionalLight(PAL.key, 2.6);
  keyLight.position.set(-4, 8, 6); keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024); keyLight.shadow.bias = -.0008; keyLight.shadow.normalBias = .03;
  Object.assign(keyLight.shadow.camera, { left: -2.8, right: 2.8, bottom: -1.7, top: 3.9, near: 3, far: 16 });
  scene.add(keyLight, keyLight.target, new THREE.HemisphereLight(PAL.hemiSky, PAL.hemiGround, 1.4));

  const uTime = { value: 0 }, uScroll = { value: 0 }, uniforms = { uTime, uScroll };
  const vertexColors = `varying vec3 vC; attribute vec3 color; void main() { vC = color; ${INF_VERT} }`, plain = `varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.); ${OUT} }`;
  const flatSky = skyMat(vertexColors, plain, {}), cloudMesh = infinite(clouds(), flatSky, -99);
  scene.add(skyDome(uTime), cloudMesh, infinite(horizon(), flatSky, -98));
  scene.add(ground(uniforms), grass(uniforms), mistBands(uniforms), fireflies(uniforms));

  // Props: one merged mesh per 15 m of road, each wrapping on its own beyond the fog.
  const builders = Array.from({ length: CHUNKS }, () => new Builder()), glow = new Builder(), r = rng(2024);
  const place = (z, fn) => { const i = Math.floor(z / CHUNK); fn(builders[i], z - (i + .5) * CHUNK); };
  for (const [x, z, h] of [[13.5, 8, 7], [17, 13, 8.5], [-16, 31, 8], [-13.5, 46, 6.6], [-20, 50, 8.6], [14.5, 64, 7.8], [19, 69, 6.6], [13.5, 99, 7.4], [-14, 87, 7.6], [-19, 92, 8.8], [-16, 113, 7]]) place(z, (b, l) => palm(b, r, x, l, h));
  for (const [x, z, h] of [[12.5, 28, 6.5], [-12.5, 11, 6], [-13, 71, 6.8], [12, 83, 6.2], [15, 112, 7]]) place(z, (b, l) => bareTree(b, r, x, l, h));
  for (let k = 0; k < 26; k++) { const s = k % 2 ? 1 : -1, x = s * (s > 0 ? 7 + r() * 9 : 6.3 + r() * 9), z = (k + r()) / 26 * LOOP; if (Math.hypot(x - HUT[0], z - HUT[1]) > 4.5) place(z, (b, l) => bush(b, r, x, l, .6 + r() * .6)); }
  for (let k = 0; k < 90; k++) { const big = k % 9 === 0, x = (r() < .5 ? -1 : 1) * (big ? 2.7 + r() * 2 : 1.25 + r() * .85), s = big ? .2 + r() * .22 : .045 + r() * .06; place(r() * LOOP, (b, l) => b.add(big ? ballGeo : nutGeo, at(x, s * .35, l, s * 1.3, s * .8, s, r() * 6), [0x9a8fb4, 0x7f79a5, 0xb59a9c][k % 3])); }
  place(HUT[1], (b, l) => hut(b, glow, HUT[0], l)); place(LOG[1], (b, l) => fallenLog(b, r, LOG[0], l));
  fence(builders);
  const inked = toon(0xffffff, { vertexColors: true, rim: .22, dots: .3, outline: .0028 });
  const distant = toon(0xffffff, { vertexColors: true, rim: .22, dots: .3, outline: 0 }); // fogged-out chunks skip the ink pass
  const chunks = builders.map(b => { const m = new THREE.Mesh(b.geometry(), inked); scene.add(m); return m; });
  chunks[Math.floor(HUT[1] / CHUNK)].add(new THREE.Mesh(glow.geometry(), flat(0xffffff, { vertexColors: true })));

  function update(t, dt, scroll) {
    uTime.value = t % 3600; uScroll.value = ((scroll % LOOP) + LOOP) % LOOP;
    cloudMesh.rotation.y = -t * .0022;
    for (let i = 0; i < CHUNKS; i++) {
      const z = wrap((i + .5) * CHUNK - uScroll.value);
      chunks[i].position.z = z; chunks[i].material = Math.abs(z) > 50 ? distant : inked;
      chunks[i].scale.y = 1.001 - THREE.MathUtils.smoothstep(Math.abs(z), 50, 59.5); // sinks away while fully fogged
    }
  }
  update(0, 0, 0);
  return { update, keyLight };
}
