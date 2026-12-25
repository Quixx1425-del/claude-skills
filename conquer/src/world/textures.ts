import * as THREE from 'three';
import { fbm, hash, noise } from './noise';

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Malt Farbe und Relief in einem Durchgang. `meters` ist die Kantenlänge einer Kachel in der Welt. */
function paint(size: number, meters: number, fn: (u: number, v: number, x: number, y: number) => { color: Rgb; height: number }) {
  const make = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c; };
  const colorCanvas = make(); const bumpCanvas = make();
  const cc = colorCanvas.getContext('2d')!; const bc = bumpCanvas.getContext('2d')!;
  const ci = cc.createImageData(size, size); const bi = bc.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const { color, height } = fn(x / size, y / size, x, y);
    const i = (y * size + x) * 4;
    ci.data[i] = color[0]; ci.data[i + 1] = color[1]; ci.data[i + 2] = color[2]; ci.data[i + 3] = 255;
    bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = height * 255; bi.data[i + 3] = 255;
  }
  cc.putImageData(ci, 0, 0); bc.putImageData(bi, 0, 0);
  const wrap = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / meters, 1 / meters); t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return { map: wrap(colorCanvas, true), bumpMap: wrap(bumpCanvas, false) };
}

/** Maserung läuft entlang u. Ergebnis 0..1. */
function grain(u: number, v: number, seed: number) {
  const warp = fbm(u * 4, v * 4, 4, 3, seed) * 0.35;
  const rings = 0.5 + 0.5 * Math.sin((v * 9 + warp * 5) * Math.PI * 2);
  const fibre = noise(u * 12, v * 260, 260, seed + 9);
  return rings * 0.45 + fibre * 0.55;
}

/** Dielenboden: Reihen quer zu v, versetzte Stöße, jede Diele eigener Ton. */
export function planks(light: string, dark: string) {
  const a = rgb(light); const b = rgb(dark); const rows = 12;
  return paint(1024, 1.8, (u, v) => {
    const row = Math.floor(v * rows); const fv = v * rows - row;
    const shift = hash(row, 3, 1); const cols = 2;
    const pu = (u + shift) * cols; const col = Math.floor(pu) % cols; const fu = pu - Math.floor(pu);
    const id = hash(row, col, 7);
    const g = grain(u, v + id, 20 + Math.floor(id * 6));
    const edge = Math.min(Math.min(fv, 1 - fv) * 0.15, Math.min(fu, 1 - fu) * 0.9);
    const gap = Math.min(1, edge / 0.0028);
    const c = mix(b, a, 0.18 + id * 0.42 + g * 0.42);
    const shade = 0.42 + 0.58 * gap;
    return { color: [c[0] * shade, c[1] * shade, c[2] * shade], height: 0.25 + 0.65 * gap + g * 0.08 };
  });
}
export function wood(light: string, dark: string, seed: number) {
  const a = rgb(light); const b = rgb(dark);
  return paint(512, 0.9, (u, v) => { const g = grain(u, v, seed); return { color: mix(b, a, 0.15 + g * 0.85), height: 0.5 + g * 0.3 }; });
}
export function plaster(color: string) {
  const c = rgb(color);
  return paint(512, 1.3, (u, v) => {
    const n = fbm(u * 24, v * 24, 24, 4, 3); const big = fbm(u * 3, v * 3, 3, 3, 8);
    const k = 0.965 + big * 0.05 + n * 0.015;
    return { color: [c[0] * k, c[1] * k, c[2] * k], height: n };
  });
}
/** Leinwandbindung mit unregelmäßiger Fadenstärke. */
export function weave(color: string, second: string, meters = 0.22, threads = 48) {
  const a = rgb(color); const b = rgb(second);
  return paint(512, meters, (u, v) => {
    const x = u * threads; const y = v * threads; const over = (Math.floor(x) + Math.floor(y)) % 2 === 0;
    const across = Math.sin((x % 1) * Math.PI); const along = Math.sin((y % 1) * Math.PI);
    const h = over ? across * 0.75 + along * 0.25 : along * 0.75 + across * 0.25;
    const slub = noise(over ? x : x * 0.12, over ? y * 0.12 : y, threads, over ? 4 : 5);
    return { color: mix(b, a, 0.35 * h + 0.65 * slub), height: h * (0.6 + slub * 0.4) };
  });
}
/** Schlaufenteppich mit Rautenmuster. */
export function rug(base: string, line: string) {
  const a = rgb(base); const b = rgb(line);
  return paint(1024, 1, (u, v) => {
    const loop = Math.abs(Math.sin(u * 150 * Math.PI)) * Math.abs(Math.sin(v * 150 * Math.PI + Math.floor(u * 150) * 1.57));
    const wobble = (noise(u * 40, v * 40, 40, 2) - 0.5) * 0.02;
    const d1 = Math.abs((((u + v) * 2 + wobble) % 1) - 0.5); const d2 = Math.abs((((u - v + 1) * 2 + wobble) % 1) - 0.5);
    const lineAt = Math.min(d1, d2) < 0.035 ? 1 : 0;
    const k = 0.8 + loop * 0.2 + (noise(u * 80, v * 80, 80, 6) - 0.5) * 0.12;
    const c = mix(a, b, lineAt);
    return { color: [c[0] * k, c[1] * k, c[2] * k], height: loop * 0.8 };
  });
}
export function cardboard() {
  const a = rgb('#b98d5c');
  return paint(256, 0.5, (u, v) => {
    const f = noise(u * 60, v * 8, 60, 2) * 0.5 + noise(u * 90, v * 90, 90, 3) * 0.5; const k = 0.88 + f * 0.18;
    return { color: [a[0] * k, a[1] * k, a[2] * k], height: 0.5 + Math.sin(v * 160) * 0.2 };
  });
}

/** Stadt am Horizont. R = Gebäudemaske, G = beleuchtete Fenster, B = Tiefenstaffelung. */
export function skyline() {
  const w = 2048; const h = 512; const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
  let i = 0; const r = (lo: number, hi: number) => lo + hash(++i, 5, 99) * (hi - lo);
  for (let layer = 0; layer < 3; layer++) {
    for (let x = -40; x < w; ) {
      const bw = r(46, 120) * (1 + layer * 0.35); const bh = r(0.22, 0.62) * h * (1 - layer * 0.2);
      g.fillStyle = `rgb(255,0,${70 + layer * 80})`; g.fillRect(x, h - bh, bw, bh);
      if (r(0, 1) < 0.3) g.fillRect(x + bw * 0.4, h - bh - 22, 5, 22);
      if (r(0, 1) < 0.35) g.fillRect(x + bw * 0.2, h - bh - 12, bw * 0.35, 12);
      const s = 13 + layer * 5;
      for (let wx = x + 7; wx < x + bw - 9; wx += s) for (let wy = h - bh + 11; wy < h; wy += s * 1.25) {
        if (r(0, 1) < 0.36) { g.fillStyle = `rgb(255,${Math.floor(r(90, 255))},${70 + layer * 80})`; g.fillRect(wx, wy, s * 0.42, s * 0.55); }
      }
      x += bw + r(-12, 14);
    }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}

/** Drei abstrakte Siebdrucke, passend zur Farbwelt des Raums. */
export function artPrint(variant: number) {
  const c = document.createElement('canvas'); c.width = 420; c.height = 600; const g = c.getContext('2d')!;
  g.fillStyle = '#ece5d6'; g.fillRect(0, 0, 420, 600);
  const disc = (x: number, y: number, r: number, col: string) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  if (variant === 0) {
    disc(210, 215, 112, '#d8583a');
    for (let k = 0; k < 7; k++) { g.fillStyle = k % 2 ? '#24423f' : '#ece5d6'; g.fillRect(60, 285 + k * 32, 300, 18 + k * 2); }
  } else if (variant === 1) {
    g.fillStyle = '#24423f'; g.beginPath(); g.moveTo(50, 500); g.lineTo(190, 170); g.lineTo(275, 330); g.lineTo(320, 265); g.lineTo(375, 500); g.fill();
    g.fillStyle = '#c99a45'; g.beginPath(); g.moveTo(190, 170); g.lineTo(232, 250); g.lineTo(196, 236); g.lineTo(158, 258); g.fill(); disc(300, 130, 34, '#d8583a');
  } else {
    for (let k = 5; k > 0; k--) { g.strokeStyle = ['#d8583a', '#24423f', '#c99a45'][k % 3]; g.lineWidth = 17; g.beginPath(); g.arc(210, 430, k * 48, Math.PI, 0); g.stroke(); }
    g.fillStyle = '#24423f'; g.fillRect(50, 430, 320, 14); disc(120, 130, 26, '#c99a45');
  }
  g.fillStyle = '#24423f'; g.font = '13px sans-serif'; g.fillText(`${variant + 1} / 40`, 50, 562);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
