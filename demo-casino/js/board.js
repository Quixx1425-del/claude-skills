// Canvas renderer for the Plinko board. It draws exactly the trajectory the
// physics engine produced (interpolated between 120 Hz samples), lights the
// pins the ball really touched and bounces the bucket it really landed in.
import { PHYS, buildBoard, fmtMult } from './plinko-engine.js';
import { heat } from './ui.js';

const BUCKET_W = 0.9, BUCKET_H = 0.66, BUCKET_GAP = 0.1;

export class BoardRenderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.opts = opts; // { compact, showRails }
    this.balls = [];
    this.pinGlow = new Map();   // pin index -> start time
    this.bucketHit = new Map(); // slot -> start time
    this.running = false;
    this.visible = true;
    this.dpr = 1;
    this.static = document.createElement('canvas');
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas);
    this.tick = this.tick.bind(this);
  }

  setRisk(risk) {
    this.risk = risk;
    this.board = buildBoard(risk.rows);
    this.labels = risk.m100.map((m) => fmtMult(m));
    this.colors = risk.m100.map((_, i) => heat(i, risk.m100.length));
    this.pinGlow.clear();
    this.bucketHit.clear();
    this.resize(true);
  }

  resize(force) {
    const c = this.canvas;
    const w = c.clientWidth, h = c.clientHeight;
    if (!w || !h || !this.board) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    if (!force && w === this.w && h === this.h && dpr === this.dpr) return;
    this.w = w; this.h = h; this.dpr = dpr;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const b = this.board;
    const half = -b.x0 + b.railOff + 0.25;
    const y0 = -1.45, y1 = b.bucketY + BUCKET_GAP + BUCKET_H + 0.15;
    const padX = this.opts.compact ? 6 : 24, padY = this.opts.compact ? 6 : 14;
    const s = Math.min((w - padX * 2) / (half * 2), (h - padY * 2) / (y1 - y0));
    this.s = s;
    this.ox = w / 2;
    this.oy = padY + (h - padY * 2 - (y1 - y0) * s) / 2 - y0 * s;
    this.drawStatic();
    this.draw(performance.now());
  }

  X(x) { return this.ox + x * this.s; }
  Y(y) { return this.oy + y * this.s; }

  drawStatic() {
    const { board: b, s, dpr } = this;
    const sc = this.static;
    sc.width = this.canvas.width; sc.height = this.canvas.height;
    const g = sc.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    // rails: the board's frame, also physical walls in the simulation
    if (this.opts.showRails !== false) {
      for (const seg of b.segs) {
        if (seg.kind !== 'wall') continue;
        const grad = g.createLinearGradient(0, this.Y(seg.ay), 0, this.Y(seg.by));
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.35, 'rgba(255,255,255,.10)');
        grad.addColorStop(1, 'rgba(255,255,255,.18)');
        g.strokeStyle = grad;
        g.lineWidth = Math.max(1.5, seg.r * 2 * s);
        g.lineCap = 'round';
        g.beginPath(); g.moveTo(this.X(seg.ax), this.Y(seg.ay)); g.lineTo(this.X(seg.bx), this.Y(seg.by)); g.stroke();
      }
    }
    // dividers
    g.strokeStyle = 'rgba(255,255,255,.10)';
    g.lineCap = 'round';
    for (const seg of b.segs) {
      if (seg.kind !== 'div') continue;
      g.lineWidth = Math.max(1, seg.r * 2 * s);
      g.beginPath(); g.moveTo(this.X(seg.ax), this.Y(seg.ay)); g.lineTo(this.X(seg.bx), this.Y(seg.by)); g.stroke();
    }
    // pins
    const pr = Math.max(1.6, PHYS.pinR * s);
    for (const p of b.pins) {
      const x = this.X(p.x), y = this.Y(p.y);
      g.fillStyle = 'rgba(255,255,255,.06)';
      g.beginPath(); g.arc(x, y + pr * 0.6, pr * 1.25, 0, Math.PI * 2); g.fill();
      const rg = g.createRadialGradient(x - pr * 0.35, y - pr * 0.4, pr * 0.1, x, y, pr);
      rg.addColorStop(0, '#ffffff'); rg.addColorStop(1, '#cfc8f0');
      g.fillStyle = rg;
      g.beginPath(); g.arc(x, y, pr, 0, Math.PI * 2); g.fill();
    }
  }

  addBall(sim, { onLand, onHit, color } = {}) {
    this.balls.push({ sim, t0: performance.now(), hitIdx: 0, onLand, onHit, color: color || '#ff5c8a', landed: false });
    this.start();
  }

  start() {
    if (this.running) return;
    this.running = true;
    requestAnimationFrame(this.tick);
  }

  // Resolve every ball whose time has passed even if no frame was drawn
  // (tab in background, view hidden).
  catchUp(now = performance.now()) {
    for (const ball of this.balls) {
      const t = (now - ball.t0) / 1000;
      if (!ball.landed && t >= ball.sim.duration) this.land(ball, now);
    }
    this.balls = this.balls.filter((bb) => !bb.landed);
  }

  land(ball, now) {
    ball.landed = true;
    this.bucketHit.set(ball.sim.slot, now);
    ball.onLand && ball.onLand();
  }

  tick(now) {
    const sim = PHYS;
    for (const ball of this.balls) {
      const t = (now - ball.t0) / 1000;
      const step = t / sim.dt;
      const hits = ball.sim.hits;
      while (ball.hitIdx < hits.length && hits[ball.hitIdx] <= step) {
        this.pinGlow.set(hits[ball.hitIdx + 1], now);
        ball.onHit && ball.onHit(hits[ball.hitIdx + 2]);
        ball.hitIdx += 3;
      }
      if (!ball.landed && t >= ball.sim.duration) this.land(ball, now);
    }
    this.balls = this.balls.filter((b) => !b.landed);
    this.draw(now);
    const animating = this.balls.length || [...this.pinGlow.values()].some((v) => now - v < 600) || [...this.bucketHit.values()].some((v) => now - v < 500) || this.opts.loop;
    if (animating) requestAnimationFrame(this.tick); else this.running = false;
  }

  ballPos(ball, now) {
    const f = ball.sim.frames, rate = ball.sim.rate;
    const n = f.length / 2;
    const fi = Math.min(n - 1, Math.max(0, ((now - ball.t0) / 1000) * rate));
    const i = Math.floor(fi), k = fi - i, j = Math.min(n - 1, i + 1);
    return [f[i * 2] + (f[j * 2] - f[i * 2]) * k, f[i * 2 + 1] + (f[j * 2 + 1] - f[i * 2 + 1]) * k];
  }

  draw(now) {
    if (!this.board || !this.w) return;
    const { ctx: g, dpr, s, board: b } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.drawImage(this.static, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    // pin glows
    const pr = Math.max(1.6, PHYS.pinR * s);
    for (const [idx, t0] of this.pinGlow) {
      const a = 1 - (now - t0) / 600;
      if (a <= 0) { this.pinGlow.delete(idx); continue; }
      const p = b.pins[idx];
      const x = this.X(p.x), y = this.Y(p.y);
      g.fillStyle = `rgba(143,240,255,${0.28 * a})`;
      g.beginPath(); g.arc(x, y, pr * (1.6 + (1 - a) * 2.6), 0, Math.PI * 2); g.fill();
      g.fillStyle = `rgba(255,255,255,${a})`;
      g.beginPath(); g.arc(x, y, pr * 1.15, 0, Math.PI * 2); g.fill();
    }

    // buckets
    const fontPx = Math.max(8, Math.min(16, s * 0.3));
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < b.slots; i++) {
      const hitT = this.bucketHit.get(i);
      let dy = 0, glow = 0;
      if (hitT !== undefined) {
        const e = (now - hitT) / 500;
        if (e >= 1) this.bucketHit.delete(i);
        else { dy = Math.sin(e * Math.PI) * 0.16; glow = 1 - e; }
      }
      const cx = this.X(b.slotX(i)), w = BUCKET_W * s, hh = BUCKET_H * s;
      const top = this.Y(b.bucketY + BUCKET_GAP + dy);
      const r = Math.min(6, w * 0.18);
      if (glow) { g.shadowColor = this.colors[i]; g.shadowBlur = 22 * glow; }
      g.fillStyle = shade(this.colors[i], -0.38);
      roundRect(g, cx - w / 2, top + Math.max(2, s * 0.07), w, hh, r); g.fill();
      g.fillStyle = this.colors[i];
      roundRect(g, cx - w / 2, top, w, hh, r); g.fill();
      g.shadowBlur = 0;
      if (glow) { g.fillStyle = `rgba(255,255,255,${0.35 * glow})`; roundRect(g, cx - w / 2, top, w, hh, r); g.fill(); }
      let fp = fontPx;
      g.font = `800 ${fp}px Manrope, system-ui, sans-serif`;
      let label = this.labels[i];
      while (g.measureText(label).width > w - 3 && fp > 6) { fp -= 0.5; g.font = `800 ${fp}px Manrope, system-ui, sans-serif`; }
      if (g.measureText(label).width > w - 2) label = label.replace('×', '');
      g.fillStyle = 'rgba(40,8,18,.92)';
      g.fillText(label, cx, top + hh / 2 + 0.5);
    }

    // balls
    const br = PHYS.ballR * s;
    for (const ball of this.balls) {
      const [x, y] = this.ballPos(ball, now);
      // short motion trail
      for (let k = 1; k <= 4; k++) {
        const [tx, ty] = this.ballPos({ ...ball, t0: ball.t0 + k * 14 }, now);
        g.fillStyle = hexA(ball.color, 0.12 / k);
        g.beginPath(); g.arc(this.X(tx), this.Y(ty), br * (1 - k * 0.1), 0, Math.PI * 2); g.fill();
      }
      const X = this.X(x), Y = this.Y(y);
      g.shadowColor = ball.color; g.shadowBlur = br * 1.6;
      const rg = g.createRadialGradient(X - br * 0.35, Y - br * 0.4, br * 0.1, X, Y, br);
      rg.addColorStop(0, '#ffe3ec'); rg.addColorStop(0.35, ball.color); rg.addColorStop(1, shade(ball.color, -0.35));
      g.fillStyle = rg;
      g.beginPath(); g.arc(X, Y, br, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
    }
  }

  // Screen position of a slot's bucket (for overlays).
  bucketRect(i) {
    const b = this.board;
    return { x: this.X(b.slotX(i)), y: this.Y(b.bucketY + BUCKET_GAP), w: BUCKET_W * this.s, h: BUCKET_H * this.s };
  }

  get busy() { return this.balls.length > 0; }

  destroy() { this.ro.disconnect(); this.opts.loop = false; this.balls = []; }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function parse(c) {
  if (c[0] === '#') return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  return c.match(/\d+/g).slice(0, 3).map(Number);
}
function shade(c, amt) {
  const [r, g, b] = parse(c).map((v) => Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt));
  return `rgb(${r},${g},${b})`;
}
function hexA(c, a) { const [r, g, b] = parse(c); return `rgba(${r},${g},${b},${a})`; }
