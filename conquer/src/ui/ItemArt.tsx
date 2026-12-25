import type { ReactNode } from 'react';

/** Kleine Produktzeichnungen für Voltkauf und Inventar. */
const DARK = '#22282a'; const MID = '#6d7674'; const PALE = '#d9d4c8'; const WOOD = '#c0905c'; const RED = '#d4572f'; const GREEN = '#3f7a48'; const TEAL = '#24524d';
const monitor = (x = 0, s = 1) => <g transform={`translate(${x} 0) scale(${s})`}><rect x="18" y="20" width="84" height="50" rx="3" fill={DARK} /><rect x="21" y="23" width="78" height="42" fill={TEAL} /><path d="M21 58l18-14 14 8 20-17 26 20v10H21z" fill={RED} /><path d="M57 70h6v18h-6z" fill={MID} /><rect x="42" y="87" width="36" height="5" rx="2" fill={DARK} /></g>;
const tower = (shell: string, glow: string) => <><rect x="36" y="12" width="48" height="88" rx="4" fill={shell} /><rect x="42" y="18" width="36" height="72" rx="2" fill={DARK} />{[34, 60].map((y) => <g key={y}><circle cx="60" cy={y} r="11" fill="none" stroke={glow} strokeWidth="2.5" /><path d={`M60 ${y}l6-7M60 ${y}l3 9M60 ${y}l-9-2`} stroke={glow} strokeWidth="2.5" /></g>)}<rect x="48" y="78" width="24" height="5" fill={glow} /></>;
const ART: Record<string, ReactNode> = {
  laptop: <><rect x="28" y="28" width="64" height="44" rx="4" fill={MID} /><rect x="32" y="32" width="56" height="36" fill={TEAL} /><path d="M18 74h84l5 10H13z" fill="#8b8d8c" /></>,
  pc: tower('#3a4143', '#7fd0c4'), workstation: tower(PALE, '#ffb27a'), monitor1: monitor(), monitor2: <>{monitor(-6, 0.72)}{monitor(38, 0.72)}</>,
  'chair-old': <path d="M42 12v88M78 12v46M42 58h36M42 22h36M42 36h36M78 58v42M42 80h36" stroke={WOOD} strokeWidth="6" fill="none" strokeLinecap="round" />,
  'chair-office': <><rect x="40" y="10" width="40" height="42" rx="9" fill={DARK} /><rect x="34" y="56" width="52" height="11" rx="5" fill={TEAL} /><path d="M60 67v20M60 87L36 98M60 87l24 11M60 87v12" stroke={DARK} strokeWidth="5" strokeLinecap="round" /><path d="M32 42v14M88 42v14" stroke={MID} strokeWidth="5" strokeLinecap="round" /></>,
  'desk-old': <><rect x="18" y="38" width="84" height="7" rx="2" fill="#d8b684" /><path d="M24 45v48M96 45v48" stroke="#c7a06b" strokeWidth="6" /></>,
  'desk-oak': <><rect x="8" y="36" width="104" height="7" rx="2" fill={WOOD} /><path d="M15 43v50h-6M105 43v50h6" stroke={DARK} strokeWidth="5" fill="none" /><rect x="24" y="47" width="28" height="42" rx="2" fill={PALE} /><path d="M33 56h10M33 69h10M33 82h10" stroke={WOOD} strokeWidth="2.5" /></>,
  lamp: <><path d="M46 100V34q0-20 24-18" stroke={DARK} strokeWidth="4" fill="none" /><ellipse cx="46" cy="100" rx="17" ry="4" fill={DARK} /><path d="M66 14h12l14 24H54z" fill="#eadfc6" /><circle cx="73" cy="40" r="5" fill="#ffc27a" /></>,
  rug: <><path d="M22 34h76l12 48H10z" fill="#e0d5bf" /><path d="M40 34L28 82M60 34v48M80 34l12 48M17 58h86" stroke="#8d4a35" strokeWidth="2.5" fill="none" /></>,
  plant: <><path d="M44 74h32l-5 26H49z" fill="#cbbda4" /><path d="M60 74V38M60 74L38 46M60 74l24-26" stroke="#56713f" strokeWidth="3" /><path d="M60 8c16 10 14 28 0 34-14-6-16-24 0-34zM18 34c18-6 28 4 28 16-14 6-28 0-28-16zM102 36c-18-6-26 4-26 16 14 6 26 0 26-16z" fill={GREEN} /></>,
  art: <>{[[12, RED], [46, TEAL], [80, '#c99a45']].map(([x, c]) => <g key={x as number}><rect x={x as number} y="28" width="28" height="42" fill="#efe8d9" stroke={WOOD} strokeWidth="3" /><circle cx={(x as number) + 14} cy="45" r="8" fill={c as string} /></g>)}</>,
  leds: <><path d="M14 66q24-34 46 0t46 0" stroke="#ffb27a" strokeWidth="13" fill="none" opacity=".35" strokeLinecap="round" /><path d="M14 66q24-34 46 0t46 0" stroke="#ff8f4c" strokeWidth="5" fill="none" strokeLinecap="round" /></>,
  bedding: <><rect x="14" y="26" width="92" height="66" rx="8" fill="#e8e0d0" /><path d="M14 52q46-10 92 0v32a8 8 0 0 1-8 8H22a8 8 0 0 1-8-8z" fill="#c2694a" /><rect x="24" y="31" width="32" height="15" rx="6" fill="#fff9ec" /><rect x="64" y="31" width="32" height="15" rx="6" fill="#fff9ec" /></>,
};
export const ItemArt = ({ id, className = '' }: { id: string; className?: string }) => <svg viewBox="0 0 120 110" className={className} aria-hidden="true">{ART[id]}</svg>;
