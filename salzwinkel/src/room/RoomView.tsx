import gsap from 'gsap'
import { ArrowDown, ArrowUp, Check, PaintBucket, Palette, Redo2, RotateCw, Trash2, Undo2, WandSparkles, X } from 'lucide-react'
import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { type Cat, CATS, FLOORS, FURNITURE, type Furniture, WALLS } from '../core/furniture'
import { type Item, RoomEdit, type Spot, fits, furnish, itemsIn, roomAt, snap } from '../core/rooms'
import { shopOf } from '../core/shops'
import { type Change, cellKey } from '../core/world'
import { city } from '../state/city'
import { houseName, useGame } from '../state/useGame'
import { visits } from '../state/visits'
import { play } from '../ui/audio'
import { type Hold, RoomCanvas } from './RoomScene'
import { swatchCanvas } from './surfaces'
import { onThumbs, thumb } from './thumbs'

function Tile({ kind, i, on, label, onClick }: { kind: 'wand' | 'boden'; i: number; on: boolean; label: string; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => void ref.current?.getContext('2d')!.drawImage(swatchCanvas(kind, i), 0, 0, kind === 'wand' && i === 5 ? 768 : 400, kind === 'wand' && i === 5 ? 768 : 400, 0, 0, 96, 96), [kind, i])
  return <button role="radio" aria-checked={on} aria-label={label} title={label} onClick={onClick} className={`shrink-0 overflow-hidden rounded-xl ${on ? 'ring-3 ring-sea ring-offset-2' : ''}`}><canvas ref={ref} width={96} height={96} className="block size-14" /></button>
}

export default function RoomView() {
  const at = useGame((s) => s.room)!
  const { set, level, say } = useGame()
  const [rev, bump] = useReducer((n: number) => n + 1, 0)
  const [, paint] = useReducer((n: number) => n + 1, 0)
  const [cat, setCat] = useState<Cat | 'raum'>('wohnen')
  const [hold, setHold] = useState<Hold | null>(null)
  const [sel, setSel] = useState<Item['raw'] | null>(null)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => city.listen(bump), [])
  useEffect(() => onThumbs(paint), [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const room = useMemo(() => roomAt(city.world, at.x, at.y, at.z), [at, rev])
  const items = useMemo(() => (room ? itemsIn(city.world, room) : []), [room])
  const shop = shopOf(room?.shop)
  const selected = items.find((i) => i.raw === sel) ?? null
  // Der Raum selbst ändert sich beim Möbelrücken nicht: Hülle und Figuren behalten
  const shape = room ? JSON.stringify([room.cells, room.y, room.wall, room.floor, room.shop, room.sides]) : ''
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const still = useMemo(() => room, [shape])
  useEffect(() => { if (!room) set({ room: null }) }, [room, set])
  useEffect(() => { setCat(shop ? 'laden' : 'wohnen'); setSel(null); setHold(null) }, [at, shop])
  useEffect(() => { const t = gsap.from(box.current, { autoAlpha: 0, duration: 0.35 }); box.current?.focus(); return () => void t.revert() }, [])

  const commit = (c: Change[]) => city.commit(c)
  const close = () => set({ room: null })
  const move = (y: number) => set({ room: { ...at, y } })
  const edit = () => new RoomEdit(city.world, room!)
  const replace = (i: Item, s: Spot, col = i.col) => {
    commit(edit().remove(i).add(i.def, s, col).changes())
    const n = itemsIn(city.world, roomAt(city.world, at.x, at.y, at.z)!).find((q) => q.def === i.def && q.x === s.x && q.z === s.z && q.rot === s.rot)
    setSel(n?.raw ?? null)
    play('place', 1)
  }
  const rotate = () => {
    if (hold) return setHold({ ...hold, rot: (hold.rot + 1) % 4, fixed: true })
    if (!selected || !room) return
    for (let k = 1; k < 4; k++) {
      const rot = (selected.rot + k) % 4
      const s = snap(room, selected.def, selected.x, selected.z, rot, true)
      if (fits(room, items, selected.def, s.x, s.z, rot, selected)) return replace(selected, { ...s, rot })
    }
    say('Zum Drehen ist hier zu wenig Platz.')
  }
  const recolor = () => { if (hold) setHold({ ...hold, col: (hold.col + 1) % hold.def.colors.length }); else if (selected) replace(selected, selected, (selected.col + 1) % selected.def.colors.length) }
  const drop = () => { if (!selected) return; commit(edit().remove(selected).changes()); setSel(null); play('remove') }
  const undo = () => { if (city.isRoomStep()) { city.undo(); setSel(null); play('undo') } }
  const redo = () => { if (city.isRoomStep(true)) { city.redo(); setSel(null); play('redo') } }
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = (e) => {
    const k = e.key.toLowerCase()
    if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { e.preventDefault(); (k === 'y' || e.shiftKey ? redo : undo)() }
    else if (e.ctrlKey || e.metaKey || e.altKey) return
    else if (k === 'escape') { if (hold) setHold(null); else if (selected) setSel(null); else close() }
    else if (k === 'r') rotate()
    else if (k === 'delete' || k === 'backspace') drop()
  }
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [])
  if (!room || !still) return null
  const pick = (def: Furniture) => { setSel(null); setHold(hold?.def === def ? null : { def, col: 0, rot: 0, fixed: false }) }
  const up = city.world.house(at.x, at.y + 1, at.z), down = city.world.house(at.x, at.y - 1, at.z)
  const active = hold?.def ?? selected?.def

  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Raum einrichten" className="absolute inset-0 z-25 bg-[#bfe0e2] outline-none">
      <RoomCanvas room={still} items={items} hold={hold} selected={selected} level={level}
        onPlace={(s) => { commit(edit().add(hold!.def, s, hold!.col).changes()); play('place', 1) }}
        onPick={(i) => setSel(i?.raw ?? null)}
        onMove={(i, s) => replace(i, s)} />
      <header className="pointer-events-none absolute inset-x-0 top-0 flex flex-wrap items-start justify-between gap-2 p-3">
        <div className="sheet pointer-events-auto flex min-w-0 items-center gap-1 p-1 pr-4">
          <button className="ico" aria-label="Zurück in die Stadt" title="Zurück in die Stadt (Esc)" onClick={close}><X size={22} /></button>
          <div className="min-w-0 py-0.5"><div className="truncate text-lg leading-6 font-bold">{shop?.name ?? houseName(room.value)}</div><div className="text-[13px] leading-4 text-soft">{at.y === 0 ? 'Erdgeschoss' : `${at.y}. Etage`}, {items.length} Möbel{shop && visits.of(room.cells.map((c) => cellKey(c.x, room.y, c.z))) > 0 ? `, ${visits.of(room.cells.map((c) => cellKey(c.x, room.y, c.z)))} Einkäufe` : ''}</div></div>
          {(up || down) && <div className="ml-2 flex"><button className="ico" disabled={!up} aria-label="Eine Etage höher" title="Eine Etage höher" onClick={() => move(at.y + 1)}><ArrowUp size={20} /></button><button className="ico" disabled={!down} aria-label="Eine Etage tiefer" title="Eine Etage tiefer" onClick={() => move(at.y - 1)}><ArrowDown size={20} /></button></div>}
        </div>
        <div className="sheet pointer-events-auto flex p-1">
          <button className="ico" disabled={!city.isRoomStep()} onClick={undo} aria-label="Rückgängig" title="Rückgängig (Strg+Z)"><Undo2 size={21} /></button>
          <button className="ico" disabled={!city.isRoomStep(true)} onClick={redo} aria-label="Wiederholen" title="Wiederholen (Strg+Y)"><Redo2 size={21} /></button>
          <button className="btn !bg-transparent !px-3" title="Den ganzen Raum neu einrichten" onClick={() => { setHold(null); setSel(null); commit(furnish(city.world, room, Math.floor(Math.random() * 1e6))); play('island') }}><WandSparkles size={20} /> {items.length ? 'Neuer Vorschlag' : 'Einrichten lassen'}</button>
        </div>
      </header>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center gap-2 p-3 pb-4">
        {active && (
          <div className="sheet pointer-events-auto flex items-center p-1 pl-4">
            <span className="mr-2 font-semibold">{active.name}</span>
            <button className="ico" onClick={rotate} aria-label="Drehen" title="Drehen (R)"><RotateCw size={20} /></button>
            <button className="ico" onClick={recolor} disabled={active.colors.length < 2} aria-label="Andere Farbe" title="Andere Farbe"><Palette size={20} /></button>
            {selected && <button className="ico" onClick={drop} aria-label="Entfernen" title="Entfernen (Entf)"><Trash2 size={20} /></button>}
            <button className="ico" onClick={() => { setHold(null); setSel(null) }} aria-label="Fertig" title="Fertig"><Check size={21} /></button>
          </div>
        )}
        <div className="sheet pointer-events-auto flex max-w-full flex-col gap-1 p-1.5 min-[900px]:max-w-[860px]">
          <div role="tablist" aria-label="Möbelgruppen" className="noscroll flex overflow-x-auto">
            {([...CATS, ['raum', 'Wand & Boden']] as [Cat | 'raum', string][]).map(([id, name]) => (
              <button key={id} role="tab" aria-selected={cat === id} onClick={() => setCat(id)} className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 font-semibold whitespace-nowrap ${cat === id ? 'bg-sea text-white' : 'hover:bg-tint'}`}>{id === 'raum' && <PaintBucket size={17} />}{name}</button>
            ))}
          </div>
          {cat === 'raum' ? (
            <div className="noscroll flex gap-5 overflow-x-auto p-1.5">
              <div role="radiogroup" aria-label="Wand" className="flex gap-2">{WALLS.map((n, i) => <Tile key={n} kind="wand" i={i} label={n} on={room.wall === i} onClick={() => commit(edit().style(i, room.floor).changes())} />)}</div>
              <div role="radiogroup" aria-label="Boden" className="flex gap-2 pr-1.5">{FLOORS.map((n, i) => <Tile key={n} kind="boden" i={i} label={n} on={room.floor === i} onClick={() => commit(edit().style(room.wall, i).changes())} />)}</div>
            </div>
          ) : (
            <div className="noscroll flex overflow-x-auto">
              {FURNITURE.filter((f) => f.cat === cat).map((f) => (
                <button key={f.id} aria-pressed={hold?.def === f} onClick={() => pick(f)} className={`flex w-[86px] shrink-0 flex-col items-center rounded-xl pb-1.5 transition-colors ${hold?.def === f ? 'bg-sea text-white' : 'hover:bg-tint'}`}>
                  {thumb(f.id) ? <img src={thumb(f.id)} alt="" draggable={false} className="size-[68px]" /> : <span className="size-[68px]" />}
                  <span className="w-full truncate px-1 text-center text-[13px] leading-4 font-medium">{f.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
