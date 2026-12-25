import { Check, Info, TriangleAlert, X } from 'lucide-react';
import { useUi } from '@/store/ui';

const ICON = { good: Check, bad: TriangleAlert, info: Info };
const COLOR = { good: 'text-gain', bad: 'text-loss', info: 'text-ash' };
export function Toasts() {
  const { toasts, dismiss, computerOpen } = useUi();
  return (
    <div aria-live="polite" className={`pointer-events-none fixed right-3 z-60 flex w-80 max-w-[calc(100vw-1.5rem)] flex-col gap-2 sm:right-5 ${computerOpen ? 'bottom-16' : 'top-22'}`}>
      {(computerOpen ? toasts.slice(-1) : toasts).map((t) => {
        const Icon = ICON[t.tone];
        return (
          <div key={t.id} className="hud slide-in !bg-ink pointer-events-auto flex gap-3 py-3 pr-2 pl-4 text-bone">
            <Icon size={18} className={`mt-0.5 shrink-0 ${COLOR[t.tone]}`} />
            <div className="min-w-0 flex-1 text-sm"><div className="font-bold">{t.title}</div>{t.body && <p className="text-ash">{t.body}</p>}</div>
            <button type="button" aria-label="Hinweis schließen" onClick={() => dismiss(t.id)} className="grid size-7 shrink-0 place-items-center rounded-md text-ash hover:bg-ink-3"><X size={14} /></button>
          </div>
        );
      })}
    </div>
  );
}
