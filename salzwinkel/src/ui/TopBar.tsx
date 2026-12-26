import { Camera, FolderOpen, House, Locate, Redo2, Settings2, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { stage } from '../render/Scene'
import { RANKS } from '../goldriff/items'
import { useGame } from '../state/useGame'

const STATE = { gespeichert: 'Gespeichert', ausstehend: 'Speichert …', fehler: 'Speicher voll', fluechtig: 'Nur in dieser Sitzung' }

export function CityName({ className = '' }: { className?: string }) {
  const name = useGame((s) => s.cityName)
  const rename = useGame((s) => s.rename)
  const [v, setV] = useState(name)
  useEffect(() => setV(name), [name])
  const done = () => {
    rename(v)
    setV(useGame.getState().cityName)
  }
  return (
    <input
      aria-label="Name der Stadt"
      value={v}
      maxLength={40}
      onChange={(e) => setV(e.target.value)}
      onBlur={done}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          setV(name)
          e.stopPropagation()
        }
      }}
      className={`min-w-0 rounded-lg bg-transparent font-bold outline-none hover:bg-tint focus:bg-tint ${className}`}
    />
  )
}

export function TopBar() {
  const { mode, fame, undo, redo, canUndo, canRedo, saveState, count, set } = useGame()
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 p-3">
      <div className="sheet pointer-events-auto flex min-w-0 items-center p-1 pr-3">
        <button className="ico shrink-0" aria-label="Startmenü" title="Startmenü" onClick={() => set({ menu: true })}><House size={21} /></button>
        <div className="flex min-w-0 flex-col py-0.5 pl-2">
        <CityName className="-mx-1.5 w-40 px-1.5 text-lg leading-6 sm:w-52" />
        <span className={`text-[13px] leading-4 ${saveState === 'fehler' ? 'text-signal' : 'text-soft'}`}>{count === 0 ? 'Tippe aufs Wasser' : STATE[saveState]}</span>
          {mode === 'goldriff' && (
            <div className="pt-1 pb-0.5" title={fame.next ? `Noch ${fame.next - fame.points} Ruhm bis „${RANKS[fame.rank + 1].name}“` : 'Höchster Rang erreicht'}>
              <div className="flex justify-between gap-2 text-[13px] leading-4 font-semibold"><span className="truncate">{RANKS[fame.rank].name}</span><span className="tabular-nums">{fame.points}</span></div>
              <div role="progressbar" aria-label="Inselruhm bis zum nächsten Rang" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fame.progress * 100)} className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink/12">
                <div className="h-full rounded-full bg-[#e0a02f] transition-[width] duration-500" style={{ width: `${fame.progress * 100}%` }} />
              </div>
            </div>
          )}
        </div>
      </div>
      <nav aria-label="Spielmenü" className="sheet pointer-events-auto flex p-1">
        <button className="ico" disabled={!canUndo} onClick={undo} aria-label="Rückgängig" title="Rückgängig (Strg+Z)"><Undo2 size={21} /></button>
        <button className="ico" disabled={!canRedo} onClick={redo} aria-label="Wiederholen" title="Wiederholen (Strg+Y)"><Redo2 size={21} /></button>
        <button className="ico" onClick={() => stage.resetCamera()} aria-label="Kamera zurücksetzen" title="Kamera zurücksetzen (R)"><Locate size={21} /></button>
        <button className="ico" onClick={() => set({ photo: true })} aria-label="Fotomodus" title="Fotomodus (C)"><Camera size={21} /></button>
        <button className="ico" onClick={() => set({ panel: 'staedte' })} aria-label="Städte: speichern und laden" title="Städte"><FolderOpen size={21} /></button>
        <button className="ico" onClick={() => set({ panel: 'einstellungen' })} aria-label="Einstellungen" title="Einstellungen"><Settings2 size={21} /></button>
      </nav>
    </header>
  )
}
