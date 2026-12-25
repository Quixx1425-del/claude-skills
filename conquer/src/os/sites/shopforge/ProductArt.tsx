import type { ReactNode } from 'react';
const A = '#c9741f'; const B = '#5c2444'; const C = '#e9a37c'; const D = '#3c5a50'; const E = '#fff4ea'; const M = '#a9aeb0';
const ART: Record<string, ReactNode> = {
  kerze: <><path d="M20 28h24v28H20z" fill={C} /><path d="M20 38h24v10H20z" fill={E} /><path d="M32 28v-6" stroke="#333" strokeWidth="2" /><path d="M32 8c5 6 5 13 0 14-5-1-5-8 0-14z" fill={A} /></>,
  decke: <><rect x="10" y="18" width="44" height="12" rx="6" fill={D} /><rect x="10" y="30" width="44" height="12" rx="6" fill={C} /><rect x="10" y="42" width="44" height="12" rx="6" fill={B} /><path d="M16 54v5M24 54v5M32 54v5M40 54v5M48 54v5" stroke={B} strokeWidth="2" /></>,
  vase: <><path d="M26 28h12c0 8 10 10 10 20 0 7-6 10-16 10s-16-3-16-10c0-10 10-12 10-20z" fill={A} /><path d="M32 28V8M32 18l-8-7M32 20l9-8" stroke={D} strokeWidth="2.500" fill="none" /></>,
  matte: <><path d="M10 24h40l6 28H6z" fill={D} /><path d="M22 30h18l2 9H20z" fill={E} /></>,
  staender: <><path d="M14 20h36l-4 22H18z" fill="#333" /><path d="M12 44h40L44 56H20z" fill={M} /></>,
  lampe: <><path d="M18 56h26M30 56l-8-26 16-12" stroke={B} strokeWidth="4" fill="none" strokeLinecap="round" /><path d="M32 12l18 8-8 12-12-8z" fill={A} /></>,
  flasche: <><rect x="22" y="18" width="20" height="40" rx="6" fill={D} /><rect x="25" y="7" width="14" height="11" rx="2" fill="#333" /><path d="M22 34h20v6H22z" fill={C} /></>,
  rucksack: <><rect x="16" y="18" width="32" height="40" rx="7" fill={A} /><path d="M18 18q14-12 28 0" stroke={B} strokeWidth="4" fill="none" /><rect x="21" y="36" width="22" height="16" rx="3" fill={B} /><path d="M16 27h32" stroke={E} strokeWidth="2" /></>,
  stirn: <><path d="M6 32q26-22 52 0" stroke={B} strokeWidth="7" fill="none" /><rect x="22" y="22" width="20" height="18" rx="4" fill="#333" /><circle cx="32" cy="31" r="6" fill="#ffd98a" /></>,
  brett: <><path d="M14 14h36a4 4 0 0 1 4 4v30a4 4 0 0 1-4 4H14a4 4 0 0 1-4-4V18a4 4 0 0 1 4-4z" fill="#b9803f" /><path d="M16 24q16-6 32 0M16 34q16 6 32 0M16 44q16-5 32 0" stroke="#8a5a26" strokeWidth="2" fill="none" /><circle cx="47" cy="20" r="2.500" fill="#fffaf5" /></>,
  messer: <><path d="M6 38Q26 14 44 26v10H12z" fill={M} /><rect x="42" y="26" width="18" height="9" rx="3" fill={B} /></>,
  dose: <><rect x="10" y="30" width="24" height="27" rx="3" fill={C} /><rect x="8" y="24" width="28" height="7" rx="2" fill={B} /><rect x="36" y="38" width="19" height="19" rx="3" fill={E} stroke={C} /><rect x="34" y="32" width="23" height="7" rx="2" fill={D} /></>,
};
export const ProductArt = ({ id, className = '' }: { id: string; className?: string }) => <svg viewBox="0 0 64 64" className={className} aria-hidden="true">{ART[id]}</svg>;
