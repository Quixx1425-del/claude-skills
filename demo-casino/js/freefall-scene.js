// Canvas scene for Freifall: sky, plane, stuntman, everything he meets on
// the way down and the landing zones. It replays a fall the server decided
// (see freefall-engine.js) with simple physics: gravity, air drag, bounces
// off balloons, satellites, storm clouds and the landing spot. The physics
// only moves the picture; when and where things happen comes from the server.
import { FF, FF_ZONES, rng, counterAt, ffPay } from './freefall-engine.js';
import { fmtMoney } from './ui.js';
import { sfx } from './sound.js';

const W_WORLD = 800;
const DOOR_X = 250;
const FEET = 30;          // body centre to soles
const VIEW = 560;         // world px that should fit both ways
const GRAV = 1100;        // px/s²
const V_TERM = 380;       // terminal speed
const ZONE_X = { tramp: 72, truck: 205, tower: 420, dome: 640 };
const GRASS_X = [318, 528, 765];
const OUT = '#1b1433';
const G = FF.GROUND;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const backOut = (t) => { t = clamp(t, 0, 1); const a = 1.70158; return 1 + (a + 1) * Math.pow(t - 1, 3) + a * Math.pow(t - 1, 2); };
function mixColor(a, b, t) {
  const pa = a.match(/\w\w/g).map((x) => parseInt(x, 16)), pb = b.match(/\w\w/g).map((x) => parseInt(x, 16));
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(',')})`;
}

// ---------------------------------------------------------------- drawing helpers
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
// Outline the current path, then fill it: a clean cartoon contour.
function ink(c, fill, w = 3) {
  c.lineJoin = 'round'; c.lineCap = 'round';
  c.lineWidth = w * 2; c.strokeStyle = OUT; c.stroke();
  c.fillStyle = fill; c.fill();
}
function vgrad(c, y0, y1, stops) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
function hgrad(c, x0, x1, stops) {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}

function gameText(c, txt, x, y, size, fill = '#ffffff') {
  c.font = `900 ${Math.round(size)}px Unbounded, Manrope, sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = Math.max(4, size * 0.26); c.strokeStyle = OUT;
  c.strokeText(txt, x, y + size * 0.08);
  c.strokeText(txt, x, y);
  if (fill === 'gold') {
    const g = c.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.5);
    g.addColorStop(0, '#fff7c9'); g.addColorStop(0.45, '#ffd23f'); g.addColorStop(1, '#f08a00');
    c.fillStyle = g;
  } else if (fill === 'red') {
    const g = c.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.5);
    g.addColorStop(0, '#ffc2cf'); g.addColorStop(1, '#ff2e63');
    c.fillStyle = g;
  } else if (fill === 'mint') {
    const g = c.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.5);
    g.addColorStop(0, '#d9fff1'); g.addColorStop(1, '#22d494');
    c.fillStyle = g;
  } else c.fillStyle = fill;
  c.fillText(txt, x, y);
}

// ---------------------------------------------------------------- clouds
const BLOBS = [[-40, 8, 24], [-14, -10, 32], [18, -16, 28], [44, 4, 22], [4, 6, 30]];
function blobPath(c, dy, grow) {
  c.beginPath();
  for (const [x, y, r] of BLOBS) { c.moveTo(x + r + grow, y + dy); c.arc(x, y + dy, r + grow, 0, Math.PI * 2); }
  c.moveTo(64 + grow, 18 + dy); c.ellipse(0, 18 + dy, 64 + grow, 14 + grow, 0, 0, Math.PI * 2);
}
function cloud(c, x, y, w, o = {}) {
  const s = w / 128;
  const sq = o.squash || 0;
  c.save();
  c.globalAlpha *= o.alpha ?? 1;
  c.translate(x, y + sq * 6);
  c.scale(s * (1 + sq * 0.14), s * (1 - sq * 0.2));
  if (o.line) { blobPath(c, 0, 0); c.lineWidth = (o.lw || 3) * 2 / s; c.strokeStyle = o.line; c.stroke(); }
  blobPath(c, 0, 0); c.fillStyle = o.shade || '#cfe0f7'; c.fill();
  blobPath(c, -5, -4); c.fillStyle = o.body || '#ffffff'; c.fill();
  c.fillStyle = o.light || 'rgba(255,255,255,.95)';
  c.beginPath(); c.ellipse(-20, -26, 12, 7, -0.4, 0, 7); c.ellipse(12, -32, 9, 5, -0.3, 0, 7); c.fill();
  c.restore();
}
const STORM = { shade: '#2e3048', body: '#555a7c', light: 'rgba(160,166,210,.55)', line: OUT, lw: 3 };

// ---------------------------------------------------------------- stuntman
function limbs(pose, t) {
  const sw = Math.sin(t * 13), sw2 = Math.cos(t * 11);
  if (pose === 'fall') return {
    arms: [[-9, -7, -21, -14 + sw * 3, -30, -24 + sw * 4], [9, -7, 21, -14 - sw * 3, 30, -24 - sw * 4]],
    legs: [[-5, 11, -13, 20, -18, 29 + sw2 * 2], [5, 11, 13, 20, 18, 29 - sw2 * 2]], mouth: 'grin',
  };
  if (pose === 'cheer') return {
    arms: [[-9, -7, -16, -20, -15, -34 + sw * 1.5], [9, -7, 16, -20, 15, -34 - sw * 1.5]],
    legs: [[-5, 11, -7, 21, -8, 30], [5, 11, 7, 21, 8, 30]], mouth: 'grin',
  };
  if (pose === 'sit') return {
    arms: [[-9, -7, -17, 2, -22, 9], [9, -7, 17, 2, 22, 9]],
    legs: [[-5, 11, -17, 13, -22, 25], [5, 11, 17, 13, 22, 25]], mouth: 'smile',
  };
  if (pose === 'flail') return {
    arms: [[-9, -7, -22, -21 + sw * 8, -26, -34 + sw * 6], [9, -7, 23, -17 - sw * 8, 28, -31 - sw * 6]],
    legs: [[-5, 11, -15, 19 + sw2 * 4, -19, 27], [5, 11, 15, 19 - sw2 * 4, 19, 27]], mouth: 'o',
  };
  return { // stand, waving
    arms: [[-9, -7, -14, 4, -15, 15], [9, -7, 17, -11, 22 + sw * 2, -24]],
    legs: [[-5, 11, -6, 21, -7, 30], [5, 11, 6, 21, 7, 30]], mouth: 'smile',
  };
}
function drawGuy(c, pose, t, scarf = false) {
  const L = limbs(pose, t);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const poly = (p) => { c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[2], p[3]); c.lineTo(p[4], p[5]); };
  // scarf flapping upwards while falling
  if (scarf) {
    c.beginPath(); c.moveTo(-3, -12);
    for (let i = 1; i <= 5; i++) c.lineTo(-3 + Math.sin(t * 16 - i) * 4 * i / 2, -12 - i * 7);
    for (let i = 5; i >= 1; i--) c.lineTo(4 + Math.sin(t * 16 - i) * 4 * i / 2, -12 - i * 7 + 2);
    c.closePath(); ink(c, '#ffd23f', 2.5);
  }
  // outline pass
  c.strokeStyle = OUT;
  for (const l of L.legs) { poly(l); c.lineWidth = 15; c.stroke(); c.beginPath(); c.arc(l[4], l[5], 8.5, 0, 7); c.fillStyle = OUT; c.fill(); }
  for (const a of L.arms) { poly(a); c.lineWidth = 13.5; c.stroke(); c.beginPath(); c.arc(a[4], a[5], 7.5, 0, 7); c.fill(); }
  rr(c, -12, -14, 24, 30, 10); c.lineWidth = 6; c.stroke();
  c.beginPath(); c.arc(0, -23, 14.5, 0, 7); c.fill();
  // fills
  for (const l of L.legs) {
    poly(l); c.lineWidth = 9.5; c.strokeStyle = '#c21d35'; c.stroke();
    c.lineWidth = 3; c.strokeStyle = 'rgba(255,140,150,.45)'; c.stroke();
    c.beginPath(); c.arc(l[4], l[5], 5.6, 0, 7); c.fillStyle = '#2a2d45'; c.fill();
    c.beginPath(); c.arc(l[4] - 1.5, l[5] - 1.8, 1.8, 0, 7); c.fillStyle = '#6a7099'; c.fill();
  }
  for (const a of L.arms) {
    poly(a); c.lineWidth = 8; c.strokeStyle = '#d92a42'; c.stroke();
    c.beginPath(); c.arc(a[4], a[5], 4.8, 0, 7); c.fillStyle = '#ffffff'; c.fill();
    c.beginPath(); c.arc(a[4] + 1.2, a[5] + 1.2, 2.4, 0, 7); c.fillStyle = '#d5d8e8'; c.fill();
  }
  rr(c, -12, -14, 24, 30, 10);
  c.fillStyle = hgrad(c, -12, 12, ['#ff5a6e', '#e0273f', '#a8152b']); c.fill();
  c.fillStyle = '#ffd23f'; c.fillRect(-12, 6, 24, 4);
  c.fillStyle = '#fff3b0'; c.fillRect(-3, 5.5, 6, 5);
  c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -12); c.lineTo(0, 4); c.stroke();
  c.fillStyle = '#3df5b2'; c.beginPath(); c.arc(-6, -6, 2.6, 0, 7); c.fill();
  // head + helmet
  c.beginPath(); c.arc(0, -22, 11.5, 0, 7); c.fillStyle = '#f5c6a0'; c.fill();
  c.beginPath(); c.arc(-6, -17, 2.6, 0, 7); c.arc(6, -17, 2.6, 0, 7); c.fillStyle = 'rgba(255,120,120,.45)'; c.fill();
  c.beginPath(); c.arc(0, -24.5, 13, Math.PI * 1.03, Math.PI * 1.97); c.lineTo(13, -21); c.lineTo(-13, -21); c.closePath();
  const hg = c.createRadialGradient(-5, -33, 2, 0, -26, 15); hg.addColorStop(0, '#ffffff'); hg.addColorStop(1, '#cfd5ea');
  c.fillStyle = hg; c.fill();
  c.fillStyle = '#e0273f'; c.fillRect(-2.6, -37.5, 5.2, 16.5);
  c.beginPath(); c.ellipse(-6, -31, 3.2, 1.8, -0.5, 0, 7); c.fillStyle = 'rgba(255,255,255,.95)'; c.fill();
  rr(c, -11, -25.5, 22, 8, 4); c.fillStyle = OUT; c.fill();
  rr(c, -9.5, -24.2, 19, 5.4, 2.7); c.fillStyle = hgrad(c, -9, 9, ['#a5fff0', '#3dd5f5', '#2a8fd6']); c.fill();
  c.fillStyle = 'rgba(255,255,255,.85)'; c.fillRect(-7, -23.6, 3, 1.6); c.fillRect(2.5, -23.6, 2, 1.6);
  // mouth
  c.strokeStyle = '#6b2a1c'; c.fillStyle = '#6b2a1c'; c.lineWidth = 1.8;
  if (L.mouth === 'o') { c.beginPath(); c.ellipse(0, -13.5, 2.6, 3.2, 0, 0, 7); c.fill(); }
  else if (L.mouth === 'grin') { c.beginPath(); c.arc(0, -15.5, 4, 0.15, Math.PI - 0.15); c.closePath(); c.fill(); c.fillStyle = '#fff'; c.fillRect(-2.5, -15.2, 5, 1.4); }
  else { c.beginPath(); c.arc(0, -16, 3.6, 0.25, Math.PI - 0.25); c.stroke(); }
}

// ---------------------------------------------------------------- plane
function fuselage(c) {
  c.beginPath(); c.moveTo(-240, -74); c.lineTo(220, -80);
  c.bezierCurveTo(300, -78, 320, -42, 302, -22); c.bezierCurveTo(292, 0, 262, 8, 222, 8);
  c.lineTo(-170, 8); c.bezierCurveTo(-214, 6, -240, -10, -262, -52); c.closePath();
}
function drawPlane(c, t) {
  c.save();
  // far wing
  c.beginPath(); c.moveTo(20, -56); c.lineTo(150, -56); c.lineTo(84, -104); c.lineTo(46, -104); c.closePath(); ink(c, vgrad(c, -104, -56, ['#9aa4c0', '#c3cadd']), 2.5);
  // tail
  c.beginPath(); c.moveTo(-200, -70); c.lineTo(-262, -176); c.lineTo(-212, -176); c.lineTo(-136, -74); c.closePath(); ink(c, hgrad(c, -262, -136, ['#d6dcec', '#ffffff']));
  c.save(); c.translate(-214, -142); c.beginPath(); c.arc(0, 0, 13, 0, 7); ink(c, '#3df5b2', 2.5);
  c.font = '900 14px Unbounded, Manrope, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = OUT; c.fillText('L', 0, 1); c.restore();
  c.beginPath(); c.moveTo(-236, -52); c.lineTo(-300, -40); c.lineTo(-292, -28); c.lineTo(-226, -36); c.closePath(); ink(c, '#cfd6e8', 2.5);
  // body
  fuselage(c); ink(c, vgrad(c, -80, 8, ['#ffffff', '#f1f4fb', '#c4cbe0']), 3.5);
  c.save(); fuselage(c); c.clip();
  c.fillStyle = '#4b3fd1'; c.fillRect(-300, -38, 640, 9);
  c.fillStyle = '#3df5b2'; c.fillRect(-300, -29, 640, 4);
  c.fillStyle = 'rgba(40,50,100,.10)'; c.fillRect(-300, -6, 640, 20);
  c.fillStyle = 'rgba(255,255,255,.8)'; c.fillRect(-230, -72, 440, 4);
  c.restore();
  // cockpit
  c.beginPath(); c.moveTo(246, -66); c.quadraticCurveTo(276, -63, 290, -46); c.lineTo(250, -48); c.closePath(); ink(c, vgrad(c, -66, -46, ['#3a4a8a', '#141a36']), 2);
  c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(254, -62); c.lineTo(270, -60); c.stroke();
  // windows
  for (let x = -186; x <= 226; x += 25) {
    if (x > -40 && x < 34) continue;
    rr(c, x, -62, 12, 16, 6); ink(c, vgrad(c, -62, -46, ['#5a6fb8', '#202a55']), 1.5);
    c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(x + 2.5, -59, 2.5, 6);
  }
  c.font = '900 15px Unbounded, Manrope, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillStyle = '#4b3fd1'; c.fillText('LUMORA AIR', 70, -8);
  // open door
  rr(c, -18, -68, 36, 68, 7); ink(c, vgrad(c, -68, 0, ['#2b3566', '#121833']), 2.5);
  c.fillStyle = 'rgba(255,220,140,.18)'; c.fillRect(-14, -62, 28, 60);
  rr(c, -54, -68, 32, 68, 7); ink(c, hgrad(c, -54, -22, ['#c9d0e3', '#ffffff']), 2.5);
  c.fillStyle = '#c4cbe0'; c.fillRect(-48, -40, 20, 3);
  c.restore();
}
function drawWing(c, t, shake = 0) {
  c.save();
  c.beginPath(); c.moveTo(-24, -6); c.lineTo(124, -6); c.lineTo(42, 48); c.lineTo(-74, 48); c.closePath();
  ink(c, vgrad(c, -6, 48, ['#e6eaf4', '#a9b2c9']), 3);
  c.strokeStyle = 'rgba(27,20,51,.25)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-60, 40); c.lineTo(36, 40); c.stroke();
  c.translate(Math.sin(t * 60) * shake * 3, 0);
  rr(c, 70, 30, 10, 16, 3); ink(c, '#8b94b0', 2);
  rr(c, 46, 40, 100, 38, 19); ink(c, vgrad(c, 40, 78, ['#ffffff', '#dfe4f0', '#9aa4c0']), 3);
  c.fillStyle = '#4b3fd1'; c.fillRect(62, 40.5, 7, 37);
  c.beginPath(); c.ellipse(146, 59, 10, 18, 0, 0, 7); ink(c, '#cfd6e8', 2.5);
  c.beginPath(); c.ellipse(146, 59, 7, 14, 0, 0, 7); c.fillStyle = '#10142b'; c.fill();
  c.strokeStyle = 'rgba(200,210,240,.75)'; c.lineWidth = 1.8;
  for (let i = 0; i < 4; i++) { const a = t * 34 + i * 1.57; c.beginPath(); c.moveTo(146, 59); c.lineTo(146 + Math.cos(a) * 5, 59 + Math.sin(a) * 12); c.stroke(); }
  c.beginPath(); c.ellipse(46, 59, 5, 11, 0, 0, 7); c.fillStyle = '#2a2d45'; c.fill();
  c.restore();
}

// ---------------------------------------------------------------- sky objects
function drawCoin(c, t) {
  const s = Math.max(0.14, Math.abs(Math.cos(t * 3.2)));
  const g = c.createRadialGradient(0, 0, 6, 0, 0, 38); g.addColorStop(0, 'rgba(255,214,90,.5)'); g.addColorStop(1, 'rgba(255,214,90,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 38, 0, 7); c.fill();
  c.beginPath(); c.ellipse(0, 0, 19 * s, 19, 0, 0, 7);
  ink(c, hgrad(c, -19 * s, 19 * s, ['#ffe9a0', '#f5b021', '#b26b00']), 3);
  c.beginPath(); c.ellipse(0, 0, 13.5 * s, 13.5, 0, 0, 7);
  const f = c.createRadialGradient(-4 * s, -5, 1, 0, 0, 15); f.addColorStop(0, '#fff6c9'); f.addColorStop(0.6, '#ffc83d'); f.addColorStop(1, '#e8950a');
  c.fillStyle = f; c.fill();
  if (s > 0.4) {
    c.save(); c.scale(s, 1); c.font = '900 18px Manrope, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#b8700a'; c.fillText('$', 1, 2); c.fillStyle = '#fff1b8'; c.fillText('$', 0, 1); c.restore();
  }
  c.beginPath(); c.ellipse(-6 * s, -8, 4 * s, 2.4, -0.6, 0, 7); c.fillStyle = 'rgba(255,255,255,.9)'; c.fill();
  const tw = Math.sin(t * 5);
  if (tw > 0.4) sparkle(c, 15, -15, 7 * tw);
}
function sparkle(c, x, y, r) {
  c.save(); c.translate(x, y); c.fillStyle = '#ffffff';
  c.beginPath(); c.moveTo(0, -r); c.quadraticCurveTo(0, 0, r, 0); c.quadraticCurveTo(0, 0, 0, r); c.quadraticCurveTo(0, 0, -r, 0); c.quadraticCurveTo(0, 0, 0, -r); c.fill();
  c.restore();
}
function drawBalloon(c, t) {
  c.save(); c.rotate(Math.sin(t * 2) * 0.12);
  c.strokeStyle = 'rgba(27,20,51,.75)'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(0, 26); c.quadraticCurveTo(8, 38, 0, 52); c.stroke();
  c.beginPath(); c.moveTo(0, 24); c.bezierCurveTo(-24, 10, -22, -26, 0, -26); c.bezierCurveTo(22, -26, 24, 10, 0, 24);
  const g = c.createRadialGradient(-8, -11, 2, 0, -2, 28); g.addColorStop(0, '#ffb3c4'); g.addColorStop(0.45, '#ff3d6e'); g.addColorStop(1, '#a50f39');
  ink(c, g, 3);
  c.beginPath(); c.moveTo(-4, 24); c.lineTo(4, 24); c.lineTo(0, 29); c.closePath(); ink(c, '#a50f39', 2);
  c.beginPath(); c.ellipse(-8, -12, 4, 8, -0.4, 0, 7); c.fillStyle = 'rgba(255,255,255,.8)'; c.fill();
  c.beginPath(); c.arc(-5, 2, 1.8, 0, 7); c.fill();
  c.restore();
}
function drawSatellite(c, t, spin = 0) {
  c.save(); c.rotate(Math.sin(t * 0.8) * 0.35 + spin);
  for (const sx of [-1, 1]) {
    c.save(); c.scale(sx, 1);
    c.fillStyle = '#9aa3bf'; c.fillRect(14, -2, 10, 4);
    rr(c, 22, -11, 34, 22, 2); ink(c, vgrad(c, -11, 11, ['#4f7cff', '#2340a8']), 2.5);
    c.strokeStyle = 'rgba(190,215,255,.55)'; c.lineWidth = 1;
    for (const x of [30, 39, 48]) { c.beginPath(); c.moveTo(x, -11); c.lineTo(x, 11); c.stroke(); }
    c.beginPath(); c.moveTo(22, 0); c.lineTo(56, 0); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(24, -9, 30, 3);
    c.restore();
  }
  rr(c, -14, -14, 28, 28, 5); ink(c, hgrad(c, -14, 14, ['#ffe7a0', '#e0a92e', '#9c6a10']), 2.5);
  c.strokeStyle = 'rgba(120,80,10,.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(-14, -2); c.lineTo(14, 4); c.moveTo(-6, -14); c.lineTo(-2, 14); c.stroke();
  c.strokeStyle = OUT; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -14); c.lineTo(0, -24); c.stroke();
  c.beginPath(); c.ellipse(0, -27, 9, 4, 0, Math.PI, 0); ink(c, '#e6eaf4', 2);
  c.beginPath(); c.arc(0, -31, 2.6, 0, 7); c.fillStyle = Math.sin(t * 6) > 0 ? '#ff3d6e' : '#7a1a33'; c.fill();
  c.restore();
}
function drawStorm(c, t, spent) {
  if (!spent) {
    c.strokeStyle = 'rgba(160,190,255,.55)'; c.lineWidth = 2;
    for (let i = 0; i < 7; i++) { const x = -48 + i * 16, y = 26 + ((t * 160 + i * 23) % 40); c.beginPath(); c.moveTo(x, y); c.lineTo(x - 4, y + 10); c.stroke(); }
  }
  cloud(c, 0, 0, 160, spent ? { ...STORM, body: '#6c7192', alpha: 0.75 } : STORM);
  // face
  c.fillStyle = '#ffffff';
  c.beginPath(); c.ellipse(-15, 2, 6, 5, 0, 0, 7); c.ellipse(15, 2, 6, 5, 0, 0, 7); c.fill();
  c.fillStyle = OUT; c.beginPath(); c.arc(-13, 3, 2.8, 0, 7); c.arc(13, 3, 2.8, 0, 7); c.fill();
  c.strokeStyle = OUT; c.lineWidth = 3.5; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-25, -9); c.lineTo(-8, -3); c.moveTo(25, -9); c.lineTo(8, -3); c.stroke();
  c.beginPath(); c.arc(0, 18, 6, Math.PI + 0.3, -0.3); c.stroke();
  if (!spent && Math.sin(t * 9) > -0.2) bolt(c, 6, 22, 1);
}
function bolt(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.shadowColor = '#ffe14a'; c.shadowBlur = 14;
  c.beginPath(); c.moveTo(-6, 0); c.lineTo(10, 0); c.lineTo(1, 18); c.lineTo(13, 18); c.lineTo(-11, 52); c.lineTo(-3, 26); c.lineTo(-14, 26); c.closePath();
  ink(c, vgrad(c, 0, 52, ['#fffbd0', '#ffe14a', '#ffb300']), 2.2);
  c.restore();
}
function drawHole(c, t, r = 40) {
  c.save();
  const g = c.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 2.4);
  g.addColorStop(0, 'rgba(150,90,255,.6)'); g.addColorStop(1, 'rgba(150,90,255,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 2.4, 0, 7); c.fill();
  const disk = (a0, a1) => {
    ['#ffe08a', '#ff9a3d', '#ff3d6e', '#a46bff'].forEach((col, i) => {
      c.beginPath(); c.ellipse(0, 0, r * (1.45 + i * 0.22), r * (0.42 + i * 0.07), -0.22, a0, a1);
      c.strokeStyle = col; c.lineWidth = 7 - i * 1.3; c.setLineDash([22 + i * 6, 10]); c.lineDashOffset = -t * (70 + i * 30); c.stroke();
    });
    c.setLineDash([]);
  };
  disk(Math.PI, Math.PI * 2);
  c.beginPath(); c.arc(0, 0, r, 0, 7);
  const h = c.createRadialGradient(0, 0, 2, 0, 0, r); h.addColorStop(0, '#000000'); h.addColorStop(0.82, '#090414'); h.addColorStop(1, '#2a1060');
  c.fillStyle = h; c.fill();
  c.shadowColor = '#ffb347'; c.shadowBlur = 16; c.lineWidth = 3; c.strokeStyle = '#ffb347'; c.stroke(); c.shadowBlur = 0;
  disk(0, Math.PI);
  for (let i = 0; i < 10; i++) {
    const a = t * 2.4 + i * 0.63, d = r * (1.9 - ((t * 0.6 + i * 0.1) % 1) * 0.9);
    c.fillStyle = `rgba(255,${180 + i * 6},120,.8)`; c.beginPath(); c.arc(Math.cos(a) * d, Math.sin(a) * d * 0.35, 2, 0, 7); c.fill();
  }
  c.restore();
}
function drawBird(c, t, flip = false, s = 1) {
  c.save(); c.scale(flip ? -s : s, s);
  const f = Math.sin(t * 14);
  c.beginPath(); c.moveTo(-4, -4); c.quadraticCurveTo(-30, -40 - f * 26, -66, -36 - f * 30); c.lineTo(-50, -22 - f * 18); c.lineTo(-58, -18 - f * 16); c.lineTo(-40, -10 - f * 8); c.lineTo(16, -6); c.closePath();
  ink(c, vgrad(c, -60, 0, ['#8a5a32', '#5a3a1f']), 2.5);
  c.beginPath(); c.moveTo(-30, -4); c.lineTo(-58, -12); c.lineTo(-56, 6); c.closePath(); ink(c, '#5a3a1f', 2.5);
  c.beginPath(); c.ellipse(-2, 0, 32, 14, 0, 0, 7); ink(c, vgrad(c, -14, 14, ['#9a6a3c', '#5a3a1f']), 3);
  c.beginPath(); c.arc(28, -8, 12, 0, 7); ink(c, '#f6f2e8', 2.5);
  c.beginPath(); c.moveTo(37, -12); c.quadraticCurveTo(52, -10, 46, 0); c.lineTo(37, -3); c.closePath(); ink(c, '#ffb300', 2);
  c.fillStyle = OUT; c.beginPath(); c.arc(31, -11, 2.3, 0, 7); c.fill();
  c.strokeStyle = OUT; c.lineWidth = 2.5; c.beginPath(); c.moveTo(26, -16); c.lineTo(35, -14); c.stroke();
  c.beginPath(); c.moveTo(-8, 4); c.quadraticCurveTo(-16, 40 + f * 18, -48, 36 + f * 22); c.lineTo(-30, 24 + f * 12); c.lineTo(10, 6); c.closePath();
  ink(c, vgrad(c, 0, 40, ['#9a6a3c', '#6a4424']), 2.5);
  c.strokeStyle = '#ffb300'; c.lineWidth = 3; c.beginPath(); c.moveTo(4, 12); c.lineTo(6, 22); c.moveTo(12, 12); c.lineTo(15, 22); c.stroke();
  c.restore();
}
function drawUfo(c, t) {
  c.beginPath(); c.ellipse(0, -8, 17, 13, 0, Math.PI, 0); ink(c, 'rgba(143,240,255,.85)', 2.5);
  c.beginPath(); c.ellipse(0, 0, 40, 11, 0, 0, 7); ink(c, vgrad(c, -11, 11, ['#e6eaf4', '#8b94b0']), 3);
  for (let i = -2; i <= 2; i++) { c.beginPath(); c.arc(i * 14, 2, 2.6, 0, 7); c.fillStyle = Math.sin(t * 8 + i) > 0 ? '#3df5b2' : '#ffd23f'; c.fill(); }
  c.beginPath(); c.arc(0, -11, 5, 0, 7); c.fillStyle = '#3df5b2'; c.fill();
  c.fillStyle = OUT; c.beginPath(); c.arc(-2, -12, 1.2, 0, 7); c.arc(2, -12, 1.2, 0, 7); c.fill();
}

// ---------------------------------------------------------------- ground
function sign(c, x, y, txt, col) {
  c.font = '900 13px Unbounded, Manrope, sans-serif';
  const w = c.measureText(txt).width + 16;
  rr(c, x - w / 2, y - 11, w, 22, 8); ink(c, '#1b1433', 2);
  c.shadowColor = col; c.shadowBlur = 10; c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, x, y + 1); c.shadowBlur = 0;
}
function drawGround(c, t, S) {
  // hills and skyline
  c.beginPath(); c.moveTo(-400, G);
  for (let x = -400; x <= W_WORLD + 400; x += 40) c.lineTo(x, G - 120 - Math.sin(x / 130) * 40 - Math.sin(x / 57) * 12);
  c.lineTo(W_WORLD + 400, G); c.closePath(); c.fillStyle = 'rgba(120,175,200,.55)'; c.fill();
  for (let i = 0; i < 22; i++) {
    const x = -120 + i * 48, h = 70 + ((i * 53) % 130), w = 40;
    c.fillStyle = vgrad(c, G - h, G, ['rgba(110,135,200,.85)', 'rgba(80,100,165,.9)']); c.fillRect(x, G - h, w, h);
    c.fillStyle = 'rgba(255,236,170,.55)';
    for (let yy = G - h + 10; yy < G - 14; yy += 14) for (let xx = x + 6; xx < x + w - 6; xx += 11) if ((xx * 3 + yy * 7) % 5 < 2) c.fillRect(xx, yy, 5, 7);
  }
  // trees
  for (const [x, r] of [[12, 22], [150, 18], [292, 20], [360, 16], [570, 20], [742, 24], [790, 18]]) {
    c.fillStyle = '#6a4424'; c.fillRect(x - 3, G - 22, 6, 22);
    c.beginPath(); c.arc(x, G - 26 - r * 0.6, r, 0, 7); c.arc(x - r * 0.6, G - 18 - r * 0.4, r * 0.7, 0, 7); c.arc(x + r * 0.6, G - 18 - r * 0.4, r * 0.7, 0, 7);
    ink(c, vgrad(c, G - 26 - r * 1.6, G - 10, ['#7ee07a', '#2f9a48']), 2.5);
  }
  // grass
  c.fillStyle = vgrad(c, G, G + 320, ['#63d46a', '#2e8a43', '#1d6332']); c.fillRect(-400, G, W_WORLD + 800, 640);
  c.fillStyle = 'rgba(255,255,255,.07)';
  for (let x = -400; x < W_WORLD + 400; x += 70) c.fillRect(x, G + 6, 35, 640);
  c.strokeStyle = '#2b7a3d'; c.lineWidth = 3; c.beginPath(); c.moveTo(-400, G); c.lineTo(W_WORLD + 400, G); c.stroke();
  c.fillStyle = '#4fbf58';
  for (let x = -390; x < W_WORLD + 400; x += 23) { c.beginPath(); c.moveTo(x, G + 1); c.lineTo(x + 4, G - 7); c.lineTo(x + 8, G + 1); c.fill(); }
  // golden trampoline
  {
    const x = ZONE_X.tramp, y = G - 40, sag = (S.trampSag || 0) * 16;
    c.strokeStyle = OUT; c.lineWidth = 9;
    c.beginPath(); c.moveTo(x - 36, y + 4); c.lineTo(x - 42, G); c.moveTo(x + 36, y + 4); c.lineTo(x + 42, G); c.stroke();
    c.strokeStyle = '#c38d14'; c.lineWidth = 5; c.stroke();
    c.beginPath(); c.moveTo(x - 42, y); c.quadraticCurveTo(x, y + sag * 2, x + 42, y); c.lineTo(x + 42, y + 7); c.quadraticCurveTo(x, y + 7 + sag * 2, x - 42, y + 7); c.closePath();
    ink(c, '#1d1a2e', 2);
    rr(c, -48 + x, y - 6, 96, 10, 5); ink(c, hgrad(c, x - 48, x + 48, ['#fff1b8', '#ffc83d', '#c38d14']), 2.5);
    sign(c, x, G - 70, '×100', '#ffd23f');
  }
  // delivery truck
  {
    const x = ZONE_X.truck, by = G - (S.truckBounce || 0);
    c.save(); c.translate(x, by);
    rr(c, -76, -94, 104, 78, 7); ink(c, vgrad(c, -94, -16, ['#ffffff', '#dfe4f0']), 3);
    c.fillStyle = '#3df5b2'; c.fillRect(-73, -48, 98, 9);
    c.font = '900 13px Unbounded, Manrope, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#4b3fd1'; c.fillText('LUMORA', -24, -70);
    rr(c, 26, -64, 52, 48, 9); ink(c, vgrad(c, -64, -16, ['#9a7dff', '#5a3fd6']), 3);
    c.beginPath(); c.moveTo(32, -60); c.lineTo(58, -60); c.lineTo(73, -38); c.lineTo(32, -38); c.closePath();
    ink(c, S.truckBroken ? vgrad(c, -60, -38, ['#e8f6ff', '#b9dcf5']) : vgrad(c, -60, -38, ['#c9ecff', '#5fb8f0']), 2);
    if (!S.truckBroken) { c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.moveTo(38, -58); c.lineTo(44, -58); c.lineTo(38, -42); c.lineTo(34, -42); c.fill(); }
    else {
      c.strokeStyle = OUT; c.lineWidth = 1.6; c.beginPath();
      for (const [dx, dy] of [[-12, -9], [16, 6], [-6, 11], [10, -10], [24, -2], [-14, 4]]) { c.moveTo(50, -50); c.lineTo(50 + dx, -50 + dy); }
      c.stroke();
    }
    rr(c, 70, -30, 9, 8, 3); ink(c, '#ffe14a', 1.5);
    for (const wx of [-50, 50]) {
      c.beginPath(); c.arc(wx, -14, 14, 0, 7); ink(c, '#2a2d45', 3);
      c.beginPath(); c.arc(wx, -14, 6, 0, 7); c.fillStyle = '#c9cfe3'; c.fill();
    }
    c.restore();
    sign(c, x - 24, G - 118, '×5', '#8ff0ff');
  }
  // skyscraper
  {
    const x = ZONE_X.tower, top = G - 470;
    c.beginPath(); c.rect(x - 58, top, 116, 470); ink(c, hgrad(c, x - 58, x + 58, ['#2d4580', '#5e86d6', '#3a5aa6', '#1f3466']), 3);
    c.save(); c.beginPath(); c.rect(x - 58, top, 116, 470); c.clip();
    for (let yy = top + 26; yy < G - 16; yy += 24) for (let xx = x - 48; xx < x + 48; xx += 19) {
      const lit = ((xx * 7 + yy * 3) | 0) % 7 > 2;
      c.fillStyle = lit ? 'rgba(255,224,140,.9)' : 'rgba(20,30,70,.55)'; c.fillRect(xx, yy, 11, 14);
    }
    c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.moveTo(x - 30, top); c.lineTo(x - 6, top); c.lineTo(x - 50, G); c.lineTo(x - 74, G); c.fill();
    c.restore();
    c.beginPath(); c.moveTo(x - 66, top + 2); c.lineTo(x + 66, top + 2); c.lineTo(x + 58, top - 10); c.lineTo(x - 58, top - 10); c.closePath();
    ink(c, hgrad(c, x - 66, x + 66, ['#fff1b8', '#ffc83d', '#c38d14']), 2.5);
    c.strokeStyle = OUT; c.lineWidth = 6; c.beginPath(); c.moveTo(x + 30, top - 10); c.lineTo(x + 30, top - 56); c.stroke();
    c.strokeStyle = '#ffd77e'; c.lineWidth = 3; c.stroke();
    c.beginPath(); c.arc(x + 30, top - 58, 4, 0, 7); c.fillStyle = Math.sin(t * 4) > 0 ? '#ff3d6e' : '#7a1a33'; c.fill();
    if (S.towerBroken) {
      c.beginPath(); c.moveTo(x - 30, top - 10); c.lineTo(x - 18, top - 2); c.lineTo(x - 8, top - 12); c.lineTo(x + 6, top - 1); c.lineTo(x + 22, top - 10); c.lineTo(x + 16, top + 22); c.lineTo(x - 24, top + 18); c.closePath();
      ink(c, '#140f28', 2);
    }
    sign(c, x, top + 40, '×50', '#ffd23f');
  }
  // golden dome
  {
    const x = ZONE_X.dome;
    const glow = c.createRadialGradient(x, G - 110, 10, x, G - 110, 150); glow.addColorStop(0, 'rgba(255,214,90,.35)'); glow.addColorStop(1, 'rgba(255,214,90,0)');
    c.fillStyle = glow; c.beginPath(); c.arc(x, G - 110, 150, 0, 7); c.fill();
    c.beginPath(); c.rect(x - 84, G - 84, 168, 84); ink(c, vgrad(c, G - 84, G, ['#fbf8ef', '#ddd6c2']), 3);
    for (let i = -66; i <= 66; i += 22) { rr(c, x + i - 6, G - 76, 12, 76, 3); ink(c, hgrad(c, x + i - 6, x + i + 6, ['#ffffff', '#d6cfba']), 1.5); }
    c.beginPath(); c.rect(x - 94, G - 96, 188, 14); ink(c, '#f4f0e4', 2.5);
    c.beginPath(); c.ellipse(x, G - 96, 60, 56, 0, Math.PI, 0); c.closePath();
    const dg = c.createRadialGradient(x - 22, G - 132, 4, x, G - 100, 70); dg.addColorStop(0, '#fff8d0'); dg.addColorStop(0.4, '#ffc83d'); dg.addColorStop(1, '#a96a05');
    ink(c, dg, 3);
    c.strokeStyle = 'rgba(140,85,0,.45)'; c.lineWidth = 1.5;
    for (const k of [-0.6, -0.25, 0.1, 0.45]) { c.beginPath(); c.ellipse(x, G - 96, Math.abs(k) * 60 + 6, 56, 0, Math.PI, 0); c.stroke(); }
    c.beginPath(); c.rect(x - 7, G - 160, 14, 10); ink(c, '#ffc83d', 2);
    c.beginPath(); c.arc(x, G - 164, 5, 0, 7); ink(c, '#fff1b8', 2);
    sign(c, x, G - 40, '5.000×', '#ffd23f');
  }
}

// ---------------------------------------------------------------- scene
export function createFreefallScene(canvas) {
  const c = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, scale = 1;
  let raf = 0, last = 0, clock = 0;
  const cam = { x: 0, y: 0 };
  const S = { phase: 'idle', t: 0, fall: null, speed: 1, decor: [], fx: [], parts: [], labels: [] };

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    scale = Math.min(W / VIEW, H / VIEW);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  function makeWorld(seed, chaos) {
    const r = rng((seed ^ 0x5bd1e995) >>> 0);
    const a1 = r() * 6.28, a2 = r() * 6.28, f1 = 700 + r() * 500, f2 = 260 + r() * 200, A1 = 150 + r() * 80, A2 = 25 + r() * 25;
    S.path = (y) => 400 + A1 * Math.sin(y / f1 + a1) + A2 * Math.sin(y / f2 + a2);
    S.decor = [];
    // three parallax layers (z = how fast it moves with the camera)
    for (const [z, n] of [[0.35, 26], [0.6, 22], [0.85, 16]]) {
      for (let i = 0; i < n; i++) {
        S.decor.push({ z, x: -200 + r() * (W_WORLD + 400), y: -300 + r() * (G * z + 900), w: (60 + r() * 120) * (0.5 + z * 0.6), a: 0.35 + z * 0.55, ph: r() * 6, vx: (r() - 0.5) * 12, kind: chaos ? (r() < 0.25 ? 'sat' : 'star') : (r() < 0.07 && z > 0.5 ? 'bird' : 'cloud') });
      }
    }
    S.decor.sort((a, b) => a.z - b.z);
  }
  makeWorld(7, false);
  reset();

  function reset() {
    Object.assign(S, {
      x: DOOR_X, y: FF.PLANE_Y - FEET, vx: 0, vy: 0, rot: 0, vr: 0, dMax: FF.PLANE_Y, pose: 'stand', showGuy: true, scale: 1,
      planeX: DOOR_X, planeY: FF.PLANE_Y, evI: 0, used: new Set(), parts: [], labels: [], fx: [], shake: 0, flash: 0,
      mb: 0, pulse: 0, banner: null, space: 0, flipT: 1, flipDir: 1, flipBase: 0, flipDur: 0.55, squash: 0, bounces: 0,
      truckBroken: false, towerBroken: false, truckBounce: 0, trampSag: 0, birdOn: false, contact: false, landT: 0, engineShake: 0,
    });
  }

  // x the stuntman is pulled towards at fall depth d (from the door, then the path, then the landing spot)
  function targetX(d) {
    const f = S.fall;
    let x = S.path(d);
    x = lerp(DOOR_X + 60, x, smooth((d - FF.PLANE_Y) / 700));
    if (f && f.end.type === 'ground') x = lerp(x, S.endX, smooth((d - (f.end.y - 1500)) / 1300));
    return x;
  }
  const evX = (ev) => (ev.hx !== undefined ? ev.hx : targetX(ev.y));

  function label(text, fill, size = 20, x = S.x, y = S.y - 62) { S.labels.push({ text, fill, size, x, y, life: 1.4, max: 1.4 }); }
  function burst(x, y, n, kind, colors, spd = 220, up = 60) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = spd * (0.3 + Math.random());
      S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, life: 0.7 + Math.random() * 0.8, max: 1.5, kind, color: colors[i % colors.length], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, size: 3 + Math.random() * 4 });
    }
  }
  function setPhase(p) { S.phase = p; S.t = 0; }
  const side = (x) => (S.x > x + 2 ? 1 : S.x < x - 2 ? -1 : (Math.random() < 0.5 ? -1 : 1));

  // ---------------------------------------------------------------- public
  function play(fall, bet, { turbo = false } = {}) {
    return new Promise((resolve) => {
      S.fall = fall; S.bet = bet; S.speed = turbo ? 2.2 : 1; S.resolve = resolve;
      makeWorld(Math.floor(Math.random() * 2 ** 31), fall.mode === 'chaos');
      reset();
      S.planeX = -460; S.x = S.planeX;
      if (fall.end.type === 'ground') {
        const z = fall.end.zone;
        S.endX = z === 'grass' ? GRASS_X[Math.floor(rng(fall.end.c >>> 0)() * GRASS_X.length)] : z === 'truck' ? ZONE_X.truck + 48 : ZONE_X[z];
      }
      cam.y = FF.PLANE_Y - (H / scale) * 0.45;
      setPhase('intro');
      start();
    });
  }
  function finish() {
    setPhase('over');
    const r = S.resolve; S.resolve = null;
    r && r();
  }

  // ---------------------------------------------------------------- update
  function step(dt) {
    const f = S.fall;
    S.t += dt;
    const ph = S.phase;
    if (ph === 'idle' || ph === 'over') {
      if (ph === 'idle') { S.planeY = FF.PLANE_Y + Math.sin(clock * 2) * 2; S.y = S.planeY - FEET; S.x = S.planeX = DOOR_X; }
      if (ph === 'over') settleIdle(dt);
      return;
    }
    if (ph === 'intro') {
      S.planeX = lerp(-460, DOOR_X, ease(S.t / 0.9)); S.x = S.planeX; S.y = FF.PLANE_Y - FEET;
      if (S.t >= 0.9) setPhase('door');
      return;
    }
    if (ph === 'door') {
      S.pose = 'stand';
      if (S.t >= 0.45) {
        if (f.accident) { setPhase('acc-' + f.accident); S.pose = 'flail'; }
        else { setPhase('fall'); S.vx = 150; S.vy = -260; S.vr = 2.5; S.pose = 'fall'; sfx.click(); }
      }
      return;
    }
    if (ph === 'acc-engine') return engineAccident(dt);
    if (ph === 'acc-bird') return birdAccident(dt);
    if (S.planeX < cam.x + 2000) S.planeX += dt * 150;
    if (ph === 'fall') return fallStep(dt);
    if (ph === 'zap') {
      S.rot = Math.sin(S.t * 70) * 0.25;
      if (S.t >= 0.5) { setPhase('fall'); S.vy = -220; S.vx += side(S.stormX) * 150; S.vr += side(S.stormX) * 6; }
      return;
    }
    if (ph === 'hole-in') {
      const p = ease(S.t / 0.6);
      S.x = lerp(S.hin.x, S.hx, p); S.y = lerp(S.hin.y, S.hy, p);
      S.scale = 1 - 0.9 * p; S.rot += dt * 16;
      if (S.t >= 0.6) { setPhase('space'); S.space = 0; }
      return;
    }
    if (ph === 'space') {
      S.space = Math.min(1, S.space + dt * 3);
      const p = clamp((S.t - 0.35) / 1.4, 0, 1);
      const shown = 100 + Math.round((S.holeK - 100) * ease(p));
      if (shown !== S.holeShown) S.holePop = 1;
      S.holeShown = shown;
      S.mb = Math.round(lerp(S.holeFrom, S.holeTo, ease(p)));
      if (S.t >= 2.4) setPhase('hole-out');
      return;
    }
    if (ph === 'hole-out') {
      S.space = Math.max(0, 1 - S.t / 0.3);
      S.scale = lerp(0.1, 1, ease(S.t / 0.5)); S.rot += dt * 10; S.x = S.hx; S.y = S.hy + 10;
      if (S.t >= 0.5) { S.scale = 1; S.vy = 160; S.vx = (Math.random() - 0.5) * 200; setPhase('fall'); }
      return;
    }
    if (ph === 'cloudland') return cloudLand(dt);
    if (ph === 'stuck') { S.pose = 'sit'; S.rot *= 0.8; if (S.t >= 0.9) setPhase('result'); return; }
    if (ph === 'land') return landStep(dt);
    if (ph === 'result') { if (S.t >= 1.7) finish(); }
  }

  function physics(dt, k = 7, damp = 3.2) {
    S.vy += GRAV * dt;
    if (S.vy > V_TERM) S.vy -= (S.vy - V_TERM) * Math.min(1, 4 * dt);
    S.y += S.vy * dt;
    S.dMax = Math.max(S.dMax, S.y);
    const near = S.fall.end.type === 'ground' && S.dMax > S.fall.end.y - 900;
    const kk = near ? 16 : k, dd = near ? 7 : damp;
    S.vx += ((targetX(S.dMax) - S.x) * kk - S.vx * dd) * dt;
    S.x += S.vx * dt;
    if (S.flipT < 1) {
      S.flipT = Math.min(1, S.flipT + dt / S.flipDur);
      S.rot = S.flipBase + S.flipDir * Math.PI * 2 * ease(S.flipT);
      if (S.flipT >= 1) { S.rot = S.flipBase; S.vr = 0; }
    } else {
      const tilt = clamp(S.vx / 500, -0.6, 0.6) + Math.sin(clock * 1.7) * 0.08;
      S.vr += (-(S.rot - tilt) * 10 - S.vr * 4) * dt;
      S.rot += S.vr * dt;
    }
  }

  function fallStep(dt) {
    const f = S.fall;
    physics(dt);
    S.pose = S.vy < 0 ? 'flail' : 'fall';
    const ev = f.events[S.evI];
    if (ev) {
      const reach = ev.type === 'cloud' ? S.y + FEET >= ev.y - 18 : S.y >= ev.y;
      if (reach) { hit(ev, S.evI); S.evI++; }
    } else if (S.y + FEET >= f.end.y) {
      S.y = f.end.y - FEET;
      setPhase('land'); S.contact = false;
      return;
    }
    if (S.phase === 'fall') {
      const m = counterAt(f, Math.min(S.dMax, ev ? ev.y : f.end.y));
      S.mb = m;
    }
  }

  function hit(ev, i) {
    S.used.add(i);
    const x = evX(ev), y = ev.y;
    ev.hx = x;
    const sd = side(x);
    if (ev.type === 'coin') {
      S.fx.push({ kind: 'coin', x, y, vx: 0, vy: -240, t: 0 });
      burst(x, y, 16, 'spark', ['#ffd23f', '#fff1b8', '#ffffff'], 240);
      label('+2× EINSATZ', 'gold', 22); S.mb = ev.c; S.pulse = 1; sfx.pin(1);
    } else if (ev.type === 'balloon') {
      S.vy = -300; S.vx += sd * 170; S.vr += sd * 9;
      burst(x, y, 14, 'shred', ['#ff3d6e', '#ff9db4', '#a50f39'], 260);
      label('PLOPP! +0,2×', 'red'); S.mb = ev.c; S.pulse = 1; sfx.pin(0.6);
    } else if (ev.type === 'satellite') {
      S.vy = -340; S.vx += sd * 230; S.vr += sd * 11;
      S.fx.push({ kind: 'sat', x, y, vx: -sd * 260, vy: -160, rot: 0, vr: -sd * 6, t: 0 });
      burst(x, y, 12, 'spark', ['#ffe7a0', '#8ff0ff', '#ffffff'], 240);
      label('SATELLIT! +0,2×', 'mint'); S.mb = ev.c; S.pulse = 1; sfx.pin(0.7);
    } else if (ev.type === 'flip') {
      S.flipT = 0; S.flipDir = ev.dir || 1; S.flipBase = S.rot; S.flipDur = 0.55;
      label(ev.dir < 0 ? 'RÜCKWÄRTSSALTO! +0,1×' : 'VORWÄRTSSALTO! +0,1×', 'mint', 17); S.pulse = 0.6;
    } else if (ev.type === 'storm') {
      S.stormX = x; S.vx = 0; S.vy = 0; S.flash = 1; S.shake = 0.5;
      S.mb = ev.c; S.pulse = 1;
      burst(S.x, S.y, 12, 'smoke', ['#3b3d55', '#6c7192'], 90, 20);
      label('BLITZ! ÷2', 'red', 24); setPhase('zap');
    } else if (ev.type === 'hole') {
      const prev = i ? S.fall.events[i - 1] : null;
      const prevY = prev ? prev.y : FF.PLANE_Y, prevC = prev ? prev.c : 0;
      S.holeFrom = Math.min(FF.CAP, prevC + (ev.y - prevY) * FF.GAIN);
      S.holeTo = ev.c; S.holeK = ev.k100; S.holeShown = 100; S.holePop = 0;
      S.hin = { x: S.x, y: S.y }; S.hx = x; S.hy = y;
      setPhase('hole-in');
    } else if (ev.type === 'cloud') {
      S.used.delete(i);
      S.cloudX = x; S.cloudY = y; S.mb = ev.c; S.bounces = 0;
      label('FESTGEHANGEN!', '#ffffff', 22);
      setPhase('cloudland');
    }
  }

  // springy landing on the white cloud
  function cloudLand(dt) {
    const top = S.cloudY - 18 - FEET;
    S.vy += GRAV * dt; S.y += S.vy * dt;
    S.vx += ((S.cloudX - S.x) * 8 - S.vx * 4) * dt; S.x += S.vx * dt;
    S.rot += (0 - S.rot) * Math.min(1, dt * 8);
    S.pose = S.vy < 0 ? 'flail' : 'sit';
    if (S.y >= top) {
      S.y = top;
      if (S.vy > 80 && S.bounces < 4) {
        S.squash = Math.min(1, S.vy / 380); S.vy = -S.vy * 0.5; S.bounces++;
        burst(S.x, S.cloudY - 14, 8, 'puff', ['#ffffff', '#e6efff'], 110, 10);
      } else { S.vy = 0; setPhase('stuck'); }
    }
  }

  // landing on the ground or on one of the bonus targets
  function landStep(dt) {
    const f = S.fall, z = f.end.zone, surf = f.end.y - FEET;
    S.landT += dt;
    if (!S.contact) {
      S.contact = true; S.landT = 0; S.bounces = 0;
      const vIn = Math.max(S.vy, 260);
      if (z === 'grass') { burst(S.x, f.end.y, 20, 'dust', ['#c9a76a', '#7fd17f', '#e8d6a8'], 170); S.shake = 0.3; S.vy = -vIn * 0.32; label('GELANDET!', '#ffffff', 24); }
      if (z === 'truck') { S.truckBroken = true; S.shake = 0.55; burst(S.x, f.end.y + 10, 30, 'glass', ['#e8f6ff', '#ffffff', '#8fd3ff'], 280); S.vy = -vIn * 0.55; S.truckBounce = 8; }
      if (z === 'tower') { S.towerBroken = true; S.shake = 0.8; S.showGuy = false; S.vy = 0; burst(S.x, f.end.y, 34, 'debris', ['#ffc83d', '#5e86d6', '#dfe4f0'], 300); }
      if (z === 'tramp') { S.trampSag = 1; S.vy = -820; S.flipT = 0; S.flipDir = 1; S.flipBase = 0; S.rot = 0; S.flipDur = 1.0; }
      if (z === 'dome') { S.shake = 0.5; S.vy = -vIn * 0.5; burst(S.x, f.end.y, 44, 'spark', ['#ffd23f', '#fff1b8', '#ffffff'], 320); }
    }
    // tower: he crashes in and is shot out of the hole a moment later
    if (z === 'tower' && !S.showGuy) {
      if (S.landT > 0.55) { S.showGuy = true; S.y = surf + 10; S.vy = -520; S.vr = 8; burst(S.x, f.end.y, 16, 'debris', ['#ffc83d', '#5e86d6'], 220); }
    } else {
      S.vy += GRAV * dt; S.y += S.vy * dt;
      S.vx += ((S.endX - S.x) * 14 - S.vx * 6) * dt; S.x += S.vx * dt;
      if (S.flipT < 1) { S.flipT = Math.min(1, S.flipT + dt / S.flipDur); S.rot = S.flipDir * Math.PI * 2 * ease(S.flipT); }
      else S.rot += (0 - S.rot) * Math.min(1, dt * 10);
      if (S.y >= surf) {
        S.y = surf;
        const rest = z === 'tramp' ? 0.42 : z === 'truck' ? 0.4 : z === 'dome' ? 0.4 : 0.3;
        if (S.vy > 120 && S.bounces < 3) {
          S.bounces++; S.vy = -S.vy * rest;
          if (z === 'tramp') { S.trampSag = 1; S.flipT = 0; S.flipDur = 0.7; S.flipDir = -1; }
          if (z === 'truck') S.truckBounce = 5;
        } else S.vy = 0;
      }
      S.pose = S.vy !== 0 || S.y < surf - 1 ? 'flail' : 'cheer';
    }
    S.trampSag = Math.max(0, S.trampSag - dt * 3);
    S.truckBounce = Math.max(0, S.truckBounce - dt * 30);
    const Z = FF_ZONES[z];
    if (z !== 'grass' && !S.banner && S.landT > 0.35) {
      S.banner = { title: z === 'truck' ? 'SCHEIBE KAPUTT!' : z === 'tower' ? 'HOCHHAUS-TREFFER!' : z === 'tramp' ? 'GOLDENES TRAMPOLIN!' : 'GOLDENE KUPPEL!', sub: Z.flat ? 'JACKPOT 5.000×' : `BONUS ×${Z.mult}`, t: 0 };
      sfx.land(Z.flat ? 100 : Z.mult);
    }
    const p = clamp((S.landT - 0.7) / 1.3, 0, 1);
    const prev = S.mb;
    S.mb = Math.round(lerp(f.end.c, f.end.mb, ease(p)));
    if (S.mb > prev) S.pulse = Math.max(S.pulse, 0.5);
    if (S.landT >= (z === 'grass' ? 1.3 : 2.8) && S.vy === 0 && S.showGuy) setPhase('result');
  }

  function engineAccident(dt) {
    const p = S.t;
    const ix = S.planeX + 150, iy = S.planeY + 59;
    if (p < 0.35) { S.pose = 'flail'; S.y = FF.PLANE_Y - FEET + p * 60; S.x = DOOR_X + p * 30; S.rot = p * 2; }
    else if (p < 1.15) {
      const k = ease((p - 0.35) / 0.8);
      S.x = lerp(DOOR_X + 10, ix, k); S.y = lerp(FF.PLANE_Y - FEET + 21, iy, k);
      S.rot += dt * 14; S.scale = 1 - 0.75 * smooth((k - 0.5) / 0.5);
    } else if (S.showGuy) {
      S.showGuy = false; S.shake = 0.6; S.engineShake = 1;
      label('UNFALL!', 'red', 30, DOOR_X + 70, FF.PLANE_Y - 100);
    }
    if (p > 1.15 && p < 2.6) {
      if (Math.random() < 0.8) S.parts.push({ x: S.planeX + 44, y: S.planeY + 59, vx: -180 - Math.random() * 160, vy: (Math.random() - 0.5) * 90, life: 1.5, max: 1.5, kind: 'bill', color: '#3fae5a', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, size: 8 });
      if (Math.random() < 0.3) S.parts.push({ x: S.planeX + 44, y: S.planeY + 59, vx: -90, vy: -30, life: 1.2, max: 1.2, kind: 'smoke', color: '#4a4d66', rot: 0, vr: 0, size: 10 });
    }
    S.engineShake = Math.max(0, S.engineShake - dt * 0.6);
    if (p >= 2.8) setPhase('result');
  }
  function birdAccident(dt) {
    const p = S.t;
    S.birdOn = true;
    if (p < 0.85) {
      const k = ease(p / 0.85);
      S.birdX = lerp(DOOR_X + 460, DOOR_X + 10, k); S.birdY = lerp(FF.PLANE_Y - 300, FF.PLANE_Y - 80, k) + Math.sin(k * Math.PI) * 60;
      S.pose = p > 0.5 ? 'flail' : 'stand';
    } else {
      if (!S.grabbed) { S.grabbed = true; burst(DOOR_X, FF.PLANE_Y - 50, 18, 'feather', ['#8a5a32', '#f6f2e8'], 200); label('UNFALL!', 'red', 30, DOOR_X + 40, FF.PLANE_Y - 130); S.shake = 0.3; }
      const k = (p - 0.85) / 1.4;
      S.birdX = lerp(DOOR_X + 10, DOOR_X - 520, ease(k)); S.birdY = lerp(FF.PLANE_Y - 80, FF.PLANE_Y - 460, k * k);
      S.x = S.birdX + 4; S.y = S.birdY + 46; S.rot = Math.sin(clock * 9) * 0.35; S.pose = 'flail';
    }
    if (p >= 2.5) { S.grabbed = false; S.birdOn = false; S.showGuy = false; setPhase('result'); }
  }
  function settleIdle(dt) {
    S.trampSag = Math.max(0, S.trampSag - dt * 3);
    S.squash *= Math.max(0, 1 - dt * 6);
  }

  function update(dt) {
    clock += dt;
    let left = dt * S.speed;
    // fixed small steps keep the physics stable at any frame rate
    while (left > 0) { const h = Math.min(left, 1 / 120); step(h); left -= h; }
    const viewH = H / scale, viewW = W / scale;
    const ph = S.phase;
    let ty = S.y - viewH * 0.4 + clamp(S.vy, -200, 400) * 0.12;
    if (ph === 'intro' || ph === 'door' || ph === 'idle' || (S.fall && S.fall.accident)) ty = FF.PLANE_Y - viewH * 0.45;
    if (ph === 'hole-in' || ph === 'space' || ph === 'hole-out') ty = S.hy - viewH * 0.45;
    ty = clamp(ty, -260, G + 130 - viewH);
    cam.y = lerp(cam.y, ty, Math.min(1, dt * S.speed * 6));
    if (viewW >= W_WORLD) cam.x = (W_WORLD - viewW) / 2;
    else cam.x = lerp(cam.x, clamp(S.x - viewW / 2, -70, W_WORLD + 70 - viewW), Math.min(1, dt * 5));
    const sdt = dt * S.speed;
    for (const p of S.parts) {
      p.life -= sdt; p.x += p.vx * sdt; p.y += p.vy * sdt; p.rot += p.vr * sdt;
      const light = p.kind === 'bill' || p.kind === 'feather' || p.kind === 'smoke' || p.kind === 'puff' || p.kind === 'shred';
      p.vy += (light ? 80 : 520) * sdt; p.vx *= 1 - (light ? 1.5 : 0.3) * sdt;
      if (p.kind === 'smoke' || p.kind === 'puff') p.size += sdt * 14;
    }
    S.parts = S.parts.filter((p) => p.life > 0);
    for (const l of S.labels) { l.life -= sdt; l.y -= 34 * sdt; }
    S.labels = S.labels.filter((l) => l.life > 0);
    for (const o of S.fx) { o.t += sdt; o.x += (o.vx || 0) * sdt; o.y += o.vy * sdt; o.vy += (o.kind === 'sat' ? 300 : 0) * sdt; if (o.vr) o.rot += o.vr * sdt; }
    S.fx = S.fx.filter((o) => o.t < 1.4);
    S.shake = Math.max(0, S.shake - sdt);
    S.flash = Math.max(0, S.flash - sdt * 2.5);
    S.pulse = Math.max(0, S.pulse - sdt * 3);
    S.squash *= Math.max(0, 1 - sdt * 5);
    if (S.banner) S.banner.t += sdt;
    if (S.holePop) S.holePop = Math.max(0, S.holePop - sdt * 6);
  }

  // ---------------------------------------------------------------- render
  let shx = 0, shy = 0;
  function worldTransform() {
    c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (shx - cam.x * scale), dpr * (shy - cam.y * scale));
  }
  function render() {
    shx = (Math.random() - 0.5) * 16 * S.shake; shy = (Math.random() - 0.5) * 16 * S.shake;
    const viewH = H / scale, viewW = W / scale;
    const chaos = S.fall && S.fall.mode === 'chaos';
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const k0 = clamp(cam.y / G, 0, 1), k1 = clamp((cam.y + viewH) / G, 0, 1);
    const top = chaos ? '1d1450' : '2f6fd6', bot = chaos ? '8b6fe0' : 'bfe6ff';
    c.fillStyle = vgrad(c, 0, H, [mixColor(top, bot, k0), mixColor(top, bot, k1)]); c.fillRect(0, 0, W, H);
    // sun (or a planet in chaos mode)
    const sunY = (120 - cam.y * 0.25) * scale;
    if (sunY > -200) {
      const sx = W * 0.82;
      const g = c.createRadialGradient(sx, sunY, 10, sx, sunY, 180 * scale);
      g.addColorStop(0, chaos ? 'rgba(255,140,220,.55)' : 'rgba(255,246,200,.9)'); g.addColorStop(0.25, chaos ? 'rgba(255,140,220,.2)' : 'rgba(255,236,160,.35)'); g.addColorStop(1, 'rgba(255,236,160,0)');
      c.fillStyle = g; c.beginPath(); c.arc(sx, sunY, 180 * scale, 0, 7); c.fill();
      c.fillStyle = chaos ? '#ff9ad6' : '#fff6cc'; c.beginPath(); c.arc(sx, sunY, 34 * scale, 0, 7); c.fill();
    }
    // far parallax layers
    for (const d of S.decor) {
      if (d.z > 0.7) continue;
      decor(d, viewW, viewH);
    }
    worldTransform();
    const y0 = cam.y - 220, y1 = cam.y + viewH + 220;
    if (G - 560 < y1) drawGround(c, clock, S);
    // objects in the sky
    if (S.fall) {
      const evs = S.fall.events;
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i];
        if (ev.y < y0 || ev.y > y1 || ev.type === 'flip') continue;
        const used = S.used.has(i);
        if (used && (ev.type === 'coin' || ev.type === 'balloon' || ev.type === 'satellite')) continue;
        c.save(); c.translate(evX(ev), ev.y);
        if (ev.type === 'coin') drawCoin(c, clock + i);
        else if (ev.type === 'balloon') drawBalloon(c, clock + i);
        else if (ev.type === 'satellite') drawSatellite(c, clock + i);
        else if (ev.type === 'storm') drawStorm(c, clock + i, used && S.phase !== 'zap');
        else if (ev.type === 'hole') drawHole(c, clock);
        else if (ev.type === 'cloud') cloud(c, 0, 8, 190, { line: '#8fb0de', lw: 2.5, squash: S.phase === 'cloudland' || S.phase === 'stuck' || S.phase === 'result' || S.phase === 'over' ? S.squash : 0 });
        c.restore();
      }
      if (S.phase === 'zap' && S.stormX !== undefined) { c.save(); c.translate(S.x, S.y - 70); bolt(c, 0, 0, 1.3); c.restore(); }
    }
    for (const o of S.fx) {
      c.save(); c.globalAlpha = clamp(1.4 - o.t, 0, 1); c.translate(o.x, o.y);
      if (o.kind === 'coin') { c.scale(1 + o.t * 0.6, 1 + o.t * 0.6); drawCoin(c, clock * 4); }
      if (o.kind === 'sat') drawSatellite(c, clock, o.rot);
      c.restore();
    }
    // plane, stuntman, wing in front of him
    const planeOn = S.planeX > cam.x - 420 && S.planeX < cam.x + viewW + 420 && FF.PLANE_Y > y0;
    if (planeOn) { c.save(); c.translate(S.planeX, S.planeY); drawPlane(c, clock); c.restore(); }
    if (S.phase === 'fall' && S.vy > 250) speedLines();
    if (S.showGuy && S.phase !== 'space') {
      c.save(); c.translate(S.x, S.y); c.rotate(S.rot); c.scale(S.scale, S.scale);
      drawGuy(c, S.pose, clock, S.phase === 'fall' && S.vy > 0);
      c.restore();
    }
    if (planeOn) { c.save(); c.translate(S.planeX, S.planeY); drawWing(c, clock, S.engineShake); c.restore(); }
    if (S.birdOn) { c.save(); c.translate(S.birdX, S.birdY); drawBird(c, clock, true, 1.15); c.restore(); }
    particles();
    // near parallax layer in front
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (cam.y < G - 900) for (const d of S.decor) if (d.z > 0.7) decor(d, viewW, viewH);
    worldTransform();
    counter();
    labels();
    // overlays in screen space
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (S.flash > 0) { c.fillStyle = `rgba(255,250,210,${S.flash * 0.6})`; c.fillRect(0, 0, W, H); }
    if (S.space > 0) drawSpace();
    if (S.banner && S.phase === 'land') banner(S.banner.title, S.banner.sub, S.banner.t);
    if (S.phase === 'result' || S.phase === 'over') result();
    if (S.phase === 'idle') banner('FREIFALL', 'Einsatz wählen und springen', 9, 0.72, 'mint');
  }

  function decor(d, viewW, viewH) {
    const sx = (d.x - cam.x * d.z) * scale, sy = (d.y - cam.y * d.z) * scale;
    if (sy < -200 || sy > H + 200) return;
    d.x += d.vx * 0.016;
    if (d.x < -260) d.x = W_WORLD + 240; else if (d.x > W_WORLD + 260) d.x = -240;
    c.save(); c.translate(sx, sy); c.scale(scale, scale);
    if (d.kind === 'cloud') cloud(c, 0, 0, d.w, { alpha: d.z > 0.7 ? 0.32 : d.a, shade: d.z > 0.7 ? '#dbe8fa' : '#e4eefc' });
    else if (d.kind === 'bird') { c.globalAlpha = 0.7; c.scale(0.35, 0.35); drawBird(c, clock + d.ph, d.vx < 0); }
    else if (d.kind === 'sat') { c.globalAlpha = 0.5 + d.z * 0.3; c.scale(0.4 * d.z + 0.2, 0.4 * d.z + 0.2); drawSatellite(c, clock + d.ph); }
    else { const tw = 0.5 + 0.5 * Math.sin(clock * 3 + d.ph); c.fillStyle = `rgba(255,255,255,${0.3 + tw * 0.6})`; c.beginPath(); c.arc(0, 0, 1 + d.z * 2, 0, 7); c.fill(); }
    c.restore();
  }
  function speedLines() {
    c.save(); c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const ox = ((i * 97) % 180) - 90, oy = 150 - ((i * 61 + clock * 900) % 300);
      c.lineWidth = 1.5 + (i % 3); c.beginPath(); c.moveTo(S.x + ox, S.y + oy); c.lineTo(S.x + ox, S.y + oy + 26 + (i % 4) * 8); c.stroke();
    }
    c.restore();
  }
  function particles() {
    for (const p of S.parts) {
      c.save(); c.globalAlpha = clamp((p.life / p.max) * 1.8, 0, 1); c.translate(p.x, p.y); c.rotate(p.rot);
      if (p.kind === 'bill') { rr(c, -9, -5, 18, 10, 1.5); ink(c, '#4cbf68', 1.2); c.fillStyle = '#c8f5c8'; c.beginPath(); c.arc(0, 0, 2.6, 0, 7); c.fill(); }
      else if (p.kind === 'feather') { c.beginPath(); c.ellipse(0, 0, 8, 3, 0, 0, 7); ink(c, p.color, 1); }
      else if (p.kind === 'glass') { c.beginPath(); c.moveTo(0, -p.size); c.lineTo(p.size, p.size); c.lineTo(-p.size, p.size * 0.6); c.closePath(); c.fillStyle = p.color; c.fill(); c.strokeStyle = 'rgba(27,20,51,.4)'; c.lineWidth = 1; c.stroke(); }
      else if (p.kind === 'debris') { c.beginPath(); c.rect(-p.size, -p.size, p.size * 2, p.size * 1.4); ink(c, p.color, 1.2); }
      else if (p.kind === 'shred') { c.beginPath(); c.moveTo(-p.size, 0); c.quadraticCurveTo(0, -p.size, p.size, 0); c.lineWidth = 3; c.strokeStyle = p.color; c.stroke(); }
      else if (p.kind === 'smoke' || p.kind === 'puff' || p.kind === 'dust') { c.globalAlpha *= 0.7; c.fillStyle = p.color; c.beginPath(); c.arc(0, 0, p.size, 0, 7); c.fill(); }
      else { c.fillStyle = p.color; sparkle(c, 0, 0, p.size * 1.2); }
      c.restore();
    }
  }
  const ts = () => clamp(1 / scale, 1, 1.7); // keep text readable on small screens
  function counter() {
    if (!S.fall || !S.showGuy || S.fall.accident) return;
    if (['intro', 'space', 'acc-engine', 'acc-bird', 'hole-in'].includes(S.phase)) return;
    const txt = fmtMoney(ffPay(S.bet, S.mb));
    const k = ts() * (1 + S.pulse * 0.25);
    c.save(); c.translate(S.x, S.y + FEET + 26 * ts()); c.scale(k, k);
    c.font = '900 17px Unbounded, Manrope, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const w = c.measureText(txt).width + 26;
    rr(c, -w / 2, -15, w, 30, 15); ink(c, 'rgba(18,14,40,.88)', 2.5);
    rr(c, -w / 2 + 3, -12, w - 6, 24, 12); c.strokeStyle = 'rgba(255,200,87,.85)'; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = vgrad(c, -9, 9, ['#fff7c9', '#ffd23f', '#f59a00']); c.fillText(txt, 0, 1);
    c.restore();
  }
  function labels() {
    for (const l of S.labels) {
      const age = l.max - l.life;
      c.save(); c.globalAlpha = clamp((l.life / l.max) * 2.2, 0, 1);
      c.translate(l.x, l.y); const s = ts() * backOut(age / 0.3); c.scale(s, s);
      gameText(c, l.text, 0, 0, l.size, l.fill);
      c.restore();
    }
  }
  function banner(title, sub, t, yk = null, subFill = 'gold') {
    const fs = clamp(W / 17, 20, 46);
    if (yk === null) {
      const gy = (S.y - cam.y) * scale; // stuntman on screen
      yk = S.fall && S.fall.accident ? 0.7 : gy < H * 0.5 ? 0.68 : 0.17;
    }
    const s = backOut(t / 0.45);
    c.save(); c.translate(W / 2, H * yk); c.scale(s, s);
    gameText(c, title, 0, 0, fs, '#ffffff');
    gameText(c, sub, 0, fs * 1.25, fs * 0.82, subFill);
    c.restore();
  }
  function result() {
    const f = S.fall;
    if (!f) return;
    const pay = ffPay(S.bet, f.end.mb);
    const t = S.phase === 'result' ? S.t : 9;
    if (f.accident) banner('UNFALL!', f.accident === 'engine' ? 'Ins Triebwerk gesaugt' : 'Vom Vogel geschnappt', t, null, 'red');
    else banner(f.end.type === 'cloud' ? 'AUF DER WOLKE!' : 'ENDGEWINN', fmtMoney(pay), t);
  }
  function drawSpace() {
    c.save(); c.globalAlpha = S.space;
    const g = c.createRadialGradient(W / 2, H * 0.45, 10, W / 2, H / 2, Math.max(W, H) * 0.75);
    g.addColorStop(0, '#3a1a7a'); g.addColorStop(0.5, '#150a35'); g.addColorStop(1, '#04020c');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 120; i++) {
      const x = ((i * 977) % 1000) / 1000 * W, y = ((i * 613) % 1000) / 1000 * H, tw = 0.5 + 0.5 * Math.sin(clock * 3 + i);
      c.fillStyle = `rgba(255,255,255,${0.25 + tw * 0.6})`; c.fillRect(x, y, 1.6 + (i % 3) * 0.6, 1.6 + (i % 3) * 0.6);
    }
    const k = Math.min(1.5, Math.min(W, H) / 420);
    c.translate(W / 2, H * 0.42); c.scale(k, k);
    c.save(); c.scale(2.1, 2.1); drawHole(c, clock * 1.4, 40); c.restore();
    c.save(); c.translate(Math.cos(clock * 1.1) * 30, Math.sin(clock * 1.4) * 14); c.rotate(clock * 2.2); c.scale(1.4, 1.4); drawGuy(c, 'flail', clock); c.restore();
    c.save(); c.translate(Math.sin(clock * 1.2) * 150, -130 + Math.cos(clock * 2) * 10); drawUfo(c, clock); c.restore();
    c.restore();
    c.save(); c.globalAlpha = S.space;
    const fs = clamp(W / 15, 24, 52);
    gameText(c, 'SCHWARZES LOCH', W / 2, H * 0.12, fs * 0.55, '#d9c8ff');
    const pop = 1 + (S.holePop || 0) * 0.08;
    c.save(); c.translate(W / 2, H * 0.76); c.scale(pop, pop);
    gameText(c, '×' + (S.holeShown / 100).toFixed(2).replace('.', ','), 0, 0, fs * 1.3, 'gold');
    c.restore();
    gameText(c, 'Gewinn: ' + fmtMoney(ffPay(S.bet, S.mb)), W / 2, H * 0.88, fs * 0.5, '#ffffff');
    c.restore();
  }

  // ---------------------------------------------------------------- loop
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    update(dt);
    render();
    raf = requestAnimationFrame(frame);
  }
  function start() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  start();

  return {
    play,
    get busy() { return S.phase !== 'idle' && S.phase !== 'over'; },
    setTurbo(on) { if (S.resolve) S.speed = on ? 2.2 : 1; },
    skip() { if (S.resolve) finish(); },
    destroy() { cancelAnimationFrame(raf); raf = 0; ro.disconnect(); if (S.resolve) finish(); },
  };
}
