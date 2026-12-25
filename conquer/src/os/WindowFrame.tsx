import gsap from 'gsap';
import { Copy, Minus, Square, X, type LucideIcon } from 'lucide-react';
import { useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { play } from '@/audio/sound';
import { useSettings } from '@/store/settings';
import { useOs, type Win } from './store';

const MIN = { w: 380, h: 300 };
/** Verschiebbares, skalierbares Fenster. Doppelklick auf die Leiste maximiert. */
export function WindowFrame({ win, area, title, icon: Icon, active, children }: { win: Win; area: { w: number; h: number }; title: string; icon: LucideIcon; active: boolean; children: ReactNode }) {
  const { patch, focus, close } = useOs.getState(); const ref = useRef<HTMLElement>(null); const reduced = useSettings((s) => s.reducedMotion);
  useLayoutEffect(() => {
    if (reduced || win.min) return;
    const tween = gsap.fromTo(ref.current, { opacity: 0, scale: 0.965, y: 12 }, { opacity: 1, scale: 1, y: 0, duration: 0.26, ease: 'power3.out', clearProps: 'transform,opacity' });
    return () => { tween.kill(); gsap.set(ref.current, { clearProps: 'transform,opacity' }); };
  }, [win.min, reduced]);

  const drag = (mode: 'move' | 'size') => (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (mode === 'move' && (e.target as HTMLElement).closest('button'))) return;
    focus(win.id); if (win.max) return;
    const el = e.currentTarget; el.setPointerCapture(e.pointerId); const sx = e.clientX; const sy = e.clientY;
    const move = (ev: globalThis.PointerEvent) => {
      const dx = ev.clientX - sx; const dy = ev.clientY - sy;
      patch(win.id, mode === 'move'
        ? { x: Math.min(area.w - 90, Math.max(90 - win.w, win.x + dx)), y: Math.min(area.h - 42, Math.max(0, win.y + dy)) }
        : { w: Math.max(MIN.w, Math.min(area.w - win.x, win.w + dx)), h: Math.max(MIN.h, Math.min(area.h - win.y, win.h + dy)) });
    };
    const up = () => { el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  };
  const box = win.max ? { left: 0, top: 0, width: area.w, height: area.h } : { left: win.x, top: win.y, width: win.w, height: win.h };
  const ctl = 'grid h-10 w-11 place-items-center text-type-2 transition-colors hover:bg-black/8 hover:text-type';
  return (
    <section ref={ref} aria-label={title} hidden={win.min} onPointerDownCapture={() => { if (!active) focus(win.id); }} style={{ ...box, zIndex: win.z }}
      className={`absolute flex flex-col overflow-hidden bg-sheet text-type shadow-window [&[hidden]]:hidden ${win.max ? '' : 'rounded-xl'}`}>
      <header onPointerDown={drag('move')} onDoubleClick={() => patch(win.id, { max: !win.max })} className={`flex h-10 shrink-0 touch-none items-center gap-2 pl-3.5 select-none ${active ? 'bg-rule' : 'bg-sheet-2'}`}>
        <Icon size={16} className="text-type-2" /><h2 className="flex-1 truncate text-sm font-bold">{title}</h2>
        <button type="button" aria-label="Minimieren" className={ctl} onClick={() => { play('close'); patch(win.id, { min: true }); }}><Minus size={16} /></button>
        <button type="button" aria-label={win.max ? 'Verkleinern' : 'Maximieren'} className={ctl} onClick={() => { play('click'); patch(win.id, { max: !win.max }); }}>{win.max ? <Copy size={14} /> : <Square size={13} />}</button>
        <button type="button" aria-label="Fenster schließen" className="grid h-10 w-11 place-items-center text-type-2 transition-colors hover:bg-flag hover:text-flag-ink" onClick={() => { play('close'); close(win.id); }}><X size={17} /></button>
      </header>
      <div className="min-h-0 flex-1">{children}</div>
      {!win.max && <div onPointerDown={drag('size')} className="absolute right-0 bottom-0 z-10 size-4 cursor-nwse-resize touch-none" />}
    </section>
  );
}
