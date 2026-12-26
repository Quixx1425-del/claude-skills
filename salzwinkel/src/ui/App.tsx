import gsap from 'gsap'
import { useEffect, useRef } from 'react'
import { PALETTE } from '../core/palette'
import { Scene, stage } from '../render/Scene'
import { type Tool, useGame } from '../state/useGame'
import { Dock } from './Dock'
import { Panels } from './Panels'
import { Photo } from './Photo'
import { TopBar } from './TopBar'

function useShortcuts() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const g = useGame.getState()
      if ((e.target as HTMLElement).closest?.('input,textarea')) return
      const k = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault()
        if (e.shiftKey) g.redo()
        else g.undo()
        return
      }
      if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault()
        g.redo()
        return
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (k === 'escape') return g.set(g.panel ? { panel: null } : { photo: false })
      if (g.panel) return
      const tools: Record<string, Tool> = { h: 'haus', p: 'platz', x: 'abriss' }
      if (tools[k]) g.set({ tool: tools[k] })
      else if (k === 'f' && g.creative) g.set({ tool: 'farbe' })
      else if (k === 'c') g.set({ photo: !g.photo })
      else if (k === 'r') stage.resetCamera()
      else if (k === ',' || k === '.') g.set({ color: (g.color + (k === '.' ? 1 : PALETTE.length - 1)) % PALETTE.length })
      else if (/^[1-9]$/.test(k)) g.set({ color: Number(k) - 1 })
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  }, [])
}

function Toast() {
  const toast = useGame((s) => s.toast)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (toast && ref.current) gsap.fromTo(ref.current, { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.35, ease: 'back.out(1.6)' })
  }, [toast])
  return (
    <div role="status" aria-live="polite" className="pointer-events-none absolute inset-x-0 top-20 z-40 flex justify-center px-4">
      {toast && <div ref={ref} className="rounded-2xl bg-ink px-4 py-2.5 text-center font-medium text-white shadow-dock">{toast.text}</div>}
    </div>
  )
}

export function App() {
  useShortcuts()
  const photo = useGame((s) => s.photo)
  return (
    <main className="relative h-full w-full">
      <Scene />
      {photo ? (
        <Photo />
      ) : (
        <>
          <TopBar />
          <Dock />
        </>
      )}
      <Panels />
      <Toast />
    </main>
  )
}
