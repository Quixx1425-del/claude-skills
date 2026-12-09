// Game catalogue. Add a game by giving it a route and a view module;
// everything else (lobby cards, navigation) reads from this list.
import { RISKS } from './plinko-engine.js';
import { heat } from './ui.js';
import { FF_MODES, ffEndLabel } from './freefall-engine.js';

const G = (id) => `url(#${id})`;

// Label, detail and chip colour of a history entry, for any game.
export function roundInfo(r) {
  if (r.g === 'mines') {
    return { game: 'Mines', detail: `${r.mines} ${r.mines === 1 ? 'Mine' : 'Minen'} · ${r.picks} ${r.picks === 1 ? 'Feld' : 'Felder'}`, color: r.pay > 0 ? '#5ff7c4' : '#ff6b86' };
  }
  if (r.g === 'pcrash') {
    const x = (v) => (v / 100).toFixed(2).replace('.', ',') + '×';
    return { game: 'Live-Crash', detail: `${r.players} Spieler · ${r.cash ? `raus bei ${x(r.cash)}` : 'gecrasht'} · Crash bei ${x(r.crash)}`, color: r.pay > r.bet ? '#ffc857' : r.pay === r.bet ? '#8a83b2' : '#ff6b86' };
  }
  if (r.g === 'chicken') {
    const D = { easy: 'Leicht', medium: 'Mittel', hard: 'Schwer', expert: 'Experte' };
    return { game: 'Hühnerlauf', detail: `${D[r.diff] || ''} · ${r.pay ? `${r.lanes} ${r.lanes === 1 ? 'Spur' : 'Spuren'} geschafft` : `Unfall in Spur ${r.lanes}`}`, color: r.pay ? '#5ff7c4' : '#ff6b86' };
  }
  if (r.g === 'keno') {
    return { game: 'Keno', detail: `${r.hits} von ${r.picks} Treffern`, color: r.pay > r.bet ? '#ffc857' : r.pay > 0 ? '#5ff7c4' : '#ff6b86' };
  }
  if (r.g === 'scratch') {
    return { game: 'Rubbellos', detail: r.sym ? '3 gleiche Symbole' : 'kein Gewinn', color: r.pay > r.bet ? '#ffc857' : r.pay > 0 ? '#5ff7c4' : '#ff6b86' };
  }
  if (r.g === 'hilo') {
    return { game: 'Hi-Lo', detail: `${r.steps} ${r.steps === 1 ? 'richtiger Tipp' : 'richtige Tipps'}`, color: r.pay > 0 ? '#5ff7c4' : '#ff6b86' };
  }
  if (r.g === 'slots') {
    return { game: 'Spielautomat', detail: r.lines ? `${r.lines} ${r.lines === 1 ? 'Gewinnlinie' : 'Gewinnlinien'}` : 'keine Gewinnlinie', color: r.pay > r.bet ? '#ffc857' : r.pay > 0 ? '#5ff7c4' : '#ff6b86' };
  }
  if (r.g === 'tower') {
    const D = { easy: 'Leicht', medium: 'Mittel', hard: 'Schwer', expert: 'Experte', master: 'Meister' };
    return { game: 'Tower', detail: `${D[r.diff] || ''} · ${r.floors} ${r.floors === 1 ? 'Etage' : 'Etagen'}`, color: r.pay > 0 ? '#5ff7c4' : '#ff6b86' };
  }
  if (r.g === 'limbo') {
    const x = (v) => (v / 100).toFixed(2).replace('.', ',') + '×';
    return { game: 'Limbo', detail: `${x(r.result)} · Ziel ${x(r.target)}`, color: r.m ? '#3df5b2' : '#ff6b86' };
  }
  if (r.g === 'dice') {
    const f = (v) => (v / 100).toFixed(2).replace('.', ',');
    return { game: 'Dice', detail: `${f(r.roll)} · ${r.over ? 'über' : 'unter'} ${f(r.target)}`, color: r.m ? '#3df5b2' : '#ff6b86' };
  }
  if (r.g === 'roulette') {
    return { game: 'Roulette', detail: `Zahl ${r.n} ${{ red: 'rot', black: 'schwarz', green: 'grün' }[r.color] || ''} · ${r.bets} ${r.bets === 1 ? 'Einsatz' : 'Einsätze'}`, color: r.color === 'red' ? '#e0283f' : r.color === 'green' ? '#12a35a' : '#8a83b2' };
  }
  if (r.g === 'wheel') {
    return { game: 'Glücksrad', detail: `Risiko ${{ low: 'niedrig', medium: 'mittel', high: 'hoch' }[r.risk] || ''} · Feld ${r.idx + 1}`, color: r.m === 0 ? '#ff6b86' : r.m >= 1000 ? '#ff3d6e' : '#ffc857' };
  }
  if (r.g === 'crash') {
    const x = (v) => (v / 100).toFixed(2).replace('.', ',') + '×';
    return { game: 'Crash', detail: `Crash bei ${x(r.crash)}` + (r.m ? ` · ausgezahlt ${x(r.m)}` : ''), color: r.m ? '#3df5b2' : '#ff6b86' };
  }
  if (r.g === 'blackjack') {
    const hands = r.hands || [];
    const label = { blackjack: 'Blackjack', win: 'gewonnen', push: 'unentschieden', lose: 'verloren', bust: 'überkauft' };
    return { game: 'Blackjack', detail: hands.map((x) => `${x.total} ${label[x.result] || ''}`).join(' · ') + ` · Bank ${r.dealer > 21 ? 'überkauft' : r.dealer}`, color: r.pay > r.bet ? '#3df5b2' : r.pay === r.bet ? '#ffc857' : '#ff6b86' };
  }
  if (r.g === 'freefall') {
    return { game: 'Drop the Rich', detail: `${FF_MODES[r.mode] ? FF_MODES[r.mode].label : ''} · ${ffEndLabel(r)}`, color: r.pay > r.bet ? '#ffc857' : r.pay > 0 ? '#5ff7c4' : '#ff6b86' };
  }
  const R = RISKS[r.risk];
  return { game: 'Plinko', detail: R ? `${R.label} · ${R.rows}` : String(r.risk || ''), color: heat(r.slot, R ? R.m100.length : 9) };
}

export const GAMES = [
  {
    id: 'plinko', img: '/img/thumb_plinko.webp', name: 'Plinko', live: true, tag: 'Physik · 3 Risikostufen',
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
    id: 'freefall', img: '/img/thumb_freefall.webp', name: 'Drop the Rich', live: true, serverOnly: true, tag: 'Springen, fallen, Jackpot', bg: '#1f4f9e', glow: 'rgba(255,200,87,.55)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><defs><linearGradient id="ff-a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c62c4"/><stop offset="1" stop-color="#a9ddff"/></linearGradient></defs>
      <rect width="400" height="300" fill="url(#ff-a)"/>
      <g fill="#fff" opacity=".85"><circle cx="70" cy="200" r="22"/><circle cx="96" cy="190" r="28"/><circle cx="124" cy="202" r="20"/><rect x="52" y="200" width="88" height="22"/></g>
      <g transform="translate(40 34)"><path d="M0 30 L250 26 Q300 34 292 50 Q284 66 240 64 L20 64 Q-6 60 0 30Z" fill="#f4f6fb"/><path d="M6 32 L-20 -14 L6 -14 L40 30Z" fill="#e9edf8"/><rect x="0" y="46" width="290" height="5" fill="#3a3fa8"/><rect x="118" y="28" width="22" height="36" rx="4" fill="#1b2340"/></g>
      <circle cx="300" cy="150" r="18" fill="#ffc857"/><text x="300" y="157" text-anchor="middle" font-family="Manrope,sans-serif" font-weight="800" font-size="20" fill="#9a6200">$</text>
      <g transform="translate(205 160) rotate(-14)"><path d="M-8 -6 L-26 -22 M8 -6 L26 -22 M-5 10 L-16 28 M5 10 L16 28" stroke="#d62839" stroke-width="7" stroke-linecap="round"/><rect x="-10" y="-12" width="20" height="26" rx="8" fill="#d62839"/><circle cx="0" cy="-21" r="10" fill="#f7f8ff"/><rect x="-8.5" y="-23" width="17" height="6" rx="3" fill="#3df5b2"/></g>
      <rect x="180" y="214" width="66" height="26" rx="13" fill="rgba(10,9,24,.78)" stroke="#ffc857"/><text x="213" y="232" text-anchor="middle" font-family="Manrope,sans-serif" font-weight="800" font-size="14" fill="#ffc857">$284,50</text>
      <rect x="0" y="270" width="400" height="30" fill="#4fc35e"/><rect x="300" y="180" width="54" height="90" fill="#3a5592"/><path d="M330 268 a32 32 0 0 1 64 0z" fill="#ffc857"/></svg>`,
  },
  {
    id: 'chicken', img: '/img/thumb_chicken.webp', name: 'Hühnerlauf', live: true, serverOnly: true, tag: 'Über die Straße · bis 1.003×', bg: '#1d2a1a', glow: 'rgba(255,200,87,.55)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#2b2f45"/></svg>`,
  },
  {
    id: 'keno', img: '/img/thumb_keno.webp', name: 'Keno', live: true, serverOnly: true, tag: '40 Zahlen · bis 9.251×', bg: '#102a3a', glow: 'rgba(143,240,255,.5)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#102a3a"/></svg>`,
  },
  {
    id: 'scratch', img: '/img/thumb_scratch.webp', name: 'Rubbellos', live: true, serverOnly: true, tag: '3 gleiche · bis 1.000×', bg: '#3a2a0f', glow: 'rgba(255,200,87,.55)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#3a2a0f"/></svg>`,
  },
  {
    id: 'slots', img: '/img/thumb_slots.webp', name: 'Spielautomat', live: true, serverOnly: true, tag: '5 Walzen · 10 Linien · bis 5.000×', bg: '#3a0f2a', glow: 'rgba(255,200,87,.55)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#3a0f2a"/>
      ${[0, 1, 2].map((i) => `<rect x="${70 + i * 90}" y="90" width="80" height="120" rx="12" fill="#fff8ea"/><text x="${110 + i * 90}" y="172" text-anchor="middle" font-family="Unbounded,sans-serif" font-size="56" font-weight="700" fill="#e0283f">7</text>`).join('')}</svg>`,
  },
  {
    id: 'crash', img: '/img/thumb_crash.webp', name: 'Crash', live: true, serverOnly: true, tag: 'Auszahlen vor der Explosion', bg: '#10223a', glow: 'rgba(61,245,178,.5)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><defs><linearGradient id="cr-a" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#3df5b2" stop-opacity="0"/><stop offset="1" stop-color="#3df5b2" stop-opacity=".35"/></linearGradient></defs>
      <rect width="400" height="300" fill="#10223a"/>${[60, 120, 180, 240].map((y) => `<line x1="30" x2="370" y1="${y}" y2="${y}" stroke="#fff" opacity=".05"/>`).join('')}
      <path d="M30 260 C 160 250, 250 200, 330 70 L 330 260 Z" fill="url(#cr-a)"/>
      <path d="M30 260 C 160 250, 250 200, 330 70" stroke="#3df5b2" stroke-width="6" fill="none" stroke-linecap="round"/>
      <circle cx="330" cy="70" r="12" fill="#eafff7"/><circle cx="330" cy="70" r="26" fill="#3df5b2" opacity=".2"/>
      <text x="60" y="95" font-family="Unbounded,sans-serif" font-weight="700" font-size="44" fill="#fff">4.20×</text></svg>`,
  },
  {
    id: 'mines', img: '/img/thumb_mines.webp', name: 'Mines', live: true, serverOnly: true, tag: 'Juwelen finden, Minen meiden', bg: '#14213b', glow: 'rgba(143,240,255,.5)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#14213b"/>
      ${Array.from({ length: 20 }, (_, k) => { const i = k % 5, j = Math.floor(k / 5); const x = 62 + i * 58, y = 38 + j * 58; const gem = [2, 6, 13, 17].includes(k), bomb = k === 9;
        return `<rect x="${x}" y="${y}" width="48" height="48" rx="10" fill="${gem ? '#163f4f' : bomb ? '#4a1830' : '#24345a'}"/>` +
          (gem ? `<path d="M${x + 24} ${y + 10} l12 12 -12 16 -12 -16z" fill="#8ff0ff"/>` : '') + (bomb ? `<circle cx="${x + 24}" cy="${y + 26}" r="11" fill="#ff3d6e"/><path d="M${x + 30} ${y + 14} l6 -5" stroke="#ffc857" stroke-width="3"/>` : ''); }).join('')}</svg>`,
  },
  {
    id: 'dice', img: '/img/thumb_dice.webp', name: 'Dice', live: true, serverOnly: true, tag: 'Über / Unter · bis 198×', bg: '#2a1638', glow: 'rgba(255,200,87,.5)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#2a1638"/>
      <g transform="rotate(-12 150 140)"><rect x="90" y="80" width="120" height="120" rx="24" fill="#fff"/>${[[120, 110], [180, 110], [150, 140], [120, 170], [180, 170]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="#2a1638"/>`).join('')}</g>
      <g transform="rotate(14 270 170)"><rect x="220" y="120" width="100" height="100" rx="20" fill="#ffc857"/>${[[245, 145], [295, 195], [270, 170]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#5a3a00"/>`).join('')}</g>
      <rect x="50" y="250" width="300" height="10" rx="5" fill="#fff" opacity=".1"/><rect x="50" y="250" width="190" height="10" rx="5" fill="#3df5b2"/></svg>`,
  },
  {
    id: 'roulette', img: '/img/thumb_roulette.webp', name: 'Roulette', live: true, serverOnly: true, tag: 'Europäisch · 37 Felder', bg: '#2b1220', glow: 'rgba(255,61,110,.5)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#2b1220"/>
      <g transform="translate(200 150)">${Array.from({ length: 18 }, (_, i) => `<path d="M0 0 L${Math.sin(i * Math.PI / 9) * 110} ${-Math.cos(i * Math.PI / 9) * 110} A110 110 0 0 1 ${Math.sin((i + 1) * Math.PI / 9) * 110} ${-Math.cos((i + 1) * Math.PI / 9) * 110}Z" fill="${i === 0 ? '#22d494' : i % 2 ? '#ff3d6e' : '#151231'}"/>`).join('')}
      <circle r="62" fill="#3a1a2c"/><circle r="40" fill="#ffc857"/><circle r="14" fill="#7a4a07"/><circle cx="0" cy="-88" r="9" fill="#fff"/></g></svg>`,
  },
  {
    id: 'blackjack', img: '/img/thumb_blackjack.webp', name: 'Blackjack', live: true, serverOnly: true, tag: 'Gegen die Bank · 3 : 2', bg: '#0f2a2a', glow: 'rgba(61,245,178,.45)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#0f2a2a"/>
      <g transform="rotate(-10 160 150)"><rect x="100" y="70" width="120" height="168" rx="14" fill="#fff"/><text x="116" y="108" font-family="Unbounded,sans-serif" font-size="30" font-weight="700" fill="#151231">A</text><path d="M160 140 c-20 20 -30 30 -10 40 c8 4 10 0 10 -6 c0 6 2 10 10 6 c20 -10 10 -20 -10 -40z" fill="#151231"/></g>
      <g transform="rotate(9 250 150)"><rect x="190" y="70" width="120" height="168" rx="14" fill="#fff"/><text x="206" y="108" font-family="Unbounded,sans-serif" font-size="30" font-weight="700" fill="#ff3d6e">K</text><path d="M250 175 l-24 -26 a14 14 0 0 1 24 -14 a14 14 0 0 1 24 14z" fill="#ff3d6e"/></g>
      <text x="330" y="270" text-anchor="end" font-family="Unbounded,sans-serif" font-size="34" font-weight="700" fill="#3df5b2">21</text></svg>`,
  },
  {
    id: 'limbo', img: '/img/thumb_limbo.webp', name: 'Limbo', live: true, serverOnly: true, tag: 'Ziel-Multiplikator · bis 10.000×', bg: '#1a1c45', glow: 'rgba(143,240,255,.5)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#1a1c45"/>
      ${[100, 74, 48].map((r, i) => `<circle cx="200" cy="150" r="${r}" fill="none" stroke="${['#8ff0ff', '#7c5cff', '#ff5c8a'][i]}" stroke-width="10" opacity="${0.35 + i * 0.25}"/>`).join('')}
      <text x="200" y="164" text-anchor="middle" font-family="Unbounded,sans-serif" font-size="34" font-weight="700" fill="#fff">2×</text></svg>`,
  },
  {
    id: 'wheel', img: '/img/thumb_wheel.webp', name: 'Glücksrad', live: true, serverOnly: true, tag: '30 Felder · 3 Risikostufen', bg: '#2a2010', glow: 'rgba(255,200,87,.5)',
    art: `<svg viewBox="0 0 400 300" aria-hidden="true"><rect width="400" height="300" fill="#2a2010"/>
      <g transform="translate(200 158)">${Array.from({ length: 12 }, (_, i) => `<path d="M0 0 L${Math.sin(i * Math.PI / 6) * 112} ${-Math.cos(i * Math.PI / 6) * 112} A112 112 0 0 1 ${Math.sin((i + 1) * Math.PI / 6) * 112} ${-Math.cos((i + 1) * Math.PI / 6) * 112}Z" fill="${['#ffc857', '#ff9a3d', '#3df5b2', '#7c5cff'][i % 4]}" stroke="#2a2010" stroke-width="3"/>`).join('')}
      <circle r="22" fill="#2a2010"/><circle r="10" fill="#ffc857"/></g><path d="M200 34 l-14 -22 h28z" fill="#fff"/></svg>`,
  },
];

export const gameById = (id) => GAMES.find((g) => g.id === id);
