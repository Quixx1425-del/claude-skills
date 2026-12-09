// Symbols of the slot machine (own artwork, plain SVG), in a gold casino look.
// The keys stay as they are (the server and the scratch cards use them); the
// pictures are: cherry = emerald, lemon = horseshoe, grape = money bag,
// bell = bell, bar = gold bar, seven = red seven, diamond = diamond, wild = WILD crest.
const LG = (id, stops, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const GOLD = [[0, '#fff6c4'], [0.35, '#ffd34d'], [0.7, '#e09a17'], [1, '#9a5a05']];
const GOLD_EDGE = [[0, '#fff3b0'], [0.5, '#c98a12'], [1, '#6e3f02']];

export const SLOT_SVG = {
  cherry: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>${LG('sg-em', [[0, '#b8ffd6'], [0.4, '#2fd67a'], [1, '#0a6b35']])}${LG('sg-em2', [[0, '#6dffa8'], [1, '#0f8a45']], 1, 1)}</defs>
    <path d="M30 10h40l20 20v40L70 90H30L10 70V30z" fill="url(#sg-em)" stroke="#063d1f" stroke-width="3" stroke-linejoin="round"/>
    <path d="M36 24h28l12 12v28L64 76H36L24 64V36z" fill="url(#sg-em2)" stroke="#0b5a2c" stroke-width="2" opacity=".95"/>
    <path d="M30 10l6 14M70 10l-6 14M90 30l-14 6M90 70l-14-6M70 90l-6-14M30 90l6-14M10 70l14-6M10 30l14 6" stroke="#0b5a2c" stroke-width="2"/>
    <path d="M38 28h14L40 44z" fill="#e8fff0" opacity=".75"/><circle cx="68" cy="66" r="3" fill="#fff" opacity=".8"/></svg>`,
  lemon: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>${LG('sg-hs', GOLD, 1, 1)}</defs>
    <path d="M22 86 14 52C10 28 26 10 50 10s40 18 36 42l-8 34H62l7-34c3-15-5-26-19-26S28 37 31 52l7 34z" fill="url(#sg-hs)" stroke="#6e3f02" stroke-width="3.5" stroke-linejoin="round"/>
    <path d="M20 84h22M58 84h22" stroke="#6e3f02" stroke-width="7" stroke-linecap="round"/><path d="M20 84h22M58 84h22" stroke="#ffd34d" stroke-width="3.5" stroke-linecap="round"/>
    ${[[21, 58], [19, 42], [25, 27], [79, 58], [81, 42], [75, 27]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.2" fill="#7a4a03"/>`).join('')}
    <path d="M28 30c5-9 13-13 22-13" stroke="#fff8d6" stroke-width="4" stroke-linecap="round" fill="none" opacity=".85"/></svg>`,
  grape: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>${LG('sg-bag', [[0, '#f6e0a6'], [0.5, '#d9a55a'], [1, '#8a5a22']], 1, 1)}${LG('sg-coin', GOLD)}</defs>
    <path d="M36 30c-4-6-6-14 0-18 4 3 9 4 14 0 5 4 10 3 14 0 6 4 4 12 0 18z" fill="url(#sg-bag)" stroke="#5a3a12" stroke-width="3" stroke-linejoin="round"/>
    <path d="M36 30C14 40 10 62 16 76c5 12 20 16 34 16s29-4 34-16c6-14 2-36-20-46z" fill="url(#sg-bag)" stroke="#5a3a12" stroke-width="3" stroke-linejoin="round"/>
    <path d="M34 30h32" stroke="#c9302c" stroke-width="6" stroke-linecap="round"/>
    <circle cx="50" cy="62" r="17" fill="url(#sg-coin)" stroke="#7a4a03" stroke-width="2.5"/>
    <text x="50" y="71" text-anchor="middle" font-family="Unbounded,Manrope,sans-serif" font-weight="900" font-size="24" fill="#7a4a03">$</text>
    <circle cx="80" cy="86" r="9" fill="url(#sg-coin)" stroke="#7a4a03" stroke-width="2"/><circle cx="20" cy="88" r="7" fill="url(#sg-coin)" stroke="#7a4a03" stroke-width="2"/>
    <path d="M26 52c2-8 7-13 13-16" stroke="#fff4d0" stroke-width="4" stroke-linecap="round" fill="none" opacity=".7"/></svg>`,
  bell: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>${LG('sg-bell', GOLD, 1, 0.6)}</defs>
    <circle cx="50" cy="12" r="6" fill="url(#sg-bell)" stroke="#6e3f02" stroke-width="2.5"/>
    <path d="M50 17c-20 0-29 16-29 34 0 14-6 21-12 25h82c-6-4-12-11-12-25 0-18-9-34-29-34z" fill="url(#sg-bell)" stroke="#6e3f02" stroke-width="3" stroke-linejoin="round"/>
    <rect x="8" y="73" width="84" height="11" rx="5.5" fill="url(#sg-bell)" stroke="#6e3f02" stroke-width="3"/>
    <circle cx="50" cy="90" r="7" fill="url(#sg-bell)" stroke="#6e3f02" stroke-width="2.5"/>
    <path d="M31 32c-4 7-5 17-5 27" stroke="#fffbe0" stroke-width="5" stroke-linecap="round" opacity=".8"/></svg>`,
  bar: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>${LG('sg-bar', GOLD)}${LG('sg-bartop', [[0, '#fffbe0'], [1, '#ffd34d']])}</defs>
    <path d="M22 34h56l14 30H8z" fill="url(#sg-bartop)" stroke="#6e3f02" stroke-width="3" stroke-linejoin="round"/>
    <path d="M8 64h84v14H8z" fill="url(#sg-bar)" stroke="#6e3f02" stroke-width="3" stroke-linejoin="round"/>
    <text x="50" y="58" text-anchor="middle" font-family="Unbounded,Manrope,sans-serif" font-weight="900" font-size="19" fill="#8a5205" letter-spacing="1">BAR</text>
    <path d="M27 39h30" stroke="#fff" stroke-width="3.5" stroke-linecap="round" opacity=".85"/></svg>`,
  seven: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>${LG('sg-7', [[0, '#ff9a9a'], [0.45, '#f0162f'], [1, '#7d0012']])}${LG('sg-fl', [[0, '#fff3a0'], [0.5, '#ffaa1a'], [1, '#ff3d00']], 0, -1)}</defs>
    <path d="M26 92c-8-6-8-16-2-22-1 6 3 9 6 9-3-8 2-16 9-19-2 6 1 10 5 11" fill="url(#sg-fl)" opacity=".9"/>
    <path d="M18 10h66v16L52 90H28l34-60H18z" fill="url(#sg-7)" stroke="#ffd34d" stroke-width="6" stroke-linejoin="round"/>
    <path d="M18 10h66v16L52 90H28l34-60H18z" fill="none" stroke="#6e0010" stroke-width="2" stroke-linejoin="round"/>
    <path d="M24 16h52" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".6"/></svg>`,
  diamond: `<svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M28 16h44l22 24-44 50L6 40z" fill="#8fe6ff" stroke="#0b4a6e" stroke-width="3" stroke-linejoin="round"/>
    <path d="M28 16h44l22 24H6z" fill="#e3f9ff"/><path d="M6 40h88L50 90z" fill="#5fcff2"/>
    <path d="M38 40l12-24 12 24-12 50z" fill="#b8f0ff" opacity=".95"/><path d="M38 40h24L50 90z" fill="#7fdcf9"/>
    <path d="M28 16 38 40M72 16 62 40M6 40h88" stroke="#3a8fb8" stroke-width="1.6" fill="none"/>
    <path d="M28 16h44l22 24-44 50L6 40z" fill="none" stroke="#0b4a6e" stroke-width="3" stroke-linejoin="round"/>
    <path d="M30 23l-8 12" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
    <path d="M80 10l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#fff"/></svg>`,
  wild: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>${LG('sg-wg', GOLD, 1, 1)}${LG('sg-wr', [[0, '#ff6b6b'], [1, '#8a0a1a']])}</defs>
    <path d="M30 34C16 28 6 34 2 46c8-3 14-2 18 1-6 1-10 6-11 12 7-4 13-4 17-2-4 3-6 8-5 13 7-6 13-8 20-8z" fill="url(#sg-wg)" stroke="#6e3f02" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M70 34c14-6 24 0 28 12-8-3-14-2-18 1 6 1 10 6 11 12-7-4-13-4-17-2 4 3 6 8 5 13-7-6-13-8-20-8z" fill="url(#sg-wg)" stroke="#6e3f02" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M50 8 78 20v26c0 22-14 36-28 44C36 82 22 68 22 46V20z" fill="url(#sg-wg)" stroke="#6e3f02" stroke-width="3" stroke-linejoin="round"/>
    <path d="M50 16 71 25v21c0 17-10 28-21 35-11-7-21-18-21-35V25z" fill="url(#sg-wr)"/>
    <path d="M50 3l4 7h-8z" fill="#ffd34d" stroke="#6e3f02" stroke-width="2"/>
    <text x="50" y="55" text-anchor="middle" font-family="Unbounded,Manrope,sans-serif" font-weight="900" font-size="15" fill="#ffe27a" stroke="#5a0010" stroke-width="1.2" paint-order="stroke">WILD</text></svg>`,
};
