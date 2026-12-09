// Freifall: a stuntman jumps out of a plane. A counter under him grows while
// he falls; things he touches on the way change it. Where (and whether) he
// lands decides the payout.
//
// The whole round is decided by the server from one random seed with
// generateFall(); the page only animates the result it gets back.
// Amounts are in "mb": ten-thousandths of the base bet (10000 mb = 1× bet).

export const FF_MODES = {
  base: { id: 'base', label: 'Normal', cost: 1, accident: 1 / 3 },
  ante: { id: 'ante', label: 'Ante', cost: 1.5, accident: 0 },   // 1.5× = 1 / (1 − 1/3): same payback as normal
  chaos: { id: 'chaos', label: 'Chaos', cost: 100, accident: 0 },
};

export const FF = {
  WORLD_W: 600,       // world width in px; the canvas scales it to fit
  PLANE_Y: 260,       // the door of the plane
  GROUND: 6400,       // y of the grass
  SLOT_START: 600,    // first possible encounter
  SLOT_GAP: 100,      // one encounter slot per 100 px of fall
  SLOT_END: 5700,
  GAIN: 0.8,          // mb per px of fall: +0.008× bet per 100 px
  CAP: 50_000_000,    // max win 5.000× base bet
};

// Effects of things in the sky (mb or factors). puff (cloud bounce) changes nothing.
export const FF_EFFECT = {
  btc: 1000,        // bitcoin: +0.1× bet
  cap: 500,         // +0.05× bet
  satellite: 500,   // +0.05× bet (chaos only, replaces clouds)
  flip: 500,        // +0.05× bet (a bounce with a full turn)
  // storm: counter halved, hole: counter × 1.00–11.00, cloud: he gets stuck, round ends
};

// Landing zones: payout = counter × mult, except the golden dome which pays a flat 5.000×.
export const FF_ZONES = {
  grass: { id: 'grass', label: 'Wiese', mult: 1 },
  truck: { id: 'truck', label: 'Pickup', mult: 5 },
  tower: { id: 'tower', label: 'Billionaire Tower', mult: 50 },
  tramp: { id: 'tramp', label: 'Geldberg', mult: 100 },
  dome: { id: 'dome', label: 'Luxus-Villa', flat: FF.CAP },
  // he lands on the grass, his best friend rides up and hands him an award
  friend: { id: 'friend', label: 'Best Friend Award', mult: 7.29 },
};

// Probability of each encounter per slot.
const SLOT_P = {
  // cloud = he gets stuck (round ends), puff = a cloud he bounces off. About 1 in 5
  // clouds he touches holds him. The puff takes its share from "nothing happens",
  // so all other chances (and the payout rate) stay exactly the same.
  normal: [['btc', 0.10], ['cap', 0.20], ['flip', 0.05], ['storm', 0.045], ['cloud', 0.026], ['hole', 0.006], ['puff', 0.10]],
  chaos: [['btc', 0.12], ['satellite', 0.22], ['cap', 0.05], ['flip', 0.05], ['storm', 0.04], ['hole', 0.012]],
};
// Probability of each landing zone (the rest is grass). Tuned so that every
// mode pays back 96 % of what it costs (see tests/freefall.test.mjs).
export const ZONE_P = {
  normal: [['dome', 0.00002], ['tramp', 0.003], ['tower', 0.00868], ['truck', 0.0702], ['friend', 0.015]],
  chaos: [['dome', 0.002], ['tramp', 0.06], ['tower', 0.33622], ['truck', 0.2374], ['friend', 0.04]],
};

// Small, fast, seedable PRNG (sfc32), the same on server and page.
export function rng(seed) {
  let a = 0x9e3779b9, b = 0x243f6a88, c = 0xb7e15162, d = seed >>> 0;
  const next = () => {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0;
    const t = (a + b) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    d = (d + 1) | 0;
    const r = (t + d) | 0;
    c = (c + r) | 0;
    return (r >>> 0) / 4294967296;
  };
  for (let i = 0; i < 12; i++) next();
  return next;
}

function pick(r, table) {
  let u = r();
  for (const [k, p] of table) { if (u < p) return k; u -= p; }
  return null;
}

// Black hole factor in hundredths: 1.00× to 11.00×, smaller values more often (mean ≈ 5×).
export function holeK100(u) {
  return 100 + Math.floor(1000 * Math.pow(u, 1.5));
}

// Decides one round. Returns everything the page needs to replay it:
//   { mode, accident, events: [{y, type, k100?, c}], end: {type, y, zone?, c, mb} }
// c = counter in mb after the event, mb = final win in mb (before mode cost).
export function generateFall(seed, modeId) {
  const mode = FF_MODES[modeId];
  if (!mode) throw new Error('mode');
  const r = rng(seed);
  const world = modeId === 'chaos' ? 'chaos' : 'normal';
  const out = { mode: modeId, accident: null, events: [], end: null };
  if (r() < mode.accident) {
    out.accident = r() < 0.55 ? 'engine' : 'bird';
    out.end = { type: 'accident', y: FF.PLANE_Y, c: 0, mb: 0 };
    return out;
  }
  let c = 0, lastY = FF.PLANE_Y;
  const grow = (y) => { c = Math.min(FF.CAP, c + (y - lastY) * FF.GAIN); lastY = y; };
  for (let y0 = FF.SLOT_START; y0 <= FF.SLOT_END; y0 += FF.SLOT_GAP) {
    const type = pick(r, SLOT_P[world]);
    const y = y0 + Math.floor(r() * (FF.SLOT_GAP * 0.6));
    if (!type) continue;
    grow(y);
    const ev = { y, type };
    if (type === 'cloud') {
      ev.c = c;
      out.events.push(ev);
      out.end = { type: 'cloud', y, c, mb: c };
      return out;
    }
    if (type === 'storm') c = Math.floor(c / 2);
    else if (type === 'puff') { /* a cloud he bounces off: no money */ }
    else if (type === 'hole') { ev.k100 = holeK100(r()); c = Math.min(FF.CAP, Math.floor((c * ev.k100) / 100)); }
    else c = Math.min(FF.CAP, c + FF_EFFECT[type]);
    if (type === 'flip') ev.dir = r() < 0.5 ? 1 : -1;
    ev.c = c;
    out.events.push(ev);
  }
  const zone = pick(r, ZONE_P[world]) || 'grass';
  const Z = FF_ZONES[zone];
  const y = landingY(zone);
  grow(y);
  const mb = Z.flat ? Z.flat : Math.min(FF.CAP, c * Z.mult);
  out.end = { type: 'ground', y, zone, c, mb };
  return out;
}

// Where the stuntman stops for each zone (roofs are above the grass).
export function landingY(zone) {
  if (zone === 'tower') return FF.GROUND - 470;
  if (zone === 'dome') return FF.GROUND - 150;
  if (zone === 'truck') return FF.GROUND - 64;
  if (zone === 'tramp') return FF.GROUND - 40;
  return FF.GROUND;
}

// Counter shown at fall height y (mb), replaying the events.
export function counterAt(fall, y) {
  let c = 0, lastY = FF.PLANE_Y;
  for (const ev of fall.events) {
    if (ev.y > y) break;
    c = Math.min(FF.CAP, c + (ev.y - lastY) * FF.GAIN);
    lastY = ev.y;
    c = ev.c;
  }
  const endY = fall.end ? fall.end.y : y;
  return Math.min(FF.CAP, c + (Math.min(y, endY) - lastY) * FF.GAIN);
}

// What one jump costs in cents (ante is 1.5×, rounded to whole cents).
export const ffCost = (bet, mode) => Math.round(bet * FF_MODES[mode].cost);

// Win in cents for a base bet (cents) and a result in mb.
export const ffPay = (bet, mb) => Math.floor((bet * mb) / 10000);

// How a finished jump ended, for result bars and history lists.
export const FF_END_LABEL = {
  engine: 'Unfall: Triebwerk', bird: 'Unfall: Vogel', cloud: 'Auf Wolke gelandet',
  grass: 'Wiese', friend: 'Best Friend Award ×7,29', truck: 'Pickup ×5', tower: 'Billionaire Tower ×50', tramp: 'Geldberg ×100', dome: 'Luxus-Villa 5.000×',
};
export const ffEndLabel = (r) => FF_END_LABEL[r.end === 'cloud' ? 'cloud' : r.zone] || '';
