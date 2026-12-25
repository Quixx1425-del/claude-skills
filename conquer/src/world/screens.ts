import * as THREE from 'three';
import { dayOf, minuteOfDay } from '@/engine/core';
import { netWorth } from '@/engine/finance';
import { dayChange, LISTINGS } from '@/engine/market';
import type { GameState } from '@/engine/types';
import { resolve } from '@/engine/work';

export type ScreenKind = 'desk' | 'market';
const W = 768; const H = 432;

/** Bildschirminhalt als Leinwand. Zeigt echte Werte des Spielstands, keine Attrappe. */
export function createScreen() {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return { canvas, texture };
}
const euro = (v: number) => v.toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

export function drawScreen(canvas: HTMLCanvasElement, kind: ScreenKind, s: GameState | null) {
  const g = canvas.getContext('2d')!; const font = (px: number, w = 600) => { g.font = `${w} ${px}px "Archivo Variable", sans-serif`; };
  if (kind === 'market') {
    g.fillStyle = '#0c1214'; g.fillRect(0, 0, W, H);
    const list = LISTINGS.filter((_, i) => [8, 9, 0, 4, 10, 6].includes(i));
    list.forEach((l, i) => {
      const x = (i % 3) * 256; const y = Math.floor(i / 3) * 216; const a = s?.market.assets[l.id];
      const pts = a ? a.intraday.slice(-60).map((p) => p[1]) : Array.from({ length: 60 }, (_, k) => 10 + Math.sin(k / 6 + i) + Math.sin(k / 2.3 + i * 2) * 0.4 + k * 0.03);
      const lo = Math.min(...pts); const hi = Math.max(...pts); const up = a && s ? dayChange(a, s.time) >= 0 : i % 3 !== 1; const col = up ? '#2fae9f' : '#ee6a4c';
      g.strokeStyle = '#1b272b'; g.lineWidth = 2; g.strokeRect(x + 1, y + 1, 254, 214);
      font(24, 700); g.fillStyle = '#e8eeee'; g.fillText(l.id, x + 18, y + 38);
      if (a && s) { font(18); g.fillStyle = col; g.fillText(`${up ? '+' : ''}${(dayChange(a, s.time) * 100).toFixed(1).replace('.', ',')} %`, x + 165, y + 37); }
      g.beginPath(); pts.forEach((p, k) => g.lineTo(x + 14 + (k / (pts.length - 1)) * 228, y + 195 - ((p - lo) / (hi - lo || 1)) * 130)); g.strokeStyle = col; g.lineWidth = 3.5; g.stroke();
      g.lineTo(x + 242, y + 214); g.lineTo(x + 14, y + 214); g.fillStyle = up ? '#2fae9f2a' : '#ee6a4c2a'; g.fill();
    });
    return;
  }
  const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#20403f'); sky.addColorStop(1, '#c4684a'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.fillStyle = '#17302f'; g.beginPath(); g.moveTo(0, 330); g.lineTo(190, 210); g.lineTo(330, 300); g.lineTo(520, 170); g.lineTo(W, 330); g.lineTo(W, H); g.lineTo(0, H); g.fill();
  g.fillStyle = '#f4efe4'; g.beginPath(); g.roundRect(150, 58, 468, 292, 10); g.fill();
  g.fillStyle = '#e2dacb'; g.beginPath(); g.roundRect(150, 58, 468, 34, [10, 10, 0, 0]); g.fill();
  ['#f2512b', '#c9a24c', '#5c8a78'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(170 + i * 18, 75, 5.5, 0, 7); g.fill(); });
  g.fillStyle = '#17201f';
  if (s) {
    const task = resolve(s, s.focus);
    font(20, 500); g.fillText('Unternehmenswert', 178, 134); font(48, 800); g.fillText(euro(netWorth(s).total), 178, 184);
    font(19, 500); g.fillText(task ? `In Arbeit: ${task.title}`.slice(0, 40) : 'Keine Aufgabe aktiv', 178, 236);
    g.fillStyle = '#dcd3c2'; g.beginPath(); g.roundRect(178, 252, 412, 14, 7); g.fill();
    if (task) { g.fillStyle = '#f2512b'; g.beginPath(); g.roundRect(178, 252, Math.max(14, 412 * Math.min(1, task.done / task.total)), 14, 7); g.fill(); }
    const m = minuteOfDay(s.time); font(19, 500); g.fillStyle = '#5d6a66';
    g.fillText(`Tag ${dayOf(s.time)}, ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')} Uhr`, 178, 312);
  } else {
    font(62, 800); g.fillText('CONQUER', 178, 196); font(22, 500); g.fillStyle = '#5d6a66'; g.fillText('The Online Empire', 180, 234);
  }
  g.fillStyle = '#121614e6'; g.beginPath(); g.roundRect(254, 384, 260, 38, 12); g.fill();
  ['#f2512b', '#3ecf8e', '#e3b94f', '#7fa3c9', '#e8e1d2'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.roundRect(278 + i * 45, 391, 24, 24, 6); g.fill(); });
}
