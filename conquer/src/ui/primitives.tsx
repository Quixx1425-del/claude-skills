import gsap from 'gsap';
import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useSettings } from '@/store/settings';

export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 22 24" className={className} aria-hidden="true">
      <path d="M2 23V1.5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M3.4 2.4H21l-5 5.6 5 5.6H3.4z" fill="var(--color-flag)" />
    </svg>
  );
}

export function Meter({ value, max, color = 'var(--color-flag)', track = 'rgb(130 140 132 / 0.25)', label }: { value: number; max: number; color?: string; track?: string; label: string }) {
  const share = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: track }}>
      <div className="h-full rounded-full transition-[width] duration-300 ease-out" style={{ width: `${share * 100}%`, background: color }} />
    </div>
  );
}

export function Segmented<T extends string | number>({ options, value, onChange, label, className = 'bg-ink-3', active = 'bg-bone text-ink' }: { options: readonly { value: T; label: ReactNode; title?: string }[]; value: T; onChange: (v: T) => void; label: string; className?: string; active?: string }) {
  return (
    <div role="group" aria-label={label} className={`inline-flex rounded-lg p-0.5 ${className}`}>
      {options.map((o) => (
        <button key={o.value} type="button" title={o.title} aria-label={o.title} aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={`flex min-h-8 min-w-9 items-center justify-center rounded-md px-2.5 text-sm font-semibold transition-colors ${o.value === value ? active : 'opacity-70 hover:opacity-100'}`}>{o.label}</button>
      ))}
    </div>
  );
}

/** Dialog über der Spielwelt: Escape und Klick auf den Hintergrund schließen ihn. */
export function Dialog({ title, onClose, children, width = 'max-w-md' }: { title: string; onClose?: () => void; children: ReactNode; width?: string }) {
  const box = useRef<HTMLDivElement>(null); const shade = useRef<HTMLDivElement>(null);
  const reduced = useSettings((s) => s.reducedMotion);
  useLayoutEffect(() => {
    if (reduced) return;
    const ctx = gsap.context(() => { gsap.from(shade.current, { opacity: 0, duration: 0.22 }); gsap.from(box.current, { y: 24, opacity: 0, duration: 0.38, ease: 'power3.out' }); });
    return () => ctx.revert();
  }, [reduced]);
  useEffect(() => { box.current?.focus(); }, []);
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); onClose(); } };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4">
      <div ref={shade} className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className={`relative flex max-h-full w-full ${width} flex-col rounded-2xl bg-ink text-bone shadow-window outline-none`}>
        <header className="flex items-center justify-between gap-4 px-6 pt-5 pb-3">
          <h2 className="wide text-xl font-bold">{title}</h2>
          {onClose && <button type="button" onClick={onClose} aria-label="Schließen" className="btn btn-quiet -mr-2 w-10 px-0"><X size={19} /></button>}
        </header>
        <div className="scroll px-6 pb-6">{children}</div>
      </div>
    </div>
  );
}
