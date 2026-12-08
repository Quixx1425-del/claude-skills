// Plinko physics engine.
// A small, deterministic 2D rigid-ball simulation: gravity, air drag,
// restitution, tangential friction and circle/capsule collisions against
// pins, the slanted side walls and the bucket dividers.
// The same code runs in the browser and in Node (tests/calibration).
//
// World units: horizontal pin spacing = 1.

// Base tuning was found by measuring the landing spread against an ideal
// Galton board (see tests/calibrate.mjs); TIME then scales the whole
// simulation consistently (g ~ T^2, drags ~ T, velocity thresholds ~ T)
// so a 16-row drop takes about three seconds.
const T = 2.4;
export const PHYS = Object.freeze({
  dt: 1 / 240,        // fixed timestep (s)
  recordEvery: 2,     // store every 2nd step -> 120 Hz trajectory
  gravity: 24 * T * T,// units / s^2
  drag: 0.2 * T,      // vertical air drag (1/s)
  dragX: 1 * T,       // horizontal drag: air + spin losses (1/s)
  restitution: 0.42,  // normal bounce
  friction: 0.1,      // tangential velocity loss per contact
  jitter: 0.28,       // max deflection of the contact normal (rad): pin/ball imperfection
  vJitter: 0.4 * T,   // min impact speed for jitter
  vHit: 0.6 * T,      // min impact speed that lights a pin
  ballR: 0.3,
  pinR: 0.095,
  gapY: 0.94,
  maxSteps: 240 * 15,
})

// Risk levels: each risk has its own board size (rows) and pay table.
// Multipliers are stored in hundredths (integer math for payouts).
// The tables were fitted to the slot frequencies measured from this physics
// (js/plinko-stats.js, 400,000 drops per level, tests/calibrate.mjs) for an
// expected return of roughly 98.5-99 %.
export const RISKS = Object.freeze({
  low: {
    id: 'low', label: 'Low', rows: 8,
    m100: [500, 190, 110, 90, 60, 90, 110, 190, 500],
  },
  medium: {
    id: 'medium', label: 'Medium', rows: 12,
    m100: [2500, 800, 300, 150, 105, 60, 30, 60, 105, 150, 300, 800, 2500],
  },
  high: {
    id: 'high', label: 'High', rows: 16,
    m100: [50000, 7500, 1800, 450, 180, 90, 30, 20, 20, 20, 30, 90, 180, 450, 1800, 7500, 50000],
  },
});

export function fmtMult(m100) {
  const m = m100 / 100;
  const str = m >= 100 || Number.isInteger(m) ? String(Math.round(m * 100) / 100) : m.toFixed(m100 % 10 === 0 ? 1 : 2);
  return str.replace('.', ',') + '×';
}

// Integer payout in cents.
export function payoutFor(betCents, m100) {
  return Math.round((betCents * m100) / 100);
}

// Mulberry32 - small, fast, seedable PRNG.
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const boardCache = new Map();

export function buildBoard(rows) {
  if (boardCache.has(rows)) return boardCache.get(rows);
  const { gapY, pinR } = PHYS;
  const pins = [];
  for (let r = 0; r < rows; r++) {
    const n = r + 3;
    for (let j = 0; j < n; j++) pins.push({ x: j - (n - 1) / 2, y: r * gapY, r });
  }
  const lastY = (rows - 1) * gapY;
  const lastN = rows + 2;
  const x0 = -(lastN - 1) / 2;
  const slots = rows + 1;
  const dividerLen = 0.62;
  const bucketY = lastY + dividerLen + 0.05;

  // Capsule segments. The side rails run parallel to the outer pins, half a
  // pin spacing outside them: too close for the ball to slip between rail
  // and pin, so the ball can never leave the board, yet far enough that the
  // rails don't guide balls along the edge. Dividers hang below the last row.
  const segs = [];
  const topY = -1.6;
  const railOff = 0.5;
  const slope = (x0 - -1) / lastY; // dx per dy of the left outer-pin line
  const railR = 0.04;
  segs.push({ ax: -1 - railOff + slope * topY, ay: topY, bx: x0 - railOff, by: lastY + dividerLen, r: railR, kind: 'wall' });
  segs.push({ ax: 1 + railOff - slope * topY, ay: topY, bx: -x0 + railOff, by: lastY + dividerLen, r: railR, kind: 'wall' });
  for (let j = 0; j < lastN; j++) {
    const x = x0 + j;
    segs.push({ ax: x, ay: lastY, bx: x, by: lastY + dividerLen, r: pinR * 0.75, kind: 'div' });
  }
  const board = {
    rows, pins, segs, slots, x0, lastY, bucketY, topY, railOff, dividerLen,
    width: lastN - 1, // distance between outer pins of last row
    slotX: (i) => x0 + i + 0.5,
  };
  boardCache.set(rows, board);
  return board;
}

// Spatial index: pins grouped per row for cheap lookup.
function rowRange(board, y) {
  const { gapY, ballR, pinR } = PHYS;
  const reach = ballR + pinR;
  const r0 = Math.max(0, Math.floor((y - reach) / gapY));
  const r1 = Math.min(board.rows - 1, Math.ceil((y + reach) / gapY));
  return [r0, r1];
}

function pinIndex(r, j) {
  // pins before row r: sum_{k<r}(k+3) = r(r+5)/2
  return (r * (r + 5)) / 2 + j;
}

// Simulate a single ball. Returns the landing slot, the recorded
// trajectory (x,y pairs at 120 Hz) and pin-contact events.
export function simulateDrop(board, seed, P = PHYS) {
  const rand = rng(seed);
  let x = (rand() - 0.5) * 0.36;
  let y = -1.15;
  let vx = (rand() - 0.5) * 0.25 * T;
  let vy = 0;
  const reach = P.ballR + P.pinR;
  const out = [];
  const hits = [];
  const lastHit = new Map();
  const dampX = Math.exp(-P.dragX * P.dt);
  const dampY = Math.exp(-P.drag * P.dt);
  let step = 0;
  let slot = -1;

  const collide = (cx, cy, rad, pin) => {
    const dx = x - cx, dy = y - cy;
    const min = P.ballR + rad;
    const d2 = dx * dx + dy * dy;
    if (d2 >= min * min || d2 === 0) return;
    const d = Math.sqrt(d2);
    let nx = dx / d, ny = dy / d;
    // positional correction
    x = cx + nx * min;
    y = cy + ny * min;
    const vn = vx * nx + vy * ny;
    if (vn >= 0) return;
    // tiny surface imperfection: perturb the contact normal
    if (vn < -P.vJitter) {
      const a = (rand() * 2 - 1) * P.jitter;
      const c = Math.cos(a), s = Math.sin(a);
      const tx = nx * c - ny * s; ny = nx * s + ny * c; nx = tx;
    }
    const vn2 = vx * nx + vy * ny;
    if (vn2 >= 0) return;
    const tvx = vx - vn2 * nx, tvy = vy - vn2 * ny;
    vx = tvx * (1 - P.friction) - P.restitution * vn2 * nx;
    vy = tvy * (1 - P.friction) - P.restitution * vn2 * ny;
    if (pin >= 0 && vn < -P.vHit) {
      const prev = lastHit.get(pin);
      if (prev === undefined || step - prev > 24) {
        hits.push(step, pin, Math.min(1, -vn / (5 * T)));
      }
      lastHit.set(pin, step);
    }
  };

  const collideSeg = (s) => {
    const abx = s.bx - s.ax, aby = s.by - s.ay;
    let t = ((x - s.ax) * abx + (y - s.ay) * aby) / (abx * abx + aby * aby);
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    collide(s.ax + abx * t, s.ay + aby * t, s.r, -1);
  };

  while (step < P.maxSteps) {
    vy += P.gravity * P.dt;
    vx *= dampX; vy *= dampY;
    x += vx * P.dt;
    y += vy * P.dt;

    if (y > -reach) {
      const [r0, r1] = rowRange(board, y);
      for (let r = r0; r <= r1; r++) {
        const n = r + 3;
        // only pins horizontally close to the ball
        const jc = Math.round(x + (n - 1) / 2);
        for (let j = Math.max(0, jc - 1); j <= Math.min(n - 1, jc + 1); j++) {
          const p = board.pins[pinIndex(r, j)];
          if (Math.abs(p.x - x) < reach && Math.abs(p.y - y) < reach) collide(p.x, p.y, P.pinR, pinIndex(r, j));
        }
      }
    }
    for (const s of board.segs) {
      if (s.kind === 'div' && (y < board.lastY - 0.3 || Math.abs(s.ax - x) > 0.6)) continue;
      collideSeg(s);
    }

    if (step % P.recordEvery === 0) out.push(x, y);
    step++;

    if (y >= board.bucketY) {
      slot = Math.floor(x - board.x0);
      slot = slot < 0 ? 0 : slot >= board.slots ? board.slots - 1 : slot;
      out.push(x, y);
      break;
    }
    // Safety: a ball balanced on a pin forever is physically impossible
    // with jitter, but guard against pathological states anyway.
    if (step === P.maxSteps - 1) { vx += (rand() - 0.5) * 2; }
  }
  if (slot < 0) {
    slot = Math.min(board.slots - 1, Math.max(0, Math.floor(x - board.x0)));
  }
  return {
    slot,
    frames: Float32Array.from(out),
    hits,
    rate: 1 / (P.dt * P.recordEvery),
    duration: out.length / 2 / (1 / (P.dt * P.recordEvery)),
  };
}
