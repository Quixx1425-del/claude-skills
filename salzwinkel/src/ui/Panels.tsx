import gsap from 'gsap'
import { Check, CopyPlus, Download, FilePlus2, Trash2, Upload, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { type Quality, exportJson, flushSave, useGame } from '../state/useGame'
import { DISCOVERIES } from '../core/discoveries'
import { ImportError } from '../state/saves'
import { DaySlider, clock } from './DaySlider'
import { Radio } from './Dock'
import { CityName } from './TopBar'
import { unlockAudio } from './audio'
import { saveFile, slug } from './files'

function Sheet({ title, children }: { title: string; children: ReactNode }) {
  const set = useGame((s) => s.set)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    const t = gsap.from(box.current, { y: 26, scale: 0.97, autoAlpha: 0, duration: 0.32, ease: 'back.out(1.5)', clearProps: 'all' })
    box.current?.focus()
    return () => {
      t.revert()
      before?.focus?.()
    }
  }, [])
  const trap = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') return set({ panel: null })
    if (e.key !== 'Tab' || !box.current) return
    const f = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled),input:not([type=file])')]
    const first = f[0]
    const last = f[f.length - 1]
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) {
      e.preventDefault()
      last.focus()
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault()
      first.focus()
    }
  }
  return (
    <div className="absolute inset-0 z-30 grid place-items-center bg-ink/25 p-3" onPointerDown={(e) => e.target === e.currentTarget && set({ panel: null })}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onKeyDown={trap} className="flex max-h-full w-full max-w-md flex-col rounded-3xl bg-sheet shadow-dock outline-none">
        <div className="flex items-center justify-between py-2 pr-2 pl-5">
          <h2 className="text-xl font-bold">{title}</h2>
          <button className="ico" aria-label="Schließen" onClick={() => set({ panel: null })}><X size={22} /></button>
        </div>
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pb-5">{children}</div>
      </div>
    </div>
  )
}

const when = (iso: string) => {
  const d = new Date(iso)
  return isNaN(+d) ? '' : d.toLocaleString('de-DE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function Cities() {
  const g = useGame()
  const file = useRef<HTMLInputElement>(null)
  const [ask, setAsk] = useState<string | null>(null)
  const [error, setError] = useState('')
  useEffect(flushSave, [])
  return (
    <Sheet title="Städte">
      <div className="flex flex-col gap-2 rounded-2xl bg-tint/70 p-3">
        <CityName className="!bg-white w-full px-3 py-2 text-lg" />
        <p className="px-1 text-sm text-soft">
          {g.saveState === 'fluechtig' ? 'Dieser Browser erlaubt hier kein dauerhaftes Speichern. Sichere deine Stadt als Datei.' : 'Diese Stadt wird beim Bauen automatisch gesichert.'}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button className="btn !bg-white" onClick={g.copyCity} disabled={!g.count}><CopyPlus size={18} /> Kopie sichern</button>
          <button className="btn !bg-white" onClick={() => g.newCity()}><FilePlus2 size={18} /> {g.mode === 'hafen' ? 'Neue Stadt' : 'Neue Insel'}</button>
          <button
            className="btn !bg-white"
            disabled={!g.count}
            onClick={async () => {
              const r = await saveFile(`${slug(g.cityName)}.json`, new Blob([exportJson()], { type: 'application/json' }))
              if (r !== 'abgelehnt') g.say(r === 'ok' ? 'Stadt exportiert' : 'Dateien lassen sich in dieser Ansicht nicht speichern.')
            }}
          >
            <Download size={18} /> Exportieren
          </button>
          <button className="btn !bg-white" onClick={() => file.current?.click()}><Upload size={18} /> Importieren</button>
        </div>
        <input
          ref={file}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              setError('')
              g.importCity(await f.text())
            } catch (x) {
              setError(x instanceof ImportError ? x.message : 'Die Datei konnte nicht gelesen werden.')
            }
          }}
        />
        {error && <p role="alert" className="px-1 font-medium text-signal">{error}</p>}
      </div>
      <ul className="flex flex-col gap-1">
        {g.slots.map((s) => {
          const current = s.id === g.cityId
          return (
            <li key={s.id} className={`flex items-center gap-1 rounded-2xl ${current ? 'bg-tint' : 'hover:bg-tint/60'}`}>
              {ask === s.id ? (
                <>
                  <span className="min-w-0 flex-1 truncate py-3 pl-3 font-semibold">„{s.name}“ löschen?</span>
                  <button className="btn !bg-signal text-white" onClick={() => { setAsk(null); g.deleteCity(s.id) }}>Löschen</button>
                  <button className="btn" onClick={() => setAsk(null)}>Behalten</button>
                </>
              ) : (
                <>
                  <button className="min-w-0 flex-1 rounded-2xl px-3 py-2 text-left" onClick={() => (current ? g.set({ panel: null }) : g.openCity(s.id))} aria-label={`${s.name} ${current ? 'ist geöffnet' : 'laden'}`}>
                    <span className="flex items-center gap-1.5 font-semibold"><span className="truncate">{s.name}</span>{current && <Check size={16} className="shrink-0 text-sea" />}</span>
                    <span className="text-sm text-soft">{s.world === 'goldriff' ? 'Goldriff' : 'Hafenstadt'}, {s.count} Bausteine, {when(s.savedAt)}</span>
                  </button>
                  <button className="ico shrink-0" aria-label={`${s.name} löschen`} onClick={() => setAsk(s.id)}><Trash2 size={19} /></button>
                </>
              )}
            </li>
          )
        })}
      </ul>
    </Sheet>
  )
}

function Toggle({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex min-h-11 items-center justify-between gap-4 rounded-xl text-left">
      <span>
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-sm text-soft">{hint}</span>}
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? 'bg-sea' : 'bg-ink/25'}`}>
        <span className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  )
}

function Settings() {
  const g = useGame()
  return (
    <Sheet title="Einstellungen">
      <div>
        <div className="flex justify-between font-semibold"><span>Tageszeit</span><span className="text-soft">{g.dayCycle ? 'läuft' : clock(g.hour)}</span></div>
        <DaySlider />
        <Toggle label="Tag und Nacht wechseln" on={g.dayCycle} onChange={(v) => g.set({ dayCycle: v })} />
      </div>
      <Toggle label="Kreativmodus" hint="Umfärben, große Pinsel, Spiegeln und wachsende Inseln" on={g.creative} onChange={(v) => g.set({ creative: v })} />
      <Toggle label="Klänge" on={g.sound} onChange={(v) => { g.set({ sound: v }); if (v) unlockAudio() }} />
      <div className="flex flex-col gap-2">
        <span className="font-semibold">Grafik</span>
        <Radio<Quality> label="Grafikqualität" value={g.quality} options={[['auto', 'Auto'], ['hoch', 'Hoch'], ['mittel', 'Mittel'], ['niedrig', 'Niedrig']]} onChange={(q) => g.set({ quality: q })} />
        {g.quality === 'auto' && <span className="text-sm text-soft">Zurzeit: {g.level}</span>}
      </div>
      <button className="btn" onClick={() => g.set({ panel: 'hilfe' })}>So wird gespielt</button>
    </Sheet>
  )
}

function Help() {
  const set = useGame((s) => s.set)
  const touch = matchMedia('(pointer: coarse)').matches
  const rows = touch
    ? [['Tippen', 'baut ein Haus oder stockt es auf'], ['Lange drücken', 'reißt ab, erst das Haus, dann den Platz'], ['Ein Finger ziehen', 'dreht die Ansicht'], ['Zwei Finger', 'verschieben, zoomen und drehen']]
    : [['Klick', 'baut ein Haus oder stockt es auf'], ['Rechtsklick', 'reißt ab, erst das Haus, dann den Platz'], ['Links ziehen', 'dreht die Ansicht'], ['Rechts ziehen', 'verschiebt die Ansicht'], ['Mausrad', 'zoomt']]
  const gold = useGame((s) => s.mode === 'goldriff')
  if (gold) for (const r of rows) r[1] = r[1].replace('ein Haus oder stockt es auf', 'das gewählte Stück oder stockt auf').replace('erst das Haus, dann den Platz', 'darunter bleibt Sand')
  const ideas = gold ? ['Pool auf ein Dach oder einen Fels: Das Wasser fällt über die Kante.', 'Yachten in einer Reihe: Aus dem Sportboot wird eine Megayacht.', 'Fels stapeln, Villa obendrauf: beste Aussicht.', 'Einen Landeplatz bauen und kurz warten.', 'Villen mit Pool, Garten und Auffahrt daneben bringen mehr Ruhm.'] : ['Pflaster neben ein Haus: Es bekommt eine Tür.', 'Pflaster auf ein Dach: Eine Terrasse entsteht, vielleicht mit Treppe.', 'Zwei Plätze mit etwas Wasser dazwischen: Ein Steg wächst.', 'Ein einzelnes Haus, hoch hinaus: Mal sehen, was ab fünf Etagen passiert.', 'Ein umschlossener Platz wird zum Garten.']
  ideas.unshift('Sessel-Werkzeug wählen und ein Haus antippen: Drinnen stellst du Möbel auf.', 'Einen Laden an begehbarem Boden eröffnen: Bald kommt Kundschaft.')
  return (
    <Sheet title={gold ? 'Willkommen auf Goldriff' : 'Willkommen in Salzwinkel'}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
        {rows.map(([a, b]) => (
          <div key={a} className="contents"><dt className="font-bold">{a}</dt><dd className="text-soft">{b}</dd></div>
        ))}
      </dl>
      <div className="rounded-2xl bg-tint/70 p-4">
        <h3 className="pb-1 font-bold">Zum Ausprobieren</h3>
        <ul className="flex flex-col gap-1.5">{ideas.map((t) => <li key={t}>{t}</li>)}</ul>
      </div>
      <button className="btn btn-main" onClick={() => { unlockAudio(); set({ panel: null, ...(gold ? { seenGoldriff: true } : { seenHelp: true }) }) }}>Losbauen</button>
    </Sheet>
  )
}

function Finds() {
  const found = useGame((s) => s.found)
  return (
    <Sheet title={`Entdeckungen ${DISCOVERIES.filter((d) => found.includes(d.id)).length} von ${DISCOVERIES.length}`}>
      {(['hafen', 'goldriff'] as const).map((m) => (
        <section key={m}>
          <h3 className="pb-1 font-bold">{m === 'hafen' ? 'Hafenstadt' : 'Goldriff'}</h3>
          <ul className="flex flex-col gap-1">
            {DISCOVERIES.filter((d) => d.mode === m).map((d) => {
              const on = found.includes(d.id)
              return (
                <li key={d.id} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${on ? 'bg-tint' : ''}`}>
                  <span className={`grid size-7 shrink-0 place-items-center rounded-full ${on ? 'bg-sea text-white' : 'border-2 border-dashed border-ink/30'}`}>{on && <Check size={17} />}</span>
                  <span><span className="block font-semibold">{d.name}<span className="sr-only">{on ? ', entdeckt' : ', noch offen'}</span></span><span className="block text-sm text-soft">{d.hint}</span></span>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </Sheet>
  )
}

export function Panels() {
  const panel = useGame((s) => s.panel)
  const set = useGame((s) => s.set)
  const menu = useGame((s) => s.menu)
  const mode = useGame((s) => s.mode)
  useEffect(() => {
    const s = useGame.getState()
    if (menu || (mode === 'goldriff' ? s.seenGoldriff : s.seenHelp)) return
    const t = setTimeout(() => set({ panel: 'hilfe', ...(mode === 'goldriff' ? { seenGoldriff: true } : { seenHelp: true }) }), 1400)
    return () => clearTimeout(t)
  }, [set, menu, mode])
  return panel === 'staedte' ? <Cities /> : panel === 'einstellungen' ? <Settings /> : panel === 'hilfe' ? <Help /> : panel === 'entdeckungen' ? <Finds /> : null
}
