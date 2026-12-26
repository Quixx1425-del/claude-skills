/** Möbelkatalog: Maße in Metern, ohne Three.js. Vorderseite zeigt bei Drehung 0 nach +z. */
export type Cat = 'wohnen' | 'schlafen' | 'kueche' | 'bad' | 'deko' | 'laden'
export const CATS: [Cat, string][] = [['wohnen', 'Wohnen'], ['schlafen', 'Schlafen'], ['kueche', 'Küche'], ['bad', 'Bad'], ['deko', 'Deko'], ['laden', 'Laden']]
export interface Furniture {
  id: string; name: string; cat: Cat; w: number; d: number; h: number
  /** liegt flach, darf unter allem liegen */
  rug?: boolean
  /** hängt an der Wand, Unterkante in Metern */
  wall?: number
  /** kleiner Gegenstand, darf auf Flächen stehen */
  small?: boolean
  /** Höhe der Ablagefläche */
  top?: number
  /** Sitzplätze: x, z, Höhe */
  seats?: [number, number, number][]
  /** Lichtquelle in dieser Höhe */
  light?: number
  /** Ware zum Stöbern */
  goods?: boolean
  colors: string[]
}
const FAB = ['#4f8f8b', '#d9795d', '#e2b04a', '#6b7fb3', '#b9607c', '#e9dfce', '#5b6370']
const WOOD = ['#b98a5e', '#7a4f35', '#e0c49a', '#f4efe6', '#4a4542']
const f = (id: string, name: string, cat: Cat, w: number, d: number, h: number, colors: string[], o: Partial<Furniture> = {}): Furniture => ({ id, name, cat, w, d, h, colors, ...o })
/** Kennungen sind Teil des Speicherformats: nicht umbenennen. */
export const FURNITURE: Furniture[] = [
  f('sofa', 'Sofa', 'wohnen', 2, 0.95, 0.85, FAB, { seats: [[-0.5, 0.08, 0.43], [0.5, 0.08, 0.43]] }),
  f('sessel', 'Sessel', 'wohnen', 0.95, 0.9, 0.9, FAB, { seats: [[0, 0.08, 0.43]] }),
  f('couchtisch', 'Couchtisch', 'wohnen', 1.1, 0.65, 0.4, WOOD, { top: 0.4 }),
  f('esstisch', 'Esstisch', 'wohnen', 1.6, 0.9, 0.75, WOOD, { top: 0.75 }),
  f('stuhl', 'Stuhl', 'wohnen', 0.48, 0.5, 0.88, WOOD, { seats: [[0, 0.04, 0.46]] }),
  f('regal', 'Bücherregal', 'wohnen', 1.2, 0.38, 2.05, WOOD, { goods: true }),
  f('kommode', 'Kommode', 'wohnen', 1.2, 0.48, 0.82, WOOD, { top: 0.82 }),
  f('tv', 'Fernseher', 'wohnen', 1.6, 0.45, 1.25, WOOD),
  f('kamin', 'Kamin', 'wohnen', 1.4, 0.55, 1.25, ['#efe8dc', '#a65f4b', '#5f6469'], { top: 1.25, light: 0.45 }),
  f('klavier', 'Klavier', 'wohnen', 1.45, 0.65, 1.2, ['#26262b', '#7a4f35', '#f4efe6'], { top: 1.2 }),
  f('stehlampe', 'Stehlampe', 'wohnen', 0.45, 0.45, 1.65, ['#f6e3bd', '#e58f6f', '#8fb8a8'], { light: 1.4 }),
  f('teppich', 'Teppich', 'wohnen', 2.4, 1.6, 0.02, ['#c96f55', '#4f7f8b', '#d8b45a', '#6e7f5c', '#e8ddca'], { rug: true }),
  f('rundteppich', 'Runder Teppich', 'wohnen', 1.8, 1.8, 0.02, ['#e8ddca', '#d98d9b', '#7fa6b5', '#a3b07a'], { rug: true }),
  f('bett', 'Doppelbett', 'schlafen', 1.75, 2.1, 1.05, FAB, { seats: [[0.82, 0.3, 0.5]] }),
  f('einzelbett', 'Einzelbett', 'schlafen', 1, 2.05, 0.95, FAB, { seats: [[0.42, 0.3, 0.48]] }),
  f('nachttisch', 'Nachttisch', 'schlafen', 0.48, 0.42, 0.52, WOOD, { top: 0.52 }),
  f('schrank', 'Kleiderschrank', 'schlafen', 1.5, 0.62, 2.1, WOOD),
  f('schreibtisch', 'Schreibtisch', 'schlafen', 1.35, 0.65, 1.15, WOOD, { top: 0.75 }),
  f('spiegel', 'Standspiegel', 'schlafen', 0.6, 0.4, 1.7, WOOD),
  f('kuechenzeile', 'Spüle', 'kueche', 1.4, 0.64, 0.92, ['#7f9f8c', '#f4efe6', '#41566b', '#c98a62'], { top: 0.92 }),
  f('unterschrank', 'Unterschrank', 'kueche', 0.7, 0.64, 0.92, ['#7f9f8c', '#f4efe6', '#41566b', '#c98a62'], { top: 0.92 }),
  f('herd', 'Herd', 'kueche', 0.7, 0.66, 0.94, ['#f2eee6', '#30353b', '#c94f44', '#7fb5b0'], { top: 0.94 }),
  f('kuehlschrank', 'Kühlschrank', 'kueche', 0.72, 0.7, 1.8, ['#9fd0c8', '#f4efe6', '#e58f6f', '#3a4149', '#f0c860']),
  f('barhocker', 'Barhocker', 'kueche', 0.42, 0.42, 0.72, WOOD, { seats: [[0, 0.02, 0.7]] }),
  f('wanne', 'Badewanne', 'bad', 1.7, 0.85, 0.62, ['#7fb5b0', '#fbf8f2', '#e2a08c', '#3f4f63']),
  f('waschtisch', 'Waschtisch', 'bad', 0.9, 0.52, 1.85, WOOD),
  f('toilette', 'Toilette', 'bad', 0.42, 0.7, 0.8, ['#fbf8f2']),
  f('dusche', 'Dusche', 'bad', 0.95, 0.95, 2.1, ['#c9d2d6', '#d8b26a', '#30353b']),
  f('pflanze', 'Große Pflanze', 'deko', 0.6, 0.6, 1.5, ['#d9795d', '#f4efe6', '#4f7f8b', '#30353b']),
  f('blume', 'Kleine Pflanze', 'deko', 0.25, 0.25, 0.4, ['#e2b04a', '#f4efe6', '#d98d9b', '#4f7f8b'], { small: true }),
  f('vase', 'Blumenvase', 'deko', 0.22, 0.22, 0.45, ['#4f7f8b', '#f4efe6', '#d9795d', '#26262b'], { small: true }),
  f('tischlampe', 'Tischlampe', 'deko', 0.28, 0.28, 0.45, ['#f6e3bd', '#8fb8a8', '#e58f6f'], { small: true, light: 0.32 }),
  f('buecher', 'Bücher und Tasse', 'deko', 0.34, 0.26, 0.2, ['#c96f55', '#4f7f8b', '#d8b45a'], { small: true }),
  f('katze', 'Katze', 'deko', 0.42, 0.4, 0.25, ['#d98f4e', '#4a4542', '#f0e6d8', '#8c8f94'], { small: true }),
  f('bild', 'Gemälde', 'deko', 1, 0.1, 0.75, ['#d9795d', '#4f8f8b', '#e2b04a', '#6b7fb3'], { wall: 1.25 }),
  f('uhr', 'Wanduhr', 'deko', 0.45, 0.1, 0.45, ['#7a4f35', '#d8b26a', '#30353b'], { wall: 1.6 }),
  f('wandregal', 'Wandregal', 'deko', 1, 0.25, 0.5, WOOD, { wall: 1.45 }),
  f('wandlampe', 'Wandlampe', 'deko', 0.25, 0.25, 0.4, ['#f6e3bd', '#e58f6f'], { wall: 1.6, light: 1.75 }),
  f('theke', 'Kasse', 'laden', 1.7, 0.65, 1.3, ['#4f8f8b', '#b98a5e', '#d9795d', '#f4efe6']),
  f('vitrine', 'Kuchenvitrine', 'laden', 1.4, 0.65, 1.3, ['#b98a5e', '#f4efe6', '#d98d9b'], { goods: true }),
  f('brotregal', 'Brotregal', 'laden', 1.3, 0.48, 1.9, WOOD, { goods: true }),
  f('warenregal', 'Warenregal', 'laden', 1.3, 0.45, 1.75, WOOD, { goods: true }),
  f('kleiderstange', 'Kleiderstange', 'laden', 1.4, 0.55, 1.6, ['#30353b', '#d8b26a', '#f4efe6'], { goods: true }),
  f('puppe', 'Schaufensterpuppe', 'laden', 0.55, 0.45, 1.75, FAB, { goods: true }),
  f('blumenstand', 'Blumenstand', 'laden', 1.3, 0.75, 1.15, WOOD, { goods: true }),
  f('obststand', 'Obststand', 'laden', 1.4, 0.85, 1.1, WOOD, { goods: true }),
  f('buchtisch', 'Büchertisch', 'laden', 1.3, 0.8, 0.95, WOOD, { goods: true }),
  f('eistheke', 'Eistheke', 'laden', 1.5, 0.75, 1.25, ['#f0a5b5', '#9fd0c8', '#f4efe6'], { goods: true }),
  f('spielzeug', 'Spielzeugregal', 'laden', 1.3, 0.45, 1.6, ['#6b9fc4', '#e2b04a', '#d9795d', '#f4efe6'], { goods: true }),
  f('bistro', 'Bistrotisch', 'laden', 0.7, 0.7, 0.75, ['#f4efe6', '#30353b', '#4f8f8b'], { top: 0.75 }),
]
const byId = new Map(FURNITURE.map((i) => [i.id, i]))
export const furniture = (id: string) => byId.get(id)

export const WALLS = ['Kalkweiß', 'Salbei', 'Terrakotta', 'Streifen', 'Blätter', 'Täfelung', 'Kacheln', 'Nachtblau']
export const FLOORS = ['Eichendielen', 'Fischgrät', 'Schachbrett', 'Terrakotta', 'Terrazzo', 'Dunkle Dielen']
