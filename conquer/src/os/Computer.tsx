import gsap from 'gsap';
import { Bell, Globe, Landmark, Power, Settings } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { play } from '@/audio/sound';
import { dayOf } from '@/engine/core';
import { useGame } from '@/store/game';
import { useSettings } from '@/store/settings';
import { useUi } from '@/store/ui';
import { clock, eur } from '@/ui/format';
import { SPEEDS } from '@/ui/Hud';
import { Segmented } from '@/ui/primitives';
import { SettingsForm } from '@/ui/SettingsForm';
import { Finance } from './apps/Finance';
import { Inbox } from './apps/Inbox';
import { Browser } from './Browser';
import { SiteIcon } from './SiteIcon';
import { SITES, useOs, type AppId, type SiteId } from './store';
import { WindowFrame } from './WindowFrame';

const APPS: Record<AppId, { title: string; icon: typeof Globe; view: () => ReactNode }> = {
  browser: { title: 'Kontor Browser', icon: Globe, view: () => <Browser /> },
  finanzen: { title: 'Finanzen', icon: Landmark, view: () => <Finance /> },
  postfach: { title: 'Postfach', icon: Bell, view: () => <Inbox /> },
  system: { title: 'Einstellungen', icon: Settings, view: () => <div className="scroll h-full bg-sheet px-6 py-3 text-type"><SettingsForm light /></div> },
};
const SHORTCUTS: SiteId[] = ['freelancehub', 'tradex', 'shopforge', 'voltkauf'];

function Wallpaper() {
  return (
    <svg className="absolute inset-0 size-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><linearGradient id="dusk" x2="0" y2="1"><stop stopColor="#1d3b3b" /><stop offset=".62" stopColor="#8d5a4d" /><stop offset="1" stopColor="#d07a55" /></linearGradient></defs>
      <rect width="1600" height="900" fill="url(#dusk)" /><circle cx="1130" cy="430" r="86" fill="#f0a878" />
      <path d="M0 610l250-170 210 130 260-240 220 190 190-110 470 260v230H0z" fill="#34504c" /><path d="M0 720l330-150 300 130 330-190 270 150 370-90v330H0z" fill="#213a37" /><path d="M0 800l420-90 380 80 420-120 380 90v140H0z" fill="#142624" />
    </svg>
  );
}

export function Computer() {
  const s = useGame((g) => g.game)!; const speed = useGame((g) => g.speed);
  const { wins, open, patch, focus, go } = useOs(); const reduced = useSettings((x) => x.reducedMotion);
  const root = useRef<HTMLDivElement>(null); const desk = useRef<HTMLDivElement>(null);
  const [area, setArea] = useState({ w: innerWidth, h: innerHeight - 52 });
  const unread = s.messages.filter((m) => !m.read).length;
  const active = wins.filter((w) => !w.min).sort((a, b) => b.z - a.z)[0]?.id;

  useLayoutEffect(() => {
    play('boot');
    if (reduced) return;
    const ctx = gsap.context(() => { gsap.from(root.current, { opacity: 0, duration: 0.35, ease: 'power1.out' }); gsap.from('[data-boot]', { y: 14, opacity: 0, duration: 0.45, stagger: 0.04, delay: 0.12, ease: 'power3.out' }); }, root);
    return () => ctx.revert();
  }, [reduced]);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setArea({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(desk.current!); return () => ro.disconnect();
  }, []);

  const launch = (id: AppId) => { play('open'); open(id, area); };
  const visit = useCallback((site: SiteId) => { play('open'); go(site, true); open('browser', area); }, [go, open, area]);
  const toggle = (id: AppId) => {
    const w = wins.find((x) => x.id === id);
    if (!w) launch(id); else if (w.min) { play('open'); patch(id, { min: false }); focus(id); } else if (id === active) { play('close'); patch(id, { min: true }); } else focus(id);
  };
  const icon = 'group flex w-22 flex-col items-center gap-1.5 rounded-xl p-2 text-sm font-semibold text-bone transition-colors hover:bg-white/12 [text-shadow:0_1px_3px_rgb(0_0_0/.6)]';

  return (
    <div ref={root} className="absolute inset-0 z-20 flex flex-col bg-[#142624]">
      <div ref={desk} className="relative min-h-0 flex-1 overflow-hidden">
        <Wallpaper />
        <div className="absolute top-3 left-3 grid grid-flow-row gap-1 max-sm:grid-cols-4 sm:top-5 sm:left-5">
          {SHORTCUTS.map((site) => <button data-boot key={site} type="button" className={icon} onClick={() => visit(site)}><SiteIcon site={site} size={46} />{SITES[site].name}</button>)}
          {(['finanzen', 'postfach'] as const).map((id) => { const Icon = APPS[id].icon; return <button data-boot key={id} type="button" className={icon} onClick={() => launch(id)}><span className="grid size-11.5 place-items-center rounded-xl bg-sheet text-type"><Icon size={24} /></span>{APPS[id].title}</button>; })}
        </div>
        {wins.map((w) => { const app = APPS[w.id]; return <WindowFrame key={w.id} win={w} area={area} title={app.title} icon={app.icon} active={w.id === active}>{app.view()}</WindowFrame>; })}
      </div>
      <footer className="relative z-[9999] flex h-13 shrink-0 items-center gap-1.5 bg-ink px-2">
        <button type="button" className="btn btn-quiet px-3 text-flag" onClick={() => { play('close'); useUi.getState().closeComputer(); }}><Power size={18} /><span className="text-bone max-md:sr-only">Aufstehen</span></button>
        <div className="mx-1 h-6 w-px bg-line max-sm:hidden" />
        {(Object.keys(APPS) as AppId[]).map((id) => {
          const Icon = APPS[id].icon; const opened = wins.some((w) => w.id === id);
          return (
            <button key={id} type="button" title={APPS[id].title} aria-label={APPS[id].title} onClick={() => toggle(id)} className={`btn btn-quiet relative w-10 shrink-0 px-0 ${id === 'system' ? 'max-sm:hidden' : ''} ${id === active ? 'bg-ink-3' : ''}`}>
              <Icon size={19} />{opened && <span className="absolute bottom-0.5 h-0.5 w-4 rounded-full bg-flag" />}
              {id === 'postfach' && unread > 0 && <span className="tnum absolute top-0 right-0 min-w-4.5 rounded-full bg-flag px-1 text-center text-[11px] leading-4.5 font-bold text-flag-ink">{unread}</span>}
            </button>
          );
        })}
        <div className="flex-1" />
        <span className={`tnum px-2 font-bold ${s.cash < 0 ? 'text-loss' : ''}`}>{eur(s.cash)}</span>
        <div className="max-sm:hidden"><Segmented label="Spieltempo" options={SPEEDS} value={speed} onChange={(v) => { play('click'); useGame.getState().setSpeed(v); }} /></div>
        <div className="tnum px-2 text-right text-sm leading-tight"><div className="font-bold">{clock(s.time)}</div><div className="whitespace-nowrap text-ash">Tag {dayOf(s.time)}</div></div>
      </footer>
    </div>
  );
}
