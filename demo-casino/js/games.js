// Game catalogue. Add a game by giving it a route and a view module;
// everything else (lobby cards, navigation) reads from this list.
import { RISKS } from './plinko-engine.js';
import { heat } from './ui.js';

const G = (id) => `url(#${id})`;

// Label, detail and chip colour of a history entry, for any game.
export function roundInfo(r) {
  if (r.g === 'mines') {
    return { game: 'Mines', detail: `${r.mines} ${r.mines === 1 ? 'Mine' : 'Minen'} · ${r.picks} ${r.picks === 1 ? 'Feld' : 'Felder'}`, color: r.pay > 0 ? '#5ff7c4' : '#ff6b86' };
  }
  const R = RISKS[r.risk];
  return { game: 'Plinko', detail: R ? `${R.label} · ${R.rows}` : String(r.risk || ''), color: heat(r.slot, R ? R.m100.length : 9) };
}

export const GAMES = [
  {
    id: 'plinko', name: 'Plinko', live: true, tag: 'Physik · 3 Risikostufen',
    bg: '#1d1546', glow: 'rgba(255,92,138,.55)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><defs>
      <radialGradient id="pk-a" cx="50%" cy="20%" r="80%"><stop offset="0" stop-color="#3a2a86"/><stop offset="1" stop-color="#1d1546"/></radialGradient>
      <radialGradient id="pk-b" cx="35%" cy="35%"><stop offset="0" stop-color="#ffe3ec"/><stop offset=".4" stop-color="#ff5c8a"/><stop offset="1" stop-color="#b3204e"/></radialGradient></defs>
      <rect width="400" height="300" fill="${G('pk-a')}"/>
      ${[0, 1, 2, 3, 4, 5].map((r) => Array.from({ length: r + 3 }, (_, j) => `<circle cx="${200 + (j - (r + 2) / 2) * 38}" cy="${50 + r * 34}" r="4.2" fill="#fff" opacity="${0.55 + r * 0.07}"/>`).join('')).join('')}
      ${['#ff2e63', '#ff6240', '#ffa036', '#ffd64a', '#ffd64a', '#ffa036', '#ff6240', '#ff2e63'].map((c, i) => `<rect x="${200 + (i - 3.5) * 38 - 16}" y="252" width="32" height="22" rx="5" fill="${c}"/>`).join('')}
      <circle cx="181" cy="132" r="11" fill="${G('pk-b')}"/><circle cx="181" cy="132" r="22" fill="#ff5c8a" opacity=".18"/></svg>`,
  },
  {
    id: 'crash', name: 'Crash', tag: 'Steigender Multiplikator', bg: '#10223a', glow: 'rgba(61,245,178,.5)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><defs><linearGradient id="cr-a" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#3df5b2" stop-opacity="0"/><stop offset="1" stop-color="#3df5b2" stop-opacity=".35"/></linearGradient></defs>
      <rect width="400" height="300" fill="#10223a"/>${[60, 120, 180, 240].map((y) => `<line x1="30" x2="370" y1="${y}" y2="${y}" stroke="#fff" opacity=".05"/>`).join('')}
      <path d="M30 260 C 160 250, 250 200, 330 70 L 330 260 Z" fill="url(#cr-a)"/>
      <path d="M30 260 C 160 250, 250 200, 330 70" stroke="#3df5b2" stroke-width="6" fill="none" stroke-linecap="round"/>
      <circle cx="330" cy="70" r="12" fill="#eafff7"/><circle cx="330" cy="70" r="26" fill="#3df5b2" opacity=".2"/>
      <text x="60" y="95" font-family="Unbounded,sans-serif" font-weight="700" font-size="44" fill="#fff">4.20×</text></svg>`,
  },
  {
    id: 'mines', name: 'Mines', live: true, serverOnly: true, tag: 'Juwelen finden, Minen meiden', bg: '#14213b', glow: 'rgba(143,240,255,.5)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#14213b"/>
      ${Array.from({ length: 20 }, (_, k) => { const i = k % 5, j = Math.floor(k / 5); const x = 62 + i * 58, y = 38 + j * 58; const gem = [2, 6, 13, 17].includes(k), bomb = k === 9;
        return `<rect x="${x}" y="${y}" width="48" height="48" rx="10" fill="${gem ? '#163f4f' : bomb ? '#4a1830' : '#24345a'}"/>` +
          (gem ? `<path d="M${x + 24} ${y + 10} l12 12 -12 16 -12 -16z" fill="#8ff0ff"/>` : '') + (bomb ? `<circle cx="${x + 24}" cy="${y + 26}" r="11" fill="#ff3d6e"/><path d="M${x + 30} ${y + 14} l6 -5" stroke="#ffc857" stroke-width="3"/>` : ''); }).join('')}</svg>`,
  },
  {
    id: 'dice', name: 'Dice', tag: 'Über / Unter', bg: '#2a1638', glow: 'rgba(255,200,87,.5)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#2a1638"/>
      <g transform="rotate(-12 150 140)"><rect x="90" y="80" width="120" height="120" rx="24" fill="#fff"/>${[[120, 110], [180, 110], [150, 140], [120, 170], [180, 170]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="#2a1638"/>`).join('')}</g>
      <g transform="rotate(14 270 170)"><rect x="220" y="120" width="100" height="100" rx="20" fill="#ffc857"/>${[[245, 145], [295, 195], [270, 170]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#5a3a00"/>`).join('')}</g>
      <rect x="50" y="250" width="300" height="10" rx="5" fill="#fff" opacity=".1"/><rect x="50" y="250" width="190" height="10" rx="5" fill="#3df5b2"/></svg>`,
  },
  {
    id: 'roulette', name: 'Roulette', tag: 'Europäisch · 37 Felder', bg: '#2b1220', glow: 'rgba(255,61,110,.5)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#2b1220"/>
      <g transform="translate(200 150)">${Array.from({ length: 18 }, (_, i) => `<path d="M0 0 L${Math.sin(i * Math.PI / 9) * 110} ${-Math.cos(i * Math.PI / 9) * 110} A110 110 0 0 1 ${Math.sin((i + 1) * Math.PI / 9) * 110} ${-Math.cos((i + 1) * Math.PI / 9) * 110}Z" fill="${i === 0 ? '#22d494' : i % 2 ? '#ff3d6e' : '#151231'}"/>`).join('')}
      <circle r="62" fill="#3a1a2c"/><circle r="40" fill="#ffc857"/><circle r="14" fill="#7a4a07"/><circle cx="0" cy="-88" r="9" fill="#fff"/></g></svg>`,
  },
  {
    id: 'blackjack', name: 'Blackjack', tag: 'Gegen die Bank', bg: '#0f2a2a', glow: 'rgba(61,245,178,.45)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#0f2a2a"/>
      <g transform="rotate(-10 160 150)"><rect x="100" y="70" width="120" height="168" rx="14" fill="#fff"/><text x="116" y="108" font-family="Unbounded,sans-serif" font-size="30" font-weight="700" fill="#151231">A</text><path d="M160 140 c-20 20 -30 30 -10 40 c8 4 10 0 10 -6 c0 6 2 10 10 6 c20 -10 10 -20 -10 -40z" fill="#151231"/></g>
      <g transform="rotate(9 250 150)"><rect x="190" y="70" width="120" height="168" rx="14" fill="#fff"/><text x="206" y="108" font-family="Unbounded,sans-serif" font-size="30" font-weight="700" fill="#ff3d6e">K</text><path d="M250 175 l-24 -26 a14 14 0 0 1 24 -14 a14 14 0 0 1 24 14z" fill="#ff3d6e"/></g>
      <text x="330" y="270" text-anchor="end" font-family="Unbounded,sans-serif" font-size="34" font-weight="700" fill="#3df5b2">21</text></svg>`,
  },
  {
    id: 'limbo', name: 'Limbo', tag: 'Ziel-Multiplikator', bg: '#1a1c45', glow: 'rgba(143,240,255,.5)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#1a1c45"/>
      ${[100, 74, 48].map((r, i) => `<circle cx="200" cy="150" r="${r}" fill="none" stroke="${['#8ff0ff', '#7c5cff', '#ff5c8a'][i]}" stroke-width="10" opacity="${0.35 + i * 0.25}"/>`).join('')}
      <text x="200" y="164" text-anchor="middle" font-family="Unbounded,sans-serif" font-size="34" font-weight="700" fill="#fff">2×</text></svg>`,
  },
  {
    id: 'wheel', name: 'Wheel', tag: 'Glücksrad', bg: '#2a2010', glow: 'rgba(255,200,87,.5)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#2a2010"/>
      <g transform="translate(200 158)">${Array.from({ length: 12 }, (_, i) => `<path d="M0 0 L${Math.sin(i * Math.PI / 6) * 112} ${-Math.cos(i * Math.PI / 6) * 112} A112 112 0 0 1 ${Math.sin((i + 1) * Math.PI / 6) * 112} ${-Math.cos((i + 1) * Math.PI / 6) * 112}Z" fill="${['#ffc857', '#ff9a3d', '#3df5b2', '#7c5cff'][i % 4]}" stroke="#2a2010" stroke-width="3"/>`).join('')}
      <circle r="22" fill="#2a2010"/><circle r="10" fill="#ffc857"/></g><path d="M200 34 l-14 -22 h28z" fill="#fff"/></svg>`,
  },
];

export const gameById = (id) => GAMES.find((g) => g.id === id);
