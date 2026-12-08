// Canvas scene for Freifall: sky, plane, stuntman, everything he meets on
// the way down and the landing zones. It only replays a fall the server
// decided (see freefall-engine.js); nothing here changes the result.
import { FF, FF_EFFECT, FF_ZONES, rng, counterAt, landingY, ffPay } from './freefall-engine.js';
import { fmtMoney } from './ui.js';
import { sfx } from './sound.js';

const W_WORLD = 800;
const DOOR_X = 250;
const FEET = 30;          // from body centre to the soles
const VIEW = 560;         // world px that should fit both ways
const FALL_V = 330;       // px per second at normal speed
const ZONE_X = { tramp: 70, truck: 205, tower: 420, dome: 640 };
const GRASS_X = [318, 528, 765];

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

function mixColor(a, b, t) {
  const pa = a.match(/\w\w/g).map((x) => parseInt(x, 16));
  const pb = b.match(/\w\w/g).map((x) => parseInt(x, 16));
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(',')})`;
}

// ---------------------------------------------------------------- drawing helpers
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

function puff(c, x, y, w, color, alpha = 1) {
  c.save();
  c.globalAlpha = alpha;
  c.fillStyle = color;
  const s = w / 120;
  c.beginPath();
  c.arc(x - 34 * s, y + 4 * s, 26 * s, 0, 7);
  c.arc(x - 6 * s, y - 14 * s, 34 * s, 0, 7);
  c.arc(x + 28 * s, y - 2 * s, 28 * s, 0, 7);
  c.arc(x + 48 * s, y + 10 * s, 18 * s, 0, 7);
  c.rect(x - 58 * s, y + 4 * s, 112 * s, 24 * s);
  c.fill();
  c.restore();
}

// The stuntman: red jumpsuit, white helmet with a red stripe, mint goggles.
function drawGuy(c, pose, t) {
  const sw = Math.sin(t * 13), sw2 = Math.cos(t * 11);
  let arms, legs;
  if (pose === 'fall') {
    arms = [[-8, -6, -19, -13 + sw * 3, -27, -22 + sw * 4], [8, -6, 19, -13 - sw * 3, 27, -22 - sw * 4]];
    legs = [[-5, 10, -12, 19, -16, 28 + sw2 * 2], [5, 10, 12, 19, 16, 28 - sw2 * 2]];
  } else if (pose === 'cheer') {
    arms = [[-8, -6, -15, -18, -14, -31 + sw * 1.5], [8, -6, 15, -18, 14, -31 - sw * 1.5]];
    legs = [[-5, 10, -7, 20, -8, 30], [5, 10, 7, 20, 8, 30]];
  } else if (pose === 'sit') {
    arms = [[-8, -6, -16, 2, -20, 8], [8, -6, 16, 2, 20, 8]];
    legs = [[-5, 10, -16, 12, -20, 24], [5, 10, 16, 12, 20, 24]];
  } else if (pose === 'flail') {
    arms = [[-8, -6, -20, -20 + sw * 8, -24, -32 + sw * 6], [8, -6, 22, -16 - sw * 8, 26, -30 - sw * 6]];
    legs = [[-5, 10, -14, 18 + sw2 * 4, -18, 26], [5, 10, 14, 18 - sw2 * 4, 18, 26]];
  } else { // stand, with a little wave
    arms = [[-8, -6, -13, 4, -14, 14], [8, -6, 16, -10, 20 + sw * 2, -22]];
    legs = [[-5, 10, -6, 20, -7, 30], [5, 10, 6, 20, 7, 30]];
  }
  c.lineCap = 'round'; c.lineJoin = 'round';
  const limb = (p, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[2], p[3]); c.lineTo(p[4], p[5]); c.stroke(); };
  for (const l of legs) { limb(l, '#b81d33', 7.5); c.fillStyle = '#23263a'; c.beginPath(); c.arc(l[4], l[5], 4.6, 0, 7); c.fill(); }
  for (const a of arms) { limb(a, '#d62839', 6.5); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(a[4], a[5], 3.8, 0, 7); c.fill(); }
  // body
  c.fillStyle = '#d62839'; rr(c, -10, -12, 20, 26, 8); c.fill();
  c.fillStyle = '#ffd23f'; c.fillRect(-10, 6, 20, 3.5);
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, -10); c.lineTo(0, 5); c.stroke();
  // head + helmet
  c.fillStyle = '#f1c29a'; c.beginPath(); c.arc(0, -21, 9.5, 0, 7); c.fill();
  c.fillStyle = '#f7f8ff'; c.beginPath(); c.arc(0, -23, 10.5, Math.PI * 1.02, Math.PI * 1.98); c.lineTo(10.5, -20); c.lineTo(-10.5, -20); c.fill();
  c.fillStyle = '#d62839'; c.fillRect(-2.2, -33.4, 4.4, 13);
  c.fillStyle = '#3df5b2'; rr(c, -8.5, -22.5, 17, 6, 3); c.fill();
  c.fillStyle = 'rgba(255,255,255,.7)'; c.fillRect(-6, -21.5, 3, 2);
  c.strokeStyle = '#7a3b2a'; c.lineWidth = 1.5; c.beginPath();
  if (pose === 'flail') c.arc(0, -12.5, 2.4, 0, 7); else c.arc(0, -15, 3.2, 0.2, Math.PI - 0.2);
  c.stroke();
}

// Plane, drawn around the door sill at (0, 0). It flies to the right.
function drawPlane(c, t) {
  c.save();
  // tail
  c.fillStyle = '#e9edf8';
  c.beginPath(); c.moveTo(-205, -40); c.lineTo(-250, -150); c.lineTo(-208, -150); c.lineTo(-150, -60); c.closePath(); c.fill();
  c.fillStyle = '#3df5b2'; c.beginPath(); c.moveTo(-240, -140); c.lineTo(-212, -140); c.lineTo(-196, -112); c.lineTo(-228, -112); c.closePath(); c.fill();
  // far wing
  c.fillStyle = '#c6cde0'; c.beginPath(); c.moveTo(30, -50); c.lineTo(150, -50); c.lineTo(70, -96); c.lineTo(40, -96); c.closePath(); c.fill();
  // fuselage
  const g = c.createLinearGradient(0, -80, 0, 8);
  g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#cfd6e8');
  c.fillStyle = g;
  c.beginPath(); c.moveTo(-230, -70); c.lineTo(210, -78); c.quadraticCurveTo(300, -60, 290, -26); c.quadraticCurveTo(280, 6, 210, 6); c.lineTo(-170, 6); c.quadraticCurveTo(-230, 0, -240, -40); c.closePath(); c.fill();
  c.fillStyle = '#3a3fa8'; c.fillRect(-225, -34, 470, 7);
  c.fillStyle = '#3df5b2'; c.fillRect(-225, -26, 470, 3);
  // cockpit + windows
  c.fillStyle = '#1b2340'; c.beginPath(); c.moveTo(244, -62); c.quadraticCurveTo(272, -58, 282, -44); c.lineTo(246, -46); c.closePath(); c.fill();
  c.fillStyle = '#5b6fa8';
  for (let x = -180; x <= 220; x += 26) if (x < -36 || x > 30) { rr(c, x, -58, 12, 15, 6); c.fill(); }
  c.font = '700 13px Unbounded, Manrope, sans-serif'; c.fillStyle = '#3a3fa8'; c.textAlign = 'left';
  c.fillText('LUMORA AIR', 70, -8);
  // door (open)
  c.fillStyle = '#1b2340'; rr(c, -17, -66, 34, 66, 6); c.fill();
  c.fillStyle = '#e9edf8'; rr(c, -50, -66, 30, 66, 6); c.fill();
  c.strokeStyle = '#aab3cc'; c.lineWidth = 2; rr(c, -50, -66, 30, 66, 6); c.stroke();
  c.restore();
}

function drawWingAndEngine(c, t) {
  c.save();
  // near wing, swept back towards the viewer, engine hanging below it
  c.fillStyle = '#c3cadd';
  c.beginPath(); c.moveTo(-10, -8); c.lineTo(110, -8); c.lineTo(40, 40); c.lineTo(-60, 40); c.closePath(); c.fill();
  c.fillStyle = '#aab3cc'; c.fillRect(-60, 36, 100, 5);
  c.fillStyle = '#8b94b0'; c.fillRect(70, 28, 8, 14);
  const g = c.createLinearGradient(0, 44, 0, 76);
  g.addColorStop(0, '#eef1f8'); g.addColorStop(1, '#b9c1d6');
  c.fillStyle = g; rr(c, 52, 44, 84, 32, 16); c.fill();
  c.fillStyle = '#3a3fa8'; c.fillRect(64, 44, 6, 32);
  c.fillStyle = '#1b2340'; c.beginPath(); c.ellipse(134, 60, 7, 14, 0, 0, 7); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.6;
  for (let i = 0; i < 3; i++) { const a = t * 30 + i * 2.1; c.beginPath(); c.moveTo(134, 60); c.lineTo(134 + Math.cos(a) * 3, 60 + Math.sin(a) * 12); c.stroke(); }
  c.restore();
}

function drawCoin(c, t) {
  const s = Math.abs(Math.cos(t * 3)) * 0.8 + 0.2;
  c.save(); c.scale(s, 1);
  c.fillStyle = '#b77a06'; c.beginPath(); c.arc(0, 0, 16, 0, 7); c.fill();
  c.fillStyle = '#ffc857'; c.beginPath(); c.arc(0, 0, 13, 0, 7); c.fill();
  c.fillStyle = '#9a6200'; c.font = '800 17px Manrope, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', 0, 1);
  c.restore();
}
function drawBalloon(c, t) {
  c.save(); c.rotate(Math.sin(t * 2) * 0.1);
  c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, 18); c.quadraticCurveTo(6, 30, 0, 42); c.stroke();
  const g = c.createRadialGradient(-5, -6, 2, 0, 0, 20); g.addColorStop(0, '#ff9db4'); g.addColorStop(1, '#e0244f');
  c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 15, 19, 0, 0, 7); c.fill();
  c.fillStyle = '#e0244f'; c.beginPath(); c.moveTo(-3, 18); c.lineTo(3, 18); c.lineTo(0, 22); c.fill();
  c.restore();
}
function drawSatellite(c, t) {
  c.save(); c.rotate(Math.sin(t * 0.8) * 0.4);
  c.fillStyle = '#2f5bd6'; c.fillRect(-46, -8, 28, 16); c.fillRect(18, -8, 28, 16);
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1;
  for (const x of [-39, -32, -25, 25, 32, 39]) { c.beginPath(); c.moveTo(x, -8); c.lineTo(x, 8); c.stroke(); }
  c.fillStyle = '#9aa3bf'; c.fillRect(-18, -2, 36, 4);
  c.fillStyle = '#d7dbe8'; rr(c, -12, -12, 24, 24, 4); c.fill();
  c.strokeStyle = '#d7dbe8'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -12); c.lineTo(0, -24); c.stroke();
  c.fillStyle = '#ff3d6e'; c.beginPath(); c.arc(0, -25, 3, 0, 7); c.fill();
  c.restore();
}
function drawStorm(c, t, hit) {
  puff(c, 0, 0, 150, hit ? '#2d3044' : '#4b4f66');
  puff(c, 6, -6, 120, '#5d6280', 0.8);
  const flick = Math.sin(t * 17) > 0.2 || hit;
  if (flick) {
    c.save(); c.fillStyle = '#ffe14a'; c.strokeStyle = '#fff6b0'; c.lineWidth = 1.5;
    c.beginPath(); c.moveTo(-6, 18); c.lineTo(10, 18); c.lineTo(0, 36); c.lineTo(12, 36); c.lineTo(-10, 66); c.lineTo(-2, 42); c.lineTo(-12, 42); c.closePath(); c.fill(); c.stroke();
    c.restore();
  }
  c.fillStyle = '#20222f';
  c.beginPath(); c.arc(-14, 2, 3.5, 0, 7); c.arc(14, 2, 3.5, 0, 7); c.fill();
  c.strokeStyle = '#20222f'; c.lineWidth = 2.4;
  c.beginPath(); c.moveTo(-21, -6); c.lineTo(-9, -2); c.moveTo(21, -6); c.lineTo(9, -2); c.stroke();
}
function drawHole(c, t, r = 36) {
  c.save();
  for (let i = 0; i < 4; i++) {
    c.strokeStyle = ['#ff9a3d', '#ff3d6e', '#7c5cff', '#ffc857'][i];
    c.globalAlpha = 0.85 - i * 0.15;
    c.lineWidth = 5 - i;
    c.beginPath(); c.ellipse(0, 0, r + 10 + i * 6, (r + 10 + i * 6) * 0.42, t * (1.6 + i * 0.4), 0, Math.PI * 1.4); c.stroke();
  }
  c.globalAlpha = 1;
  const g = c.createRadialGradient(0, 0, 4, 0, 0, r);
  g.addColorStop(0, '#000'); g.addColorStop(0.75, '#0b0618'); g.addColorStop(1, 'rgba(124,92,255,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
  c.restore();
}
function drawBird(c, t, flip = false) {
  c.save(); if (flip) c.scale(-1, 1);
  const f = Math.sin(t * 14);
  c.fillStyle = '#5a3b22';
  c.beginPath(); c.ellipse(0, 0, 30, 13, 0, 0, 7); c.fill();
  c.beginPath(); c.moveTo(-6, -4); c.lineTo(-40, -30 - f * 22); c.lineTo(18, -6); c.fill();
  c.beginPath(); c.moveTo(-6, 2); c.lineTo(-34, 22 + f * 14); c.lineTo(14, 4); c.fill();
  c.beginPath(); c.moveTo(-28, -2); c.lineTo(-48, -10); c.lineTo(-48, 8); c.fill();
  c.fillStyle = '#f3efe6'; c.beginPath(); c.arc(28, -6, 11, 0, 7); c.fill();
  c.fillStyle = '#ffb300'; c.beginPath(); c.moveTo(36, -9); c.lineTo(48, -4); c.lineTo(36, 0); c.fill();
  c.fillStyle = '#111'; c.beginPath(); c.arc(31, -8, 2, 0, 7); c.fill();
  c.restore();
}

// ---------------------------------------------------------------- ground
function drawGround(c, t, S) {
  const G = FF.GROUND;
  // skyline far away
  c.fillStyle = 'rgba(70,110,170,.35)';
  for (let i = 0; i < 18; i++) { const x = -60 + i * 52, h = 90 + ((i * 53) % 120); c.fillRect(x, G - h, 44, h); }
  // grass
  const g = c.createLinearGradient(0, G, 0, G + 300);
  g.addColorStop(0, '#4fc35e'); g.addColorStop(1, '#1f6b34');
  c.fillStyle = g; c.fillRect(-400, G, W_WORLD + 800, 600);
  c.fillStyle = 'rgba(255,255,255,.08)';
  for (let x = -400; x < W_WORLD + 400; x += 60) c.fillRect(x, G, 30, 600);
  // trampoline (golden)
  {
    const x = ZONE_X.tramp, y = G - 40;
    const sag = S.trampSag || 0;
    c.strokeStyle = '#a77a12'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(x - 34, y); c.lineTo(x - 40, G); c.moveTo(x + 34, y); c.lineTo(x + 40, G); c.stroke();
    c.fillStyle = '#1d1a2e'; c.beginPath(); c.moveTo(x - 40, y); c.quadraticCurveTo(x, y + sag * 2, x + 40, y); c.lineTo(x + 40, y + 6); c.quadraticCurveTo(x, y + 6 + sag * 2, x - 40, y + 6); c.fill();
    c.fillStyle = '#ffc857'; rr(c, x - 46, y - 5, 92, 9, 4); c.fill();
  }
  // delivery truck
  {
    const x = ZONE_X.truck, base = G, bounce = S.truckBounce || 0;
    c.save(); c.translate(x, base - bounce);
    c.fillStyle = '#f4f6fb'; rr(c, -70, -86, 92, 70, 6); c.fill();
    c.fillStyle = '#3df5b2'; c.fillRect(-70, -40, 92, 8);
    c.fillStyle = '#7c5cff'; rr(c, 22, -64, 50, 48, 8); c.fill();
    c.fillStyle = S.truckBroken ? '#c9e7ff' : '#8fd3ff'; c.beginPath(); c.moveTo(28, -62); c.lineTo(58, -62); c.lineTo(70, -40); c.lineTo(28, -40); c.closePath(); c.fill();
    if (S.truckBroken) {
      c.strokeStyle = '#fff'; c.lineWidth = 1.4; c.beginPath();
      c.moveTo(46, -52); c.lineTo(34, -60); c.moveTo(46, -52); c.lineTo(66, -44); c.moveTo(46, -52); c.lineTo(40, -41); c.moveTo(46, -52); c.lineTo(56, -61); c.stroke();
    }
    c.fillStyle = '#23263a';
    for (const wx of [-46, 46]) { c.beginPath(); c.arc(wx, -14, 13, 0, 7); c.fill(); c.fillStyle = '#9aa3bf'; c.beginPath(); c.arc(wx, -14, 5, 0, 7); c.fill(); c.fillStyle = '#23263a'; }
    c.restore();
  }
  // skyscraper
  {
    const x = ZONE_X.tower, top = G - 470;
    const gg = c.createLinearGradient(x - 60, 0, x + 60, 0);
    gg.addColorStop(0, '#2b3d6b'); gg.addColorStop(0.5, '#4a6bb0'); gg.addColorStop(1, '#22325a');
    c.fillStyle = gg; c.fillRect(x - 58, top, 116, 470);
    c.fillStyle = 'rgba(255,220,130,.75)';
    for (let yy = top + 20; yy < G - 20; yy += 26) for (let xx = x - 48; xx < x + 48; xx += 20) if (((xx * 7 + yy * 3) | 0) % 5) c.fillRect(xx, yy, 11, 14);
    c.fillStyle = '#ffc857'; c.fillRect(x - 64, top - 8, 128, 10);
    c.fillStyle = '#ffd77e'; c.fillRect(x - 6, top - 46, 4, 38);
    if (S.towerBroken) {
      c.fillStyle = '#1b2340'; c.beginPath(); c.moveTo(x - 26, top - 8); c.lineTo(x + 22, top - 8); c.lineTo(x + 12, top + 18); c.lineTo(x - 18, top + 14); c.closePath(); c.fill();
    }
    c.fillStyle = '#ffc857'; c.font = '800 13px Unbounded, Manrope, sans-serif'; c.textAlign = 'center';
    c.fillText('×50', x, top + 44);
  }
  // golden dome building
  {
    const x = ZONE_X.dome, top = G - 150;
    c.fillStyle = '#f4f1e8'; c.fillRect(x - 78, G - 82, 156, 82);
    c.fillStyle = '#d9d3c2'; for (let i = -64; i <= 64; i += 32) c.fillRect(x + i - 5, G - 78, 10, 78);
    c.fillStyle = '#f4f1e8'; c.fillRect(x - 86, G - 92, 172, 12);
    const dg = c.createLinearGradient(x - 60, top, x + 60, top + 60);
    dg.addColorStop(0, '#fff1b8'); dg.addColorStop(0.5, '#ffc857'); dg.addColorStop(1, '#b77a06');
    c.fillStyle = dg; c.beginPath(); c.ellipse(x, G - 92, 58, 58, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#ffc857'; c.beginPath(); c.arc(x, top - 2, 6, 0, 7); c.fill();
    c.fillStyle = '#b77a06'; c.font = '800 12px Unbounded, Manrope, sans-serif'; c.textAlign = 'center';
    c.fillText('5.000×', x, G - 54);
  }
  c.fillStyle = '#ffc857'; c.font = '800 12px Unbounded, Manrope, sans-serif'; c.textAlign = 'center';
  c.fillText('×100', ZONE_X.tramp, G - 58);
  c.fillStyle = '#3a3fa8'; c.fillText('×5', ZONE_X.truck - 24, G - 54);
}

// ---------------------------------------------------------------- scene
export function createFreefallScene(canvas) {
  const c = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, scale = 1;
  let raf = 0, last = 0, clock = 0;
  let cam = { x: 0, y: 0 };
  const S = {
    phase: 'idle', t: 0, fall: null, bet: 0, speed: 1, x: DOOR_X, y: FF.PLANE_Y - FEET, rot: 0, pose: 'stand',
    planeX: DOOR_X, planeY: FF.PLANE_Y, evI: 0, used: new Set(), parts: [], labels: [], shake: 0, flash: 0,
    mb: 0, showGuy: true, banner: null, space: 0, holeK: 0, holeFrom: 0, holeTo: 0, path: null, decor: [], endX: 0,
    flipT: 1, flipDir: 1, vy: 0, resolve: null, zoneFrom: 0, birdX: 0, birdY: 0, birdOn: false, guyScale: 1,
  };

  function resize() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = Math.max(1, r.width); H = Math.max(1, r.height);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    scale = Math.min(W / VIEW, H / VIEW);
  }
  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  resize();

  function makeWorld(seed, chaos) {
    const r = rng((seed ^ 0x5bd1e995) >>> 0);
    const a1 = r() * 6.28, a2 = r() * 6.28, f1 = 700 + r() * 500, f2 = 260 + r() * 200, A1 = 150 + r() * 80, A2 = 30 + r() * 30;
    const base = (y) => 400 + A1 * Math.sin(y / f1 + a1) + A2 * Math.sin(y / f2 + a2);
    S.path = base;
    S.decor = [];
    for (let i = 0; i < 46; i++) {
      const y = r() * (FF.GROUND - 300);
      let x = -120 + r() * (W_WORLD + 240);
      if (Math.abs(x - base(y)) < 130) x += x < base(y) ? -140 : 140;
      S.decor.push({ y, x, w: 70 + r() * 110, a: 0.35 + r() * 0.45, kind: chaos ? (r() < 0.4 ? 'sat' : 'star') : (r() < 0.12 ? 'bird' : 'cloud'), ph: r() * 6 });
    }
  }
  makeWorld(1, false);

  // x of the stuntman at fall height y (blends from the door and towards the landing spot)
  function guyX(y) {
    const f = S.fall;
    let x = S.path(y);
    x = lerp(DOOR_X + 46, x, smooth((y - FF.PLANE_Y) / 700));
    if (f && f.end.type === 'ground') x = lerp(x, S.endX, smooth((y - (f.end.y - 1500)) / 1300));
    return x;
  }
  const evX = (ev) => guyX(ev.y);

  function label(text, color, size = 18, x = S.x, y = S.y - 54) { S.labels.push({ text, color, size, x, y, life: 1.3, max: 1.3 }); }
  function burst(x, y, n, kind, colors, spd = 220) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = spd * (0.3 + Math.random());
      S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.8 + Math.random() * 0.7, max: 1.5, kind, color: colors[i % colors.length], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, size: 3 + Math.random() * 4 });
    }
  }
  function setPhase(p) { S.phase = p; S.t = 0; }

  // ---------------------------------------------------------------- public
  function play(fall, bet, { turbo = false } = {}) {
    return new Promise((resolve) => {
      S.fall = fall; S.bet = bet; S.speed = turbo ? 2.2 : 1; S.resolve = resolve;
      makeWorld(fall.seed || Math.floor(Math.random() * 2 ** 31), fall.mode === 'chaos');
      S.evI = 0; S.used = new Set(); S.parts = []; S.labels = []; S.mb = 0; S.banner = null; S.space = 0;
      S.showGuy = true; S.rot = 0; S.flipT = 1; S.guyScale = 1; S.pose = 'stand'; S.birdOn = false;
      S.truckBroken = false; S.towerBroken = false; S.truckBounce = 0; S.trampSag = 0;
      S.planeX = -420; S.planeY = FF.PLANE_Y; S.x = S.planeX; S.y = FF.PLANE_Y - FEET;
      if (fall.end.type === 'ground') {
        const z = fall.end.zone;
        // on the truck he goes through the windscreen of the cab
        S.endX = z === 'grass' ? GRASS_X[Math.floor(rng(fall.end.c >>> 0)() * GRASS_X.length)] : z === 'truck' ? ZONE_X.truck + 46 : ZONE_X[z];
      }
      cam.y = 0;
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
  function update(dt) {
    clock += dt;
    const sp = S.speed;
    S.t += dt * sp;
    const f = S.fall;
    const ph = S.phase;
    if (ph === 'idle' || ph === 'over') {
      if (ph === 'idle') { S.planeX = DOOR_X; S.x = DOOR_X; S.y = FF.PLANE_Y - FEET + Math.sin(clock * 2) * 1.5; S.planeY = FF.PLANE_Y + Math.sin(clock * 2) * 1.5; }
    } else if (ph === 'intro') {
      S.planeX = lerp(-420, DOOR_X, ease(S.t / 0.9));
      S.x = S.planeX; S.y = FF.PLANE_Y - FEET;
      if (S.t >= 0.9) setPhase('door');
    } else if (ph === 'door') {
      S.x = DOOR_X; S.pose = 'stand';
      if (S.t >= 0.45) {
        if (f.accident) { setPhase('acc-' + f.accident); S.pose = 'flail'; }
        else { setPhase('jump'); sfx.click(); }
      }
    } else if (ph === 'acc-engine') {
      // sucked along the wing into the engine, money comes out the back
      const p = S.t / 1.0;
      if (p < 1) {
        S.x = lerp(DOOR_X, DOOR_X + 140, ease(p)); S.y = lerp(FF.PLANE_Y - FEET, FF.PLANE_Y + 50, ease(p));
        S.rot = p * 8; S.guyScale = 1 - 0.6 * smooth((p - 0.6) / 0.4);
      } else if (!S.engineDone) {
        S.engineDone = true; S.showGuy = false; S.shake = 0.5;
        label('UNFALL!', '#ff6b86', 26, DOOR_X + 60, FF.PLANE_Y - 90);
      }
      if (p > 1 && p < 2.4 && Math.random() < 0.7) {
        S.parts.push({ x: DOOR_X + 52, y: FF.PLANE_Y + 60, vx: -160 - Math.random() * 140, vy: (Math.random() - 0.5) * 80, life: 1.4, max: 1.4, kind: 'bill', color: '#4caf50', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, size: 8 });
      }
      if (S.t >= 2.6) { S.engineDone = false; setPhase('result'); }
    } else if (ph === 'acc-bird') {
      const p = S.t;
      if (p < 0.8) {
        const k = ease(p / 0.8);
        S.birdX = lerp(DOOR_X + 420, DOOR_X + 8, k); S.birdY = lerp(FF.PLANE_Y - 260, FF.PLANE_Y - 70, k); S.birdOn = true;
      } else {
        const k = (p - 0.8) / 1.3;
        S.birdX = lerp(DOOR_X + 8, DOOR_X - 420, ease(k)); S.birdY = lerp(FF.PLANE_Y - 70, FF.PLANE_Y - 420, k * k);
        S.x = S.birdX - 2; S.y = S.birdY + 42; S.rot = Math.sin(clock * 8) * 0.3;
        if (!S.grabbed) { S.grabbed = true; burst(DOOR_X, FF.PLANE_Y - 50, 14, 'feather', ['#5a3b22', '#f3efe6']); label('UNFALL!', '#ff6b86', 26, DOOR_X + 40, FF.PLANE_Y - 120); }
      }
      if (p >= 2.3) { S.grabbed = false; S.birdOn = false; setPhase('result'); }
    } else if (ph === 'jump') {
      const p = clamp(S.t / 0.45, 0, 1);
      S.x = DOOR_X + 46 * p; S.y = FF.PLANE_Y - FEET - 34 * Math.sin(Math.PI * p) + 30 * p;
      S.pose = 'fall'; S.rot = 0.4 * p;
      S.planeX = DOOR_X + S.t * 90;
      if (p >= 1) { setPhase('fall'); S.vy = 140; }
    } else if (ph === 'fall') {
      S.planeX += dt * sp * 160;
      S.vy = Math.min(FALL_V, S.vy + 520 * dt);
      let ny = S.y + S.vy * dt * sp;
      const ev = f.events[S.evI];
      const endY = f.end.type === 'cloud' ? f.end.y - 22 - FEET : f.end.y - FEET;
      if (ev && ny + FEET >= ev.y) {
        S.y = ev.y - FEET;
        hit(ev, S.evI);
        S.evI++;
      } else if (!ev && ny >= endY) {
        S.y = endY; land();
      } else S.y = ny;
      S.x = guyX(S.y + FEET);
      if (S.flipT < 1) { S.flipT = Math.min(1, S.flipT + dt * sp / 0.6); S.rot = S.flipDir * Math.PI * 2 * ease(S.flipT); }
      else S.rot = lerp(S.rot, Math.sin(clock * 1.6) * 0.15, 0.1);
      if (S.phase === 'fall') S.mb = counterAt(f, S.y + FEET);
    } else if (ph === 'zap') {
      S.rot = Math.sin(S.t * 60) * 0.2;
      if (S.t >= 0.55) setPhase('fall');
    } else if (ph === 'hole-in') {
      const p = S.t / 0.55;
      S.guyScale = 1 - 0.85 * ease(p); S.rot += dt * sp * 14;
      if (p >= 1) { setPhase('space'); S.space = 0; }
    } else if (ph === 'space') {
      S.space = Math.min(1, S.space + dt * sp * 3);
      const p = clamp((S.t - 0.3) / 1.3, 0, 1);
      S.holeShown = 100 + Math.round((S.holeK - 100) * ease(p));
      S.mb = Math.round(lerp(S.holeFrom, S.holeTo, ease(p)));
      if (S.t >= 2.3) setPhase('hole-out');
    } else if (ph === 'hole-out') {
      S.space = Math.max(0, 1 - S.t / 0.3);
      S.guyScale = lerp(0.15, 1, ease(S.t / 0.5)); S.rot += dt * sp * 10;
      if (S.t >= 0.5) { S.guyScale = 1; S.rot = 0; setPhase('fall'); }
    } else if (ph === 'stuck') {
      S.pose = 'sit'; S.rot = lerp(S.rot, 0, 0.2);
      if (S.t >= 1.0) setPhase('result');
    } else if (ph.startsWith('land-')) {
      landUpdate(ph.slice(5), dt * sp);
    } else if (ph === 'result') {
      if (S.t >= 1.6) finish();
    }
    // camera
    const viewH = H / scale, viewW = W / scale;
    let ty = S.y - viewH * 0.38;
    if (ph === 'intro' || ph === 'door' || ph === 'idle' || (S.fall && S.fall.accident)) ty = FF.PLANE_Y - viewH * 0.45;
    ty = clamp(ty, -200, FF.GROUND + 110 - viewH);
    cam.y = ph === 'intro' || ph === 'idle' ? ty : lerp(cam.y, ty, Math.min(1, dt * 7));
    if (ph === 'fall' && Math.abs(cam.y - ty) > viewH) cam.y = ty;
    if (viewW >= W_WORLD) cam.x = (W_WORLD - viewW) / 2;
    else cam.x = lerp(cam.x, clamp(S.x - viewW / 2, 0, W_WORLD - viewW), Math.min(1, dt * 5));
    // particles + labels
    for (const p of S.parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.kind === 'bill' || p.kind === 'feather' ? 60 : 420) * dt; p.rot += p.vr * dt; }
    S.parts = S.parts.filter((p) => p.life > 0);
    for (const l of S.labels) { l.life -= dt; l.y -= 30 * dt; }
    S.labels = S.labels.filter((l) => l.life > 0);
    S.shake = Math.max(0, S.shake - dt);
    S.flash = Math.max(0, S.flash - dt * 2.5);
  }

  function hit(ev, i) {
    S.used.add(i);
    const x = evX(ev), y = ev.y;
    if (ev.type === 'coin') { burst(x, y, 14, 'spark', ['#ffc857', '#fff1b8']); label('+2× EINSATZ', '#ffc857', 20); sfx.pin(1); }
    else if (ev.type === 'balloon') { burst(x, y, 10, 'spark', ['#ff5c8a', '#ffd0db']); label('PLOPP! +0,2×', '#ff9db4'); sfx.pin(0.6); S.vy *= 0.6; }
    else if (ev.type === 'satellite') { burst(x, y, 10, 'spark', ['#9aa3bf', '#2f5bd6']); label('SATELLIT! +0,2×', '#8ff0ff'); sfx.pin(0.6); S.vy *= 0.6; }
    else if (ev.type === 'flip') { S.flipT = 0; S.flipDir = ev.dir || 1; label(ev.dir < 0 ? 'RÜCKWÄRTSSALTO! +0,1×' : 'VORWÄRTSSALTO! +0,1×', '#3df5b2'); }
    else if (ev.type === 'storm') { S.flash = 1; S.shake = 0.4; label('BLITZ! ÷2', '#ff6b86', 22); setPhase('zap'); S.mb = ev.c; }
    else if (ev.type === 'hole') {
      const prev = i ? f().events[i - 1] : null;
      const prevY = prev ? prev.y : FF.PLANE_Y, prevC = prev ? prev.c : 0;
      S.holeFrom = Math.min(FF.CAP, prevC + (ev.y - prevY) * FF.GAIN);
      S.holeTo = ev.c; S.holeK = ev.k100; S.holeShown = 100;
      setPhase('hole-in');
    } else if (ev.type === 'cloud') {
      S.used.delete(i);
      S.y = ev.y - 22 - FEET; S.mb = ev.c;
      burst(x, y - 10, 10, 'dust', ['#ffffff', '#e6efff'], 120);
      label('FESTGEHANGEN!', '#ffffff', 20);
      setPhase('stuck');
    }
  }
  const f = () => S.fall;

  function land() {
    const z = S.fall.end.zone;
    S.mb = S.fall.end.c; S.zoneFrom = S.fall.end.c;
    setPhase('land-' + z);
    S.landed = false;
  }
  function landUpdate(z, dt) {
    const end = S.fall.end;
    const t = S.t;
    if (!S.landed) {
      S.landed = true;
      if (z === 'grass') { burst(S.x, end.y, 18, 'dust', ['#c9a76a', '#7fd17f'], 160); S.shake = 0.25; label('GELANDET!', '#ffffff', 22); }
      if (z === 'truck') { S.truckBroken = true; S.shake = 0.5; burst(S.x + 10, end.y, 26, 'glass', ['#c9e7ff', '#ffffff', '#8fd3ff'], 260); }
      if (z === 'tower') { S.towerBroken = true; S.shake = 0.7; S.showGuy = false; burst(S.x, end.y, 30, 'debris', ['#ffc857', '#4a6bb0', '#d9deec'], 280); }
      if (z === 'tramp') { S.trampSag = 14; }
      if (z === 'dome') { S.shake = 0.4; burst(S.x, end.y, 40, 'spark', ['#ffc857', '#fff1b8', '#ffffff'], 300); }
    }
    S.rot = lerp(S.rot, 0, 0.25);
    const stand = end.y - FEET;
    if (z === 'grass') {
      S.pose = t > 0.25 ? 'cheer' : 'sit'; S.y = stand;
      if (t >= 0.9) setPhase('result');
      return;
    }
    if (z === 'truck') { S.truckBounce = Math.max(0, Math.sin(t * 18) * 6 * (1 - t)); S.pose = t > 0.5 ? 'cheer' : 'sit'; S.y = stand; }
    if (z === 'tower') { S.pose = 'cheer'; S.y = stand; if (t > 0.5) S.showGuy = true; }
    if (z === 'tramp') {
      const p = clamp(t / 1.1, 0, 1);
      S.y = stand - 190 * Math.sin(Math.PI * p); S.trampSag = 14 * (1 - p);
      S.pose = p < 1 ? 'fall' : 'cheer'; if (p < 1) S.rot = Math.PI * 2 * p;
    }
    if (z === 'dome') { S.pose = 'cheer'; S.y = stand; if (Math.random() < 0.3) burst(S.x + (Math.random() - 0.5) * 120, end.y + 10, 1, 'spark', ['#ffc857', '#ffffff'], 160); }
    const Z = FF_ZONES[z];
    if (!S.banner && t > 0.3) {
      S.banner = { title: z === 'truck' ? 'SCHEIBE KAPUTT!' : z === 'tower' ? 'HOCHHAUS-TREFFER!' : z === 'tramp' ? 'GOLDENES TRAMPOLIN!' : 'GOLDENE KUPPEL!', sub: Z.flat ? 'JACKPOT 5.000×' : `BONUS ×${Z.mult}`, t: 0 };
      sfx.land(Z.flat ? 100 : Z.mult);
    }
    const p = clamp((t - 0.6) / 1.2, 0, 1);
    S.mb = Math.round(lerp(S.zoneFrom, end.mb, ease(p)));
    if (t >= 2.4) setPhase('result');
  }

  // ---------------------------------------------------------------- render
  function toScreen() {
    const sx = (Math.random() - 0.5) * 14 * S.shake, sy = (Math.random() - 0.5) * 14 * S.shake;
    c.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (sx - cam.x * scale), dpr * (sy - cam.y * scale));
  }
  function render() {
    const viewH = H / scale, viewW = W / scale;
    const chaos = S.fall && S.fall.mode === 'chaos';
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    // sky by altitude
    const k0 = clamp(cam.y / FF.GROUND, 0, 1), k1 = clamp((cam.y + viewH) / FF.GROUND, 0, 1);
    const top = chaos ? '2a1d5c' : '2c62c4', bot = chaos ? '8a6fd6' : 'a9ddff';
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, mixColor(top, bot, k0)); sky.addColorStop(1, mixColor(top, bot, k1));
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    toScreen();
    const y0 = cam.y - 200, y1 = cam.y + viewH + 200;
    // decor
    for (const d of S.decor) {
      if (d.y < y0 || d.y > y1) continue;
      c.save(); c.translate(d.x, d.y);
      if (d.kind === 'cloud') puff(c, 0, 0, d.w, '#ffffff', d.a * 0.8);
      else if (d.kind === 'bird') { c.scale(0.5, 0.5); c.globalAlpha = 0.6; drawBird(c, clock + d.ph); }
      else if (d.kind === 'sat') { c.globalAlpha = 0.5; c.scale(0.6, 0.6); drawSatellite(c, clock + d.ph); }
      else { c.fillStyle = `rgba(255,255,255,${d.a})`; c.beginPath(); c.arc(0, 0, 1.5 + d.w / 80, 0, 7); c.fill(); }
      c.restore();
    }
    // ground
    if (FF.GROUND - 520 < y1) drawGround(c, clock, S);
    // things in the sky
    if (S.fall) {
      const evs = S.fall.events;
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i];
        if (ev.y < y0 || ev.y > y1) continue;
        const used = S.used.has(i);
        if (used && ev.type !== 'storm' && ev.type !== 'hole') continue;
        if (ev.type === 'flip') continue;
        c.save(); c.translate(evX(ev), ev.y);
        if (ev.type === 'coin') drawCoin(c, clock + i);
        else if (ev.type === 'balloon') drawBalloon(c, clock + i);
        else if (ev.type === 'satellite') drawSatellite(c, clock + i);
        else if (ev.type === 'storm') drawStorm(c, clock + i, used && S.phase === 'zap');
        else if (ev.type === 'hole') drawHole(c, clock);
        else if (ev.type === 'cloud') { c.translate(0, 10); puff(c, 0, 0, 170, '#ffffff'); puff(c, 4, -4, 140, '#f2f6ff'); }
        c.restore();
      }
    }
    // plane
    if (S.planeX > cam.x - 400 && S.planeX < cam.x + viewW + 400 && FF.PLANE_Y > y0) {
      c.save(); c.translate(S.planeX, S.planeY);
      drawPlane(c, clock);
      c.restore();
    }
    // stuntman (inside the door he is drawn before the wing)
    if (S.showGuy) {
      c.save(); c.translate(S.x, S.y); c.rotate(S.rot); c.scale(S.guyScale, S.guyScale);
      drawGuy(c, S.pose, clock);
      c.restore();
    }
    if (S.planeX > cam.x - 400 && S.planeX < cam.x + viewW + 400 && FF.PLANE_Y > y0) {
      c.save(); c.translate(S.planeX, S.planeY); drawWingAndEngine(c, clock); c.restore();
    }
    if (S.birdOn) { c.save(); c.translate(S.birdX, S.birdY); drawBird(c, clock, S.phase === 'acc-bird' && S.t > 0.8); c.restore(); }
    // particles
    for (const p of S.parts) {
      c.save(); c.globalAlpha = clamp(p.life / p.max * 1.6, 0, 1); c.translate(p.x, p.y); c.rotate(p.rot); c.fillStyle = p.color;
      if (p.kind === 'bill') { c.fillRect(-8, -4, 16, 8); c.fillStyle = '#c8f5c8'; c.fillRect(-3, -2, 6, 4); }
      else if (p.kind === 'feather') { c.beginPath(); c.ellipse(0, 0, 7, 2.5, 0, 0, 7); c.fill(); }
      else if (p.kind === 'glass') { c.beginPath(); c.moveTo(0, -p.size); c.lineTo(p.size, p.size); c.lineTo(-p.size, p.size * 0.6); c.fill(); }
      else if (p.kind === 'debris') c.fillRect(-p.size, -p.size, p.size * 2, p.size * 1.4);
      else { c.beginPath(); c.arc(0, 0, p.size * 0.7, 0, 7); c.fill(); }
      c.restore();
    }
    // counter under the stuntman
    const ts = clamp(1 / scale, 1, 1.7); // keep text readable on small screens
    const showCounter = S.fall && S.showGuy && !['idle', 'intro', 'space', 'acc-engine', 'acc-bird'].includes(S.phase) && !S.fall.accident;
    if (showCounter) {
      const txt = fmtMoney(ffPay(S.bet, S.mb));
      c.save(); c.translate(S.x, S.y + FEET + 22 * ts); c.scale(ts, ts);
      c.font = '800 17px Manrope, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const w = c.measureText(txt).width + 22;
      c.fillStyle = 'rgba(10,9,24,.78)'; rr(c, -w / 2, -14, w, 28, 14); c.fill();
      c.strokeStyle = 'rgba(255,200,87,.7)'; c.lineWidth = 1.5; rr(c, -w / 2, -14, w, 28, 14); c.stroke();
      c.fillStyle = '#ffc857'; c.fillText(txt, 0, 1);
      c.restore();
    }
    // floating labels
    for (const l of S.labels) {
      c.save(); c.globalAlpha = clamp(l.life / l.max * 2, 0, 1);
      c.font = `900 ${Math.round(l.size * ts)}px Unbounded, Manrope, sans-serif`; c.textAlign = 'center';
      c.lineWidth = 5; c.strokeStyle = 'rgba(10,9,24,.85)'; c.strokeText(l.text, l.x, l.y);
      c.fillStyle = l.color; c.fillText(l.text, l.x, l.y);
      c.restore();
    }
    // screen space overlays
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (S.flash > 0) { c.fillStyle = `rgba(255,250,210,${S.flash * 0.55})`; c.fillRect(0, 0, W, H); }
    if (S.space > 0) drawSpace();
    if (S.banner && S.phase.startsWith('land-')) drawBanner(S.banner.title, S.banner.sub, '#ffc857');
    if (S.phase === 'result' || S.phase === 'over') drawResult();
    if (S.phase === 'idle') drawBanner('FREIFALL', 'Einsatz wählen und springen', '#3df5b2', 0.22);
  }

  function drawSpace() {
    c.save(); c.globalAlpha = S.space;
    const g = c.createRadialGradient(W / 2, H / 2, 10, W / 2, H / 2, Math.max(W, H) * 0.7);
    g.addColorStop(0, '#2a1560'); g.addColorStop(1, '#05030f');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 90; i++) {
      const x = ((i * 977) % 1000) / 1000 * W, y = ((i * 613) % 1000) / 1000 * H;
      c.fillStyle = `rgba(255,255,255,${0.3 + ((i * 37) % 10) / 14})`; c.fillRect(x, y, 2, 2);
    }
    c.translate(W / 2, H * 0.42);
    c.scale(Math.min(1.4, scale * 1.2), Math.min(1.4, scale * 1.2));
    c.save(); c.scale(2.2, 2.2); drawHole(c, clock * 1.5, 40); c.restore();
    c.save(); c.rotate(clock * 2.5); c.scale(1.3, 1.3); drawGuy(c, 'fall', clock); c.restore();
    // a little ufo passing by
    c.save(); c.translate(Math.sin(clock * 1.3) * 150, -120 + Math.cos(clock * 2) * 10);
    c.fillStyle = '#8ff0ff'; c.beginPath(); c.ellipse(0, -8, 16, 12, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#9aa3bf'; c.beginPath(); c.ellipse(0, 0, 38, 10, 0, 0, 7); c.fill();
    c.fillStyle = '#3df5b2'; c.beginPath(); c.arc(0, -10, 5, 0, 7); c.fill();
    c.restore();
    c.restore();
    c.save(); c.globalAlpha = S.space;
    const fs = clamp(W / 16, 22, 46);
    c.textAlign = 'center';
    c.font = `900 ${Math.round(fs * 0.55)}px Unbounded, Manrope, sans-serif`; c.fillStyle = '#c9b8ff';
    c.fillText('SCHWARZES LOCH', W / 2, H * 0.14);
    c.font = `900 ${Math.round(fs * 1.25)}px Unbounded, Manrope, sans-serif`;
    c.lineWidth = 7; c.strokeStyle = '#1b0f3a';
    const mt = '×' + (S.holeShown / 100).toFixed(2).replace('.', ',');
    c.strokeText(mt, W / 2, H * 0.76); c.fillStyle = '#ffc857'; c.fillText(mt, W / 2, H * 0.76);
    c.font = `800 ${Math.round(fs * 0.6)}px Manrope, sans-serif`; c.fillStyle = '#ffffff';
    c.fillText('Gewinn: ' + fmtMoney(ffPay(S.bet, S.mb)), W / 2, H * 0.86);
    c.restore();
  }

  function drawBanner(title, sub, color, yk = 0.2) {
    const fs = clamp(W / 18, 18, 40);
    c.save(); c.textAlign = 'center';
    c.font = `900 ${Math.round(fs)}px Unbounded, Manrope, sans-serif`;
    c.lineWidth = 8; c.strokeStyle = 'rgba(10,9,24,.85)'; c.lineJoin = 'round';
    c.strokeText(title, W / 2, H * yk); c.fillStyle = '#ffffff'; c.fillText(title, W / 2, H * yk);
    c.font = `900 ${Math.round(fs * 0.8)}px Unbounded, Manrope, sans-serif`;
    c.strokeText(sub, W / 2, H * yk + fs * 1.2); c.fillStyle = color; c.fillText(sub, W / 2, H * yk + fs * 1.2);
    c.restore();
  }
  function drawResult() {
    const f = S.fall;
    if (!f) return;
    const pay = ffPay(S.bet, f.end.mb);
    if (f.accident) drawBanner('UNFALL!', f.accident === 'engine' ? 'Ins Triebwerk gesaugt – kein Gewinn' : 'Vom Vogel geschnappt – kein Gewinn', '#ff6b86');
    else drawBanner(f.end.type === 'cloud' ? 'AUF DER WOLKE!' : 'ENDGEWINN', fmtMoney(pay), '#ffc857');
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
    // Jump straight to the end (e.g. when leaving the page).
    skip() { if (S.resolve) finish(); },
    destroy() { cancelAnimationFrame(raf); raf = 0; ro.disconnect(); if (S.resolve) finish(); },
  };
}
