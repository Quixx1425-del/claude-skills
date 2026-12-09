// Shared UI helpers: formatting, DOM, toasts, dialogs, icons, colours.

const money = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'USD' });
export const fmtMoney = (cents) => money.format(cents / 100);
export const fmtSigned = (cents) => (cents > 0 ? '+' : cents < 0 ? '−' : '') + fmtMoney(Math.abs(cents));
const num = new Intl.NumberFormat('de-DE');
export const fmtNum = (n) => num.format(n);
const dt = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
export const fmtTime = (t) => dt.format(new Date(t));
const dDate = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
export const fmtDate = (t) => dDate.format(new Date(t));

// "12,50" / "12.50" / "1.234,56" / "1,234.56" / "$ 5" -> integer cents, or NaN.
export function parseMoney(str) {
  let s = String(str).replace(/[\s$€]/g, '');
  if (!s) return NaN;
  const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
  if (lc >= 0 && ld >= 0) {
    const dec = lc > ld ? ',' : '.';
    s = s.split(dec === ',' ? '.' : ',').join('').replace(dec, '.');
  } else if (lc >= 0) {
    s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (ld >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  if (!/^\d*\.?\d*$/.test(s) || s === '.') return NaN;
  return Math.round(parseFloat(s) * 100);
}
export const centsToInput = (c) => (c / 100).toFixed(2).replace('.', ',');

export function esc(v) {
  return String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}
export const initials = (name) => (name || '?').replace(/[^A-Za-z0-9ÄÖÜäöüß]/g, '').slice(0, 2).toUpperCase() || '?';

// Heat colour for a multiplier bucket: centre = yellow, edges = hot coral.
const HEAT = [[255, 214, 74], [255, 160, 54], [255, 98, 64], [255, 46, 99]];
export function heat(i, n) {
  const d = n <= 1 ? 0 : Math.abs(i - (n - 1) / 2) / ((n - 1) / 2);
  const f = Math.pow(d, 0.85) * (HEAT.length - 1);
  const k = Math.min(HEAT.length - 2, Math.floor(f)), t = f - k;
  const c = HEAT[k].map((v, j) => Math.round(v + (HEAT[k + 1][j] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

// ---------- toasts ----------
let toastRoot;
export function toast(msg, kind = '', ms = 3200) {
  if (!toastRoot) {
    toastRoot = h('<div class="toasts" role="status" aria-live="polite"></div>');
    document.body.append(toastRoot);
  }
  const t = h(`<div class="toast ${kind}"><i></i><span></span></div>`);
  t.querySelector('span').textContent = msg;
  toastRoot.append(t);
  while (toastRoot.children.length > 4) toastRoot.firstChild.remove();
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, ms);
}

// ---------- dialogs (alert/confirm are blocked in the viewer) ----------
export function dialog({ title, body, ok = 'OK', cancel = null, danger = false }) {
  return new Promise((resolve) => {
    const o = h(`<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="dlg-t">
      <div class="dialog"><h2 id="dlg-t"></h2><p></p><div class="row">
      ${cancel ? '<button class="btn ghost" data-v="0"></button>' : ''}
      <button class="btn ${danger ? 'danger' : 'primary'}" data-v="1"></button></div></div></div>`);
    o.querySelector('h2').textContent = title;
    o.querySelector('p').textContent = body;
    o.querySelector('[data-v="1"]').textContent = ok;
    if (cancel) o.querySelector('[data-v="0"]').textContent = cancel;
    const done = (v) => { o.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') done(false); };
    o.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (b) done(b.dataset.v === '1'); else if (e.target === o) done(false);
    });
    document.addEventListener('keydown', onKey);
    document.body.append(o);
    o.querySelector('[data-v="1"]').focus();
  });
}

// ---------- animated number ----------
export function tweenNumber(from, to, ms, onStep) {
  const start = performance.now();
  let raf;
  const step = (now) => {
    const t = Math.min(1, (now - start) / ms);
    const e = 1 - Math.pow(1 - t, 3);
    onStep(Math.round(from + (to - from) * e));
    if (t < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

export function fmtCountdown(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60), r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

// ---------- icons ----------
export const ICON = {
  lobby: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/></svg>',
  party: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3 19c.8-3.2 3.2-5 6-5s5.2 1.8 6 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14.2c2.4.2 4.2 1.8 5 4.8"/></svg>',
  lottery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8.5V6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v2a2.5 2.5 0 0 0 0 5v2a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15.5v-2a2.5 2.5 0 0 0 0-5z"/><path d="M14.5 5v12" stroke-dasharray="1.6 2.2"/><path d="M8 9.5h3M8 12.5h3"/></svg>',
  missions: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 9l1.6 1.6L12.5 7.5M8 15l1.6 1.6 2.9-3.1M15 9.5h2M15 15.5h2"/></svg>',
  chicken: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13c0-4 3-6 6-6 1-3 3.5-3.6 5-3 2 .8 2 3 1.6 4.6.8.5 1.6 1.4 1.2 2.6C17.5 16 14.6 18 11 18c-3.4 0-6-2-6-5z"/><path d="M19.6 8.4 22 9l-2.3 1M10 18v3M13 18v3"/><circle cx="16" cy="7" r=".6" fill="currentColor"/></svg>',
  keno: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><circle cx="8.5" cy="8.5" r="1.6" fill="currentColor"/><circle cx="15.5" cy="12" r="1.6" fill="currentColor"/><circle cx="10" cy="15.5" r="1.6" fill="currentColor"/></svg>',
  scratch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 15c2-3 3 1 5-2s3 1 5-2" stroke-width="2.2"/><circle cx="18.5" cy="4.5" r="2" fill="currentColor"/></svg>',
  slots: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="2.5" y="5" width="16" height="14" rx="3"/><path d="M7.8 5v14M13.2 5v14"/><path d="M21 7v6.5h-2.5" stroke-linecap="round"/><circle cx="21" cy="6" r="1.4" fill="currentColor"/></svg>',
  limbo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M9.5 12h5M12 9.5v5"/></svg>',
  dice: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="4"/><circle cx="8.5" cy="8.5" r="1.4" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/></svg>',
  roulette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 3v4.5M12 16.5V21M3 12h4.5M16.5 12H21"/><circle cx="17.5" cy="7" r="1.4" fill="currentColor"/></svg>',
  wheel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 5v16M4 13h16M6.3 7.3l11.4 11.4M17.7 7.3 6.3 18.7"/><path d="M10 2h4l-2 3z" fill="currentColor"/></svg>',
  crash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20c6 0 11-3 15-12"/><path d="M14 7.5 18 8l.6-4"/><path d="M3 4v16h18"/></svg>',
  blackjack: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="5" width="11" height="15" rx="2" transform="rotate(-10 8.5 12.5)"/><rect x="10" y="4" width="11" height="15" rx="2" fill="currentColor" fill-opacity=".25" transform="rotate(8 15.5 11.5)"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3 10.5 13.5"/><path d="M21 3l-6.5 18-4-7.5L3 9.5z"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4v3h-4z"/></svg>',
  freefall: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="3"/><path d="M9.5 9h5l1 6h-7z"/><path d="M8 10 3.5 6.5M16 10l4.5-3.5M10 15l-2.5 5M14 15l2.5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none"/></svg>',
  mines: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="3" y="3" width="8" height="8" rx="2" opacity=".55"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2" opacity=".55"/></svg>',
  plinko: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="4.5" r="1.6"/><circle cx="8.5" cy="9.5" r="1.6"/><circle cx="15.5" cy="9.5" r="1.6"/><circle cx="5" cy="14.5" r="1.6"/><circle cx="12" cy="14.5" r="1.6"/><circle cx="19" cy="14.5" r="1.6"/><rect x="2.5" y="18.5" width="19" height="3" rx="1.5" opacity=".6"/></svg>',
  profile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8.5" r="4"/><path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  coin: '<svg class="coin" viewBox="0 0 24 24"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe08a"/><stop offset="1" stop-color="#f0a92e"/></linearGradient></defs><circle cx="12" cy="12" r="10.5" fill="url(#cg)"/><circle cx="12" cy="12" r="7.6" fill="none" stroke="#b9761a" stroke-width="1.2" opacity=".6"/><text x="12" y="16.2" text-anchor="middle" font-size="11" font-weight="800" font-family="Manrope,sans-serif" fill="#7a4a07">$</text></svg>',
  gift: '<svg viewBox="0 0 32 32" fill="none"><rect x="5" y="12" width="22" height="15" rx="3" fill="#ffc857"/><rect x="3" y="8" width="26" height="6" rx="2.5" fill="#ffd978"/><rect x="14" y="8" width="4" height="19" fill="#ff5c8a"/><path d="M16 8c-2-5-8-5-8-1.5S13 8 16 8zm0 0c2-5 8-5 8-1.5S19 8 16 8z" stroke="#ff5c8a" stroke-width="2"/></svg>',
  logo: '<svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><rect width="34" height="34" rx="10" fill="#1c1840"/><circle cx="17" cy="8.5" r="2.2" fill="#5ff7c4"/><circle cx="11.5" cy="15" r="2.2" fill="#5ff7c4"/><circle cx="22.5" cy="15" r="2.2" fill="#5ff7c4"/><circle cx="6.5" cy="21.5" r="2.2" fill="#5ff7c4" opacity=".7"/><circle cx="17" cy="21.5" r="2.2" fill="#5ff7c4"/><circle cx="27.5" cy="21.5" r="2.2" fill="#5ff7c4" opacity=".7"/><circle cx="20" cy="27" r="3.2" fill="#ff5c8a"/></svg>',
};
