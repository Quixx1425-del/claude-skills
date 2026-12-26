{
const $ = id => document.getElementById(id), TEST = self.__test || {}, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = $('c'), gl = canvas.getContext('webgl2', {antialias: false, alpha: false, depth: false, powerPreference: 'high-performance'});
if (!gl) { $('fail').hidden = false; throw new Error('WebGL 2 fehlt'); }
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(() => location.reload(), 400); });
const HDR = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
const PAR = gl.getExtension('KHR_parallel_shader_compile');

/* ---------- Helfer ---------- */
let seed = 11;
const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.28318 * rnd());
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const len = a => Math.hypot(...a), norm = a => { const l = len(a) || 1; return a.map(v => v / l); };
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const small = Math.min(screen.width, screen.height) < 500;

/* ---------- Programme: erst alle anstoßen, dann einsammeln, wenn sie fertig sind ---------- */
const progs = {};
function build(name, vs, fs) {
  const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, src]) => { const h = gl.createShader(t); gl.shaderSource(h, src); gl.compileShader(h); gl.attachShader(p, h); return h; });
  gl.linkProgram(p); progs[name] = {p, sh, name, u: null};
}
const ready = q => !!q.u || !PAR || gl.getProgramParameter(q.p, PAR.COMPLETION_STATUS_KHR);
function use(name) {
  const q = progs[name];
  if (!q.u) {
    if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) console.error(name, q.sh.map(h => gl.getShaderInfoLog(h)).join('\n'), gl.getProgramInfoLog(q.p));
    q.u = {}; for (let i = 0, n = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(q.p, i).name.replace('[0]', ''); q.u[a] = gl.getUniformLocation(q.p, a); }
  }
  gl.useProgram(q.p); return q.u;
}
build('web', GLSL.webV, GLSL.dotF); build('mix', QUAD, GLSL.mixF); build('down', QUAD, GLSL.down); build('up', QUAD, GLSL.up); build('end', QUAD, GLSL.end);
build('star', GLSL.starV, GLSL.dotF); build('dna', GLSL.dnaV, GLSL.dnaF);
for (const k of ['galaxy', 'sun', 'earth', 'sea', 'eye', 'neuron', 'dnaB', 'atom']) build(k, QUAD, GLSL[k]);

/* ---------- Texturen ---------- */
const noise = gl.createTexture(); { const d = new Uint8Array(64 ** 3 * 4); for (let i = 0; i < d.length; i++) d[i] = rnd() * 256; gl.bindTexture(gl.TEXTURE_3D, noise); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 64, 64, 64, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR); }
const pics = {}; let loaded = 0;
for (const [k, f] of [['day', 'erde-tag.jpg'], ['lay', 'erde-schichten.jpg'], ['night', 'erde-nacht.jpg']]) {
  const t = pics[k] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 40, 80, 255]));
  const im = new Image(); im.onerror = () => loaded++; im.src = f;
  im.onload = async () => { try { await im.decode(); } catch {} gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); loaded++; };
}

/* ---------- Punktwolken ---------- */
const cloud = (a, b, each) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); [a, b].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 0, 0); if (each) gl.vertexAttribDivisor(i, 1); }); gl.bindVertexArray(null); return {v, n: a.length / 4}; };
const empty = gl.createVertexArray();
// Kosmisches Netz nach Zeldowitsch: ein fast gleichmäßiges Gitter, das unter der eigenen Schwerkraft zusammenfällt
let node = [.5, .5, .5];
const web = (() => {
  const G = 64, n = G ** 3, q = new Float32Array(n * 4), d = new Float32Array(n * 4), tab = new Float32Array(G * 2 * 16), M = [];
  while (M.length < 130) { const k = [0, 1, 2].map(() => Math.round((rnd() * 2 - 1) * 9)), l = len(k); if (l < 1.5 || l > 9) continue; M.push({k, l, a: Math.pow(l, -.55), f: rnd() * 6.28318}); }
  const rms = Math.sqrt(M.reduce((s, m) => s + m.a * m.a / 2, 0)), S = Float32Array.from({length: G}, (_, i) => Math.sin(i / G * 6.28318)), C = Float32Array.from({length: G}, (_, i) => Math.cos(i / G * 6.28318));
  for (const m of M) { m.a *= 1.5 / rms; m.s = Math.sin(m.f); m.c = Math.cos(m.f); m.w = m.k.map(v => v / (m.l * m.l) / 6.28318 * m.a); }
  let best = -9;
  for (let i = 0, z = 0; z < G; z++) for (let y = 0; y < G; y++) for (let x = 0; x < G; x++, i++) {
    let a = 0, b = 0, c = 0, e = 0;
    for (const m of M) { const j = (m.k[0]*x + m.k[1]*y + m.k[2]*z) & 63, sn = S[j]*m.c + C[j]*m.s, cs = C[j]*m.c - S[j]*m.s; a -= m.w[0]*sn; b -= m.w[1]*sn; c -= m.w[2]*sn; e += m.a*cs; }
    const o = i * 4; q[o] = (x + rnd()) / G; q[o+1] = (y + rnd()) / G; q[o+2] = (z + rnd()) / G; q[o+3] = rnd(); d[o] = a; d[o+1] = b; d[o+2] = c; d[o+3] = e / 3.4;
    if (e > best) { best = e; node = [q[o] + a, q[o+1] + b, q[o+2] + c]; }
  }
  return cloud(q, d);
})();
const HOME = [.53, .002, .16];
const galaxy = (() => {
  const n = small ? 90000 : 170000, q = new Float32Array(n * 4), d = new Float32Array(n * 4);
  const put = (i, p, w, c, k, r) => { q.set([...p, w], i * 4); d.set([c[0]*k, c[1]*k, c[2]*k, r], i * 4); };
  for (let i = 0; i < n; i++) {
    const u = rnd();
    if (i === 0) put(i, HOME, 1, [1, .82, .55], 6, .00028);
    else if (u < .16) { const r = Math.abs(gauss()) * .11, a = rnd() * 6.283; put(i, [Math.cos(a)*r, gauss()*.035*Math.exp(-r*4), Math.sin(a)*r], 0, mix3([1, .8, .5], [1, .5, .28], rnd()), .8, .0011); }
    else if (u < .74) {
      const r = .1 + Math.pow(rnd(), .8) * 1.05, j = Math.floor(rnd() * 2) * Math.PI, off = rnd() < .72 ? gauss() * .20 : rnd() * 3.14;
      const a = 4.1 * Math.log(r + .06) + j + off, hot = rnd() < .03; const c = hot ? [1, .3, .45] : mix3([1, .75, .5], [.55, .7, 1], smooth(.1, .5, r + gauss()*.12));
      put(i, [Math.cos(a)*r, gauss()*.011, Math.sin(a)*r], 0, c, .5 + Math.pow(rnd(), 9)*7, .0007 + Math.pow(rnd(), 10)*.0024);
    } else { // Sterne rund um die Sonne, auf jeder Zoomstufe gleich dicht
      const r = .22 * Math.exp(-rnd() * 5.5), dir = norm([gauss(), gauss() * .8, gauss()]); put(i, add(HOME, dir, r), 0, mix3([1, .72, .48], [.62, .78, 1], rnd()), .25 + Math.pow(rnd(), 6) * 2.2, r * .0034 * (1 + Math.pow(rnd(), 12) * 6));
    }
  }
  return cloud(q, d);
})();
// DNA: Rückgrat, Zucker und Basenpaare; die Reihenfolge der Basen kann einen Namen tragen
const BASE = {A: [.10, .75, .35], T: [1, .32, .12], G: [1, .68, .06], C: [.18, .42, 1]}, PAIR = {A: 'T', T: 'A', G: 'C', C: 'G'}, carbon = [.42, 0, 0];
let helix;
function weave(name) {
  let seq = [...new TextEncoder().encode(name || 'Sternenstaub')].flatMap(b => [6, 4, 2, 0].map(k => 'ACGT'[b >> k & 3])); const q = [], d = [];
  const atom = (p, r, c, e = 0) => { q.push(...p, r); d.push(...c, e); };
  for (let i = -46; i <= 46; i++) {
    const y = i * .34, w = i * .5984 * 1.05, b = seq[((i + 46) % seq.length)];
    for (const side of [0, 1]) {
      const a = w + (side ? 2.45 : 0), at = (r, da, dy) => [Math.cos(a + da) * r, y + dy, Math.sin(a + da) * r], bs = side ? PAIR[b] : b, col = BASE[bs];
      atom(at(1.04, 0, 0), .155, [1, .45, .08]); atom(at(1.17, .06, .07), .115, [.85, .08, .06]); atom(at(1.13, -.09, -.09), .115, [.85, .08, .06]); atom(at(.98, .16, .1), .115, [.85, .08, .06]); atom(at(.95, -.15, -.12), .115, [.85, .08, .06]);
      for (let k = 0; k < 5; k++) { const t = k / 5 * 6.283; atom(at(.82 + .085*Math.cos(t), .115*Math.sin(t) + .05, .05*Math.sin(t + 1)), .105, k ? [.42, .50, .55] : [.85, .08, .06]); }
      const big = bs === 'A' || bs === 'G', cx = side ? Math.cos(w + 2.45) : Math.cos(w), cz = side ? Math.sin(w + 2.45) : Math.sin(w), ox = Math.cos(w + (side ? 0 : 2.45)), oz = Math.sin(w + (side ? 0 : 2.45)), dir = norm([ox - cx, 0, oz - cz]), ort = [-dir[2], 0, dir[0]];
      const ring = (dist, r, m, ph) => { for (let k = 0; k < m; k++) { const t = k / m * 6.283 + ph; const p = [cx*.80 + dir[0]*(dist + r*Math.cos(t)) + ort[0]*r*Math.sin(t), y + .012*Math.sin(t*2), cz*.80 + dir[2]*(dist + r*Math.cos(t)) + ort[2]*r*Math.sin(t)]; atom(p, .088, col, .10); if (i === 0 && side === 0 && k === 1) carbon.splice(0, 3, ...p); } };
      if (big) { ring(.24, .11, 5, .3); ring(.47, .135, 6, 0); } else ring(.30, .135, 6, 0);
    }
  }
  if (helix) gl.deleteVertexArray(helix.v); helix = cloud(new Float32Array(q), new Float32Array(d), true);
}
weave('');
// 6 Protonen und 6 Neutronen, dicht gepackt
const KERN = (() => { let p = Array.from({length: 12}, () => [gauss(), gauss(), gauss()]); for (let it = 0; it < 500; it++) p = p.map((a, i) => { let f = a.map(v => -v * .06); p.forEach((b, j) => { if (i === j) return; const e = sub(a, b), l = len(e) || 1e-3; if (l < .82) f = add(f, e, (.82 - l) / l * .4); }); return add(a, f); }); return p; })();

/* ---------- Bildziele: jede Welt darf mit eigener Auflösung rechnen ---------- */
let W = 0, H = 0, full, rt = [], blooms = [], seaRT;
function target(w, h, depth) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, HDR ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, HDR ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); let z;
  if (depth) { z = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z); }
  return {t, f, z, w, h, sw: w, sh: h};
}
function resize() {
  const cw = innerWidth, ch = innerHeight; if (!cw || !ch) return; const d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.6e6 / (cw * ch))), w = Math.round(cw * d), h = Math.round(ch * d); if (w === W && h === H) return;
  for (const x of [full, seaRT, ...rt, ...blooms]) if (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); if (x.z) gl.deleteRenderbuffer(x.z); }
  W = canvas.width = w; H = canvas.height = h; gl.activeTexture(gl.TEXTURE0); full = target(W, H); rt = [target(W, H, true), target(W, H, true)]; const k = Math.min(1, 760 / Math.max(W, H)); seaRT = target(Math.round(W * k), Math.round(H * k)); blooms = [];
  for (let i = 0, a = W, b = H; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); blooms.push(target(a, b)); }
}
addEventListener('resize', resize); resize();

/* ---------- Kamera je Welt ---------- */
let T = 0, grow = .95, finger = [0, 0, 0]; const look = [0, 0], lookTo = [0, 0], gaze = [0, 0];
const geo = (lat, lon) => { const a = lat * Math.PI / 180, b = lon * Math.PI / 180; return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)]; };
const SUN = norm(geo(6, -66)), NORTH = geo(54.6, 5.5);
const dnaAt = p => { const br = .06 * Math.sin(p[1]*.35 + T*.7), x = p[0] + br, z = p[2] + .05 * Math.cos(p[1]*.3 + T*.5), a = T * .10, c = Math.cos(a), s = Math.sin(a); return [x*c + z*s, p[1], -x*s + z*c]; };
const VIEW = [
  s => { const a = .5 + T * .015, dir = norm([Math.sin(a), .25 * Math.sin(T * .05), Math.cos(a)]), d = .40 * Math.pow(1 - clamp(s, -.13, 1.13) * .86, 1.3) + .006; return {ro: add(node, dir, d), ta: node, foc: 1.25}; },
  s => { const d = Math.exp(-(s + .06) * 4.9) * 1.35, a = 1.15 * s + T * .006; return {ro: add(HOME, [Math.sin(a) * 1.45, mix(1.05, .25, smooth(.2, .9, s)), Math.cos(a) * 1.45], d), ta: mix3([0, 0, 0], HOME, smooth(.02, .5, s)), foc: 1.7}; },
  s => { const e = Math.pow(clamp(s + .13, 0, 1.3), 1.15); return {ro: [mix(-.5, 2.75, e), .30 - .2 * e, mix(6.6, -.9, e)], ta: mix3([0, 0, 0], [9, -.3, -30], smooth(.42, .92, s)), foc: 1.6}; },
  s => { const e = smooth(-.13, .62, s), dir = norm(mix3(geo(26, 52), NORTH, e)), alt = 3.3 * Math.exp(-(s + .13) * 3.7) + .012, west = norm(cross(dir, [0, 1, 0])); return {ro: dir.map(v => v * (1 + alt)), ta: add([0, 0, 0], add(dir, west, .9), smooth(.5, 1, s) * .62), foc: 1.8, k: .6}; },
  s => { const y = 1.0 + 34 * Math.exp(-(s + .13) * 7.5), z = -T * 1.1 - s * 10; return {ro: [0, y, z], ta: [.4, y - .3 - 4 * smooth(.35, 0, s), z - 14], foc: 1.35, k: .5}; },
  s => ({ro: [0, 0, 0], ta: [0, 0, -1], foc: 1}),
  s => { const z = -s * 7.5 - T * .22; return {ro: [1.7 + .5 * Math.sin(T * .11), 3.4 + .5 * Math.cos(T * .09), z], ta: [1.7 + .8 * Math.sin(T * .07 + 1), 3.4 + .4 * Math.sin(T * .1), z - 5], foc: 1.25}; },
  s => { const c = dnaAt(carbon), e = smooth(.15, 1, s), d = 6.6 * Math.exp(-(s + .1) * 2.35) + .02, a = .6 + s * 1.7 + T * .03, dir = norm([Math.cos(a), .42 - .5 * s, Math.sin(a)]); return {ro: add(mix3([0, 0, 0], c, e), dir, d), ta: mix3([0, 0, 0], c, e), foc: 1.5, up: [.28 * (1 - e), 1, 0]}; },
  s => { const d = 4.3 * Math.exp(-(s + .1) * 4.45) + .012, a = T * .05 + s * 2; return {ro: [Math.sin(a) * d, d * .3, Math.cos(a) * d], ta: [0, 0, 0], foc: 1.6}; },
];
function frameOf(i, s) {
  const v = VIEW[i](s); let f = norm(sub(v.ta, v.ro)), r = norm(cross(f, v.up || [0, 1, 0])), u = cross(r, f); const k = (v.k || 1), yaw = look[0] * k, pit = look[1] * k;
  f = norm(add(add(f, r, Math.tan(yaw)), u, Math.tan(pit))); r = norm(cross(f, v.up || [0, 1, 0])); u = cross(r, f); return {...v, r, u, f};
}

/* ---------- Eine Welt zeichnen ---------- */
const QUAL = [1, .8, .85, 1, .72, .85, .62, 1, .74], SEA = 4, EYE = 5;
const bindTex = (i, t, type = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(type, t); };
function common(u, v, s, w, h) { gl.uniform2f(u.R, w, h); gl.uniform1f(u.T, T); gl.uniform1f(u.s, s); gl.uniform1f(u.foc, v.foc); gl.uniform3fv(u.ro, v.ro); gl.uniform3fv(u.cr, v.r); gl.uniform3fv(u.cu, v.u); gl.uniform3fv(u.cf, v.f); gl.uniform3fv(u.finger, finger); if (u.N) { bindTex(7, noise, gl.TEXTURE_3D); gl.uniform1i(u.N, 7); } if (u.px) gl.uniform1f(u.px, Math.min(w, h) / 2); }
const quad = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };
function world(i, s, dst, q = 1) {
  if (i === EYE && s < .97 && dst !== seaRT) world(SEA, 1.02 + s, seaRT);
  const w = dst === seaRT ? dst.w : Math.max(2, Math.round(W * q)), h = dst === seaRT ? dst.h : Math.max(2, Math.round(H * q)); dst.sw = w; dst.sh = h;
  const v = frameOf(i, s); if (i === SEA && s > 1) { const v1 = VIEW[4](1); v.ro[1] = v1.ro[1]; }
  gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  const glow = () => { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); };
  if (i === 0) { gl.clearColor(.0022, .0018, .008, 1); gl.clear(gl.COLOR_BUFFER_BIT); glow(); const u = use('web'); common(u, v, s, w, h); gl.uniform1f(u.grow, grow); gl.bindVertexArray(web.v); gl.drawArraysInstanced(gl.POINTS, 0, web.n, small ? 1 : 2); }
  else if (i === 7) {
    let u = use('dnaB'); common(u, v, s, w, h); quad(); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); u = use('dna'); common(u, v, s, w, h); gl.bindVertexArray(helix.v);
    for (const p of [[0, 0, 0, 0], [-5.5, 1, -6, 1.1], [6.5, -2, -7.5, 2.3], [2, 3, -12, 3.9], [-7, -4, 5, 5.2], [5, 2, 7, 4.4]]) { gl.uniform4fv(u.inst, p); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, helix.n); } gl.disable(gl.DEPTH_TEST);
  } else {
    const u = use(['', 'galaxy', 'sun', 'earth', 'sea', 'eye', 'neuron', '', 'atom'][i]); common(u, v, s, w, h);
    if (i === 2) gl.uniform3f(u.blue, 9, -.3, -30);
    if (i === 3) { bindTex(0, pics.day); bindTex(1, pics.lay); bindTex(2, pics.night); gl.uniform1i(u.day, 0); gl.uniform1i(u.lay, 1); gl.uniform1i(u.night, 2); gl.uniform3fv(u.sunD, SUN); }
    if (i === EYE) { bindTex(0, seaRT.t); gl.uniform1i(u.refl, 0); gl.uniform2f(u.rs, 1, 1); const a = Math.exp(mix(Math.log(.40), Math.log(1.30), smooth(-.02, .44, s))), z = s < .56 ? a : 1.30 * Math.exp(-Math.pow((s - .56) / .55, 1.6) * 3.3); gl.uniform1f(u.zoom, z); gl.uniform2fv(u.gaze, gaze); gl.uniform1f(u.pr, .33 + .012 * Math.sin(T * 1.3) + .009 * Math.sin(T * 3.1) + .2 * smooth(.55, 1, s) - finger[2] * .07); }
    if (i === 8) { const k = new Float32Array(48); KERN.forEach((p, j) => k.set([p[0] + .05*Math.sin(T*5 + j), p[1] + .05*Math.sin(T*6.1 + j*2), p[2] + .05*Math.sin(T*4.3 + j*3), j % 2], j * 4)); gl.uniform4fv(u.kern, k); }
    quad(); if (i === 1) { glow(); const x = use('star'); common(x, v, s, w, h); gl.bindVertexArray(galaxy.v); gl.drawArrays(gl.POINTS, 0, galaxy.n); }
  }
  gl.disable(gl.BLEND);
}

/* ---------- Reiseplan ---------- */
let who = '';
const STOPS = [
  ['Kosmisches Netz', 'Jeder Lichtpunkt steht für viele Galaxien. Größeres kennen wir nicht.', 15],
  ['Milchstraße', 'Mindestens hundert Milliarden Sterne. Einer davon scheint bei dir zum Fenster herein.', 14],
  ['Sonne', 'Ihr Licht braucht gut acht Minuten, bis es auf deiner Haut landet.', 13],
  ['Erde', 'Alle Menschen, die je gelebt haben, waren hier zu Hause.', 17],
  ['Nordsee', 'Ein Teil dieses Wassers ist vermutlich älter als die Sonne.', 15],
  ['Dein Blick', 'Das ganze Meer passt in ein Auge.', 15],
  ['Nervenzellen', 'Rund 86 Milliarden davon arbeiten gerade in dir, um das hier zu sehen.', 14],
  ['DNA', 'Etwa zwei Meter davon stecken in fast jeder deiner Zellen.', 14],
  ['Kohlenstoff', 'Geschmiedet in einem Stern, lange bevor es die Erde gab.', 18],
];
const EXPO = [25, 21, 11.6, 7.4, 3, -1.4, -4, -7.6, -9.6, -14.6];
const fmt = (v, u) => { const d = v >= 100 ? Math.round(v / 10) * 10 : v >= 10 ? Math.round(v) : Math.round(v * 10) / 10; return d.toLocaleString('de-DE') + ' ' + u; };
function measure(u) { const i = Math.min(8, Math.floor(u)), m = 10 ** mix(EXPO[i], EXPO[i+1], u - i), ly = m / 9.461e15; if (ly >= 1e9) return fmt(ly/1e9, 'Mrd. Lichtjahre'); if (ly >= 1e6) return fmt(ly/1e6, 'Mio. Lichtjahre'); if (ly >= .5) return fmt(ly, 'Lichtjahre'); if (m >= 1e12) return fmt(m/1e12, 'Mrd. Kilometer'); if (m >= 1e9) return fmt(m/1e9, 'Mio. Kilometer'); if (m >= 1e3) return fmt(m/1e3, 'Kilometer'); if (m >= 1) return fmt(m, 'Meter'); if (m >= .01) return fmt(m*100, 'Zentimeter'); if (m >= 1e-3) return fmt(m*1e3, 'Millimeter'); if (m >= 1e-6) return fmt(m*1e6, 'Mikrometer'); if (m >= 1e-9) return fmt(m*1e9, 'Nanometer'); if (m >= 1e-12) return fmt(m*1e12, 'Pikometer'); return fmt(m*1e15, 'Femtometer'); }

/* ---------- Klang ---------- */
const snd = {on: true, ctx: null}, hz = m => 440 * 2 ** ((m - 69) / 12);
const CHORD = [[38,50,57,64,69,73],[35,47,54,62,66,73],[43,55,59,66,69,74],[45,57,61,64,71,76],[38,54,57,62,66,69],[42,54,57,61,64,69],[47,54,59,62,69,73],[43,50,59,66,69,78],[45,52,57,62,64,71]];
function audio() {
  if (snd.ctx) { if (snd.ctx.state !== 'running') snd.ctx.resume().catch(() => {}); return; } const AC = self.AudioContext || self.webkitAudioContext; if (!AC) return; const a = snd.ctx = new AC(); a.resume().catch(() => {});
  snd.out = a.createGain(); snd.out.gain.value = snd.on ? .85 : 0; snd.out.connect(a.createDynamicsCompressor()).connect(a.destination);
  const n = a.sampleRate * 5 | 0, ir = a.createBuffer(2, n, a.sampleRate); for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const k = i / n; l += (Math.random()*2 - 1 - l) * mix(.9, .12, k); d[i] = l * (1 - k) ** 2.6; } } snd.wet = a.createConvolver(); snd.wet.buffer = ir; const g = a.createGain(); g.gain.value = .8; snd.wet.connect(g).connect(snd.out);
  snd.noise = a.createBuffer(1, a.sampleRate * 4, a.sampleRate); const z = snd.noise.getChannelData(0); for (let i = 0; i < z.length; i++) z[i] = Math.random()*2 - 1;
  const loop = (type, f) => { const s = a.createBufferSource(), q = a.createBiquadFilter(), v = a.createGain(); s.buffer = snd.noise; s.loop = true; q.type = type; q.frequency.value = f; v.gain.value = 0; s.connect(q).connect(v).connect(snd.out); s.start(); return v; }; snd.surf = loop('lowpass', 620); snd.wind = loop('bandpass', 300); snd.rumble = loop('lowpass', 85);
}
function pad(i) {
  if (!snd.ctx) return; const a = snd.ctx, t = a.currentTime; if (snd.pad) { const p = snd.pad; p.g.gain.cancelScheduledValues(t); p.g.gain.setTargetAtTime(0, t, 1.3); p.o.forEach(o => o.stop(t + 8)); }
  const g = a.createGain(), f = a.createBiquadFilter(), o = []; g.gain.value = 0; g.gain.setTargetAtTime(.042, t + .2, 1.6); f.type = 'lowpass'; f.Q.value = .7; f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(1150, t + 9); f.connect(g); g.connect(snd.out); g.connect(snd.wet);
  CHORD[i].forEach((m, k) => [-7, 6].forEach(d => { const s = a.createOscillator(), v = a.createGain(); s.type = k ? 'sawtooth' : 'triangle'; s.frequency.value = hz(m); s.detune.value = d + k; v.gain.value = k ? .75 : 1.6; s.connect(v).connect(f); s.start(); o.push(s); })); snd.pad = {g, o};
}
function bell(m, vol, pan = 0) { if (!snd.ctx || !snd.on) return; const a = snd.ctx, t = a.currentTime, g = a.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + 2.4); [[1, 1], [2, .3], [3.01, .1]].forEach(([k, v]) => { const o = a.createOscillator(), q = a.createGain(); o.frequency.value = hz(m)*k; q.gain.value = v; o.connect(q).connect(g); o.start(t); o.stop(t + 2.5); }); let l = g; if (a.createStereoPanner) { l = a.createStereoPanner(); l.pan.value = pan; g.connect(l); } l.connect(snd.wet); const d = a.createGain(); d.gain.value = .45; l.connect(d).connect(snd.out); }
function thump(f0, f1, dur, vol) { if (!snd.ctx || !snd.on) return; const a = snd.ctx, t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur*.6); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(snd.out); o.start(t); o.stop(t + dur + .05); }
function whoosh(a0, a1, dur, vol) { if (!snd.ctx || !snd.on) return; const a = snd.ctx, t = a.currentTime, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = snd.noise; s.loop = true; f.type = 'bandpass'; f.Q.value = .8; f.frequency.setValueAtTime(a0, t); f.frequency.exponentialRampToValueAtTime(a1, t + dur); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur*.55); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f).connect(g); g.connect(snd.out); g.connect(snd.wet); s.start(t); s.stop(t + dur); }

/* ---------- Steuerung ---------- */
let u = 0, vel = 0, play = true, started = false, flash = 0, shown = -1, swept = -1, tick = 0, note = 0, beatN = 0, idle, hintT, rounds = 0;
const hint = (t, ms = 6500) => { $('hint').textContent = t; $('hint').classList.remove('off'); clearTimeout(hintT); hintT = setTimeout(() => $('hint').classList.add('off'), ms); };
const wake = () => { $('hud').classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => $('hud').classList.add('idle'), 5000); };
function setPlay(v) { play = v; $('play').textContent = v ? 'Anhalten' : 'Weiter'; }
function bang() { grow = 0; flash = calm ? .5 : 2.2; thump(120, 24, 3.2, .95); whoosh(2200, 70, 3.4, .3); }
function start(at = 0) { if (started) return; started = true; $('intro').classList.add('off'); $('hud').classList.remove('off'); wake(); u = at; shown = -1; if (!at) { bang(); setTimeout(() => hint('Zieh mit dem Finger, um dich umzusehen'), 6000); setTimeout(() => hint('Zwei Finger spreizen: tiefer eintauchen. Zusammenziehen: zurück', 7500), 17000); } }
$('form').addEventListener('submit', e => { e.preventDefault(); who = $('who').value.trim(); $('who').blur(); scrollTo(0, 0); weave(who); audio(); start(); });
$('play').addEventListener('click', () => { audio(); setPlay(!play); });
$('snd').addEventListener('click', () => { snd.on = !snd.on; audio(); $('snd').textContent = snd.on ? 'Ton aus' : 'Ton an'; if (snd.ctx) snd.out.gain.setTargetAtTime(snd.on ? .85 : 0, snd.ctx.currentTime, .1); });
let scrub = false; $('pos').addEventListener('input', e => { u = +e.target.value; vel = 0; }); $('pos').addEventListener('pointerdown', () => { scrub = true; }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { scrub = false; });
addEventListener('pointerdown', () => { if (started) { audio(); wake(); } }, true); addEventListener('pointerup', () => { if (started) audio(); }, true);
document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('visibilitychange', () => { if (snd.ctx) document.hidden ? snd.ctx.suspend() : snd.ctx.resume(); });
addEventListener('keydown', e => { if (!started || e.target.tagName === 'INPUT') return; if (e.key === 'ArrowRight' || e.key === 'ArrowUp') vel += .25; else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') vel -= .25; else if (e.key === ' ' && e.target.tagName !== 'BUTTON') setPlay(!play); wake(); });
const P = new Map(); let pinch = 0;
canvas.addEventListener('pointerdown', e => { e.preventDefault(); if (document.activeElement) document.activeElement.blur(); try { canvas.setPointerCapture(e.pointerId); } catch {} P.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; });
canvas.addEventListener('pointermove', e => { const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (P.size === 1) { lookTo[0] = clamp(lookTo[0] - dx*.0021, -1.15, 1.15); lookTo[1] = clamp(lookTo[1] + dy*.0021, -.7, .7); } else if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0]-b[0], a[1]-b[1]); if (pinch) { const k = Math.log(d / pinch); u += k * .30; vel = k * 5; } pinch = d; } });
for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => { P.delete(e.pointerId); pinch = 0; });
canvas.addEventListener('contextmenu', e => e.preventDefault()); canvas.addEventListener('wheel', e => { e.preventDefault(); if (started) { vel -= clamp(e.deltaY, -60, 60) * .0035; wake(); } }, {passive: false});

function caption(i) {
  $('cap').classList.add('off'); const mine = i; setTimeout(() => { if (shown !== mine) return; $('name').textContent = STOPS[i][0]; $('fact').textContent = i === 7 && who ? `Die farbigen Bausteine in der Mitte buchstabieren gerade deinen Namen: ${who}.` : STOPS[i][1]; $('cap').classList.remove('off'); }, 520);
}
/* ---------- Ablauf ---------- */
const WD = .13;
function step(dt) {
  T += dt; const e = 1 - Math.exp(-dt * 7); look[0] += (lookTo[0] - look[0]) * e; look[1] += (lookTo[1] - look[1]) * e; if (!P.size) { const k = Math.exp(-dt * .55); lookTo[0] *= k; lookTo[1] *= k; }
  finger[2] += ((P.size ? 1 : 0) - finger[2]) * (1 - Math.exp(-dt * 4)); let gx = .10 * Math.sin(T * .7) * Math.sin(T * .31), gy = .05 * Math.sin(T * .53); if (P.size) { const p = [...P.values()][0], m = Math.min(innerWidth, innerHeight); finger[0] = (p[0]*2 - innerWidth) / m; finger[1] = (innerHeight - p[1]*2) / m; gx = clamp(finger[0], -1, 1) * .42; gy = clamp(finger[1], -1, 1) * .22; } gaze[0] += (gx - gaze[0]) * (1 - Math.exp(-dt * 9)); gaze[1] += (gy - gaze[1]) * (1 - Math.exp(-dt * 9));
  grow += ((started ? 1 : .93) - grow) * (1 - Math.exp(-dt * (started && u < 1 ? .42 : 2))); flash *= Math.exp(-dt * 2.4);
  if (!started) { u = .0; } else {
    const hold = u > 2.8 && u < 2.9 && loaded < 3; if (play && !scrub && P.size < 2 && !hold) u += dt / STOPS[clamp(Math.floor(u), 0, 8)][2]; u += vel * dt; vel *= Math.exp(-dt * 2.6);
    if (u >= 9) { u -= 9; bang(); rounds++; } if (u < 0) { u = 0; vel = 0; }
    const i = Math.floor(u); if (i !== shown) { shown = i; caption(i); pad(i); if (snd.ctx) { const t = snd.ctx.currentTime; snd.surf.gain.setTargetAtTime(i === 4 ? .16 : i === 5 ? .03 : 0, t, 1); snd.wind.gain.setTargetAtTime(i === 3 ? .035 : 0, t, 1.4); snd.rumble.gain.setTargetAtTime(i === 2 ? .7 : i === 8 ? .16 : 0, t, 1); } }
    const j = Math.floor(u + .2); if (j > swept && j > 0) whoosh(180, 2600, 3.2, .07); swept = j;
    tick += dt; if (tick > .42) { tick = 0; const c = CHORD[i], pat = [1, 3, 2, 4, 5, 3, 4, 2]; if (note % 8 !== 7) bell(c[pat[note % 8]] + 12, .022 + .012 * (note % 4 === 0), Math.sin(note * 1.7) * .6); note++; }
    if ((i === 5 && u > 5.35) || i === 6) { const b = Math.floor(T / .95) * 2 + (T % .95 > .26 ? 1 : 0); if (b !== beatN) { beatN = b; thump(b % 2 ? 84 : 68, 36, .3, b % 2 ? .28 : .5); } }
    const f = u > 8 ? smooth(8.38, 8.56, u) : 0; $('finale').style.opacity = f; if (f > 0) { const t = (who ? who + ', du' : 'Du') + ' bist aus Sternenstaub.'; if ($('finale').textContent !== t) $('finale').textContent = t; }
    if (!scrub) $('pos').value = u; $('pos').setAttribute('aria-valuetext', STOPS[i][0]); const m = measure(u); if ($('size').textContent !== m) $('size').textContent = m;
  }
}
const pass = (dst, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, w, h); };
let warm = 0, q = [...QUAL];
function draw() {
  const home = !started && loaded === 3; warm = clamp(warm + (home ? .02 : 0)); const uu = home ? 3.07 + .03 * Math.sin(T * .2) : u;
  let i = Math.floor(uu), s = uu - i, a = i, b = -1, k = 0; if (home) s = .5; if (s > 1 - WD) { b = i + 1; k = (s - 1 + WD) / (2 * WD); } else if (s < WD && i > 0) { a = i - 1; b = i; k = (s + WD) / (2 * WD); }
  if (b === 9) b = -1; // der Sprung ins neue Universum ist der Blitz selbst
  const sl = b >= 0 && b !== EYE ? .9 : 1; world(a, uu - a, rt[0], q[a] * sl); if (b >= 0) world(b, u - b, rt[1], q[b] * sl);
  const burst = u > 8.9 ? ((u - 8.9) / .1) ** 3 * 3.5 : 0;
  gl.disable(gl.BLEND); pass(full, W, H); let x = use('mix'); bindTex(0, rt[0].t); bindTex(1, rt[1].t); gl.uniform1i(x.A, 0); gl.uniform1i(x.B, 1); gl.uniform2f(x.sa, rt[0].sw / W, rt[0].sh / H); gl.uniform2f(x.sb, rt[1].sw / W, rt[1].sh / H); gl.uniform2f(x.R, W, H); gl.uniform1f(x.k, b < 0 ? 0 : clamp(k)); gl.uniform1f(x.mode, b === EYE || b === SEA ? 1 : 0); gl.uniform3fv(x.white, b === 2 ? [.7, .35, .12] : b === 8 ? [.05, .12, .2] : [.0, .0, .0]); quad();
  x = use('down'); gl.uniform1i(x.t, 0); let src = full; blooms.forEach((t, n) => { pass(t, t.w, t.h); bindTex(0, src.t); gl.uniform2f(x.px, 1 / src.w, 1 / src.h); gl.uniform2f(x.sub, 1, 1); gl.uniform2f(x.dst, t.w, t.h); gl.uniform1f(x.first, n ? 0 : 1); quad(); src = t; });
  x = use('up'); gl.uniform1i(x.t, 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let n = 5; n > 0; n--) { const t = blooms[n-1]; pass(t, t.w, t.h); bindTex(0, blooms[n].t); gl.uniform2f(x.px, .5 / blooms[n].w, .5 / blooms[n].h); gl.uniform2f(x.dst, t.w, t.h); gl.uniform1f(x.k, .9); quad(); } gl.disable(gl.BLEND);
  pass(null, W, H); x = use('end'); bindTex(0, full.t); bindTex(1, blooms[0].t); gl.uniform1i(x.t, 0); gl.uniform1i(x.b, 1); gl.uniform2f(x.R, W, H); gl.uniform1f(x.T, T); gl.uniform1f(x.flash, flash + (calm ? burst * .3 : burst)); gl.uniform1f(x.expo, started ? 1 : home ? warm * warm : .8); quad();
}

// Bildrate halten: jede Welt lernt ihre eigene Auflösung. Bringt Senken nichts (Stromsparmodus), dann zurück.
const perf = {t: 0, n: 0, w: -1, before: 0, fails: 0, lock: false};
function tune(ms) {
  if (perf.lock || TEST.manual || ms > 250) return; const i = Math.floor(u), s = u - i; if (i !== perf.w || s < WD || s > 1 - WD) { perf.w = i; perf.t = perf.n = 0; perf.before = 0; return; }
  perf.t += ms; if (++perf.n < 24) return; const avg = perf.t / perf.n; perf.t = perf.n = 0; if (avg < 20.5) { perf.before = 0; return; }
  if (perf.before && avg > perf.before * .95 && ++perf.fails >= 3) { perf.lock = true; q = [...QUAL]; return; }
  perf.before = avg; q[i] = Math.max(.36, q[i] * (avg > 34 ? .74 : .86));
}
let last = 0; const waiting = Object.values(progs);
function frame(now) {
  const ms = now - last; last = now; if (ms > 0) tune(ms); const dt = clamp(ms / 1000, .004, .05);
  if (!progs.web.u && !ready(progs.web)) return requestAnimationFrame(frame);
  if (waiting.length && !P.size) { const n = waiting.findIndex(ready); if (n >= 0) use(waiting.splice(n, 1)[0].name); }
  step(dt); draw(); requestAnimationFrame(frame);
}
if (TEST.manual) self.__app = {gl, step, draw, start, weave, setPlay, look, lookTo, set u(v) { u = v; }, get u() { return u; }, set grow(v) { grow = v; }, set flash(v) { flash = v; }, set who(v) { who = v; weave(v); }, set q(v) { q = q.map(() => v); }, get loaded() { return loaded; }, finger, set T(v) { T = v; }, P};
else requestAnimationFrame(t => { last = t; frame(t); });

const hot = window.claude?.hot; hot?.snapshot?.(() => ({u, who, started, play, draft: $('who').value}));
hot?.ready?.(d => { if (d?.draft) $('who').value = d.draft; if (!d?.started) return; who = d.who || ''; weave(who); start(clamp(d.u || .01, .01, 8.9)); setPlay(d.play !== false); });
}
