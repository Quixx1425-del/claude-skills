import gsap from 'gsap'
import { Armchair, Car, Croissant, Coffee, Flower2, BookOpen, Shirt, Apple, IceCreamCone, Blocks, Store, Eraser, Hammer, House, Martini, Mountain, PaintRoller, Ship, Sprout, TreePalm, Umbrella, WavesLadder } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import { ITEMS, type Item, VILLAS, type Villa } from '../goldriff/items'
import { type HouseColor, PALETTE } from '../core/palette'
import { controls } from '../render/controls'
import { toLattice } from '../core/grid'
import { SHOPS } from '../core/shops'
import { city } from '../state/city'
import { type Symmetry, type Tool, useGame } from '../state/useGame'

const Paving = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
    <path d="M3 9.5 12 5l9 4.5-9 4.5z" />
    <path d="M3 9.5V14l9 4.5 9-4.5V9.5M7.5 7.2l9 4.6M16.5 7.2l-9 4.6" />
  </svg>
)

const TOOLS: { id: Tool; label: string; icon: ReactNode; key: string }[] = [
  { id: 'haus', label: 'Haus bauen', icon: <House size={22} />, key: 'H' },
  { id: 'platz', label: 'Platz oder Terrasse pflastern', icon: <Paving />, key: 'P' },
  { id: 'laden', label: 'Laden eröffnen', icon: <Store size={22} />, key: 'L' },
  { id: 'innen', label: 'Haus einrichten', icon: <Armchair size={22} />, key: 'I' },
  { id: 'abriss', label: 'Abreißen', icon: <Eraser size={22} />, key: 'X' },
]

const GOLD_TOOLS: typeof TOOLS = [{ id: 'haus', label: 'Bauen', icon: <Hammer size={22} />, key: 'H' }, ...TOOLS.slice(2)]

/** Miniatur des Hauses: zeigt Wandfarbe, Dach und Bauart auf einen Blick. */
export function Swatch({ c }: { c: HouseColor }) {
  return (
    <svg viewBox="0 0 28 30" width="28" height="30" aria-hidden>
      <rect x="4" y="12" width="20" height="17" rx="2" fill={c.wall} />
      {c.style === 'fachwerk' && <path d="M4 20.5h20M9 12v17M19 12v17M9 20.5l5-8M19 20.5l-5-8" stroke={c.trim} strokeWidth="1.5" />}
      {c.style === 'planken' && <path d="M4 16h20M4 20h20M4 24h20" stroke="#0003" strokeWidth="1" />}
      {c.style === 'klinker' && <path d="M4 16h20M4 20h20M4 24h20M9 12v4M17 12v4M13 16v4M21 16v4M9 20v4M17 20v4" stroke="#fff5" strokeWidth="0.9" />}
      <path d="M14 2 1.5 12.2Q.8 13.6 2.6 13.6h22.8q1.8 0 1.1-1.4z" fill={c.roof} />
      <path d="M11 29v-5.5a3 3 0 0 1 6 0V29z" fill={c.door} />
    </svg>
  )
}

const Line = ({ d }: { d: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
)
const ICONS: Record<Item, ReactNode> = {
  villa: <Line d="M3 20V11h11v9M9 11V5h12v15M2 20h20M12 8h6M17 15v5" />,
  pool: <WavesLadder size={22} />, garten: <TreePalm size={22} />, allee: <Car size={22} />, club: <Martini size={22} />,
  heli: <Line d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9 8v8M15 8v8M9 12h6" />,
  sand: <Umbrella size={22} />, fels: <Mountain size={22} />,
  steg: <Line d="M3 9h18M3 13h18M6 9v11M18 9v11M12 9v11" />, yacht: <Ship size={22} />,
}
function VillaSwatch({ c }: { c: Villa }) {
  return (
    <svg viewBox="0 0 30 28" width="30" height="28" aria-hidden>
      <path d="M10 4h17v11H10z" fill={c.wall} /><path d="M3 15h22v11H3z" fill={c.wall} />
      <path d="M8.5 3h20v2.5h-20zM1.5 14h25v2.5h-25z" fill={c.trim} stroke="#17414b33" strokeWidth=".6" />
      <path d="M13 7.5h11v5H13zM6 18.5h9V26H6z" fill="#4e8297" /><path d="M18 18.5h4V26h-4z" fill={c.accent} />
    </svg>
  )
}

const SHOP_ICONS: Record<string, ReactNode> = { baeckerei: <Croissant size={17} />, cafe: <Coffee size={17} />, blumen: <Flower2 size={17} />, buecher: <BookOpen size={17} />, mode: <Shirt size={17} />, obst: <Apple size={17} />, eis: <IceCreamCone size={17} />, spielzeug: <Blocks size={17} /> }
const SHORT: Record<string, string> = { blumen: 'Blumen', buecher: 'Bücher', spielzeug: 'Spielzeug' }

export function Radio<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="seg text-sm">
      {options.map(([v, text]) => (
        <button key={v} role="radio" aria-checked={v === value} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  )
}

export function Dock() {
  const { mode, item, villa, shop, tool, color, creative, symmetry, brush, set, growIsland } = useGame()
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const t = gsap.from(root.current, { y: 90, autoAlpha: 0, duration: 0.7, ease: 'back.out(1.3)', delay: 0.25, clearProps: 'all' })
    return () => void t.revert()
  }, [])
  const gold = mode === 'goldriff'
  useEffect(() => {
    list.current?.children[gold ? villa : color]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  }, [color, villa, gold, item])
  const pick = (i: number) => set({ color: i, ...(tool === 'haus' || tool === 'farbe' || tool === 'laden' ? {} : { tool: 'haus' as Tool }) })

  return (
    <div ref={root} className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 p-3 pb-4">
      {creative && (
        <div className="sheet noscroll pointer-events-auto flex max-w-full items-center gap-2 overflow-x-auto p-1.5">
          <button className="ico shrink-0" aria-pressed={tool === 'farbe'} aria-label="Umfärben" title="Umfärben (F)" onClick={() => set({ tool: tool === 'farbe' ? 'haus' : 'farbe' })}>
            <PaintRoller size={21} />
          </button>
          <button
            className="ico shrink-0"
            aria-label="Insel wachsen lassen"
            title="Neue Insel in der Bildmitte wachsen lassen"
            onClick={() => {
              const l = toLattice(controls.target.x, controls.target.z)
              // von der Bildmitte aus spiralförmig freies Wasser suchen
              for (let r = 0; r < 26; r += 2)
                for (let a = 0; a < 6.28; a += r ? 1.6 / r : 7) {
                  const x = Math.floor(l.x + Math.sin(a) * r)
                  const z = Math.floor(l.z + Math.cos(a) * r)
                  if (isOpen(x, z)) return void growIsland(x, z)
                }
              useGame.getState().say('Hier ist kein freies Wasser für eine neue Insel.')
            }}
          >
            <Sprout size={21} />
          </button>
          <Radio label="Pinselgröße" value={brush} options={[[1, '1×1'], [2, '2×2'], [3, '3×3']]} onChange={(b) => set({ brush: b })} />
          <Radio<Symmetry> label="Spiegeln" value={symmetry} options={[['aus', 'Ohne'], ['x', '↔'], ['z', '↕'], ['vier', 'Vierfach']]} onChange={(s) => set({ symmetry: s })} />
        </div>
      )}
      {tool === 'laden' && (
        <div role="radiogroup" aria-label="Ladenart" className="sheet noscroll pointer-events-auto flex max-w-full overflow-x-auto p-1">
          {SHOPS.map((s) => (
            <button key={s.id} role="radio" aria-checked={s.id === shop} aria-label={s.name} title={s.name} onClick={() => set({ shop: s.id })} className={`flex h-[58px] w-[84px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${s.id === shop ? 'bg-sea/20 ring-[2.5px] ring-sea ring-inset' : 'hover:bg-tint'}`}>
              <span className="grid size-7 place-items-center rounded-full" style={{ background: s.color, color: s.accent }}>{SHOP_ICONS[s.id]}</span>
              <span className="w-full truncate px-1 text-center text-[13px] leading-4 font-medium">{SHORT[s.id] ?? s.name}</span>
            </button>
          ))}
        </div>
      )}
      {tool === 'innen' && <div className="sheet pointer-events-none px-4 py-2 font-medium">Tippe auf ein Haus oder einen Laden</div>}
      {gold && (tool === 'farbe' || tool === 'laden' || (tool === 'haus' && item === 'villa')) && (
        <div ref={list} role="radiogroup" aria-label="Villenstil" className="sheet noscroll pointer-events-auto flex max-w-full overflow-x-auto p-1">
          {VILLAS.map((c, i) => (
            <button key={c.id} role="radio" aria-checked={i === villa} aria-label={c.name} title={c.name} onClick={() => set({ villa: i })} className={`grid h-[44px] w-[46px] shrink-0 place-items-center rounded-xl transition-transform duration-200 ${i === villa ? 'bg-sea/20 ring-[2.5px] ring-sea ring-inset' : 'hover:-translate-y-0.5'}`}>
              <VillaSwatch c={c} />
            </button>
          ))}
        </div>
      )}
      <div className="sheet pointer-events-auto flex max-w-full flex-col items-center gap-1 p-1.5 min-[820px]:flex-row min-[820px]:gap-2">
        <div role="radiogroup" aria-label="Werkzeug" className="flex gap-1">
          {(gold ? GOLD_TOOLS : TOOLS).map((t) => (
            <button key={t.id} className="ico !w-[52px]" role="radio" aria-checked={tool === t.id} aria-label={t.label} title={`${t.label} (${t.key})`} onClick={() => set({ tool: t.id })}>
              {t.icon}
            </button>
          ))}
        </div>
        <div className="hidden h-8 w-px bg-ink/15 min-[820px]:block" />
        {gold ? (
          <div role="radiogroup" aria-label="Baustück" className="noscroll flex max-w-full overflow-x-auto">
            {ITEMS.map((t) => {
              const on = t.id === item && tool === 'haus'
              return (
                <button key={t.id} role="radio" aria-checked={on} aria-label={t.name} title={t.hint} onClick={() => set({ item: t.id, tool: 'haus' })} className={`flex h-[52px] w-[64px] shrink-0 min-[820px]:w-[70px] flex-col items-center justify-center rounded-xl transition-colors ${on ? 'bg-sea text-white' : 'hover:bg-tint'}`}>
                  {ICONS[t.id]}<span className="text-[13px] leading-4 font-medium">{t.name}</span>
                </button>
              )
            })}
          </div>
        ) : (
        <div ref={list} role="radiogroup" aria-label="Hausfarbe" className="noscroll flex max-w-full overflow-x-auto">
          {PALETTE.map((c, i) => {
            const on = i === color && (tool === 'haus' || tool === 'farbe' || tool === 'laden')
            return (
              <button key={c.id} role="radio" aria-checked={on} aria-label={c.name} title={c.name} onClick={() => pick(i)} className={`grid h-[46px] w-[41px] shrink-0 place-items-center rounded-xl transition-transform duration-200 ${on ? 'scale-105 bg-sea/20 ring-[2.5px] ring-sea ring-inset' : 'opacity-90 hover:-translate-y-0.5 hover:opacity-100'}`}>
                <Swatch c={c} />
              </button>
            )
          })}
        </div>
        )}
      </div>
    </div>
  )
}

function isOpen(x: number, z: number) {
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (city.world.filled(x + i, 0, z + j)) return false
  return true
}
