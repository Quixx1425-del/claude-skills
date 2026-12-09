// Canvas scene for Freifall: sky, plane, stuntman, everything he meets on
// the way down and the landing zones. It replays a fall the server decided
// (see freefall-engine.js) with simple physics: gravity, air drag, bounces
// off caps, satellites, storm clouds and the landing spot. The physics only
// moves the picture; when and where things happen comes from the server.
// Art style: flat cartoon, thick dark outlines, one flat shadow tone.
import { FF, FF_ZONES, FF_EFFECT, rng, counterAt, ffPay } from './freefall-engine.js';
import { fmtMoney } from './ui.js';
import { sfx } from './sound.js';

const W_WORLD = 2040;
const DOOR_X = 250;
const FEET = 30;          // body centre to soles
const VIEW = 440;         // world px that should fit both ways
// Physics measured frame by frame on the reference video (11:00–18:00), in
// screen heights (Hs): gravity ≈ 4.4 Hs/s², top speed ≈ 3.4–3.9 Hs/s, a hit
// throws him up at 1–2 Hs/s, one bounce cycle (up, apex, down) takes ~1 s and
// the camera stays locked on him. Here 1 Hs = VIEW = 440 world px.
const GRAV = 2110;        // 4.8 Hs/s² (median of 814 measured frames)
const V_TERM = 2200;      // 5 Hs/s; in practice hits stop him earlier (median 3.4 Hs/s before a hit)
const HS = 440;           // one screen height in world px
// A hit mostly brakes him: speed after a hit = speed before × U(−0.28, 0.87)
// (measured: median +0.6 Hs/s, IQR −0.2…+1.8); sideways kick 0.35–1.2 Hs/s.
const hitVy = (vy) => Math.max(vy, 1.2 * HS) * (-0.28 + Math.random() * 1.15);
const hitVx = () => (0.25 + Math.random() * 1.25) * HS;
// Time between hits (log-normal) as measured: normal/ante rounds median 0.83 s,
// chaos rounds 0.57 s. Spawning ahead adds a little, hence the smaller values.
const nextHitIn = (chaos) => (chaos ? 0.33 : 0.6) * Math.exp(0.95 * gauss());
function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
const DEPTH_K = 2.4;      // the fall is drawn 2.4× longer than the server's depth scale, so rounds last as long as in the reference
const CAM_Y = 0.55;
const SKY_PAD = 450;      // the sky reaches this far beyond the ground scene on both sides       // he stays at 50 % width, 55 % height of the screen
// Ground layout: an empty meadow on both sides (where a jump without a bonus
// lands, well away from everything), the bonus spots in between.
const ZONE_X = { tramp: 480, truck: 760, tower: 1100, dome: 1530 };   // centre of each picture
const LAND_X = { tramp: 480, truck: 760 - 57, tower: 1100, dome: 1530 - 68, friend: 135 }; // where he touches down
// no bonus spot is drawn on a plain landing, so he simply lands in the middle (the camera centres on him)
const GRASS_X = [1000, 1020, 1040];
const OUT = '#1f1d26';
const toV = (y) => FF.PLANE_Y + (y - FF.PLANE_Y) * DEPTH_K;   // server depth -> drawn depth
const toE = (y) => FF.PLANE_Y + (y - FF.PLANE_Y) / DEPTH_K;   // drawn depth -> server depth
const G = toV(FF.GROUND);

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
// Flat cel shadow: paint `shadow` (a path builder) clipped to `shape`.
function cel(c, shape, shadow, color) {
  c.save(); shape(); c.clip(); c.beginPath(); shadow(); c.fillStyle = color; c.fill(); c.restore();
}
// kept for the stuntman, who keeps his look for now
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

const TEXT_FILL = { gold: '#ffd23f', red: '#ff6464', mint: '#62f0bd' };
function gameText(c, txt, x, y, size, fill = '#ffffff', font = 'Manrope, Arial, sans-serif') {
  c.font = `900 ${Math.round(size)}px ${font}`;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.lineWidth = Math.max(3.5, size * 0.24); c.strokeStyle = OUT;
  c.strokeText(txt, x, y);
  c.fillStyle = TEXT_FILL[fill] || fill;
  c.fillText(txt, x, y);
}

// ---------------------------------------------------------------- clouds
// Compact cartoon cloud after the player's reference picture: puffy top with
// three bumps, a rounded flat bottom, a light blue band underneath and a thin
// blue-grey outline. Drawn for a width of 132 and scaled.
const BUMPS = [[-38, 4, 19], [-14, -9, 25], [13, -13, 27], [39, 1, 20]];
function cloudPath(c) {
  c.beginPath();
  for (const [x, y, r] of BUMPS) { c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2); }
  c.moveTo(-50, 2); c.roundRect ? c.roundRect(-60, 0, 120, 24, 12) : c.rect(-60, 0, 120, 24);
}
const loadImg = (src) => (typeof Image !== 'undefined' ? Object.assign(new Image(), { src }) : null);
const CLOUD_IMGS = [1, 2, 3, 4, 5].map((i) => loadImg(`/img/cloud${i}.png`));
const STORM_IMGS = [1, 2, 3, 4, 5].map((i) => loadImg(`/img/storm${i}.png`));
const ready = (im) => !!(im && im.complete && im.naturalWidth);
// height of a cloud picture drawn `w` wide (falls back to the vector cloud's ratio)
function spriteH(list, idx, w) {
  const im = list[idx % list.length];
  return ready(im) ? (w * im.naturalHeight) / im.naturalWidth : w * 0.5;
}
function drawSprite(c, im, w, squash = 0) {
  const h = (w * im.naturalHeight) / im.naturalWidth;
  c.save(); c.translate(0, squash * 6); c.scale(1 + squash * 0.1, 1 - squash * 0.16);
  c.drawImage(im, -w / 2, -h / 2, w, h);
  c.restore();
}
function cloud(c, x, y, w, o = {}) {
  const im = CLOUD_IMGS[(o.idx || 0) % CLOUD_IMGS.length];
  if (ready(im)) {
    c.save(); c.globalAlpha *= o.alpha ?? 1; c.translate(x, y); drawSprite(c, im, w, o.squash || 0); c.restore();
    return;
  }
  const s = w / 132;
  const sq = o.squash || 0;
  c.save();
  c.globalAlpha *= o.alpha ?? 1;
  c.translate(x, y + sq * 6);
  c.scale(s * (1 + sq * 0.14), s * (1 - sq * 0.2));
  cloudPath(c);
  c.lineJoin = 'round'; c.lineWidth = ((o.lw ?? 1.8) * 2) / s; c.strokeStyle = o.line || '#5d8aa3'; c.stroke();
  c.fillStyle = o.body || '#ffffff'; c.fill();
  cel(c, () => cloudPath(c), () => c.rect(-70, 9, 140, 30), o.shade || '#d3e6f0');
  if (o.top) cel(c, () => cloudPath(c), () => { c.ellipse(4, -30, 46, 16, 0, 0, Math.PI * 2); }, o.top);
  c.restore();
}
const STORM = { body: '#73777e', shade: '#5f6369', top: '#868a91', line: '#34373c', lw: 2.4 };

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
// The falling character: the player's picture (img/guy.png); the drawn
// stuntman below is only a fallback while it loads.
const GUY_IMG = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: '/img/guy.png' }) : null;
const GUY_H = 78;                          // drawn height in world px, feet at +FEET
// Simple skeleton: a hip and a neck joint. The picture is drawn in thin
// horizontal strips along a spine that bends at the joints, so it folds
// softly without gaps. bend = { hip, neck } in radians (+ = upper part leans right).
const HIP_V = 0.74, NECK_V = 0.5;   // joint heights on the picture (0 = top, 1 = feet)
const STRIPS = 40;
function drawBentSprite(c, img, w, h, hip, neck) {
  const sw = img.naturalWidth, sh = img.naturalHeight;
  const dv = 1 / STRIPS;
  let x = 0, y = 0;                   // spine point at the feet, going up
  for (let k = STRIPS - 1; k >= 0; k--) {
    const v = (k + 0.5) * dv;
    // how much of each joint's bend applies at this height (soft over a short span)
    const a = hip * smooth((HIP_V + 0.06 - v) / 0.12) + neck * smooth((NECK_V + 0.04 - v) / 0.08);
    const step = dv * h;
    x += Math.sin(a) * step; y -= Math.cos(a) * step;
    c.save(); c.translate(x, y + step / 2); c.rotate(a);
    // 1 px overlap between strips so no seam shows
    c.drawImage(img, 0, k * dv * sh, sw, dv * sh + 1, -w / 2, -step / 2 - 0.5, w, step + 1);
    c.restore();
  }
}
// ---------------------------------------------------------------- space trip
// After the black hole he flies off with a jetpack: the higher the hole's
// multiplier, the farther he gets. Every stop on the way stands for a multiplier.
const TRIP = [
  { k: 100, name: 'Erdorbit', dest: 'ERDORBIT' },
  { k: 150, name: 'Mond', dest: 'BIS ZUM MOND!' },
  { k: 250, name: 'Mars', dest: 'BIS ZUM MARS!' },
  { k: 350, name: 'Asteroiden', dest: 'DURCH DIE ASTEROIDEN!' },
  { k: 450, name: 'Jupiter', dest: 'BIS ZUM JUPITER!' },
  { k: 600, name: 'Saturn', dest: 'BIS ZUM SATURN!' },
  { k: 750, name: 'Uranus', dest: 'BIS ZUM URANUS!' },
  { k: 900, name: 'Neptun', dest: 'BIS ZUM NEPTUN!' },
  { k: 1050, name: 'Milchstraße', dest: 'RAUS AUS DEM SONNENSYSTEM!' },
];
// multiplier (hundredths) <-> distance along the trip (0 = earth, 1 = moon, …)
function tripD(k) {
  for (let i = 0; i < TRIP.length - 1; i++) if (k < TRIP[i + 1].k) return i + Math.max(0, k - TRIP[i].k) / (TRIP[i + 1].k - TRIP[i].k);
  return TRIP.length - 1 + (k - TRIP[TRIP.length - 1].k) / 150;
}
function tripK(d) {
  if (d >= TRIP.length - 1) return TRIP[TRIP.length - 1].k + (d - (TRIP.length - 1)) * 150;
  const i = Math.floor(d);
  return TRIP[i].k + (d - i) * (TRIP[i + 1].k - TRIP[i].k);
}
const tripTime = (dEnd) => 1.3 + dEnd * 0.8;            // seconds of flight
const tripEase = (u) => { u = clamp(u, 0, 1); return 0.5 * u * u * (3 - 2 * u) + 0.5 * (1 - Math.pow(1 - u, 3)); };
const tripVel = (u) => { u = clamp(u, 0, 1); return 0.5 * 6 * u * (1 - u) + 0.5 * 3 * Math.pow(1 - u, 2); };
const EARTH_IMG = loadImg('/img/earth.webp');
const EARTH_C = { x: -31.8, y: 653, r: 628.8 };          // earth circle inside earth.webp

// In space (after the black hole) he is an astronaut with a jetpack (img/guy_space.png).
const SPACE_IMG = loadImg('/img/guy_space.png');
const SPACE_H = 112;                       // drawn height, centred a little above the origin
function drawSpaceGuy(c, pose, t) {
  if (!(SPACE_IMG && SPACE_IMG.complete && SPACE_IMG.naturalWidth)) { drawGuy(c, pose, t, true); return; }
  const w = (SPACE_H * SPACE_IMG.naturalWidth) / SPACE_IMG.naturalHeight;
  const flick = 1 + Math.sin(t * 31) * 0.012;  // the jetpack shakes a little
  c.save(); c.scale(flick, 2 - flick);
  c.drawImage(SPACE_IMG, -w / 2, -SPACE_H * 0.58, w, SPACE_H);
  c.restore();
}
function drawGuy(c, pose, t, scarf = false, bend = null) {
  if (GUY_IMG && GUY_IMG.complete && GUY_IMG.naturalWidth) {
    const w = (GUY_H * GUY_IMG.naturalWidth) / GUY_IMG.naturalHeight;
    // a little life in the pose: flapping while falling, a hop when cheering
    const sway = pose === 'fall' || pose === 'flail' ? Math.sin(t * (pose === 'flail' ? 18 : 9)) * 0.07 : 0;
    const hop = pose === 'cheer' ? -Math.abs(Math.sin(t * 6)) * 5 : 0;
    const squash = pose === 'sit' ? 0.92 : 1;
    c.save(); c.rotate(sway); c.translate(0, hop + 30); c.scale(1, squash);
    if (bend && (Math.abs(bend.hip) > 0.004 || Math.abs(bend.neck) > 0.004)) drawBentSprite(c, GUY_IMG, w, GUY_H, bend.hip, bend.neck);
    else c.drawImage(GUY_IMG, -w / 2, -GUY_H, w, GUY_H);
    c.restore();
    return;
  }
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
function drawPlane(c) {
  c.save();
  c.beginPath(); c.moveTo(20, -56); c.lineTo(150, -56); c.lineTo(84, -104); c.lineTo(46, -104); c.closePath(); ink(c, '#c3c8d2', 2.5);
  c.beginPath(); c.moveTo(-200, -70); c.lineTo(-262, -176); c.lineTo(-212, -176); c.lineTo(-136, -74); c.closePath(); ink(c, '#f4f5f8');
  cel(c, () => { c.beginPath(); c.moveTo(-200, -70); c.lineTo(-262, -176); c.lineTo(-212, -176); c.lineTo(-136, -74); c.closePath(); }, () => c.rect(-280, -190, 40, 130), '#d8dce4');
  c.beginPath(); c.arc(-214, -142, 13, 0, 7); ink(c, '#2ed39e', 2.5);
  c.font = '900 15px Manrope, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = OUT; c.fillText('L', -214, -141);
  c.beginPath(); c.moveTo(-236, -52); c.lineTo(-300, -40); c.lineTo(-292, -28); c.lineTo(-226, -36); c.closePath(); ink(c, '#d8dce4', 2.5);
  fuselage(c); ink(c, '#f6f7f9', 3.5);
  c.save(); fuselage(c); c.clip();
  c.fillStyle = '#d6dae2'; c.fillRect(-300, -12, 640, 24);
  c.fillStyle = '#3f55c9'; c.fillRect(-300, -38, 640, 9);
  c.fillStyle = '#2ed39e'; c.fillRect(-300, -29, 640, 4);
  c.restore();
  fuselage(c); c.lineWidth = 3.5; c.strokeStyle = OUT; c.stroke();
  c.beginPath(); c.moveTo(246, -66); c.quadraticCurveTo(276, -63, 290, -46); c.lineTo(250, -48); c.closePath(); ink(c, '#2d3550', 2);
  for (let x = -186; x <= 226; x += 25) {
    if (x > -40 && x < 34) continue;
    rr(c, x, -62, 12, 16, 6); ink(c, '#41506e', 1.8);
    c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x + 2.5, -59, 2.5, 5);
  }
  c.font = '900 15px Manrope, Arial, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillStyle = '#3f55c9'; c.fillText('LUMORA AIR', 70, -8);
  rr(c, -18, -68, 36, 68, 7); ink(c, '#2a2f45', 2.5);
  c.fillStyle = '#3a4160'; c.fillRect(-14, -64, 10, 60);
  rr(c, -54, -68, 32, 68, 7); ink(c, '#e9ebf0', 2.5);
  c.fillStyle = '#c9ced8'; c.fillRect(-48, -40, 20, 3);
  c.restore();
}
// The plane picture made by the player (img/plane.png, nose to the left).
// Points measured on the picture, relative to the door sill, in world px.
const PLANE_IMG = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: '/img/plane.png' }) : null;
const PLANE_W = 700;                       // drawn width in world px
const PLANE_DOOR = { x: 264, y: 244 };     // door sill on the 1000 px picture
const planeReady = () => !!(PLANE_IMG && PLANE_IMG.complete && PLANE_IMG.naturalWidth);
const PL = { intake: { x: 120, y: 34 }, exhaust: { x: 205, y: 34 } };
function drawPlaneBack(c, t, shake) {
  if (!planeReady()) { drawPlane(c); return; }
  const k = PLANE_W / PLANE_IMG.naturalWidth;
  c.save(); c.translate(Math.sin(t * 60) * shake * 3, Math.cos(t * 47) * shake * 2);
  c.drawImage(PLANE_IMG, -PLANE_DOOR.x * k, -PLANE_DOOR.y * k, PLANE_W, PLANE_IMG.naturalHeight * k);
  c.restore();
}
function drawPlaneFront(c, t, shake) { if (!planeReady()) drawWing(c, t, shake); }
function drawWing(c, t, shake = 0) {
  c.save();
  const wing = () => { c.beginPath(); c.moveTo(-24, -6); c.lineTo(124, -6); c.lineTo(42, 48); c.lineTo(-74, 48); c.closePath(); };
  wing(); ink(c, '#dde1e8', 3);
  cel(c, wing, () => c.rect(-80, 30, 220, 30), '#bdc3ce');
  c.translate(Math.sin(t * 60) * shake * 3, 0);
  rr(c, 70, 30, 10, 16, 3); ink(c, '#9aa1b0', 2);
  const nac = () => rr(c, 46, 40, 100, 38, 19);
  nac(); ink(c, '#eceef2', 3);
  cel(c, nac, () => c.rect(40, 64, 120, 20), '#c8cdd6');
  c.fillStyle = '#3f55c9'; c.fillRect(62, 41.5, 7, 35);
  c.beginPath(); c.ellipse(146, 59, 10, 18, 0, 0, 7); ink(c, '#d4d8e0', 2.5);
  c.beginPath(); c.ellipse(146, 59, 7, 14, 0, 0, 7); c.fillStyle = '#1f2230'; c.fill();
  c.strokeStyle = '#7d8496'; c.lineWidth = 1.8;
  for (let i = 0; i < 4; i++) { const a = t * 34 + i * 1.57; c.beginPath(); c.moveTo(146, 59); c.lineTo(146 + Math.cos(a) * 5, 59 + Math.sin(a) * 12); c.stroke(); }
  c.beginPath(); c.ellipse(46, 59, 5, 11, 0, 0, 7); c.fillStyle = '#2a2d3a'; c.fill();
  c.restore();
}

// ---------------------------------------------------------------- sky objects
// Bitcoin made by the player (img/btc.png), spinning.
const BTC_IMG = loadImg('/img/btc.png');
const BTC_W = 42;
function drawBtc(c, t) {
  if (!ready(BTC_IMG)) { drawCoin(c, t); return; }
  const s = Math.max(0.18, Math.abs(Math.cos(t * 2.6)));
  c.save(); c.scale(s, 1);
  c.drawImage(BTC_IMG, -BTC_W / 2, -BTC_W / 2, BTC_W, BTC_W);
  c.restore();
}
function drawCoin(c, t) {
  const s = Math.max(0.16, Math.abs(Math.cos(t * 2.6)));
  c.beginPath(); c.ellipse(0, 0, 21 * s, 21, 0, 0, 7); ink(c, '#e3a21f', 3);
  c.beginPath(); c.ellipse(0, 0, 15.5 * s, 15.5, 0, 0, 7); c.fillStyle = '#ffcd3c'; c.fill();
  c.lineWidth = 1.6; c.strokeStyle = '#c98616'; c.stroke();
  if (s > 0.4) {
    c.save(); c.scale(s, 1); c.font = '900 21px Manrope, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#b8741a'; c.fillText('$', 0, 1.5); c.restore();
  }
  c.beginPath(); c.ellipse(-7 * s, -9, 3.5 * s, 2, -0.6, 0, 7); c.fillStyle = '#ffffff'; c.fill();
}
function sparkle(c, x, y, r) {
  c.save(); c.translate(x, y); c.fillStyle = '#ffffff';
  c.beginPath(); c.moveTo(0, -r); c.quadraticCurveTo(0, 0, r, 0); c.quadraticCurveTo(0, 0, 0, r); c.quadraticCurveTo(0, 0, -r, 0); c.quadraticCurveTo(0, 0, 0, -r); c.fill();
  c.restore();
}
// Cap picture made by the player (img/cap.png); the vector cap is only a fallback.
const CAP_IMG = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: '/img/cap.png' }) : null;
function drawCap(c, t, tilt = 0) {
  if (CAP_IMG && CAP_IMG.complete && CAP_IMG.naturalWidth) {
    c.save(); c.rotate(-0.1 + Math.sin(t * 1.7) * 0.06 + tilt);
    const w = 56, h = (w * CAP_IMG.naturalHeight) / CAP_IMG.naturalWidth;
    c.drawImage(CAP_IMG, -w / 2, -h / 2, w, h);
    c.restore();
    return;
  }
  drawCapVector(c, t, tilt);
}
function drawCapVector(c, t, tilt = 0) {
  c.save(); c.rotate(-0.12 + Math.sin(t * 1.7) * 0.06 + tilt);
  const crown = () => { c.beginPath(); c.moveTo(-34, 12); c.bezierCurveTo(-36, -26, 26, -30, 30, 10); c.closePath(); };
  // peak
  c.beginPath(); c.moveTo(22, 6); c.quadraticCurveTo(52, 4, 60, 14); c.quadraticCurveTo(44, 20, 20, 16); c.closePath(); ink(c, '#2c49a8', 3);
  crown(); ink(c, '#3f63d6', 3);
  cel(c, crown, () => c.ellipse(-30, 6, 22, 30, 0, 0, 7), '#3354bd');
  c.strokeStyle = 'rgba(31,29,38,.55)'; c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(-4, -18); c.quadraticCurveTo(-14, -2, -16, 12); c.stroke();
  c.beginPath(); c.ellipse(-3, -19.5, 5, 2.6, 0, 0, 7); ink(c, '#3f63d6', 1.6);
  c.beginPath(); c.moveTo(-34, 12); c.lineTo(30, 10); c.lineWidth = 4; c.strokeStyle = '#2c49a8'; c.stroke();
  c.font = '900 14px Manrope, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.save(); c.translate(6, -4); c.rotate(0.06);
  c.lineWidth = 3; c.strokeStyle = OUT; c.lineJoin = 'round'; c.strokeText('GEIL', 0, 0);
  c.fillStyle = '#ffffff'; c.fillText('GEIL', 0, 0); c.restore();
  c.restore();
}
// Satellite: grey body, blue solar wings, antenna with a red tip.
function drawSatellite(c, t, spin = 0) {
  c.save(); c.rotate(-0.45 + Math.sin(t * 0.8) * 0.15 + spin);
  for (const sx of [-1, 1]) {
    c.save(); c.scale(sx, 1);
    c.fillStyle = OUT; c.fillRect(18, -3, 12, 6);
    const pan = () => rr(c, 28, -17, 48, 34, 2);
    pan(); ink(c, '#4f86d6', 3);
    cel(c, pan, () => c.rect(28, 6, 48, 12), '#3f70bd');
    c.strokeStyle = '#a9cdf6'; c.lineWidth = 1.4;
    for (const x of [40, 52, 64]) { c.beginPath(); c.moveTo(x, -17); c.lineTo(x, 17); c.stroke(); }
    c.beginPath(); c.moveTo(28, 0); c.lineTo(76, 0); c.stroke();
    c.restore();
  }
  const body = () => rr(c, -19, -24, 38, 48, 7);
  body(); ink(c, '#e4e7ec', 3);
  cel(c, body, () => c.rect(4, -26, 18, 52), '#c3c9d2');
  c.strokeStyle = 'rgba(31,29,38,.5)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-19, 0); c.lineTo(19, 0); c.stroke();
  c.beginPath(); c.arc(0, -10, 5, 0, 7); ink(c, '#62f0bd', 1.6);
  c.strokeStyle = OUT; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -24); c.lineTo(0, -40); c.stroke();
  c.beginPath(); c.arc(0, -43, 5, 0, 7); ink(c, Math.sin(t * 6) > 0 ? '#ff5050' : '#b82d2d', 2);
  c.restore();
}
const STORM_W = 135;
const CATCH_W = 175;  // the cloud that catches him
// top edge of the catch cloud he stands on (a few px into the soft outline)
const catchTop = (ev, i) => ev.y - spriteH(CLOUD_IMGS, i, CATCH_W) / 2 + 7;   // a little smaller than the catch cloud, like in the reference
function drawStorm(c, t, spent, idx = 0) {
  const im = STORM_IMGS[idx % STORM_IMGS.length];
  if (ready(im)) {
    const h = spriteH(STORM_IMGS, idx, STORM_W);
    if (!spent) {
      c.strokeStyle = 'rgba(70,90,120,.5)'; c.lineWidth = 2; c.lineCap = 'round';
      for (let i = 0; i < 6; i++) { const x = -40 + i * 16, y = h * 0.4 + ((t * 150 + i * 23) % 34); c.beginPath(); c.moveTo(x, y); c.lineTo(x - 3, y + 9); c.stroke(); }
    }
    c.save(); if (spent) c.globalAlpha *= 0.7;
    drawSprite(c, im, STORM_W);
    c.restore();
    if (!spent && Math.sin(t * 9) > -0.2) bolt(c, 4, h * 0.38, 0.75);
    return;
  }
  if (!spent) {
    c.strokeStyle = 'rgba(70,90,120,.5)'; c.lineWidth = 2; c.lineCap = 'round';
    for (let i = 0; i < 6; i++) { const x = -40 + i * 16, y = 26 + ((t * 150 + i * 23) % 34); c.beginPath(); c.moveTo(x, y); c.lineTo(x - 3, y + 9); c.stroke(); }
  }
  cloud(c, 0, 0, STORM_W, spent ? { ...STORM, body: '#9a9ea5', shade: '#878b92', top: '#a9adb3' } : STORM);
  // angry face
  c.fillStyle = '#ffffff';
  c.beginPath(); c.ellipse(-12, -2, 6.5, 5.5, 0, 0, 7); c.ellipse(12, -2, 6.5, 5.5, 0, 0, 7); c.fill();
  c.lineWidth = 1.8; c.strokeStyle = '#22242a'; c.stroke();
  c.fillStyle = '#22242a'; c.beginPath(); c.arc(-10.5, -1, 2.6, 0, 7); c.arc(10.5, -1, 2.6, 0, 7); c.fill();
  c.lineWidth = 3.6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-22, -13); c.lineTo(-6, -7); c.moveTo(22, -13); c.lineTo(6, -7); c.stroke();
  c.lineWidth = 2.6; c.beginPath(); c.arc(0, 14, 6, Math.PI + 0.35, -0.35); c.stroke();
  if (!spent && Math.sin(t * 9) > -0.2) bolt(c, 4, 22, 0.75);
}
function bolt(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.beginPath(); c.moveTo(-6, 0); c.lineTo(10, 0); c.lineTo(1, 18); c.lineTo(13, 18); c.lineTo(-11, 52); c.lineTo(-3, 26); c.lineTo(-14, 26); c.closePath();
  ink(c, '#ffd83a', 2.6);
  c.restore();
}
function drawHole(c, t, r = 40) {
  c.save();
  const disk = (a0, a1) => {
    c.beginPath(); c.ellipse(0, 0, r * 1.75, r * 0.55, -0.22, a0, a1);
    c.lineWidth = 15; c.strokeStyle = OUT; c.stroke();
    c.lineWidth = 9; c.strokeStyle = '#ff9a3d'; c.stroke();
    c.lineWidth = 4; c.strokeStyle = '#ffd23f'; c.setLineDash([16, 12]); c.lineDashOffset = -t * 80; c.stroke(); c.setLineDash([]);
  };
  c.beginPath(); c.arc(0, 0, r * 1.25, 0, 7); c.fillStyle = 'rgba(123,92,224,.35)'; c.fill();
  disk(Math.PI, Math.PI * 2);
  c.beginPath(); c.arc(0, 0, r, 0, 7); ink(c, '#0d0b14', 3);
  c.strokeStyle = '#7b5ce0'; c.lineWidth = 3;
  for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(0, 0, r * (0.35 + i * 0.2), t * (2 + i) + i, t * (2 + i) + i + 2.2); c.stroke(); }
  disk(0, Math.PI);
  c.restore();
}
// Eagle of the accident: the player's pictures (flying + swooping with the
// talons out), mirrored because he comes in from the right.
const EAGLE_FLY = loadImg('/img/eagle_fly.png');
const EAGLE_SWOOP = loadImg('/img/eagle_swoop.png');
const EAGLE_W = 150;
const EAGLE_TALON = { x: -30, y: 46 };     // where the talons are, relative to the eagle's centre (mirrored)
function drawEagle(c, t, carrying) {
  // flapping: approaching he switches between the two poses, carrying he keeps the talons out
  const im = carrying || Math.floor(t * 9) % 2 ? EAGLE_SWOOP : EAGLE_FLY;
  if (!ready(im)) { drawBird(c, t, true, 1.15); return; }
  const h = (EAGLE_W * im.naturalHeight) / im.naturalWidth;
  c.save(); c.scale(-1, carrying ? 0.94 + 0.06 * Math.sin(t * 16) : 1);
  c.drawImage(im, -EAGLE_W / 2, -h / 2, EAGLE_W, h);
  c.restore();
}
function drawBird(c, t, flip = false, s = 1) {
  c.save(); c.scale(flip ? -s : s, s);
  const f = Math.sin(t * 14);
  c.beginPath(); c.moveTo(-4, -4); c.quadraticCurveTo(-30, -40 - f * 26, -66, -36 - f * 30); c.lineTo(-50, -22 - f * 18); c.lineTo(-58, -18 - f * 16); c.lineTo(-40, -10 - f * 8); c.lineTo(16, -6); c.closePath();
  ink(c, '#6e4a2a', 2.6);
  c.beginPath(); c.moveTo(-30, -4); c.lineTo(-58, -12); c.lineTo(-56, 6); c.closePath(); ink(c, '#5e3e22', 2.6);
  c.beginPath(); c.ellipse(-2, 0, 32, 14, 0, 0, 7); ink(c, '#8a5c34', 3);
  c.beginPath(); c.arc(28, -8, 12, 0, 7); ink(c, '#f4f1ea', 2.6);
  c.beginPath(); c.moveTo(37, -12); c.quadraticCurveTo(52, -10, 46, 0); c.lineTo(37, -3); c.closePath(); ink(c, '#f2b01e', 2);
  c.fillStyle = OUT; c.beginPath(); c.arc(31, -11, 2.4, 0, 7); c.fill();
  c.strokeStyle = OUT; c.lineWidth = 2.6; c.beginPath(); c.moveTo(26, -16); c.lineTo(35, -14); c.stroke();
  c.beginPath(); c.moveTo(-8, 4); c.quadraticCurveTo(-16, 40 + f * 18, -48, 36 + f * 22); c.lineTo(-30, 24 + f * 12); c.lineTo(10, 6); c.closePath();
  ink(c, '#7a5230', 2.6);
  c.strokeStyle = '#f2b01e'; c.lineWidth = 3; c.beginPath(); c.moveTo(4, 12); c.lineTo(6, 22); c.moveTo(12, 12); c.lineTo(15, 22); c.stroke();
  c.restore();
}
function drawUfo(c, t) {
  c.beginPath(); c.ellipse(0, -8, 17, 13, 0, Math.PI, 0); ink(c, '#9be8f5', 2.6);
  c.beginPath(); c.ellipse(0, 0, 40, 11, 0, 0, 7); ink(c, '#c9ced8', 3);
  for (let i = -2; i <= 2; i++) { c.beginPath(); c.arc(i * 14, 2, 2.8, 0, 7); c.fillStyle = Math.sin(t * 8 + i) > 0 ? '#62f0bd' : '#ffd23f'; c.fill(); }
  c.beginPath(); c.arc(0, -11, 5, 0, 7); c.fillStyle = '#62f0bd'; c.fill();
  c.fillStyle = OUT; c.beginPath(); c.arc(-2, -12, 1.2, 0, 7); c.arc(2, -12, 1.2, 0, 7); c.fill();
}

// ---------------------------------------------------------------- ground
function sign(c, x, y, txt, col) {
  c.font = '900 14px Manrope, Arial, sans-serif';
  const w = c.measureText(txt).width + 16;
  rr(c, x - w / 2, y - 12, w, 24, 7); ink(c, '#2a2836', 2.2);
  c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, x, y + 1);
}
// Ground picture made by the player (img/ground.webp): hills and a meadow,
// 1100 px wide, the grass starts 123 px below its top edge.
const GROUND_IMG = loadImg('/img/ground.webp');
const CAR_IMG = loadImg('/img/zone_car.webp');
const TOWER_IMG = loadImg('/img/zone_tower.webp');
const VILLA_IMG = loadImg('/img/zone_villa.webp');
const MONEY_IMG = loadImg('/img/zone_money.webp');
const VIKING_IMG = loadImg('/img/viking.webp');
const AWARD_IMG = loadImg('/img/award.webp');
const GROUND_LINE = 123, GROUND_X = 1020 - 550 - 3 * 1100; // one copy is centred on the plain landing spot (seams far away)
function drawGround(c, t, S) {
  if (ready(GROUND_IMG)) {
    const w = GROUND_IMG.naturalWidth, h = GROUND_IMG.naturalHeight;
    c.fillStyle = '#5d9236'; c.fillRect(-SKY_PAD - 400, G + h - GROUND_LINE - 2, W_WORLD + 2 * SKY_PAD + 800, 900);
    // the picture simply repeated side by side, over the whole world and the sky pad
    for (let k = 0; k <= Math.ceil((W_WORLD + SKY_PAD + 600 - GROUND_X) / w); k++) {
      c.drawImage(GROUND_IMG, GROUND_X + k * w, G - GROUND_LINE, w, h);
    }
  } else drawGroundDrawn(c);
  drawZones(c, t, S);
}
function drawGroundDrawn(c) {
  // hills and skyline far away (flat, no outline)
  c.beginPath(); c.moveTo(-400, G);
  for (let x = -400; x <= W_WORLD + 400; x += 40) c.lineTo(x, G - 120 - Math.sin(x / 130) * 40 - Math.sin(x / 57) * 12);
  c.lineTo(W_WORLD + 400, G); c.closePath(); c.fillStyle = '#a9d3c0'; c.fill();
  for (let i = 0; i < 22; i++) {
    const x = -120 + i * 48, h = 70 + ((i * 53) % 130), w = 40;
    c.fillStyle = i % 2 ? '#9fb4d4' : '#93aacd'; c.fillRect(x, G - h, w, h);
    c.fillStyle = '#e9eef7';
    for (let yy = G - h + 10; yy < G - 14; yy += 14) for (let xx = x + 6; xx < x + w - 6; xx += 11) if ((xx * 3 + yy * 7) % 5 < 2) c.fillRect(xx, yy, 5, 7);
  }
  for (const [x, r] of [[12, 22], [150, 18], [292, 20], [360, 16], [570, 20], [742, 24], [790, 18]]) {
    c.beginPath(); c.rect(x - 3.5, G - 24, 7, 24); ink(c, '#7a5230', 2);
    const crown = () => { c.beginPath(); c.arc(x, G - 26 - r * 0.6, r, 0, 7); c.arc(x - r * 0.6, G - 18 - r * 0.4, r * 0.7, 0, 7); c.arc(x + r * 0.6, G - 18 - r * 0.4, r * 0.7, 0, 7); };
    crown(); ink(c, '#5fbf5a', 2.6);
    cel(c, crown, () => c.rect(x, G - 80, 60, 80), '#4ea74c');
  }
  // grass
  c.fillStyle = '#78c552'; c.fillRect(-400, G, W_WORLD + 800, 640);
  c.fillStyle = '#6cb849';
  for (let x = -400; x < W_WORLD + 400; x += 70) c.fillRect(x, G + 4, 35, 640);
  c.strokeStyle = OUT; c.lineWidth = 3; c.beginPath(); c.moveTo(-400, G); c.lineTo(W_WORLD + 400, G); c.stroke();
}
function drawZones(c, t, S) {
  // only the spot he lands on is there; on a plain landing the meadow stays empty
  const only = S.fall && S.fall.end.type === 'ground' ? S.fall.end.zone : null;
  // money pile (the player's picture, ×100): he plops into it and bounces out
  if (only === 'tramp') {
    const x = ZONE_X.tramp, H = 86 / (0.93 - 0.04), w = H * 1245 / 659;
    const squash = 1 - (S.trampSag || 0) * 0.12;
    if (ready(MONEY_IMG)) {
      c.save(); c.translate(x, G + 0.07 * H); c.scale(1 + (1 - squash) * 0.5, squash);
      c.drawImage(MONEY_IMG, -w / 2, -H, w, H);
      c.restore();
    }
    sign(c, x, G - 108, '×100', '#ffd23f');
  }
  // pickup (the player's picture): he lands on the bonnet, the windscreen cracks
  if (only === 'truck') {
    const x = ZONE_X.truck, H = 106.8, w = H * 994 / 536, by = G + 2 - (S.truckBounce || 0);
    const left = x - w / 2, top = by - H;
    if (ready(CAR_IMG)) c.drawImage(CAR_IMG, left, top, w, H);
    if (S.truckBroken) {
      const cx = left + 0.352 * w, cy = top + 0.168 * H;
      c.strokeStyle = '#f4fbff'; c.lineWidth = 1.8; c.beginPath();
      for (const [dx, dy] of [[-22, -8], [20, 5], [-9, 12], [14, -10], [26, -1], [-18, 6], [4, 14]]) { c.moveTo(cx, cy); c.lineTo(cx + dx, cy + dy); }
      c.stroke();
    }
    sign(c, x, top - 16, '×5', '#9be8f5');
  }
  // Billionaire Tower (the player's picture): the roof is at G - 470
  if (only === 'tower') {
    const x = ZONE_X.tower, H = 470 / (0.945 - 0.067), w = H * 561 / 1074;
    const top = G - 470 - 0.067 * H;
    if (ready(TOWER_IMG)) c.drawImage(TOWER_IMG, x - w / 2, top, w, H);
    if (S.towerBroken) {
      const rt = G - 470;
      c.beginPath(); c.moveTo(x - 30, rt - 4); c.lineTo(x - 18, rt + 4); c.lineTo(x - 8, rt - 6); c.lineTo(x + 6, rt + 5); c.lineTo(x + 22, rt - 4); c.lineTo(x + 16, rt + 26); c.lineTo(x - 24, rt + 22); c.closePath();
      ink(c, '#15131c', 2);
    }
    sign(c, x, G - 150, '×50', '#ffd23f');
  }
  // Best Friend Award: he lies on the grass, his friend gallops up from the
  // right and the award pops up above them
  if (only === 'friend' && S.friend) {
    const t = S.friend.t, x0 = LAND_X.friend;
    const ride = clamp((t - 0.45) / 1.35, 0, 1);
    const rx = x0 + lerp(560, 110, 1 - Math.pow(1 - ride, 2.2));
    const moving = ride < 1;
    const bob = moving ? -Math.abs(Math.sin(t * 13)) * 9 : -Math.abs(Math.sin(t * 2.2)) * 2;
    const tilt = moving ? Math.sin(t * 13) * 0.05 : 0;
    if (ready(VIKING_IMG) && t > 0.45) {
      const H = 132, w = H * 420 / 620;
      c.save(); c.translate(rx, G + 4 + bob); c.rotate(tilt);
      c.drawImage(VIKING_IMG, -w / 2, -H, w, H);
      c.restore();
      if (moving && Math.random() < 0.5) S.parts.push({ x: rx + 25, y: G - 4, vx: 40 + Math.random() * 60, vy: -30 - Math.random() * 40, life: 0.5, max: 0.6, kind: 'dust', color: '#c9a76a', rot: 0, vr: 0, size: 4 + Math.random() * 4 });
    }
    if (ready(AWARD_IMG) && t > 1.9) {
      // small, right above the rider (the camera shows more sky for this, see update())
      const k = backOut((t - 1.9) / 0.5), w = 150, h = w * 431 / 560;
      c.save(); c.translate(rx, G - 136 - h / 2 - 6 + Math.sin(t * 2.4) * 3); c.scale(k, k);
      c.globalAlpha = clamp((t - 1.9) / 0.2, 0, 1);
      c.drawImage(AWARD_IMG, -w / 2, -h / 2, w, h);
      c.restore();
    }
  }
  // villa (the player's picture): 5.000×, he lands on the upper roof
  if (only === 'dome') {
    const x = ZONE_X.dome, H = 150 / 0.895, w = H * 1242 / 534;
    if (ready(VILLA_IMG)) c.drawImage(VILLA_IMG, x - w / 2, G - 150, w, H);
    sign(c, x + 105, G - 132, '5.000×', '#ffd23f');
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

  function makeWorld(seed, chaos, fall) {
    const r = rng((seed ^ 0x5bd1e995) >>> 0);
    const a1 = r() * 6.28, a2 = r() * 6.28, f1 = 700 + r() * 500, f2 = 260 + r() * 200, A1 = 150 + r() * 80, A2 = 25 + r() * 25;
    S.path = (y) => 400 + A1 * Math.sin(y / f1 + a1) + A2 * Math.sin(y / f2 + a2);
    S.decor = [];
    const evs = fall ? fall.events : [];
    const free = (x, y, d) => Math.abs(x - S.path(y)) > d && !evs.some((e) => Math.abs(e.y - y) < 110 && Math.abs(x - S.path(e.y)) < 170);
    // far layer: faint small clouds (or stars) moving slower than the camera
    for (let i = 0; i < Math.round(30 * DEPTH_K * 1.8); i++) {
      S.decor.push({ z: 0.45, x: -SKY_PAD - 200 + r() * (W_WORLD + 2 * SKY_PAD + 400), y: -300 + r() * (G * 0.45 + 900), w: 60 + r() * 60, ph: r() * 6, vx: (r() - 0.5) * 10, kind: chaos ? 'star' : 'cloud', idx: Math.floor(r() * 5) });
    }
    // play layer: big clouds and props in the same plane as the stuntman
    for (let i = 0; i < Math.round(260 * DEPTH_K * 2.1); i++) {
      const y = 380 + r() * (G - 1400), x = -SKY_PAD - 120 + r() * (W_WORLD + 2 * SKY_PAD + 240);
      const k = r();
      const kind = chaos ? (k < 0.5 ? 'sat' : k < 0.65 ? 'btc' : k < 0.8 ? 'cap' : 'star') : (k < 0.6 ? 'cloud' : k < 0.8 ? 'cap' : 'btc');
      const w = kind === 'cloud' ? 120 + r() * 80 : 0;
      if (!free(x, y, kind === 'cloud' ? 150 : 110)) continue;
      if (S.decor.some((d) => d.z === 1 && Math.abs(d.y - y) < 95 && Math.abs(d.x - x) < (w || 80) * 0.8 + 50)) continue;
      S.decor.push({ z: 1, x, y, w, ph: r() * 6, vx: kind === 'bird' ? (r() < 0.5 ? -30 : 30) : 0, kind, tilt: (r() - 0.5) * 0.6, idx: Math.floor(r() * 5) });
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
      truckBroken: false, towerBroken: false, friend: null, truckBounce: 0, trampSag: 0, birdOn: false, contact: false, landT: 0, engineShake: 0,
      ft: 0, nextBump: 0.5, bump: null, ride: null,
      bend: { hip: 0, neck: 0, wh: 0, wn: 0 },
    });
  }

  // x the stuntman is pulled towards at fall depth d (from the door, then the path, then the landing spot)
  function targetX(d) {
    const f = S.fall;
    let x = S.path(d);
    x = lerp(DOOR_X + 60, x, smooth((d - FF.PLANE_Y) / 700));
    if (f && f.end.type === 'ground') x = lerp(x, S.endX, smooth((d - (f.end.y - 2600)) / 2300));
    return x;
  }
  const evX = (ev) => (ev.hx !== undefined ? ev.hx : targetX(ev.y));

  // Labels without a position ride along above the stuntman and stack up.
  function label(text, fill, size = 20, x, y) {
    S.labels.push({ text, fill, size, x, y, follow: x === undefined, life: 1.4, max: 1.4 });
  }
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
      S.fallE = fall;
      // drawn copy: depths stretched; landing spots stay at their height above the grass
      fall = {
        ...fall,
        events: fall.events.map((e) => ({ ...e, y: toV(e.y), ey: e.y })),
        end: { ...fall.end, y: fall.end.type === 'ground' ? G - (FF.GROUND - fall.end.y) : toV(fall.end.y), ey: fall.end.y },
      };
      S.fall = fall; S.bet = bet; S.speed = turbo ? 2.2 : 1; S.resolve = resolve;
      makeWorld(Math.floor(Math.random() * 2 ** 31), fall.mode === 'chaos', fall);
      reset();
      S.planeX = DOOR_X + 560; S.x = S.planeX;
      if (fall.end.type === 'ground') {
        const z = fall.end.zone;
        S.endX = z === 'grass' ? GRASS_X[Math.floor(rng(fall.end.c >>> 0)() * GRASS_X.length)] : LAND_X[z];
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
      // flies in from the right, nose first, with the stuntman in the door
      S.planeX = lerp(DOOR_X + 560, DOOR_X, ease(S.t / 0.9)); S.x = S.planeX; S.y = FF.PLANE_Y - FEET;
      if (S.t >= 0.9) setPhase('door');
      return;
    }
    if (ph === 'door') {
      S.pose = 'stand';
      if (S.t >= 0.45) {
        if (f.accident) { setPhase('acc-' + f.accident); S.pose = 'flail'; }
        else { setPhase('fall'); S.vx = 90; S.vy = -300; S.vr = 2.5; S.pose = 'fall'; S.camBlend = 0; sfx.click(); }
      }
      return;
    }
    if (ph === 'acc-engine') return engineAccident(dt);
    if (ph === 'acc-bird') return birdAccident(dt);
    if (S.planeX > cam.x - 2000) S.planeX -= dt * 150;
    if (ph === 'fall') return fallStep(dt);
    if (ph === 'zap') {
      S.rot = Math.sin(S.t * 70) * 0.25;
      if (S.t >= 0.5) { setPhase('fall'); S.vy = -440; S.vx += side(S.stormX) * 220; S.vr += side(S.stormX) * 6; }
      return;
    }
    if (ph === 'hole-in') {
      // pulled into the hole while the hole grows over the whole screen
      const p = ease(S.t / 0.8);
      S.x = lerp(S.hin.x, S.hx, p); S.y = lerp(S.hin.y, S.hy, p);
      S.scale = 1 - 0.8 * p; S.rot += dt * 14;
      if (S.t >= 0.8) { setPhase('space-fall'); S.scale = 1; S.rot = 0; }
      return;
    }
    if (ph === 'space-fall') {
      // out of the hole into space: earth below him, the jetpack fires up
      S.holeShown = 100; S.flD = 0; S.flV = 0; S.flArrive = undefined;
      if (S.t >= 0.8) {
        S.flEnd = tripD(S.holeK); S.flT = tripTime(S.flEnd); S.flPassed = 0;
        setPhase('space');
      }
      return;
    }
    if (ph === 'space') {
      // the flight: the farther he gets, the higher the multiplier (and the win)
      const u = S.t / S.flT;
      S.flD = S.flEnd * tripEase(u);
      S.flV = (S.flEnd * tripVel(u)) / S.flT;
      S.holeShown = u >= 1 ? S.holeK : Math.min(S.holeK, Math.round(tripK(S.flD)));
      const share = S.holeK > 100 ? (S.holeShown - 100) / (S.holeK - 100) : 1;
      S.mb = u >= 1 ? S.holeTo : Math.round(lerp(S.holeFrom, S.holeTo, share));
      // passing a planet: a flash and a pop
      while (S.flPassed + 1 < TRIP.length && S.flD >= S.flPassed + 1) { S.flPassed++; S.holePop = 1; S.flFlash = 1; }
      if (u >= 1 && S.flArrive === undefined) { S.flArrive = S.t; S.holePop = 1; }
      if (S.t >= S.flT + 1.5) { S.flArrive = undefined; setPhase('hole-out'); }
      return;
    }
    if (ph === 'hole-out') {
      S.x = S.hx; S.y = S.hy + 20; S.rot += dt * 6;
      if (S.t >= 0.45) { S.rot = 0; S.vy = 160; S.vx = (Math.random() - 0.5) * 200; S.mb = S.holeTo; setPhase('fall'); }
      return;
    }
    if (ph === 'cloudland') return cloudLand(dt);
    if (ph === 'stuck') { S.pose = 'sit'; S.rot *= 0.8; if (S.t >= 0.9) setPhase('result'); return; }
    if (ph === 'land') return landStep(dt);
    if (ph === 'result') { if (S.t >= 1.7) finish(); }
  }

  function physics(dt) {
    S.vy += GRAV * dt;
    if (S.vy > V_TERM) S.vy -= (S.vy - V_TERM) * Math.min(1, 25 * dt); // firm cap: never much above 5 Hs/s
    S.y += S.vy * dt;
    S.dMax = Math.max(S.dMax, S.y);
    // Sideways he flies freely: the speed only changes at hits (as measured on the
    // reference). Near the sides of the sky he is steered back gently, and on the
    // last stretch he is steered firmly onto his landing spot (critically damped).
    const near = S.fall.end.type === 'ground' ? smooth((S.dMax - (S.fall.end.y - 2600)) / 2000) : 0;
    const edge = S.x - clamp(S.x, -SKY_PAD + 150, W_WORLD + SKY_PAD - 150);
    let ax = -edge * 4 - (edge ? S.vx * 0.8 : 0);
    if (near > 0) ax = lerp(ax, (S.endX - S.x) * 40 - S.vx * 2 * Math.sqrt(40), near);
    S.vx += ax * dt;
    S.x += S.vx * dt;
    if (near > 0.85) S.x = lerp(S.x, S.endX, Math.min(1, dt * 10)); // touch down right on the spot
    if (S.flipT < 1) {
      S.flipT = Math.min(1, S.flipT + dt / S.flipDur);
      S.rot = S.flipBase + S.flipDir * Math.PI * 2 * ease(S.flipT);
      if (S.flipT >= 1) { S.rot = S.flipBase; S.vr = 0; }
    } else {
      const tilt = clamp(S.vx / 700, -0.7, 0.7) + Math.sin(clock * 1.7) * 0.08;
      S.vr += (-(S.rot - tilt) * 10 - S.vr * 4) * dt;
      S.rot += S.vr * dt;
    }
  }

  function fallStep(dt) {
    const f = S.fall;
    S.ft += dt;
    if (S.ride) return rideStep(dt);
    physics(dt);
    S.pose = S.vy < 0 ? 'flail' : 'fall';
    const ev = f.events[S.evI];
    for (let j = S.evI; j < Math.min(f.events.length, S.evI + 2); j++) {
      const e = f.events[j];
      if (e.y - S.y > 1.8 * HS) break;
      const tt = (e.y - S.y) / Math.max(S.vy, 0.8 * HS);
      const aim = clamp(S.x + S.vx * tt, -SKY_PAD + 60, W_WORLD + SKY_PAD - 60);
      const close = e.y - S.y < 0.8 * HS;
      e.hx = lerp(e.hx ?? targetX(e.y), aim, Math.min(1, dt * (close ? 14 : 2.2)));
    }
    bumps(dt, ev);
    if (ev) {
      const reach = ev.type === 'cloud' || ev.type === 'puff' ? S.y + FEET >= catchTop(ev, S.evI)
        : ev.type === 'storm' ? S.y >= ev.y - spriteH(STORM_IMGS, S.evI, STORM_W) * 0.2 : S.y >= ev.y;
      if (reach) { hit(ev, S.evI); S.evI++; }
    } else if (S.y + FEET >= f.end.y) {
      S.y = f.end.y - FEET;
      setPhase('land'); S.contact = false;
      return;
    }
    if (S.phase === 'fall') {
      const m = counterAt(S.fallE, toE(Math.min(S.dMax, ev ? ev.y : f.end.y)));
      S.mb = m;
    }
  }

  // Between the server's events he also bumps into caps / satellites floating
  // in the sky, as often as in the reference (every 0.73 s on average). These
  // bumps only move him; they never change the counter.
  // Sometimes (~5 %) he lands on a cap / satellite he hit and rides it down for a moment.
  function maybeRide(kind, x, y) {
    if (Math.random() >= 0.05 || S.phase !== 'fall') return;
    S.fx.pop();                                   // the thing doesn't fly away, he stands on it
    S.ride = { kind, x, y: S.y + FEET + 24, t: 0, dur: 0.6 + Math.random() * 0.5, tilt: (Math.random() - 0.5) * 0.5 };
    S.vy = 0.2 * HS; S.vx = 0; S.flipT = 1;
    knock(S.x >= x ? 1 : -1, 0.7);
  }
  const EXTRA_BUMPS = false;   // every contact pays now (server events), so no neutral bumps
  function bumps(dt, ev) {
    if (!EXTRA_BUMPS) return;
    const f = S.fall;
    const b = S.bump;
    if (!b && S.ft >= S.nextBump) {
      const ahead = (H / scale) * (1 - CAM_Y) + 40;          // just below the bottom edge
      const y = S.y + ahead;
      const prevY = S.evI ? f.events[S.evI - 1].y : FF.PLANE_Y;
      const free = (!ev || ev.y - y > 170) && y - prevY > 110 && f.end.y - y > 1000;
      if (free) {
        const tt = ahead / Math.max(S.vy, 0.8 * HS);
        S.bump = { x: clamp(S.x + S.vx * tt, -SKY_PAD + 60, W_WORLD + SKY_PAD - 60), y, kind: f.mode === 'chaos' ? 'sat' : 'cap', tilt: (Math.random() - 0.5) * 0.8 };
      } else S.nextBump = S.ft + 0.15;
      return;
    }
    if (!b) return;
    // floating things drift a little towards him (like the satellites in the reference)
    b.x = lerp(b.x, clamp(S.x + S.vx * (b.y - S.y) / Math.max(S.vy, 0.8 * HS), -SKY_PAD + 60, W_WORLD + SKY_PAD - 60), Math.min(1, dt * 2.5));
    if (S.y >= b.y - 6) {
      const sd = side(b.x);
      S.bump = null;
      S.nextBump = S.ft + nextHitIn(S.fall.mode === 'chaos');
      if (Math.random() < 0.036 && S.vy > 0) {                 // lands on it and rides it down for a moment
        S.ride = { kind: b.kind, x: b.x, y: b.y, t: 0, dur: 0.6 + Math.random() * 0.5, tilt: b.tilt };
        knock(S.x >= b.x ? 1 : -1, 0.7);
        S.vy = 0.2 * HS; S.vx = 0;
        return;
      }
      S.vy = hitVy(S.vy); S.vx = 0.95 * S.vx + sd * hitVx(); S.vr += sd * (6 + Math.random() * 6); knock(-sd, 0.9);
      S.fx.push({ kind: b.kind, x: b.x, y: b.y, vx: -sd * (120 + Math.random() * 160), vy: -120, rot: b.tilt, vr: -sd * 5, t: 0 });
      burst(b.x, b.y - 10, 6, 'spark', ['#ffffff', '#ffe7a0'], 160);
      sfx.pin(0.4);
    }
  }

  // Standing on a sinking cap / satellite (0.2 Hs/s), then sliding off.
  function rideStep(dt) {
    const r = S.ride;
    r.t += dt;
    r.y += 0.2 * HS * dt;
    S.y = r.y - 24 - FEET; S.x = lerp(S.x, r.x, Math.min(1, dt * 10));
    S.dMax = Math.max(S.dMax, S.y);
    S.rot += (0 - S.rot) * Math.min(1, dt * 8);
    S.pose = 'stand';
    const ev = S.fall.events[S.evI];
    S.mb = counterAt(S.fallE, toE(Math.min(S.dMax, ev ? ev.y : S.fall.end.y)));
    if (r.t >= r.dur || (ev && S.y >= ev.y - 40)) {
      const sd = Math.random() < 0.5 ? -1 : 1;
      S.fx.push({ kind: r.kind, x: r.x, y: r.y, vx: -sd * 140, vy: 0, rot: r.tilt, vr: -sd * 3, t: 0 });
      S.vx = sd * (0.4 + Math.random() * 0.5) * HS; S.vy = 0.3 * HS; S.vr = sd * 4;
      S.ride = null;
    }
  }

  function hit(ev, i) {
    S.used.add(i);
    S.nextBump = S.ft + nextHitIn(S.fall.mode === 'chaos');
    const x = evX(ev), y = ev.y;
    ev.hx = x;
    const sd = side(x);
    const plus = FF_EFFECT[ev.type] ? '+' + fmtMoney(ffPay(S.bet, FF_EFFECT[ev.type])) : '';
    if (ev.type === 'btc') {
      // collected: he flies on, the coin flies up and fades
      S.fx.push({ kind: 'btc', x, y, vx: 0, vy: -240, t: 0 });
      burst(x, y, 14, 'spark', ['#ffd23f', '#fff1b8', '#ffffff'], 220);
      label(plus, 'gold', 21); S.mb = ev.c; S.pulse = 1; sfx.pin(1);
    } else if (ev.type === 'cap') {
      S.vy = hitVy(S.vy); S.vx = 0.95 * S.vx + sd * hitVx(); S.vr += sd * 9; knock(-sd);
      S.fx.push({ kind: 'cap', x, y, vx: -sd * 220, vy: -200, rot: 0, vr: -sd * 7, t: 0 });
      burst(x, y, 10, 'spark', ['#ffffff', '#9fb8ff'], 220);
      label(plus, '#ffffff', 19); S.mb = ev.c; S.pulse = 1; sfx.pin(0.6);
      maybeRide('cap', x, y);
    } else if (ev.type === 'satellite') {
      S.vy = hitVy(S.vy); S.vx = 0.95 * S.vx + sd * hitVx(); S.vr += sd * 11; knock(-sd);
      S.fx.push({ kind: 'sat', x, y, vx: -sd * 260, vy: -160, rot: 0, vr: -sd * 6, t: 0 });
      burst(x, y, 12, 'spark', ['#ffe7a0', '#8ff0ff', '#ffffff'], 240);
      label(plus, 'mint', 19); S.mb = ev.c; S.pulse = 1; sfx.pin(0.7);
      maybeRide('sat', x, y);
    } else if (ev.type === 'flip') {
      S.flipT = 0; S.flipDir = ev.dir || 1; S.flipBase = S.rot; S.flipDur = 0.6;
      S.vy = hitVy(S.vy); S.vx = 0.95 * S.vx + sd * hitVx(); knock(-sd, 0.8);
      S.fx.push({ kind: S.fall.mode === 'chaos' ? 'sat' : 'cap', x, y, vx: -sd * 200, vy: -180, rot: 0, vr: -sd * 6, t: 0 });
      label((ev.dir < 0 ? 'RÜCKWÄRTSSALTO! ' : 'VORWÄRTSSALTO! ') + plus, 'mint', 17); S.mb = ev.c; S.pulse = 0.6;
    } else if (ev.type === 'storm') {
      S.stormX = x; S.vx = 0; S.vy = 0; S.flash = 1; S.shake = 0.5;
      S.mb = ev.c; S.pulse = 1;
      burst(S.x, S.y, 12, 'smoke', ['#3b3d55', '#6c7192'], 90, 20);
      label('BLITZ! ÷2', 'red', 24); setPhase('zap');
    } else if (ev.type === 'hole') {
      const prev = i ? S.fall.events[i - 1] : null;
      const prevY = prev ? prev.y : FF.PLANE_Y, prevC = prev ? prev.c : 0;
      S.holeFrom = Math.min(FF.CAP, prevC + ((ev.ey ?? ev.y) - (prev ? (prev.ey ?? prev.y) : prevY)) * FF.GAIN);
      S.holeTo = ev.c; S.holeK = ev.k100; S.holeShown = 100; S.holePop = 0;
      S.hin = { x: S.x, y: S.y }; S.hx = x; S.hy = y;
      setPhase('hole-in');
    } else if (ev.type === 'puff') {
      // springs off the cloud: thrown up and to the side, the cloud gets squashed and pushed away
      const off = clamp((S.x - x) / 70, -1, 1);
      const dir = Math.abs(off) > 0.1 ? Math.sign(off) : (Math.random() < 0.5 ? -1 : 1);
      S.y = catchTop(ev, i) - FEET;
      S.vy = -(0.9 + Math.random() * 0.7) * HS * clamp(S.vy / (2.5 * HS), 0.6, 1.2);
      S.vx = 0.4 * S.vx + dir * (0.9 + Math.random() * 0.7) * HS;
      S.vr += dir * (4 + Math.random() * 5);
      knock(dir, 0.9);
      ev.sq = 1; ev.push = -dir;
      burst(S.x, S.y + FEET, 8, 'puff', ['#ffffff', '#e6efff'], 120, 10);
      sfx.pin(0.3);
    } else if (ev.type === 'cloud') {
      S.used.delete(i);
      S.cloudX = x; S.cloudY = y; S.cloudTop = catchTop(ev, i); S.mb = ev.c; S.bounces = 0;
      label('FESTGEHANGEN!', '#ffffff', 22);
      setPhase('cloudland');
    }
  }

  // springy landing on the white cloud
  function cloudLand(dt) {
    const top = S.cloudTop - FEET;
    S.vy += GRAV * dt; S.y += S.vy * dt;
    S.vx += ((S.cloudX - S.x) * 8 - S.vx * 4) * dt; S.x += S.vx * dt;
    S.rot += (0 - S.rot) * Math.min(1, dt * 8);
    S.pose = S.vy < 0 ? 'flail' : 'sit';
    if (S.y >= top) {
      S.y = top;
      if (S.vy > 80 && S.bounces < 4) {
        S.squash = Math.min(1, S.vy / 380);
        const off = clamp((S.x - S.cloudX) / 60, -1, 1);           // where on the cloud he hit
        knock(Math.abs(off) > 0.15 ? Math.sign(off) : (Math.random() < 0.5 ? -1 : 1), clamp(S.vy / HS, 0.4, 1.3) * (0.6 + Math.abs(off) * 0.6));
        S.vy = -S.vy * 0.5; S.bounces++;
        burst(S.x, S.cloudTop + 4, 8, 'puff', ['#ffffff', '#e6efff'], 110, 10);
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
      knock(S.vx > 30 ? 1 : S.vx < -30 ? -1 : (Math.random() < 0.5 ? -1 : 1), clamp(vIn / HS, 0.5, 1.3));
      if (z === 'grass') { burst(S.x, f.end.y, 20, 'dust', ['#c9a76a', '#7fd17f', '#e8d6a8'], 170); S.shake = 0.3; S.vy = -vIn * 0.32; label('GELANDET!', '#ffffff', 24); }
      if (z === 'friend') { burst(S.x, f.end.y, 20, 'dust', ['#c9a76a', '#7fd17f', '#e8d6a8'], 170); S.shake = 0.3; S.vy = -vIn * 0.32; S.friend = { t: 0 }; }
      if (z === 'truck') { S.truckBroken = true; S.shake = 0.55; burst(S.x, f.end.y + 10, 30, 'glass', ['#e8f6ff', '#ffffff', '#8fd3ff'], 280); S.vy = -vIn * 0.55; S.truckBounce = 8; }
      if (z === 'tower') { S.towerBroken = true; S.shake = 0.8; S.showGuy = false; S.vy = 0; burst(S.x, f.end.y, 34, 'debris', ['#ffc83d', '#5e86d6', '#dfe4f0'], 300); }
      if (z === 'tramp') { S.trampSag = 1; S.vy = -1250; S.flipT = 0; S.flipDir = 1; S.flipBase = 0; S.rot = 0; S.flipDur = 1.1; burst(S.x, f.end.y, 26, 'bill', ['#4cbf68'], 420, 260); }
      if (z === 'dome') { S.shake = 0.5; S.vy = -vIn * 0.5; burst(S.x, f.end.y, 44, 'spark', ['#ffd23f', '#fff1b8', '#ffffff'], 320); }
    }
    // tower: he crashes in and is shot out of the hole a moment later
    if (z === 'tower' && !S.showGuy) {
      if (S.landT > 0.55) { S.showGuy = true; S.y = surf + 10; S.vy = -800; S.vr = 8; burst(S.x, f.end.y, 16, 'debris', ['#ffc83d', '#5e86d6'], 220); }
    } else {
      S.vy += GRAV * dt; S.y += S.vy * dt;
      S.vx += ((S.endX - S.x) * 14 - S.vx * 6) * dt; S.x += S.vx * dt;
      if (S.flipT < 1) { S.flipT = Math.min(1, S.flipT + dt / S.flipDur); S.rot = S.flipDir * Math.PI * 2 * ease(S.flipT); }
      else S.rot += ((z === 'friend' && S.y >= surf - 1 ? -1.45 : 0) - S.rot) * Math.min(1, dt * (z === 'friend' ? 4 : 10)); // flat on his back while his friend comes
      if (S.y >= surf) {
        S.y = surf;
        const rest = z === 'tramp' ? 0.42 : z === 'truck' ? 0.4 : z === 'dome' ? 0.4 : 0.3;
        if (S.vy > 120 && S.bounces < 3) {
          knock(Math.random() < 0.5 ? -1 : 1, clamp(S.vy / HS, 0.3, 1));
          S.bounces++; S.vy = -S.vy * rest;
          if (z === 'tramp') { S.trampSag = 1; S.flipT = 0; S.flipDur = 0.7; S.flipDir = -1; burst(S.x, f.end.y, 12, 'bill', ['#4cbf68'], 300, 200); }
          if (z === 'truck') S.truckBounce = 5;
        } else S.vy = 0;
      }
      S.pose = S.vy !== 0 || S.y < surf - 1 ? 'flail' : 'cheer';
    }
    if (S.friend) S.friend.t += dt;
    S.trampSag = Math.max(0, S.trampSag - dt * 3);
    S.truckBounce = Math.max(0, S.truckBounce - dt * 30);
    const Z = FF_ZONES[z];
    if (z !== 'grass' && !S.banner && S.landT > (z === 'friend' ? 2.0 : 0.35)) {
      S.banner = { title: z === 'friend' ? 'BESTER FREUND!' : z === 'truck' ? 'SCHEIBE KAPUTT!' : z === 'tower' ? 'BILLIONAIRE TOWER!' : z === 'tramp' ? 'GELDBERG!' : 'LUXUS-VILLA!', sub: Z.flat ? 'JACKPOT 5.000×' : `BONUS ×${String(Z.mult).replace('.', ',')}`, t: 0 };
      sfx.land(Z.flat ? 100 : Z.mult);
    }
    const p = z === 'friend' ? clamp((S.landT - 2.2) / 1.0, 0, 1) : clamp((S.landT - 0.7) / 1.3, 0, 1);
    const prev = S.mb;
    S.mb = Math.round(lerp(f.end.c, f.end.mb, ease(p)));
    if (S.mb > prev) S.pulse = Math.max(S.pulse, 0.5);
    if (S.landT >= (z === 'grass' ? 1.3 : z === 'friend' ? 4.2 : 2.8) && S.vy === 0 && S.showGuy) setPhase('result');
  }

  function engineAccident(dt) {
    const p = S.t;
    const img = planeReady();
    const ix = S.planeX + (img ? PL.intake.x : 150), iy = S.planeY + (img ? PL.intake.y : 59);
    const ex = S.planeX + (img ? PL.exhaust.x : 44), ey = S.planeY + (img ? PL.exhaust.y : 59), dir = img ? 1 : -1;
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
      if (Math.random() < 0.8) S.parts.push({ x: ex, y: ey, vx: dir * (180 + Math.random() * 160), vy: (Math.random() - 0.5) * 90, life: 1.5, max: 1.5, kind: 'bill', color: '#3fae5a', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, size: 8 });
      if (Math.random() < 0.3) S.parts.push({ x: ex, y: ey, vx: dir * 90, vy: -30, life: 1.2, max: 1.2, kind: 'smoke', color: '#4a4d66', rot: 0, vr: 0, size: 10 });
    }
    S.engineShake = Math.max(0, S.engineShake - dt * 0.6);
    if (p >= 2.8) setPhase('result');
  }
  function birdAccident(dt) {
    const p = S.t;
    S.birdOn = true;
    if (p < 0.85) {
      const k = ease(p / 0.85);
      const gx = DOOR_X - EAGLE_TALON.x, gy = FF.PLANE_Y - FEET - 40 - EAGLE_TALON.y;   // talons on his shoulders
      S.birdX = lerp(DOOR_X + 460, gx, k); S.birdY = lerp(FF.PLANE_Y - 320, gy, k) + Math.sin(k * Math.PI) * 60;
      S.pose = p > 0.5 ? 'flail' : 'stand';
    } else {
      if (!S.grabbed) { S.grabbed = true; burst(DOOR_X, FF.PLANE_Y - 50, 18, 'feather', ['#8a5a32', '#f6f2e8'], 200); label('UNFALL!', 'red', 30, DOOR_X + 40, FF.PLANE_Y - 130); S.shake = 0.3; }
      const k = (p - 0.85) / 1.4;
      const gx = DOOR_X - EAGLE_TALON.x, gy = FF.PLANE_Y - FEET - 40 - EAGLE_TALON.y;
      S.birdX = lerp(gx, DOOR_X - 560, ease(k)); S.birdY = lerp(gy, FF.PLANE_Y - 480, k * k);
      S.x = S.birdX + EAGLE_TALON.x; S.y = S.birdY + EAGLE_TALON.y + 40; S.rot = Math.sin(clock * 7) * 0.25; S.pose = 'flail';
    }
    if (p >= 2.5) { S.grabbed = false; S.birdOn = false; S.showGuy = false; setPhase('result'); }
  }
  function settleIdle(dt) {
    S.trampSag = Math.max(0, S.trampSag - dt * 3);
    S.squash *= Math.max(0, 1 - dt * 6);
  }

  // Joints: damped springs (hip ~1.9 Hz, neck ~2.4 Hz), bent at most ~17° / 14°.
  function joints(dt) {
    const b = S.bend;
    // when he spins, the upper body lags a little behind
    const lag = clamp(-S.vr * 0.012, -0.08, 0.08);
    b.wh += (-(b.hip - lag) * 140 - b.wh * 8) * dt; b.hip += b.wh * dt;
    b.wn += (-b.neck * 230 - b.wn * 11) * dt; b.neck += b.wn * dt;
    if (Math.abs(b.hip) > 0.3) { b.hip = Math.sign(b.hip) * 0.3; b.wh *= -0.3; }
    if (Math.abs(b.neck) > 0.24) { b.neck = Math.sign(b.neck) * 0.24; b.wn *= -0.3; }
  }
  // a knock: the hip folds towards `dir` (−1 left, +1 right), the head whips the other way
  function knock(dir, power = 1) {
    const b = S.bend;
    b.wh += dir * power * (3 + Math.random() * 2.5);
    b.wn -= dir * power * (2 + Math.random() * 2);
  }
  function update(dt) {
    clock += dt;
    for (let left2 = dt * S.speed; left2 > 0; left2 -= 1 / 120) joints(Math.min(left2, 1 / 120));
    let left = dt * S.speed;
    // fixed small steps keep the physics stable at any frame rate
    while (left > 0) { const h = Math.min(left, 1 / 120); step(h); left -= h; }
    const viewH = H / scale, viewW = W / scale;
    const ph = S.phase;
    const planeTy = FF.PLANE_Y - viewH * 0.45;
    let ty = S.y - viewH * CAM_Y, tx = S.x - viewW / 2;
    if (ph === 'intro' || ph === 'door' || ph === 'idle' || (S.fall && S.fall.accident)) { ty = planeTy; tx = DOOR_X - viewW / 2; }
    if (['hole-in', 'space-fall', 'space', 'hole-out'].includes(ph)) { ty = S.hy - viewH * CAM_Y; tx = S.hx - viewW / 2; }
    // Best Friend Award: less ground, more sky, so the award fits under the banner
    const friendEnd = S.fall && S.fall.end.zone === 'friend' && (ph === 'land' || ph === 'result' || ph === 'over');
    const ground = G + (friendEnd ? 20 : 130) - viewH;
    if (ph === 'land' || ph === 'result' || ph === 'over' || ty > ground) {
      ty = Math.min(ty, ground);
      if (viewW < W_WORLD) tx = clamp(tx, -70, W_WORLD + 70 - viewW);
    }
    if (viewW >= W_WORLD && (ty >= ground - 1 || ph === 'idle')) tx = (W_WORLD - viewW) / 2;
    ty = Math.max(ty, -260);
    if (S.camBlend !== undefined && S.camBlend < 1 && ph === 'fall') {
      // right after the jump: slide from the plane view onto him, then stay locked
      S.camBlend = Math.min(1, S.camBlend + dt * S.speed * 2.2);
      const k = smooth(S.camBlend);
      ty = lerp(planeTy, ty, k); tx = lerp(DOOR_X - viewW / 2, tx, k);
    }
    const locked = ph === 'fall' || ph === 'zap' || ph === 'cloudland' || ph === 'stuck' || ph === 'land';
    const follow = locked ? 1 : Math.min(1, dt * S.speed * 6);
    cam.y = lerp(cam.y, ty, follow);
    cam.x = lerp(cam.x, tx, follow);
    const sdt = dt * S.speed;
    for (const p of S.parts) {
      p.life -= sdt; p.x += p.vx * sdt; p.y += p.vy * sdt; p.rot += p.vr * sdt;
      const light = p.kind === 'bill' || p.kind === 'feather' || p.kind === 'smoke' || p.kind === 'puff' || p.kind === 'shred';
      p.vy += (light ? 80 : 520) * sdt; p.vx *= 1 - (light ? 1.5 : 0.3) * sdt;
      if (p.kind === 'smoke' || p.kind === 'puff') p.size += sdt * 14;
    }
    S.parts = S.parts.filter((p) => p.life > 0);
    for (const l of S.labels) { l.life -= sdt; if (!l.follow) l.y -= 34 * sdt; }
    S.labels = S.labels.filter((l) => l.life > 0);
    for (const o of S.fx) { o.t += sdt; o.x += (o.vx || 0) * sdt; o.y += o.vy * sdt; o.vy += (o.kind === 'btc' ? 0 : 420) * sdt; if (o.vr) o.rot += o.vr * sdt; }
    S.fx = S.fx.filter((o) => o.t < 1.4);
    S.shake = Math.max(0, S.shake - sdt);
    S.flash = Math.max(0, S.flash - sdt * 2.5);
    S.pulse = Math.max(0, S.pulse - sdt * 3);
    S.squash *= Math.max(0, 1 - sdt * 5);
    if (S.banner) S.banner.t += sdt;
    if (S.holePop) S.holePop = Math.max(0, S.holePop - sdt * 6);
    if (S.flFlash) S.flFlash = Math.max(0, S.flFlash - sdt * 3);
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
    const top = chaos ? '4a4c8c' : '74aecd', bot = chaos ? '8d8ac6' : 'a8d1e5';
    c.fillStyle = mixColor(top, bot, clamp((cam.y + viewH / 2) / G, 0, 1)); c.fillRect(0, 0, W, H);
    // far parallax layers
    for (const d of S.decor) {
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
        if (ev.y < y0 || ev.y > y1) continue;
        const used = S.used.has(i);
        if (used && (ev.type === 'btc' || ev.type === 'cap' || ev.type === 'satellite' || ev.type === 'flip')) continue;
        if (ev.type === 'puff') {
          if (ev.sq) { ev.sq = Math.max(0, ev.sq - 0.05); ev.hx = (ev.hx ?? evX(ev)) + ev.push * 1.2; }
          c.save(); c.translate(evX(ev), ev.y); cloud(c, 0, 0, CATCH_W, { idx: i, squash: ev.sq ? Math.sin(ev.sq * Math.PI) * 0.9 : 0 }); c.restore();
          continue;
        }
        c.save(); c.translate(evX(ev), ev.y);
        if (ev.type === 'btc') drawBtc(c, clock + i);
        else if (ev.type === 'cap') drawCap(c, clock + i);
        else if (ev.type === 'flip') { if (S.fall.mode === 'chaos') drawSatellite(c, clock + i); else drawCap(c, clock + i, 0.3); }
        else if (ev.type === 'satellite') drawSatellite(c, clock + i);
        else if (ev.type === 'storm') drawStorm(c, clock + i, used && S.phase !== 'zap', i);
        else if (ev.type === 'hole') drawHole(c, clock);
        else if (ev.type === 'cloud') cloud(c, 0, 0, CATCH_W, { idx: i, squash: S.phase === 'cloudland' || S.phase === 'stuck' || S.phase === 'result' || S.phase === 'over' ? S.squash : 0 });
        c.restore();
      }
      for (const b of [S.bump, S.ride]) {
        if (!b) continue;
        c.save(); c.translate(b.x, b.y);
        if (b.kind === 'sat') drawSatellite(c, clock, b.tilt); else drawCap(c, clock, b.tilt);
        c.restore();
      }
      if (S.phase === 'zap' && S.stormX !== undefined) { c.save(); c.translate(S.x, S.y - 70); bolt(c, 0, 0, 1.3); c.restore(); }
    }
    for (const o of S.fx) {
      c.save(); c.globalAlpha = clamp(1.4 - o.t, 0, 1); c.translate(o.x, o.y);
      if (o.kind === 'btc') { c.scale(1 + o.t * 0.6, 1 + o.t * 0.6); drawBtc(c, clock * 4); }
      if (o.kind === 'sat') drawSatellite(c, clock, o.rot);
      if (o.kind === 'cap') drawCap(c, clock, o.rot);
      c.restore();
    }
    // plane, stuntman, wing in front of him
    const planeOn = S.planeX > cam.x - 620 && S.planeX < cam.x + viewW + 420 && FF.PLANE_Y > y0;
    if (planeOn) { c.save(); c.translate(S.planeX, S.planeY); drawPlaneBack(c, clock, S.engineShake); c.restore(); }
    if (S.phase === 'fall' && S.vy > 250) speedLines();
    if (S.showGuy && S.phase !== 'space' && S.phase !== 'space-fall') {
      c.save(); c.translate(S.x, S.y); c.rotate(S.rot); c.scale(S.scale, S.scale);
      drawGuy(c, S.pose, clock, S.phase === 'fall' && S.vy > 0, S.bend);
      c.restore();
    }
    if (planeOn) { c.save(); c.translate(S.planeX, S.planeY); drawPlaneFront(c, clock, S.engineShake); c.restore(); }
    if (S.birdOn) { c.save(); c.translate(S.birdX, S.birdY); drawEagle(c, clock, !!S.grabbed); c.restore(); }
    particles();
    // near parallax layer in front
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    worldTransform();
    counter();
    labels();
    // overlays in screen space
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (S.flash > 0) { c.fillStyle = `rgba(255,250,210,${S.flash * 0.6})`; c.fillRect(0, 0, W, H); }
    if (['hole-in', 'space-fall', 'space', 'hole-out'].includes(S.phase)) drawHoleTrip();
    if (S.banner && S.phase === 'land') banner(S.banner.title, S.banner.sub, S.banner.t);
    if (S.phase === 'result' || S.phase === 'over') result();
    if (S.phase === 'idle') banner('DROP THE RICH', 'Einsatz wählen und springen', 9, 0.72, 'mint');
  }

  function decor(d) {
    // Scenery in his plane must not stand in his way (only real hits may touch him):
    // while it is still below the screen, it steps aside from where he will pass.
    if (d.z === 1 && S.phase === 'fall' && d.y > S.y && d.y - S.y < 2.6 * HS && (d.y - cam.y) * scale > H) {
      const px = S.x + S.vx * (d.y - S.y) / Math.max(S.vy, 0.8 * HS);
      const room = (d.w ? d.w / 2 : 40) + 60;
      if (Math.abs(px - d.x) < room) d.x = px + (d.x >= px ? 1 : -1) * (room + 10);
    }
    const sx = (d.x - cam.x * d.z) * scale, sy = (d.y - cam.y * d.z) * scale;
    if (sy < -260 * scale || sy > H + 260 * scale) return;
    if (d.vx) { d.x += d.vx * 0.016; if (d.x < -SKY_PAD - 260) d.x = W_WORLD + SKY_PAD + 240; else if (d.x > W_WORLD + SKY_PAD + 260) d.x = -SKY_PAD - 240; }
    c.save(); c.translate(sx, sy); c.scale(scale, scale);
    if (d.kind === 'cloud') cloud(c, 0, 0, d.w, d.z < 1 ? { alpha: 0.5, idx: d.idx, line: '#8fb3c8', lw: 1.4, shade: '#e6eef3' } : { idx: d.idx });
    else if (d.kind === 'cap') drawCap(c, clock + d.ph, d.tilt);
    else if (d.kind === 'btc') drawBtc(c, clock + d.ph);
    else if (d.kind === 'bird') { c.scale(0.5, 0.5); drawBird(c, clock + d.ph, d.vx < 0); }
    else if (d.kind === 'sat') drawSatellite(c, clock + d.ph, d.tilt);
    else { const tw = 0.5 + 0.5 * Math.sin(clock * 3 + d.ph); c.fillStyle = `rgba(255,255,255,${0.3 + tw * 0.6})`; c.beginPath(); c.arc(0, 0, d.z < 1 ? 1.6 : 2.4, 0, 7); c.fill(); }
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
    if (['intro', 'space', 'space-fall', 'acc-engine', 'acc-bird', 'hole-in'].includes(S.phase)) return;
    const txt = fmtMoney(ffPay(S.bet, S.mb));
    const k = ts() * (1 + S.pulse * 0.25);
    // standing on a cloud the amount goes above his head, so it doesn't hide the cloud he stands on
    c.save(); c.translate(S.x, onCloud() ? S.y - 60 * ts() : S.y + FEET + 18 * ts()); c.scale(k, k);
    gameText(c, txt, 0, 0, 21, '#ffffff');
    c.restore();
  }
  const onCloud = () => !!S.fall && (S.phase === 'cloudland' || S.phase === 'stuck' || ((S.phase === 'result' || S.phase === 'over') && S.fall.end.type === 'cloud'));
  function labels() {
    for (const l of S.labels) {
      const age = l.max - l.life;
      c.save(); c.globalAlpha = clamp((l.life / l.max) * 2.2, 0, 1);
      if (l.follow) {
        const above = S.labels.filter((o) => o.follow && o.life < l.life).length; // newer ones stack below older ones
        c.translate(S.x, S.y - (onCloud() ? 90 : 62) * ts() - age * 14 - above * 24 * ts());
      } else c.translate(l.x, l.y);
      const s = ts() * backOut(age / 0.3); c.scale(s, s);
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
  function stars(alpha) {
    for (let i = 0; i < 90; i++) {
      const x = ((i * 977) % 1000) / 1000 * W, y = ((i * 613) % 1000) / 1000 * H, tw = 0.5 + 0.5 * Math.sin(clock * 3 + i);
      const r = (i % 5 === 0 ? 7 : 2) * Math.min(1.4, scale);
      c.save(); c.globalAlpha = alpha * (0.4 + tw * 0.6); c.fillStyle = i % 5 === 0 ? '#fff3a8' : '#ffffff';
      if (i % 5 === 0) sparkle(c, x, y, r); else c.fillRect(x, y, r, r);
      c.restore();
    }
  }
  function moon(x, y, r) {
    c.save(); c.translate(x, y);
    c.beginPath(); c.arc(0, 0, r, 0, 7); ink(c, '#f0dfa0', 3);
    cel(c, () => { c.beginPath(); c.arc(0, 0, r, 0, 7); }, () => c.arc(r * 0.45, r * 0.4, r * 0.95, 0, 7), '#d9c27a');
    for (const [cx, cy, cr] of [[-0.35, -0.3, 0.22], [0.25, -0.45, 0.14], [0.1, 0.15, 0.26], [-0.45, 0.35, 0.15], [0.5, 0.05, 0.12]]) {
      c.beginPath(); c.arc(cx * r, cy * r, cr * r, 0, 7); ink(c, '#cdb46b', 2);
    }
    c.restore();
  }
  // ---- space trip drawing (screen space)
  // he flies up and to the right; everything else streams past the other way
  const FLY = { x: 0.55, y: -0.835 }, SIDE = { x: 0.835, y: 0.55 };
  const tripAnchor = () => ({ x: W * 0.44, y: H * 0.58 });
  const tripSpan = () => Math.hypot(W, H) * 0.62;
  function tripPos(dObj, side, d) {
    // on narrow (phone) screens everything passes closer by, so it stays in view
    const A = tripAnchor(), r = (dObj - d) * tripSpan(), sd = side * clamp(W / (H * 1.1), 0.5, 1);
    return { x: A.x + FLY.x * r + SIDE.x * sd, y: A.y + FLY.y * r + SIDE.y * sd };
  }
  const onScreen = (P, m) => P.x > -m && P.x < W + m && P.y > -m && P.y < H + m;
  const SPACE_STARS = Array.from({ length: 170 }, (_, i) => ({ x: ((i * 977) % 1000) / 1000, y: ((i * 613 + 71) % 1000) / 1000, z: 0.12 + ((i * 37) % 10) / 14, big: i % 11 === 0 }));
  function drawSpace(k, d, thrust, appear) {
    c.fillStyle = '#04050b'; c.fillRect(0, 0, W, H);
    const sp = tripSpan();
    // nebulae drifting slowly
    for (const [nx, ny, col, r0] of [[0.75, 0.25, 'rgba(124,92,255,', 0.55], [0.2, 0.15, 'rgba(255,92,138,', 0.4], [0.5, 0.85, 'rgba(61,180,245,', 0.5]]) {
      const x = ((((nx * W - FLY.x * d * sp * 0.06) % (W * 1.4)) + W * 1.4) % (W * 1.4)) - W * 0.2;
      const y = ((((ny * H - FLY.y * d * sp * 0.06) % (H * 1.4)) + H * 1.4) % (H * 1.4)) - H * 0.2;
      const g = c.createRadialGradient(x, y, 0, x, y, Math.max(W, H) * r0);
      g.addColorStop(0, col + '.16)'); g.addColorStop(1, col + '0)');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
    }
    // stars in several depths, streaking when he is fast
    const v = S.flV || 0;
    for (const st of SPACE_STARS) {
      const off = d * sp * st.z * 0.9;
      const x = (((st.x * W - FLY.x * off) % W) + W) % W, y = (((st.y * H - FLY.y * off) % H) + H) % H;
      const len = st.z > 0.55 ? Math.min(34, v * st.z * 16 * k) : 0;
      c.globalAlpha = 0.35 + st.z * 0.5;
      if (len > 4) {
        const g = c.createLinearGradient(x, y, x - FLY.x * len, y - FLY.y * len);
        g.addColorStop(0, 'rgba(220,232,255,.9)'); g.addColorStop(1, 'rgba(220,232,255,0)');
        c.strokeStyle = g; c.lineWidth = st.big ? 2.2 : 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x - FLY.x * len, y - FLY.y * len); c.stroke();
      }
      else if (st.big) { c.fillStyle = '#fff3a8'; sparkle(c, x, y, 6 * Math.min(1.4, scale) * (0.7 + 0.3 * Math.sin(clock * 3 + st.x * 9))); }
      else { c.fillStyle = '#ffffff'; c.fillRect(x, y, 2, 2); }
    }
    c.globalAlpha = 1;
    drawEarth(d);
    // the stops of the trip; each returns where its label goes
    const R = (r) => r * k;
    const list = [
      [1, () => { const P = tripPos(1, R(130), d); if (onScreen(P, 80)) moon(P.x, P.y, R(46)); return [P, R(46)]; }],
      [2, () => { const P = tripPos(2, -R(150), d); if (onScreen(P, 90)) planet(P.x, P.y, R(62), 'mars'); return [P, R(62)]; }],
      [2.55, () => { const P = tripPos(2.55, R(230) + Math.sin(clock) * R(20), d); if (onScreen(P, 120)) { c.save(); c.translate(P.x, P.y); c.scale(k * 1.1, k * 1.1); c.rotate(-0.2); drawUfo(c, clock); c.restore(); } return null; }],
      [3, () => { asteroids(k, d); return [tripPos(3, R(150), d), R(30)]; }],
      [4, () => { const P = tripPos(4, R(250), d); if (onScreen(P, 200)) planet(P.x, P.y, R(150), 'jupiter'); return [P, R(150)]; }],
      [5, () => { const P = tripPos(5, -R(220), d); if (onScreen(P, 220)) planet(P.x, P.y, R(92), 'saturn'); return [P, R(92)]; }],
      [5.5, () => { comet(k, d); return null; }],
      [6, () => { const P = tripPos(6, R(170), d); if (onScreen(P, 130)) planet(P.x, P.y, R(72), 'uranus'); return [P, R(72)]; }],
      [7, () => { const P = tripPos(7, -R(175), d); if (onScreen(P, 110)) planet(P.x, P.y, R(76), 'neptune'); return [P, R(76)]; }],
      [8, () => { const P = tripPos(8, R(150), d); if (onScreen(P, 220)) galaxy(P.x, P.y, R(190)); return [P, R(110)]; }],
    ];
    for (const [dObj, draw] of list) {
      if (dObj - d > 1.7 || dObj - d < -1.5) continue;
      const hit = draw();
      const stop = Number.isInteger(dObj) ? TRIP[dObj] : null;
      if (hit && stop && Math.abs(dObj - d) < 0.7 && S.flArrive === undefined) {
        const [P, rad] = hit, passed = d >= dObj - 1e-6;
        // fade out near the win display at the bottom
        c.globalAlpha = clamp(1.25 - Math.abs(dObj - d) * 1.7, 0, 1) * clamp((H * 0.78 - (P.y - rad)) / (40 * k), 0, 1) * clamp((P.y - rad - 30 * k - H * 0.2) / (30 * k), 0, 1);
        gameText(c, stop.name.toUpperCase(), P.x, P.y - rad - 30 * k, 14 * k, passed ? 'mint' : '#ffffff');
        gameText(c, '×' + (stop.k / 100).toFixed(2).replace('.', ','), P.x, P.y - rad - 12 * k, 13 * k, passed ? 'mint' : 'gold');
        c.globalAlpha = 1;
      }
    }
    // him, with the jetpack trail
    const A = tripAnchor(), sz = k * 1.12 * (0.6 + 0.4 * appear);
    c.save();
    c.translate(A.x + Math.sin(clock * 1.7) * 6 * k, A.y + Math.cos(clock * 1.3) * 5 * k);
    c.rotate(Math.atan2(FLY.x, -FLY.y) + Math.sin(clock * 2.3) * 0.05);
    c.scale(sz, sz);
    jetTrail(thrust);
    drawSpaceGuy(c, 'fall', clock);
    c.restore();
  }
  function jetTrail(thrust) {
    if (thrust <= 0.01) return;
    const w = SPACE_IMG && SPACE_IMG.naturalWidth ? (SPACE_H * SPACE_IMG.naturalWidth) / SPACE_IMG.naturalHeight : 60;
    const L = (40 + 230 * thrust) * (0.9 + 0.1 * Math.sin(clock * 40));
    const y0 = SPACE_H * 0.34;
    for (const nx of [-0.26 * w, 0.29 * w]) {
      // smoke first, then fire on top
      for (let i = 14; i >= 0; i--) {
        const f = i / 14, y = y0 + L * f, jx = Math.sin(clock * 23 + i * 1.7) * 3 * f;
        c.globalAlpha = (1 - f) * 0.45 * Math.min(1, thrust * 1.5);
        c.fillStyle = '#9aa0b4'; c.beginPath(); c.arc(nx + jx, y + 10, (5 + f * 16 * (0.6 + thrust * 0.5)) * 1.25, 0, 7); c.fill();
      }
      const g = c.createLinearGradient(0, y0, 0, y0 + L * 0.75);
      g.addColorStop(0, 'rgba(255,250,210,1)'); g.addColorStop(0.25, 'rgba(255,200,80,.95)'); g.addColorStop(0.6, 'rgba(255,110,40,.6)'); g.addColorStop(1, 'rgba(255,80,40,0)');
      c.globalAlpha = Math.min(1, thrust * 1.4); c.fillStyle = g;
      c.beginPath(); c.moveTo(nx - 9, y0); c.quadraticCurveTo(nx - 6, y0 + L * 0.4, nx + Math.sin(clock * 31) * 3, y0 + L * 0.75); c.quadraticCurveTo(nx + 6, y0 + L * 0.4, nx + 9, y0); c.fill();
      c.fillStyle = '#ffd23f';
      for (let i = 0; i < 5; i++) { const f = (clock * 2.7 + i * 0.37) % 1; c.globalAlpha = (1 - f) * Math.min(1, thrust); c.fillRect(nx + Math.sin(i * 7 + clock * 9) * 14 * f, y0 + L * 0.9 * f, 3, 3); }
    }
    c.globalAlpha = 1;
  }
  function drawEarth(d) {
    // at the start its edge fills the lower left like in the reference picture
    const rad = Math.max(W, H) * 0.5, r = d * tripSpan();
    const P = { x: -rad * 0.07 - 10 - FLY.x * r, y: H * 0.72 + rad - FLY.y * r };
    if (P.x + rad * 1.15 < 0 || P.y - rad * 1.15 > H) return;
    // glow, ocean, then the picture clipped to the disc
    const g = c.createRadialGradient(P.x, P.y, rad * 0.96, P.x, P.y, rad * 1.12);
    g.addColorStop(0, 'rgba(120,190,255,.55)'); g.addColorStop(1, 'rgba(120,190,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(P.x, P.y, rad * 1.12, 0, 7); c.fill();
    c.fillStyle = '#245f9e'; c.beginPath(); c.arc(P.x, P.y, rad, 0, 7); c.fill();
    if (EARTH_IMG && EARTH_IMG.complete && EARTH_IMG.naturalWidth) {
      const f = rad / EARTH_C.r;
      c.save(); c.beginPath(); c.arc(P.x, P.y, rad * 1.03, 0, 7); c.clip();
      c.drawImage(EARTH_IMG, P.x + EARTH_C.x * -f, P.y - EARTH_C.y * f, EARTH_IMG.naturalWidth * f, EARTH_IMG.naturalHeight * f);
      c.restore();
    }
  }
  function planet(x, y, r, kind) {
    c.save(); c.translate(x, y);
    if (kind === 'saturn') ring(r, true);
    const body = () => { c.beginPath(); c.arc(0, 0, r, 0, 7); };
    const base = { mars: '#e0632e', jupiter: '#e8c39a', saturn: '#f1d58e', uranus: '#9ff0f2', neptune: '#3f6ee8' }[kind];
    body(); ink(c, base, 3);
    c.save(); body(); c.clip();
    if (kind === 'jupiter') {
      const bands = ['#c98a5a', '#f3dcc0', '#b9764a', '#ead1b0', '#c48452', '#f2e2c8', '#a8693f'];
      bands.forEach((col, i) => { c.fillStyle = col; c.fillRect(-r, -r + (i * 2 * r) / bands.length, 2 * r, ((r * 2) / bands.length) * 0.6); });
      c.beginPath(); c.ellipse(r * 0.32, r * 0.28, r * 0.22, r * 0.12, 0, 0, 7); ink(c, '#c8452c', 2);
    } else if (kind === 'mars') {
      for (const [px, py, pr] of [[-0.3, -0.1, 0.28], [0.35, 0.3, 0.2], [0.1, -0.45, 0.16], [-0.05, 0.5, 0.22]]) { c.beginPath(); c.ellipse(px * r, py * r, pr * r, pr * r * 0.6, 0.4, 0, 7); c.fillStyle = '#b5451d'; c.fill(); }
      c.beginPath(); c.ellipse(0, -r * 0.92, r * 0.45, r * 0.18, 0, 0, 7); c.fillStyle = '#ffffff'; c.fill();
    } else if (kind === 'saturn') {
      for (let i = -3; i <= 3; i++) { c.fillStyle = i % 2 ? '#e2bf6e' : '#f6e2a8'; c.fillRect(-r, i * r * 0.26 - r * 0.07, 2 * r, r * 0.14); }
    } else if (kind === 'uranus') {
      c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(-r, -r * 0.2, 2 * r, r * 0.4);
    } else if (kind === 'neptune') {
      c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(-r, -r * 0.35, 2 * r, r * 0.08); c.fillRect(-r, r * 0.3, 2 * r, r * 0.06);
      c.beginPath(); c.ellipse(-r * 0.25, r * 0.05, r * 0.2, r * 0.11, 0, 0, 7); c.fillStyle = '#1d3f9e'; c.fill();
    }
    // night side
    c.beginPath(); c.arc(0, 0, r * 1.05, 0, 7); c.arc(-r * 0.28, -r * 0.28, r * 1.08, 0, 7, true);
    c.fillStyle = 'rgba(10,8,30,.38)'; c.fill('evenodd');
    c.restore();
    body(); c.lineWidth = 3; c.strokeStyle = OUT; c.stroke();
    if (kind === 'saturn') ring(r, false);
    if (kind === 'uranus') { c.beginPath(); c.ellipse(0, 0, r * 0.25, r * 1.45, 0.25, 0, 7); c.lineWidth = 3; c.strokeStyle = 'rgba(220,250,255,.75)'; c.stroke(); }
    c.restore();
  }
  // Saturn's rings: back half before the planet, front half after it
  function ring(r, back) {
    c.save(); c.rotate(-0.35);
    c.beginPath(); c.ellipse(0, 0, r * 1.9, r * 0.5, 0, back ? Math.PI : 0, back ? Math.PI * 2 : Math.PI);
    c.lineWidth = r * 0.22 + 6; c.strokeStyle = OUT; c.stroke();
    c.lineWidth = r * 0.22; c.strokeStyle = '#e9cf8a'; c.stroke();
    c.lineWidth = r * 0.06; c.strokeStyle = '#b8964f'; c.stroke();
    c.restore();
  }
  function asteroids(k, d) {
    for (let i = 0; i < 16; i++) {
      const dd = 3 + ((i * 0.137) % 0.9) - 0.45, side = (i % 2 ? 1 : -1) * (70 + ((i * 53) % 230)) * k;
      const P = tripPos(dd, side, d), r = (9 + ((i * 7) % 16)) * k;
      if (!onScreen(P, 60)) continue;
      c.save(); c.translate(P.x, P.y); c.rotate(clock * (0.4 + (i % 3) * 0.3) + i);
      c.beginPath();
      for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2, r2 = r * (0.75 + ((i * 13 + j * 7) % 10) / 30); c.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); }
      c.closePath(); ink(c, i % 3 ? '#8a7f74' : '#a39586', 2);
      c.beginPath(); c.arc(r * 0.2, -r * 0.15, r * 0.22, 0, 7); c.fillStyle = '#6f655c'; c.fill();
      c.restore();
    }
  }
  function comet(k, d) {
    const P = tripPos(5.5, -(260 - (d - 5) * 200) * k, d);
    if (!onScreen(P, 200)) return;
    const g = c.createLinearGradient(P.x, P.y, P.x + 170 * k, P.y - 60 * k);
    g.addColorStop(0, 'rgba(180,240,255,.9)'); g.addColorStop(1, 'rgba(180,240,255,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(P.x, P.y - 9 * k); c.lineTo(P.x + 170 * k, P.y - 60 * k); c.lineTo(P.x, P.y + 9 * k); c.fill();
    c.beginPath(); c.arc(P.x, P.y, 10 * k, 0, 7); ink(c, '#e8fbff', 2);
  }
  function galaxy(x, y, r) {
    c.save(); c.translate(x, y); c.rotate(clock * 0.15);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, 'rgba(255,240,200,.95)'); g.addColorStop(0.25, 'rgba(200,150,255,.45)'); g.addColorStop(1, 'rgba(90,60,200,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 40; i++) {
      const f = i / 40, a = arm * 2.09 + f * 4.2, r2 = f * r;
      c.globalAlpha = 0.85 - f * 0.6; c.fillStyle = i % 4 ? '#d9c8ff' : '#ffffff';
      c.fillRect(Math.cos(a) * r2, Math.sin(a) * r2 * 0.55, 2.5, 2.5);
    }
    c.restore(); c.globalAlpha = 1;
  }
  function spaceHud(k, mult, money) {
    const pop = 1 + (S.holePop || 0) * 0.1;
    gameText(c, 'SCHWARZES LOCH', W / 2, H * 0.07, 15 * k, '#ffb347');
    c.save(); c.translate(W / 2, H * 0.15); c.scale(pop, pop); gameText(c, 'Multiplikator ' + mult, 0, 0, 24 * k, 'gold'); c.restore();
    gameText(c, 'Gewinn: ' + money, W / 2, H * 0.85, 21 * k, '#ffffff');
    // route: one dot per stop, the marker shows how far he got
    const n = TRIP.length, half = Math.min(W * 0.4, 150 * k), x0 = W / 2 - half, x1 = W / 2 + half, y = H * 0.93;
    const d = Math.min(n - 1, S.flD || 0), px = (i) => lerp(x0, x1, i / (n - 1));
    c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke();
    c.strokeStyle = '#62f0bd'; c.beginPath(); c.moveTo(x0, y); c.lineTo(px(d), y); c.stroke();
    for (let i = 0; i < n; i++) { c.beginPath(); c.arc(px(i), y, 4.5 * Math.min(1.3, k), 0, 7); c.fillStyle = d >= i - 1e-6 ? '#62f0bd' : '#4a4570'; c.fill(); }
    c.beginPath(); c.arc(px(d), y, 7 * Math.min(1.3, k), 0, 7); ink(c, '#ffd23f', 2);
  }
  // The black hole trip, drawn over the world in screen space.
  function drawHoleTrip() {
    const ph = S.phase;
    const k = Math.min(1.6, Math.min(W, H) / 380);
    const money = fmtMoney(ffPay(S.bet, S.mb));
    const mult = '×' + (S.holeShown / 100).toFixed(2).replace('.', ',');
    c.save();
    if (ph === 'hole-in') {
      const p = clamp(S.t / 0.8, 0, 1), e = p * p;
      const hx = (S.hx - cam.x) * scale, hy = (S.hy - cam.y) * scale;
      const cx = lerp(hx, W / 2, ease(p)), cy = lerp(hy, H / 2, ease(p));
      const R = lerp(40 * scale, Math.hypot(W, H) * 0.62, e);
      c.beginPath(); c.arc(cx, cy, R * 1.28, 0, 7); c.fillStyle = '#ff7a1a'; c.fill();
      c.beginPath(); c.arc(cx, cy, R * 1.14, 0, 7); c.fillStyle = '#ffb347'; c.fill();
      c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fillStyle = '#07060b'; c.fill();
      c.lineWidth = 4; c.strokeStyle = OUT; c.stroke();
      if (p > 0.45) gameText(c, money, cx, cy, 22 * k, '#ffffff');
    } else if (ph === 'space-fall') {
      const p = clamp(S.t / 0.8, 0, 1);
      drawSpace(k, 0, p * 0.6, p);
      // coming out of the dark
      c.fillStyle = `rgba(7,6,11,${1 - smooth(p)})`; c.fillRect(0, 0, W, H);
      spaceHud(k, mult, money);
    } else if (ph === 'space') {
      const arrived = S.flArrive !== undefined ? S.t - S.flArrive : -1;
      drawSpace(k, S.flD, arrived >= 0 ? Math.max(0, 1 - arrived * 2) * 0.3 : 0.35 + Math.min(1, S.flV / 1.6), 1);
      if (S.flFlash) { c.fillStyle = `rgba(255,255,255,${S.flFlash * 0.18})`; c.fillRect(0, 0, W, H); }
      spaceHud(k, mult, money);
      if (arrived >= 0) {
        const stop = TRIP[Math.min(TRIP.length - 1, Math.floor(S.flEnd + 1e-6))];
        const a = backOut(arrived / 0.45);
        c.save(); c.translate(W / 2, H * 0.3); c.scale(a, a);
        gameText(c, stop.dest, 0, 0, Math.min(30 * k, W / (stop.dest.length * 0.62)), '#ffb347'); c.restore();
      }
    } else if (ph === 'hole-out') {
      c.fillStyle = `rgba(255,255,255,${clamp(1 - S.t / 0.45, 0, 1)})`; c.fillRect(0, 0, W, H);
    }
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
    // for tests: current motion (world px/s) and phase
    probe() { return { vy: S.vy, vx: S.vx, x: S.x, y: S.y, cloudTop: S.cloudTop, endX: S.endX, phase: S.phase, viewH: H / scale }; },
    destroy() { cancelAnimationFrame(raf); raf = 0; ro.disconnect(); if (S.resolve) finish(); },
  };
}
