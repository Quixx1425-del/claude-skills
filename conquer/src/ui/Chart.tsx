import { useEffect, useRef, useState, type ReactNode } from 'react';

export function useWidth() {
  const ref = useRef<HTMLDivElement>(null); const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => { const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height })); ro.observe(ref.current!); return () => ro.disconnect(); }, []);
  return { ref, ...box };
}
/** Runde Achsenwerte, die den Bereich abdecken. */
export function ticks(lo: number, hi: number, count = 4): number[] {
  const span = hi - lo || Math.abs(hi) || 1; const raw = span / count; const mag = 10 ** Math.floor(Math.log10(raw)); const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw)!;
  const out: number[] = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-6 ? 0 : v); return out;
}

export interface Point { label: string; value: number }
export interface Bar { o: number; h: number; l: number; c: number; label: string }
interface Props { points?: Point[]; candles?: Bar[]; format: (v: number) => string; color: string; down?: string; ink: string; grid: string; surface: string; tip: (i: number) => ReactNode; baseline?: { value: number; label: string }; zero?: boolean; name: string }

/** Linien- oder Kerzenchart mit Fadenkreuz. Maus, Touch und Pfeiltasten wählen einen Punkt. */
export function Chart({ points, candles, format, color, down = color, ink, grid, surface, tip, baseline, zero, name }: Props) {
  const { ref, w, h } = useWidth(); const [hover, setHover] = useState<number | null>(null);
  const n = points?.length ?? candles!.length; const values = points ? points.map((p) => p.value) : candles!.flatMap((c) => [c.h, c.l]);
  if (baseline) values.push(baseline.value); if (zero) values.push(0);
  let lo = Math.min(...values); let hi = Math.max(...values); const pad = (hi - lo || Math.abs(hi) * 0.02 || 1) * 0.08; lo -= zero && lo === 0 ? 0 : pad; hi += pad;
  const right = 74; const bottom = 24; const pw = Math.max(1, w - right); const ph = Math.max(1, h - bottom - 6);
  const slot = pw / Math.max(1, n); const x = (i: number) => (points ? (n > 1 ? (i / (n - 1)) * (pw - 6) + 3 : pw / 2) : (i + 0.5) * slot); const y = (v: number) => 6 + ((hi - v) / (hi - lo)) * ph;
  const label = (i: number) => points?.[i].label ?? candles![i].label;
  const at = hover !== null && hover < n ? hover : null; const value = at === null ? 0 : points ? points[at].value : candles![at].c;
  const move = (clientX: number, el: Element) => { const px = clientX - el.getBoundingClientRect().left; setHover(Math.max(0, Math.min(n - 1, points ? Math.round(((px - 3) / Math.max(1, pw - 6)) * (n - 1)) : Math.floor(px / slot)))); };
  const path = points?.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join('') ?? '';
  const marks = n < 2 ? [0] : w < 420 ? [0, n - 1] : [0, Math.floor((n - 1) / 2), n - 1];
  return (
    <div ref={ref} className="relative size-full">
      {w > 0 && h > 0 && n > 0 && (
        <svg width={w} height={h} role="img" aria-label={`${name}: aktuell ${format(points ? points[n - 1].value : candles![n - 1].c)}`} tabIndex={0} className="tnum absolute inset-0 touch-pan-y" style={{ fill: ink, fontSize: 12 }}
          onPointerMove={(e) => move(e.clientX, e.currentTarget)} onPointerDown={(e) => move(e.clientX, e.currentTarget)} onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}
          onKeyDown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setHover((v) => Math.max(0, Math.min(n - 1, (v ?? n - 1) + (e.key === 'ArrowLeft' ? -1 : 1)))); } }}>
          {ticks(lo, hi).map((v) => <g key={v}><line x1={0} x2={pw} y1={y(v)} y2={y(v)} stroke={grid} /><text x={pw + 8} y={y(v) + 4}>{format(v)}</text></g>)}
          {marks.map((i, k) => <text key={k} x={i === n - 1 && n > 1 ? pw : i === 0 ? 0 : x(i)} y={h - 5} textAnchor={i === n - 1 && n > 1 ? 'end' : i === 0 ? 'start' : 'middle'}>{label(i)}</text>)}
          {points && <><path d={`${path}L${x(n - 1)} ${y(lo)}L${x(0)} ${y(lo)}Z`} fill={color} opacity={0.1} /><path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" /></>}
          {candles?.map((c, i) => { const up = c.c >= c.o; const col = up ? color : down; const bw = Math.max(2, Math.min(14, slot - 2)); const top = y(Math.max(c.o, c.c)); const bh = Math.max(1.5, Math.abs(y(c.o) - y(c.c)));
            return <g key={i} stroke={col} strokeWidth={1.4}><line x1={x(i)} x2={x(i)} y1={y(c.h)} y2={top} /><line x1={x(i)} x2={x(i)} y1={top + bh} y2={y(c.l)} /><rect x={x(i) - bw / 2} y={top} width={bw} height={bh} fill={up ? surface : col} /></g>; })}
          {baseline && <g><line x1={0} x2={pw} y1={y(baseline.value)} y2={y(baseline.value)} stroke={ink} strokeDasharray="4 4" /><text x={4} y={y(baseline.value) - 5}>{baseline.label}</text></g>}
          {at !== null && <g><line x1={x(at)} x2={x(at)} y1={4} y2={6 + ph} stroke={ink} opacity={0.6} /><circle cx={x(at)} cy={y(value)} r={5} fill={color} stroke={surface} strokeWidth={2} /></g>}
        </svg>
      )}
      {at !== null && <div className="tnum pointer-events-none absolute top-2 z-10 rounded-lg bg-type px-3 py-2 text-sm whitespace-nowrap text-sheet shadow-panel" style={x(at) < pw / 2 ? { left: x(at) + 12 } : { right: w - x(at) + 12 }}>{tip(at)}</div>}
    </div>
  );
}

/** Winziger Kursverlauf für Listen. */
export function Spark({ values, color, width = 64, height = 24 }: { values: number[]; color: string; width?: number; height?: number }) {
  const lo = Math.min(...values); const hi = Math.max(...values);
  return <svg width={width} height={height} aria-hidden="true"><polyline fill="none" stroke={color} strokeWidth={1.6} strokeLinejoin="round" points={values.map((v, i) => `${((i / Math.max(1, values.length - 1)) * width).toFixed(1)},${(height - 2 - ((v - lo) / (hi - lo || 1)) * (height - 4)).toFixed(1)}`).join(' ')} /></svg>;
}
