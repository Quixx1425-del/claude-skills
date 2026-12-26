import gsap from 'gsap'
import { Camera, RotateCw, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { controls } from '../render/controls'
import { stage } from '../render/Scene'
import { useGame } from '../state/useGame'
import { play } from './audio'
import { DaySlider } from './DaySlider'
import { saveFile, slug } from './files'

export function Photo() {
  const { set, say, cityName } = useGame()
  const [spin, setSpin] = useState(false)
  const [busy, setBusy] = useState(false)
  const flash = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => {
    controls.spin = spin
    return () => void (controls.spin = useGame.getState().menu)
  }, [spin])
  useEffect(() => {
    const t = gsap.from(bar.current, { y: 60, autoAlpha: 0, duration: 0.45, ease: 'power3.out' })
    return () => void t.revert()
  }, [])
  const shoot = async () => {
    if (busy || !stage.capture) return
    setBusy(true)
    const blob = await stage.capture()
    play('shutter')
    gsap.fromTo(flash.current, { autoAlpha: 0.85 }, { autoAlpha: 0, duration: 0.5, ease: 'power2.out' })
    const res = blob ? await saveFile(`${slug(cityName)}.png`, blob) : 'nicht möglich'
    if (res !== 'abgelehnt') say(res === 'ok' ? 'Bild gespeichert' : 'Bilder lassen sich in dieser Ansicht nicht speichern.')
    setBusy(false)
  }
  return (
    <>
      <div ref={flash} className="pointer-events-none invisible absolute inset-0 z-30 bg-white" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center p-4">
        <div ref={bar} className="sheet pointer-events-auto flex max-w-full items-center gap-2 p-1.5">
          <button className="ico shrink-0" aria-label="Fotomodus beenden" title="Beenden (Esc)" onClick={() => set({ photo: false })}><X size={22} /></button>
          <div className="w-36 min-w-0 px-1 sm:w-56"><DaySlider /></div>
          <button className="ico shrink-0" aria-pressed={spin} aria-label="Langsam drehen" title="Langsam drehen" onClick={() => setSpin(!spin)}><RotateCw size={20} /></button>
          <button className="btn btn-main shrink-0" onClick={shoot} disabled={busy}><Camera size={20} /> {busy ? 'Moment …' : 'Auslösen'}</button>
        </div>
      </div>
    </>
  )
}
