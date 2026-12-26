import gsap from 'gsap'
import { FolderOpen, Settings2, Sparkles } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'
import type { Mode } from '../core/world'
import { useGame } from '../state/useGame'
import { unlockAudio } from './audio'

const Harbour = () => (
  <svg viewBox="0 0 320 150" className="h-full w-full" preserveAspectRatio="xMidYMax slice" aria-hidden>
    <rect width="320" height="150" fill="#bfe6ea" />
    <circle cx="262" cy="36" r="17" fill="#fff3c9" />
    {([[34, 62, 44, '#f0907a', '#8c4a4f'], [78, 46, 40, '#f6cf6b', '#a8573f'], [118, 70, 46, '#7fb9c9', '#46586a'], [164, 54, 40, '#fbf3e2', '#b5533f'], [204, 74, 42, '#8fc7a3', '#5d4a52']] as const).map(([x, y, w, c, r]) => (
      <g key={x}>
        <path d={`M${x} ${y}h${w}V124h-${w}z`} fill={c} />
        <path d={`M${x - 5} ${y + 1}L${x + w / 2} ${y - 24}L${x + w + 5} ${y + 1}z`} fill={r} />
        <path d={`M${x + 8} ${y + 11}h9v12h-9zM${x + w - 17} ${y + 11}h9v12h-9z`} fill="#fff8df" />
        <path d={`M${x + w / 2 - 6} 124v-15a6 6 0 0 1 12 0v15z`} fill="#2f5d6b" />
      </g>
    ))}
    <path d="M262 122l4-60h16l4 60z" fill="#fffaf0" /><path d="M264.5 84h19l1.2 16h-21.4z" fill="#cf4f43" /><path d="M264 50h20v12h-20z" fill="#ffd978" /><path d="M261 51l13-12 13 12z" fill="#8c4a4f" />
    <path d="M22 120h278v8H22z" fill="#c9bda6" /><path d="M0 127h320v23H0z" fill="#2a9fae" /><path d="M20 137h50M120 141h70M232 136h44" stroke="#bfeff0" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
)
const Island = () => (
  <svg viewBox="0 0 320 150" className="h-full w-full" preserveAspectRatio="xMidYMax slice" aria-hidden>
    <rect width="320" height="150" fill="#ffd9a8" /><circle cx="226" cy="84" r="34" fill="#fff0c4" />
    <path d="M0 112h320v38H0z" fill="#25b7c4" />
    <path d="M12 122q72-36 176 0z" fill="#f4dfb4" />
    <path d="M44 74h84v36H44z" fill="#fffaf2" /><path d="M66 46h72v26H66z" fill="#fffaf2" /><path d="M38 70h98v6H38zM60 42h86v6H60z" fill="#e9dcc6" />
    <path d="M74 51h56v17H74zM52 80h40v28H52z" fill="#4e8297" /><path d="M100 80h18v30h-18z" fill="#c79a5b" />
    <path d="M128 104h38v7h-38z" fill="#6fe0e4" />
    <path d="M27 116q6-34-3-60" stroke="#a5835d" strokeWidth="5" fill="none" strokeLinecap="round" />
    <path d="M24 56q-20-10-24 8 12-8 24-8zM24 56q18-14 27 3-13-6-27-3zM24 56q-6-20-22-16 12 4 22 16zM24 56q4-20 20-18-12 6-20 18z" fill="#4f9d55" />
    <path d="M194 112h108l-15 19h-78z" fill="#fffdf8" /><path d="M205 125h88l-6 6h-78z" fill="#1f5f86" /><path d="M210 98h62l12 14h-74z" fill="#fffdf8" /><path d="M216 102h52l6 6h-58z" fill="#2c4a5c" /><path d="M222 86h34l8 12h-42z" fill="#fffdf8" /><path d="M227 89h26l4 6h-30z" fill="#2c4a5c" />
    <path d="M30 138h64M150 143h48M236 139h52" stroke="#c9f7f4" strokeWidth="2.5" strokeLinecap="round" />
  </svg>
)

const WORLDS: { mode: Mode; name: string; text: string; art: ReactNode }[] = [
  { mode: 'hafen', name: 'Hafenstadt', text: 'Bunte Giebelhäuser, Stege und Leuchttürme', art: <Harbour /> },
  { mode: 'goldriff', name: 'Goldriff', text: 'Luxusvillen, Pools und Yachten auf der Tropeninsel', art: <Island /> },
]

export function StartMenu() {
  const { mode, enter, preview, set } = useGame()
  const root = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    const t = gsap.from(root.current!.querySelectorAll('[data-in]'), { y: 26, autoAlpha: 0, duration: 0.55, stagger: 0.07, ease: 'power3.out', clearProps: 'transform,opacity,visibility' })
    return () => {
      clearTimeout(timer.current)
      t.revert()
    }
  }, [])
  // Überfahren mit der Maus zeigt die Welt schon im Hintergrund
  const later = (m: Mode) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => preview(m), 260)
  }
  return (
    <div ref={root} className="absolute inset-0 z-20 flex flex-col items-center justify-between gap-4 overflow-y-auto bg-linear-to-b from-[#0b3a46a6] via-transparent via-45% to-[#0b3a4680] p-4 pt-[7vh]">
      <div data-in className="text-center text-white [text-shadow:0_2px_18px_#0b3a4699]">
        <h1 className="text-5xl leading-none font-extrabold sm:text-7xl">Salzwinkel</h1>
        <p className="pt-3 text-lg font-medium sm:text-xl">Wo möchtest du heute bauen?</p>
      </div>
      <div className="flex w-full max-w-3xl flex-col gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {WORLDS.map((w) => (
            <button
              key={w.mode}
              data-in
              onPointerEnter={(e) => e.pointerType === 'mouse' && later(w.mode)}
              onPointerLeave={() => clearTimeout(timer.current)}
              onClick={() => {
                clearTimeout(timer.current)
                unlockAudio()
                enter(w.mode)
              }}
              className={`group flex flex-col overflow-hidden rounded-3xl bg-sheet text-left shadow-dock ${mode === w.mode ? 'ring-4 ring-white' : ''}`}
            >
              <span className="block h-30 w-full shrink-0 overflow-hidden sm:h-32"><span className="block h-full transition-transform duration-500 group-hover:scale-105">{w.art}</span></span>
              <span className="block px-5 py-3">
                <span className="block text-2xl font-bold">{w.name}</span>
                <span className="block text-soft">{w.text}</span>
              </span>
            </button>
          ))}
        </div>
        <div data-in className="sheet flex justify-center gap-1 self-center p-1">
          <button className="btn !bg-transparent !px-3" onClick={() => set({ panel: 'staedte' })}><FolderOpen size={19} /> Laden</button>
          <button className="btn !bg-transparent !px-3" onClick={() => set({ panel: 'entdeckungen' })}><Sparkles size={19} /> Entdeckungen</button>
          <button className="btn !bg-transparent !px-3" aria-label="Einstellungen" onClick={() => set({ panel: 'einstellungen' })}><Settings2 size={19} /></button>
        </div>
      </div>
    </div>
  )
}
