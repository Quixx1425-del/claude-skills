import { Moon, PartyPopper, Sparkles, Sun } from 'lucide-react'
import { stage } from '../render/Scene'
import { celebrate, useGame } from '../state/useGame'
import { unlockAudio } from './audio'

export const isNight = (h: number) => h < 6 || h > 19

/** Kleine Leiste rechts: Tag und Nacht, Feuerwerk, Entdeckungen */
export function Fun() {
  const { hour, set, dayCycle } = useGame()
  const night = isNight(hour)
  return (
    <div className="pointer-events-none absolute top-[72px] right-3 z-10 max-[560px]:top-[142px]">
      <div className="sheet pointer-events-auto flex flex-col p-1">
        <button className="ico" aria-label={night ? 'Tag machen' : 'Nacht machen'} title={`${night ? 'Tag' : 'Nacht'} (N)`} onClick={() => set({ hour: night ? 10.5 : 21, dayCycle: false })}>{night ? <Sun size={21} /> : <Moon size={21} />}</button>
        <button
          className="ico"
          aria-label="Feuerwerk"
          title="Feuerwerk"
          onClick={() => {
            unlockAudio()
            if (!night && !dayCycle) set({ hour: 21 })
            // flacher Blick, damit der Himmel über der Stadt im Bild ist
            stage.resetCamera(true, 1.34)
            celebrate.fn?.()
          }}
        >
          <PartyPopper size={21} />
        </button>
        <button className="ico" aria-label="Entdeckungen" title="Entdeckungen" onClick={() => set({ panel: 'entdeckungen' })}><Sparkles size={21} /></button>
      </div>
    </div>
  )
}
