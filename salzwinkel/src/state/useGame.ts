import { create } from 'zustand'
import { planIsland, starterTown } from '../core/generator'
import type { Cell, Hit } from '../core/picking'
import { type Change, DECK, EMPTY, cellKey, isValidCell, planPaint, planPlace, planRemove } from '../core/world'
import { play, setSound } from '../ui/audio'
import { city } from './city'
import { Saves, type SlotInfo, newId, parseFile, toFile } from './saves'

export type Tool = 'haus' | 'platz' | 'abriss' | 'farbe'
export type Quality = 'auto' | 'hoch' | 'mittel' | 'niedrig'
export type Level = 'hoch' | 'mittel' | 'niedrig'
export type Symmetry = 'aus' | 'x' | 'z' | 'vier'
export type Panel = 'staedte' | 'einstellungen' | 'hilfe' | null

export const saves = new Saves()

interface Settings { color: number; hour: number; dayCycle: boolean; quality: Quality; sound: boolean; creative: boolean; seenHelp: boolean }
const DEFAULTS: Settings = { color: 0, hour: 10.5, dayCycle: false, quality: 'auto', sound: true, creative: false, seenHelp: false }
const loadSettings = (): Settings => {
  try {
    return { ...DEFAULTS, ...(JSON.parse(saves.store.get('einstellungen') ?? '{}') as Partial<Settings>) }
  } catch {
    return DEFAULTS
  }
}
const initial = loadSettings()
const touchFirst = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

interface State extends Settings {
  level: Level
  tool: Tool
  symmetry: Symmetry
  brush: 1 | 2 | 3
  cityId: string
  cityName: string
  slots: SlotInfo[]
  saveState: 'gespeichert' | 'ausstehend' | 'fehler' | 'fluechtig'
  canUndo: boolean
  canRedo: boolean
  count: number
  panel: Panel
  photo: boolean
  toast: { text: string; id: number } | null
  set: (p: Partial<Pick<State, 'tool' | 'symmetry' | 'brush' | 'panel' | 'photo' | 'level' | 'color' | 'hour' | 'dayCycle' | 'quality' | 'sound' | 'creative' | 'seenHelp'>>) => void
  say: (text: string) => void
  undo: () => void
  redo: () => void
  newCity: () => void
  openCity: (id: string) => boolean
  copyCity: () => void
  deleteCity: (id: string) => void
  rename: (name: string) => void
  importCity: (text: string) => void
  growIsland: (x: number, z: number) => boolean
}

const levelFor = (q: Quality): Level => (q === 'auto' ? (touchFirst ? 'mittel' : 'hoch') : q)
const SETTING_KEYS = ['color', 'hour', 'dayCycle', 'quality', 'sound', 'creative', 'seenHelp'] as const

export const useGame = create<State>()((set, get) => {
  const fresh = (name: string) => ({ cityId: newId(), cityName: name })
  return {
    ...initial,
    level: levelFor(initial.quality),
    tool: 'haus',
    symmetry: 'aus',
    brush: 1,
    ...fresh('Salzwinkel'),
    slots: saves.list(),
    saveState: saves.store.persistent ? 'gespeichert' : 'fluechtig',
    canUndo: false,
    canRedo: false,
    count: 0,
    panel: null,
    photo: false,
    toast: null,
    set: (p) => {
      const extra: Partial<State> = {}
      if (p.quality) extra.level = levelFor(p.quality)
      if (p.creative === false) {
        extra.symmetry = 'aus'
        extra.brush = 1
        if (get().tool === 'farbe') extra.tool = 'haus'
      }
      if (p.sound !== undefined) setSound(p.sound)
      set({ ...p, ...extra })
      if (SETTING_KEYS.some((k) => k in p)) {
        const s = get()
        saves.store.set('einstellungen', JSON.stringify(Object.fromEntries(SETTING_KEYS.map((k) => [k, s[k]]))))
      }
    },
    say: (text) => {
      const id = Date.now() + Math.random()
      set({ toast: { text, id } })
      setTimeout(() => get().toast?.id === id && set({ toast: null }), 3200)
    },
    undo: () => city.undo() && play('undo'),
    redo: () => city.redo() && play('redo'),
    newCity: () => {
      flushSave()
      set({ ...fresh(freeName('Neue Stadt')), panel: null })
      city.load([])
      rememberCurrent()
    },
    openCity: (id) => {
      flushSave()
      const f = saves.load(id)
      if (!f) {
        get().say('Dieser Speicherstand lässt sich nicht lesen.')
        return false
      }
      set({ cityId: id, cityName: f.name, panel: null })
      city.load(f.cells)
      rememberCurrent()
      return true
    },
    copyCity: () => {
      flushSave()
      const name = freeName(get().cityName.replace(/ \(\d+\)$/, ''))
      const ok = saves.save(newId(), name, city.world.toTuples())
      set({ slots: saves.list() })
      get().say(ok ? `Kopie „${name}“ gesichert` : 'Der Speicher ist voll. Bitte exportieren oder alte Städte löschen.')
    },
    deleteCity: (id) => {
      const active = id === get().cityId
      if (active) clearTimeout(timer)
      saves.remove(id)
      set({ slots: saves.list() })
      if (active) {
        pending = false
        set({ ...fresh(freeName('Neue Stadt')) })
        city.load([])
        rememberCurrent()
      }
    },
    rename: (name) => {
      const n = name.trim().slice(0, 40)
      if (!n || n === get().cityName) return
      set({ cityName: n })
      if (city.world.cells.size) scheduleSave()
    },
    importCity: (text) => {
      const f = parseFile(text)
      flushSave()
      set({ ...fresh(freeName(f.name)), panel: null })
      city.load(f.cells)
      scheduleSave()
      flushSave()
      get().say(`„${get().cityName}“ importiert`)
    },
    growIsland: (x, z) => {
      const c = planIsland(city.world, x, z, Math.floor(Math.random() * 1e9))
      if (!city.commit(c)) {
        get().say('Hier ist kein freies Wasser für eine neue Insel.')
        return false
      }
      play('island')
      return true
    },
  }
})

function freeName(base: string) {
  const used = new Set(saves.list().map((s) => s.name))
  if (!used.has(base)) return base
  for (let i = 2; ; i++) if (!used.has(`${base} (${i})`)) return `${base} (${i})`
}

// ───────────── Autosave ─────────────
let timer: ReturnType<typeof setTimeout> | undefined
let pending = false
const rememberCurrent = () => saves.store.set('aktuell', useGame.getState().cityId)
function scheduleSave() {
  pending = true
  if (saves.store.persistent) useGame.setState({ saveState: 'ausstehend' })
  clearTimeout(timer)
  timer = setTimeout(flushSave, 700)
}
export function flushSave() {
  clearTimeout(timer)
  if (!pending) return
  pending = false
  const { cityId, cityName } = useGame.getState()
  const ok = saves.save(cityId, cityName, city.world.toTuples()) && rememberCurrent()
  useGame.setState({ slots: saves.list(), saveState: !saves.store.persistent ? 'fluechtig' : ok ? 'gespeichert' : 'fehler' })
}

let booted = false
export function boot() {
  if (booted) return
  booted = true
  setSound(useGame.getState().sound)
  city.listen((e) => {
    useGame.setState({ canUndo: city.canUndo, canRedo: city.canRedo, count: city.world.cells.size })
    if (e.type === 'change') scheduleSave()
  })
  addEventListener('pagehide', flushSave)
  document.addEventListener('visibilitychange', () => document.hidden && flushSave())
  const last = saves.store.get('aktuell')
  const f = last ? saves.load(last) : null
  if (f && last) {
    useGame.setState({ cityId: last, cityName: f.name })
    city.load(f.cells)
  } else if (!last) city.load(starterTown())
  else city.load([])
}

export const exportJson = () => JSON.stringify(toFile(useGame.getState().cityName, city.world.toTuples()))

// ───────────── Bauen ─────────────
export interface Aim { cells: Cell[]; mode: 'bauen' | 'abriss' | 'farbe'; ok: boolean }

/** Welche Zellen trifft eine Aktion? Wird von Vorschau und Ausführung gemeinsam benutzt. */
export function aimAt(hit: Hit | null, erase = false): Aim | null {
  if (!hit) return null
  const { tool, brush, symmetry } = useGame.getState()
  const mode = erase || tool === 'abriss' ? 'abriss' : tool === 'farbe' ? 'farbe' : 'bauen'
  const base = mode === 'bauen' ? hit.place : hit.block
  if (!base) return null
  const out = new Map<number, Cell>()
  const add = (x: number, y: number, z: number) => isValidCell(x, y, z) && out.set(cellKey(x, y, z), { x, y, z })
  const lo = brush === 3 ? -1 : 0
  for (let i = lo; i < lo + brush; i++)
    for (let j = lo; j < lo + brush; j++) {
      const x = base.x + i
      const z = base.z + j
      add(x, base.y, z)
      if (symmetry === 'x' || symmetry === 'vier') add(-x, base.y, z)
      if (symmetry === 'z' || symmetry === 'vier') add(x, base.y, -z)
      if (symmetry === 'vier') add(-x, base.y, -z)
    }
  const cells = [...out.values()].filter((c) => {
    const v = city.world.get(c.x, c.y, c.z)
    return mode === 'bauen' ? v < 0 && !(tool === 'platz' && v === DECK) : mode === 'farbe' ? v >= 0 : v !== EMPTY
  })
  return { cells, mode, ok: cells.length > 0 }
}

export function act(hit: Hit | null, erase = false): Change[] {
  const aim = aimAt(hit, erase)
  if (!aim?.ok) return []
  const { tool, color } = useGame.getState()
  const w = city.world
  const changes = aim.cells.flatMap(({ x, y, z }) =>
    aim.mode === 'abriss' ? planRemove(w, x, y, z) : aim.mode === 'farbe' ? planPaint(w, x, y, z, color) : planPlace(w, x, y, z, tool === 'platz' ? DECK : color),
  )
  if (!city.commit(changes)) return []
  const y = changes[0].y
  play(aim.mode === 'abriss' ? 'remove' : aim.mode === 'farbe' ? 'paint' : y === 0 && changes[0].from === EMPTY ? 'splash' : 'place', y)
  return changes
}
