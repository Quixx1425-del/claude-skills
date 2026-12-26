import { useGame } from '../state/useGame'
export const clock = (h: number) => `${String(Math.floor(h) % 24).padStart(2, '0')}:${String(Math.round((h % 1) * 60) % 60).padStart(2, '0')}`
export function DaySlider() {
  const { hour, set } = useGame()
  return <input type="range" className="day" min={0} max={23.75} step={0.25} value={hour} aria-label="Tageszeit" aria-valuetext={`${clock(hour)} Uhr`} onChange={(e) => set({ hour: Number(e.target.value), dayCycle: false })} />
}
