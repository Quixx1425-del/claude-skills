// Symbols of the slot machine (own artwork, plain SVG).
const D = (id, stops) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;

export const SLOT_SVG = {
  cherry: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="sl-ch" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#ff8a9c"/><stop offset=".45" stop-color="#e3133b"/><stop offset="1" stop-color="#7a0620"/></radialGradient></defs>
    <path d="M52 14c-6 14-18 30-26 44M52 14c2 16 10 32 20 44" stroke="#2f8a2c" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M52 14c10-8 26-8 34 2-10 6-24 6-34-2z" fill="#47c04a" stroke="#2a7a28" stroke-width="2"/>
    <circle cx="28" cy="68" r="19" fill="url(#sl-ch)" stroke="#5a0416" stroke-width="2"/><circle cx="72" cy="68" r="19" fill="url(#sl-ch)" stroke="#5a0416" stroke-width="2"/>
    <ellipse cx="22" cy="60" rx="5" ry="3.5" fill="#fff" opacity=".75"/><ellipse cx="66" cy="60" rx="5" ry="3.5" fill="#fff" opacity=".75"/></svg>`,
  lemon: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="sl-le" cx="38%" cy="32%" r="75%"><stop offset="0" stop-color="#fff7a8"/><stop offset=".5" stop-color="#ffd61f"/><stop offset="1" stop-color="#d79100"/></radialGradient></defs>
    <path d="M10 52c4-22 26-36 46-34 18 2 32 14 34 34-4 22-26 34-46 32C26 82 12 70 10 52z" fill="url(#sl-le)" stroke="#a86a00" stroke-width="2.5"/>
    <path d="M90 52l6-2-5-3M10 52l-6 2 5 3" stroke="#a86a00" stroke-width="3" fill="#ffd61f" stroke-linejoin="round"/>
    <ellipse cx="36" cy="36" rx="10" ry="5" fill="#fff" opacity=".6" transform="rotate(-20 36 36)"/></svg>`,
  grape: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="sl-gr" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#d9a6ff"/><stop offset=".5" stop-color="#8a2be2"/><stop offset="1" stop-color="#3c0a6e"/></radialGradient></defs>
    <path d="M50 8v14" stroke="#6b4a1e" stroke-width="5" stroke-linecap="round"/><path d="M52 16c8-8 22-8 30 0-8 8-22 8-30 0z" fill="#47c04a" stroke="#2a7a28" stroke-width="2"/>
    ${[[34, 32], [50, 30], [66, 32], [26, 48], [42, 47], [58, 47], [74, 48], [34, 63], [50, 63], [66, 63], [42, 78], [58, 78], [50, 92]].map(([x, y]) => `<circle cx="${x}" cy="${y - 4}" r="10" fill="url(#sl-gr)" stroke="#2a0650" stroke-width="1.5"/><circle cx="${x - 3}" cy="${y - 7}" r="2.4" fill="#fff" opacity=".7"/>`).join('')}</svg>`,
  bell: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>${D('sl-be', [[0, '#fff3b0'], [0.45, '#ffc21a'], [1, '#c26a00']])}</defs>
    <circle cx="50" cy="12" r="6" fill="#ffc21a" stroke="#8a4b00" stroke-width="2.5"/>
    <path d="M50 16c-20 0-28 16-28 34 0 14-6 20-12 24h80c-6-4-12-10-12-24 0-18-8-34-28-34z" fill="url(#sl-be)" stroke="#8a4b00" stroke-width="3" stroke-linejoin="round"/>
    <rect x="8" y="72" width="84" height="10" rx="5" fill="#ffb000" stroke="#8a4b00" stroke-width="3"/><circle cx="50" cy="88" r="7" fill="#ffc21a" stroke="#8a4b00" stroke-width="2.5"/>
    <path d="M34 30c-4 6-5 16-5 26" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".6"/></svg>`,
  bar: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>${D('sl-ba', [[0, '#3a3a48'], [1, '#0c0c14']])}${D('sl-bt', [[0, '#fff6c4'], [0.5, '#ffcf3a'], [1, '#d98a00']])}</defs>
    <rect x="6" y="28" width="88" height="44" rx="10" fill="url(#sl-ba)" stroke="url(#sl-bt)" stroke-width="5"/>
    <text x="50" y="62" text-anchor="middle" font-family="Unbounded,Manrope,sans-serif" font-weight="900" font-size="30" fill="url(#sl-bt)" letter-spacing="1">BAR</text></svg>`,
  seven: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs>${D('sl-se', [[0, '#ff7a8a'], [0.5, '#ff1f3d'], [1, '#a3001b']])}</defs>
    <path d="M18 14h66v14L50 90H28l32-58H18z" fill="url(#sl-se)" stroke="#ffd23f" stroke-width="6" stroke-linejoin="round"/>
    <path d="M24 20h52" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".55"/></svg>`,
  diamond: `<svg viewBox="0 0 100 100" aria-hidden="true">
    <path d="M28 18h44l20 22-42 48L8 40z" fill="#36d9ff" stroke="#0a6f9a" stroke-width="3" stroke-linejoin="round"/>
    <path d="M28 18h44l20 22H8z" fill="#aef3ff"/><path d="M8 40h84L50 88z" fill="#18b4e6"/>
    <path d="M36 40l14-22 14 22-14 48z" fill="#7ce8ff" opacity=".9"/><path d="M36 40h28L50 88z" fill="#2fc8f2"/>
    <path d="M28 18h44l20 22-42 48L8 40z" fill="none" stroke="#0a6f9a" stroke-width="3" stroke-linejoin="round"/>
    <path d="M30 24l-8 12" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".85"/></svg>`,
  wild: `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="sl-wi" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#fffbd6"/><stop offset=".5" stop-color="#ffcf2e"/><stop offset="1" stop-color="#e07a00"/></radialGradient></defs>
    <path d="M50 4l13 27 30 4-22 21 6 30-27-15-27 15 6-30L7 35l30-4z" fill="url(#sl-wi)" stroke="#9a4a00" stroke-width="3" stroke-linejoin="round"/>
    <rect x="18" y="56" width="64" height="24" rx="12" fill="#7a1fd1" stroke="#fff" stroke-width="2.5"/>
    <text x="50" y="74" text-anchor="middle" font-family="Unbounded,Manrope,sans-serif" font-weight="900" font-size="17" fill="#fff">WILD</text></svg>`,
};
