import { type CellTuple, type Change, type Details, type Mode, World } from '../core/world'

/** Die laufende Stadt mit Verlauf. Lebt bewusst außerhalb von React; der Renderer hört auf `listen`. */
export type CityEvent = { type: 'change'; changes: Change[] } | { type: 'reset' }

export class City {
  readonly world = new World()
  private undoStack: Change[][] = []
  private redoStack: Change[][] = []
  private listeners = new Set<(e: CityEvent) => void>()

  listen(fn: (e: CityEvent) => void) {
    this.listeners.add(fn)
    return () => void this.listeners.delete(fn)
  }
  private emit(e: CityEvent) {
    this.listeners.forEach((f) => f(e))
  }
  get canUndo() {
    return this.undoStack.length > 0
  }
  get canRedo() {
    return this.redoStack.length > 0
  }
  /** Nächster Schritt betrifft nur Einrichtung (für Rückgängig im Raum) */
  isRoomStep(redo = false) {
    const c = (redo ? this.redoStack : this.undoStack).at(-1)
    return !!c?.length && c.every((k) => k.meta?.layer === 'room')
  }
  commit(changes: Change[]) {
    if (!changes.length) return false
    this.world.apply(changes)
    this.push(changes)
    this.redoStack = []
    this.emit({ type: 'change', changes })
    return true
  }
  private push(c: Change[]) {
    this.undoStack.push(c)
    if (this.undoStack.length > 500) this.undoStack.shift()
  }
  undo() {
    const c = this.undoStack.pop()
    if (!c) return null
    const rev = [...c].reverse()
    this.world.apply(rev, true)
    this.redoStack.push(c)
    this.emit({ type: 'change', changes: rev })
    return rev
  }
  redo() {
    const c = this.redoStack.pop()
    if (!c) return null
    this.world.apply(c)
    this.undoStack.push(c)
    this.emit({ type: 'change', changes: c })
    return c
  }
  load(cells: CellTuple[], mode: Mode = this.world.mode, details?: Partial<Details>) {
    this.world.load(cells, mode, details)
    this.undoStack = []
    this.redoStack = []
    this.emit({ type: 'reset' })
  }
  bounds() {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, top = 0
    for (const [x, y, z] of this.world.toTuples()) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1)
      z0 = Math.min(z0, z); z1 = Math.max(z1, z + 1)
      top = Math.max(top, y + 1)
    }
    return x0 > x1 ? null : { x0, x1, z0, z1, top }
  }
}
export const city = new City()
