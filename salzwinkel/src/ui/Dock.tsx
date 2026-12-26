import gsap from 'gsap'
import { Eraser, House, PaintRoller, Sprout } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import { type HouseColor, PALETTE } from '../core/palette'
import { controls } from '../render/controls'
import { toLattice } from '../core/grid'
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
  { id: 'abriss', label: 'Abreißen', icon: <Eraser size={22} />, key: 'X' },
]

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
  const { tool, color, creative, symmetry, brush, set, growIsland } = useGame()
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const t = gsap.from(root.current, { y: 90, autoAlpha: 0, duration: 0.7, ease: 'back.out(1.3)', delay: 0.25, clearProps: 'all' })
    return () => void t.revert()
  }, [])
  useEffect(() => {
    list.current?.children[color]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' })
  }, [color])
  const pick = (i: number) => set({ color: i, ...(tool === 'haus' || tool === 'farbe' ? {} : { tool: 'haus' as Tool }) })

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
      <div className="sheet pointer-events-auto flex max-w-full flex-col items-center gap-1 p-1.5 min-[820px]:flex-row min-[820px]:gap-2">
        <div role="radiogroup" aria-label="Werkzeug" className="flex gap-1">
          {TOOLS.map((t) => (
            <button key={t.id} className="ico !w-[52px]" role="radio" aria-checked={tool === t.id} aria-label={t.label} title={`${t.label} (${t.key})`} onClick={() => set({ tool: t.id })}>
              {t.icon}
            </button>
          ))}
        </div>
        <div className="hidden h-8 w-px bg-ink/15 min-[820px]:block" />
        <div ref={list} role="radiogroup" aria-label="Hausfarbe" className="noscroll flex max-w-full overflow-x-auto">
          {PALETTE.map((c, i) => {
            const on = i === color && (tool === 'haus' || tool === 'farbe')
            return (
              <button key={c.id} role="radio" aria-checked={on} aria-label={c.name} title={c.name} onClick={() => pick(i)} className={`grid h-[46px] w-[41px] shrink-0 place-items-center rounded-xl transition-transform duration-200 ${on ? 'scale-105 bg-sea/20 ring-[2.5px] ring-sea ring-inset' : 'opacity-90 hover:-translate-y-0.5 hover:opacity-100'}`}>
                <Swatch c={c} />
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function isOpen(x: number, z: number) {
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (city.world.filled(x + i, 0, z + j)) return false
  return true
}
