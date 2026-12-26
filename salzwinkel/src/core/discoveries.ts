import { type Mode, type World, POOL, ROCK, YACHT, HELI, CLUB, DRIVE, LAWN } from './world'
import { STILT, fameOf, spillAt, yachtAt } from '../goldriff/items'
import { cellKey, decodeKey } from './world'
import { reachable } from './shops'
import { bridgeFrom, isLighthouse, plazaAt, stairAt, supportAt, towerSpan } from './rules'

type Cell = [x: number, y: number, z: number, v: number]
export interface Discovery { id: string; mode: Mode; name: string; hint: string; test: (w: World, c: Cell) => boolean }

/** Kleine Wunder, die beim Bauen entstehen. Jede Prüfung nutzt dieselben Regeln wie die Darstellung. */
export const DISCOVERIES: Discovery[] = [
  { id: 'steg', mode: 'hafen', name: 'Trockenen Fußes', hint: 'Ein Steg zwischen zwei Plätzen', test: (w, [x, y, z]) => !!bridgeFrom(w, x, y, z, 0) || !!bridgeFrom(w, x, y, z, 1) },
  { id: 'treppe', mode: 'hafen', name: 'Hoch hinaus', hint: 'Eine Treppe zur Dachterrasse', test: (w, [x, y, z]) => !!stairAt(w, x, y, z) },
  { id: 'garten', mode: 'hafen', name: 'Stille Ecke', hint: 'Ein Garten im Innenhof', test: (w, [x, y, z]) => w.deck(x, y, z) && plazaAt(w, x, y, z) === 'garden' },
  { id: 'brunnen', mode: 'hafen', name: 'Wetterfisch', hint: 'Ein Brunnen auf großem Platz', test: (w, [x, y, z]) => w.deck(x, y, z) && plazaAt(w, x, y, z) === 'well' },
  { id: 'bogen', mode: 'hafen', name: 'Durchgang', hint: 'Ein Bogen zwischen zwei Häusern', test: (w, [x, y, z]) => supportAt(w, x, y, z).kind === 'arch' },
  { id: 'arkade', mode: 'hafen', name: 'Im Trockenen', hint: 'Ein Haus auf Säulen über dem Pflaster', test: (w, [x, y, z]) => supportAt(w, x, y, z).kind === 'arcade' },
  { id: 'turm', mode: 'hafen', name: 'Rund gebaut', hint: 'Ein Rundturm mit Fahne', test: (w, [x, y, z]) => !!towerSpan(w, x, y, z) },
  { id: 'leuchtturm', mode: 'hafen', name: 'Leuchtfeuer', hint: 'Ein Turm, der nachts leuchtet', test: (w, [x, y, z]) => isLighthouse(towerSpan(w, x, y, z)) },
  { id: 'laden', mode: 'hafen', name: 'Eröffnung', hint: 'Ein Laden, der an einem Platz liegt', test: (w, [x, y, z]) => w.shops.has(cellKey(x, y, z)) && reachable(w, x, y, z) },
  { id: 'wasserfall', mode: 'goldriff', name: 'Überlauf', hint: 'Ein Pool, der über die Kante fällt', test: (w, [x, y, z, v]) => v === POOL && [0, 1, 2, 3].some((d) => spillAt(w, x, y, z, d) !== null) },
  { id: 'dachpool', mode: 'goldriff', name: 'Baden mit Aussicht', hint: 'Ein Pool auf dem Dach einer Villa', test: (w, [x, y, z, v]) => v === POOL && w.house(x, y - 1, z) },
  { id: 'hangvilla', mode: 'goldriff', name: 'Hanglage', hint: 'Eine Villa oben auf dem Fels', test: (w, [x, y, z, v]) => v >= 0 && w.get(x, y - 1, z) === ROCK },
  { id: 'megayacht', mode: 'goldriff', name: 'Kapitän der Bucht', hint: 'Eine Yacht über fünf Felder', test: (w, [x, , z, v]) => v === YACHT && yachtAt(w, x, z)!.size === 5 },
  { id: 'heli', mode: 'goldriff', name: 'Im Anflug', hint: 'Ein Landeplatz auf dem Dach', test: (w, [x, y, z, v]) => v === HELI && w.house(x, y - 1, z) },
  { id: 'wasservilla', mode: 'goldriff', name: 'Über dem Riff', hint: 'Eine Wasservilla auf Stelzen', test: (_w, [, y, , v]) => v === STILT && y === 0 },
  { id: 'anwesen', mode: 'goldriff', name: 'Das große Anwesen', hint: 'Eine Villa mit Pool, Garten und Auffahrt', test: (w, [x, y, z, v]) => {
    if (v < 0) return false
    const n = [w.get(x + 1, y, z), w.get(x - 1, y, z), w.get(x, y, z + 1), w.get(x, y, z - 1)]
    return [POOL, LAWN, DRIVE].every((k) => n.includes(k))
  } },
  { id: 'boutiquen', mode: 'goldriff', name: 'Einkaufsmeile', hint: 'Drei verschiedene Läden, zu denen man laufen kann', test: (w, [x, y, z]) => w.shops.has(cellKey(x, y, z)) && new Set([...w.shops].filter(([k]) => reachable(w, ...decodeKey(k))).map(([, s]) => s)).size >= 3 },
  { id: 'milliarden', mode: 'goldriff', name: 'Milliardärsbucht', hint: '1800 Ruhm und mindestens eine Strandbar', test: (w, [, , , v]) => v === CLUB && fameOf(w).points >= 1800 },
]
export function discoveriesIn(w: World): Discovery[] {
  const cells = w.toTuples()
  return DISCOVERIES.filter((d) => d.mode === w.mode && cells.some((c) => d.test(w, c)))
}
