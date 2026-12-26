import { create } from 'zustand'
import { planIsland, starterShops, starterTown } from '../core/generator'
import type { Cell, Hit } from '../core/picking'
import { type Discovery, discoveriesIn } from '../core/discoveries'
import { type Item, ITEMS, RANKS, VILLAS, bareIsland, fameOf, planAtoll, planClear, planItem, STILT, starterResort, starterResortShops } from '../goldriff/items'
import { type CellTuple, type Change, DECK, type Details, EMPTY, type Mode, cellKey, isValidCell, planPaint, planPlace, planRemove, withDetails } from '../core/world'
import { furnish, itemsIn, roomAt, stocked } from '../core/rooms'
import { reachable, shopOf } from '../core/shops'
import { PALETTE } from '../core/palette'
import { play, setSound } from '../ui/audio'
import { city } from './city'
import { Saves, type SlotInfo, newId, parseFile, toFile } from './saves'

export type Tool = 'haus' | 'platz' | 'abriss' | 'farbe' | 'innen' | 'laden'
export type Quality = 'auto' | 'hoch' | 'mittel' | 'niedrig'
export type Level = 'hoch' | 'mittel' | 'niedrig'
export type Symmetry = 'aus' | 'x' | 'z' | 'vier'
export type Panel = 'staedte' | 'einstellungen' | 'hilfe' | 'entdeckungen' | null

export const saves = new Saves()

interface Settings { color: number; hour: number; dayCycle: boolean; quality: Quality; sound: boolean; creative: boolean; seenHelp: boolean; seenGoldriff: boolean }
const DEFAULTS: Settings = { color: 0, hour: 10.5, dayCycle: false, quality: 'auto', sound: true, creative: false, seenHelp: false, seenGoldriff: false }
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
  menu: boolean
  mode: Mode
  item: Item
  villa: number
  /** Ladenart des Werkzeugs „Laden“ */
  shop: string
  /** geöffneter Raum */
  room: { x: number; y: number; z: number } | null
  found: string[]
  fame: ReturnType<typeof fameOf>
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
  set: (p: Partial<Pick<State, 'menu' | 'item' | 'villa' | 'shop' | 'room' | 'tool' | 'symmetry' | 'brush' | 'panel' | 'photo' | 'level' | 'color' | 'hour' | 'dayCycle' | 'quality' | 'sound' | 'creative' | 'seenHelp' | 'seenGoldriff'>>) => void
  say: (text: string) => void
  undo: () => void
  redo: () => void
  newCity: (mode?: Mode) => void
  preview: (mode: Mode) => void
  enter: (mode: Mode) => void
  openCity: (id: string) => boolean
  copyCity: () => void
  deleteCity: (id: string) => void
  rename: (name: string) => void
  importCity: (text: string) => void
  growIsland: (x: number, z: number) => boolean
}

const levelFor = (q: Quality): Level => (q === 'auto' ? (touchFirst ? 'mittel' : 'hoch') : q)
const SETTING_KEYS = ['color', 'hour', 'dayCycle', 'quality', 'sound', 'creative', 'seenHelp', 'seenGoldriff'] as const

function loadFound(): string[] {
  try {
    const l = JSON.parse(saves.store.get('entdeckungen') ?? '[]') as unknown
    return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export const useGame = create<State>()((set, get) => {
  const fresh = (name: string) => ({ cityId: newId(), cityName: name })
  return {
    ...initial,
    menu: true,
    mode: 'hafen',
    item: 'villa',
    villa: 0,
    shop: 'baeckerei',
    room: null,
    found: loadFound(),
    fame: { points: 0, rank: 0, next: RANKS[1].at, progress: 0 },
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
    newCity: (mode = get().mode) => {
      flushSave()
      set({ ...fresh(freeName(mode === 'hafen' ? 'Neue Stadt' : 'Neue Insel')), panel: null, menu: false, mode, tool: 'haus', room: null })
      city.load(mode === 'hafen' ? [] : bareIsland(), mode)
      rememberCurrent()
    },
    preview: (mode) => {
      if (mode === get().mode) return
      flushSave()
      openLast(mode)
    },
    enter: (mode) => {
      get().preview(mode)
      set({ menu: false, tool: 'haus' })
    },
    openCity: (id) => {
      flushSave()
      const f = saves.load(id)
      if (!f) {
        get().say('Dieser Speicherstand lässt sich nicht lesen.')
        return false
      }
      set({ cityId: id, cityName: f.name, panel: null, menu: false, mode: f.world, tool: 'haus' })
      city.load(f.cells, f.world, f)
      rememberCurrent()
      return true
    },
    copyCity: () => {
      flushSave()
      const name = freeName(get().cityName.replace(/ \(\d+\)$/, ''))
      const ok = saves.save(newId(), name, city.world.toTuples(), get().mode, city.world.details())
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
        const mode = get().mode
        set({ ...fresh(freeName(mode === 'hafen' ? 'Neue Stadt' : 'Neue Insel')) })
        city.load(mode === 'hafen' ? [] : bareIsland(), mode)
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
      set({ ...fresh(freeName(f.name)), panel: null, menu: false, mode: f.world, tool: 'haus' })
      city.load(f.cells, f.world, f)
      scheduleSave()
      flushSave()
      get().say(`„${get().cityName}“ importiert`)
    },
    growIsland: (x, z) => {
      const seed = Math.floor(Math.random() * 1e9)
      const c = get().mode === 'hafen' ? planIsland(city.world, x, z, seed) : planAtoll(city.world, x, z, seed)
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
const slotKey = (m: Mode) => (m === 'hafen' ? 'aktuell' : 'aktuell:goldriff')
function rememberCurrent() {
  const { mode, cityId } = useGame.getState()
  saves.store.set('welt', mode)
  return saves.store.set(slotKey(mode), cityId)
}
/** Letzten Stand einer Welt öffnen, sonst ihre Startstadt. */
function openLast(mode: Mode) {
  const last = saves.store.get(slotKey(mode))
  const f = last ? saves.load(last) : null
  const ok = f && f.world === mode && last
  const start: CellTuple[] = ok ? f.cells : mode === 'goldriff' ? starterResort() : last ? [] : starterTown()
  const name = ok ? f.name : mode === 'goldriff' ? 'Goldriff' : 'Salzwinkel'
  useGame.setState({ mode, cityId: ok ? last : newId(), cityName: ok ? name : freeName(name) })
  const extra: Partial<Details> | undefined = ok ? f : mode === 'goldriff' ? stocked(start, mode, starterResortShops()) : last ? undefined : stocked(start, mode, starterShops())
  city.load(start, mode, extra)
  saves.store.set('welt', mode)
}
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
  const ok = saves.save(cityId, cityName, city.world.toTuples(), city.world.mode, city.world.details()) && rememberCurrent()
  useGame.setState({ slots: saves.list(), saveState: !saves.store.persistent ? 'fluechtig' : ok ? 'gespeichert' : 'fehler' })
}

let survey: ReturnType<typeof setTimeout> | undefined
/** Ruhm und Entdeckungen neu bestimmen; nur Selbstgebautes zählt als Entdeckung. */
function takeStock(built: boolean) {
  const g = useGame.getState()
  if (g.mode === 'goldriff') {
    const fame = fameOf(city.world)
    if (built && fame.rank > g.fame.rank) {
      g.say(`Neuer Rang: ${RANKS[fame.rank].name}`)
      play('island')
      celebrate.fn?.()
    }
    useGame.setState({ fame })
  }
  if (!built) return
  const fresh = discoveriesIn(city.world).filter((d: Discovery) => !g.found.includes(d.id))
  if (!fresh.length) return
  const found = [...g.found, ...fresh.map((d) => d.id)]
  saves.store.set('entdeckungen', JSON.stringify(found))
  useGame.setState({ found })
  setTimeout(() => g.say(fresh.length > 1 ? `${fresh.length} neue Entdeckungen` : `Entdeckt: ${fresh[0].name}`), g.toast ? 1800 : 0)
  play('redo')
}
/** Von der Szene gesetzt: startet ein Feuerwerk über der Stadt. */
export const celebrate: { fn: null | (() => void) } = { fn: null }

let booted = false
export function boot() {
  if (booted) return
  booted = true
  setSound(useGame.getState().sound)
  city.listen((e) => {
    useGame.setState({ canUndo: city.canUndo, canRedo: city.canRedo, count: city.world.cells.size })
    if (e.type === 'change') scheduleSave()
    clearTimeout(survey)
    survey = setTimeout(() => takeStock(e.type === 'change'), e.type === 'change' ? 450 : 0)
  })
  addEventListener('pagehide', flushSave)
  document.addEventListener('visibilitychange', () => document.hidden && flushSave())
  openLast(saves.store.get('welt') === 'goldriff' ? 'goldriff' : 'hafen')
}

export const exportJson = () => JSON.stringify(toFile(useGame.getState().cityName, city.world.toTuples(), city.world.mode, city.world.details()))

// ───────────── Bauen ─────────────
export interface Aim { cells: Cell[]; mode: 'bauen' | 'abriss' | 'farbe' | 'innen' | 'laden'; ok: boolean; why?: string }

/** Farbe eines Zellwerts, z. B. für Staub und Vorschau */
export const tint = (v: number) => (city.world.mode === 'goldriff' ? (v >= 0 ? VILLAS[v].wall : '#fff2cf') : PALETTE[Math.max(0, v)].wall)

/** Welche Zellen trifft eine Aktion? Wird von Vorschau und Ausführung gemeinsam benutzt. */
export function aimAt(hit: Hit | null, erase = false): Aim | null {
  if (!hit) return null
  const { tool, brush, symmetry } = useGame.getState()
  if (!erase && (tool === 'innen' || tool === 'laden')) return tool === 'innen' ? aimRoom(hit) : aimShop(hit)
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
  let why: string | undefined
  const { item, villa } = useGame.getState()
  const cells = [...out.values()].filter((c) => {
    if (city.world.mode === 'goldriff') {
      if (mode === 'farbe') return city.world.house(c.x, c.y, c.z)
      const p = mode === 'abriss' ? planClear(city.world, c.x, c.y, c.z) : planItem(city.world, item, villa, c.x, c.y, c.z)
      why ||= p.why
      return p.changes.length > 0
    }
    const v = city.world.get(c.x, c.y, c.z)
    return mode === 'bauen' ? v < 0 && !(tool === 'platz' && v === DECK) : mode === 'farbe' ? v >= 0 : v !== EMPTY
  })
  return { cells, mode, ok: cells.length > 0, why }
}

export const houseName = (v: number) => (city.world.mode === 'goldriff' ? VILLAS[v] : PALETTE[v])?.name ?? 'Haus'

function aimRoom(hit: Hit): Aim {
  const b = hit.block
  const r = b && roomAt(city.world, b.x, b.y, b.z)
  if (!r) return { cells: [], mode: 'innen', ok: false, why: 'Tippe auf ein Haus, um es einzurichten.' }
  return { cells: r.cells.map((c) => ({ ...c, y: r.y })), mode: 'innen', ok: true }
}
function aimShop(hit: Hit): Aim {
  const w = city.world
  const b = hit.block
  const no = (why: string): Aim => ({ cells: [], mode: 'laden', ok: false, why })
  if (b && w.house(b.x, b.y, b.z)) return w.mode === 'goldriff' && w.get(b.x, b.y, b.z) === STILT ? no('Eine Wasservilla kann kein Laden werden.') : { cells: [b], mode: 'laden', ok: true }
  const p = hit.place
  if (!p) return no('Hier ist kein Platz für einen Laden.')
  const plan = shopHouse(p)
  return plan.changes.length ? { cells: [p], mode: 'laden', ok: true } : no(plan.why ?? 'Hier ist kein Platz für einen Laden.')
}
function shopHouse({ x, y, z }: Cell): { changes: Change[]; why?: string } {
  const { color, villa } = useGame.getState()
  return city.world.mode === 'goldriff' ? planItem(city.world, 'villa', villa === STILT ? 0 : villa, x, y, z) : { changes: planPlace(city.world, x, y, z, color) }
}
/** Laden eröffnen, wechseln oder schließen. Ein neuer Laden ist sofort eingerichtet. */
function runShop(c: Cell): Change[] {
  const w = city.world
  const { shop, say } = useGame.getState()
  const { x, y, z } = c
  const k = cellKey(x, y, z)
  const house = w.house(x, y, z) ? [] : shopHouse(c).changes
  const old = w.shops.get(k)
  const next = old === shop ? undefined : shop
  w.apply(house)
  const v = w.get(x, y, z)
  const changes: Change[] = [...house, { x, y, z, from: v, to: v, meta: { layer: 'shop', a: old, b: next } }]
  if (w.rooms.has(k)) changes.push({ x, y, z, from: v, to: v, meta: { layer: 'room', a: w.rooms.get(k) } })
  w.apply(changes.slice(house.length))
  const room = next ? roomAt(w, x, y, z) : null
  // Grenzt schon ein eingerichteter Laden gleicher Art an, wächst dessen Raum einfach mit
  if (room && !itemsIn(w, room).length) {
    const f = furnish(w, room, x * 31 + z * 7 + y)
    w.apply(f)
    changes.push(...f)
  }
  w.apply([...changes].reverse(), true)
  city.commit(changes)
  play(next ? 'place' : 'remove', y)
  if (!next) say('Der Laden ist wieder ein Wohnhaus.')
  else if (!reachable(w, x, y, z)) say(w.mode === 'goldriff' ? 'Eröffnet! Leg Sand oder eine Allee davor, dann kommt Kundschaft.' : 'Eröffnet! Pflastere davor einen Platz, dann kommt Kundschaft.')
  else say(`${shopOf(next)!.name} eröffnet`)
  return changes.filter((q) => q.meta?.layer !== 'room').slice(-1)
}

const repaint = (from: number, to: number, x: number, y: number, z: number): Change[] => (from >= 0 && from !== to ? [{ x, y, z, from, to }] : [])
export const itemValue = (i: Item) => ITEMS.find((k) => k.id === i)!.value

export function act(hit: Hit | null, erase = false): Change[] {
  const aim = aimAt(hit, erase)
  if (!aim?.ok) {
    if (aim?.why) useGame.getState().say(aim.why)
    return []
  }
  if (aim.mode === 'innen') {
    const c = hit!.block!
    useGame.setState({ room: { x: c.x, y: c.y, z: c.z } })
    play('paint')
    return []
  }
  if (aim.mode === 'laden') return runShop(aim.cells[0])
  const { tool, color, item, villa } = useGame.getState()
  const w = city.world
  const changes: Change[] = []
  if (w.mode === 'goldriff') {
    // Schritt für Schritt prüfen, damit sich große Pinsel nicht selbst in die Quere kommen
    for (const { x, y, z } of aim.cells) {
      const c = aim.mode === 'abriss' ? planClear(w, x, y, z).changes : aim.mode === 'farbe' ? repaint(w.get(x, y, z), villa, x, y, z) : planItem(w, item, villa, x, y, z).changes
      w.apply(c)
      changes.push(...c)
    }
    w.apply([...changes].reverse(), true)
  } else changes.push(...aim.cells.flatMap(({ x, y, z }) =>
    aim.mode === 'abriss' ? planRemove(w, x, y, z) : aim.mode === 'farbe' ? planPaint(w, x, y, z, color) : planPlace(w, x, y, z, tool === 'platz' ? DECK : color),
  ))
  if (!city.commit(withDetails(w, changes))) return []
  const y = changes[0].y
  play(aim.mode === 'abriss' ? 'remove' : aim.mode === 'farbe' ? 'paint' : y === 0 && changes[0].from === EMPTY ? 'splash' : 'place', y)
  return changes
}
