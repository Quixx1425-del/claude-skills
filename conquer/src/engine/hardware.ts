import { book, cents, notify } from './core';
import { fail, OK, type GameState, type Result, type Slot } from './types';

export interface Item {
  id: string;
  slot: Slot;
  group: 'Technik' | 'Möbel' | 'Wohnen';
  name: string;
  blurb: string;
  price: number;
  /** Zuschlag auf das Arbeitstempo (0.2 = +20 %). */
  speed: number;
  /** Stromkosten pro Tag. */
  power: number;
  requires?: string[];
}

export const ITEMS: readonly Item[] = [
  { id: 'laptop', slot: 'computer', group: 'Technik', name: 'Alter Laptop', blurb: 'Acht Jahre alt, der Lüfter rasselt, aber er startet.', price: 0, speed: 0, power: 0.4 },
  { id: 'pc', slot: 'computer', group: 'Technik', name: 'Kern K5 Tower', blurb: 'Generalüberholter Tower mit Glasseite. Kompiliert, ohne dass du Kaffee holen musst.', price: 349, speed: 0.35, power: 1.1, requires: ['monitor1'] },
  { id: 'workstation', slot: 'computer', group: 'Technik', name: 'Kern K9 Workstation', blurb: '16 Kerne, Wasserkühlung, drei leise Lüfter. Mehr Rechner braucht kein Schlafzimmer.', price: 1690, speed: 0.8, power: 2.2, requires: ['monitor1'] },
  { id: 'monitor1', slot: 'monitor1', group: 'Technik', name: 'Lumen 27 Monitor', blurb: '27 Zoll, matt, höhenverstellbar. Läuft auch am Laptop.', price: 149, speed: 0.12, power: 0.3 },
  { id: 'monitor2', slot: 'monitor2', group: 'Technik', name: 'Lumen 27 als Zweitmonitor', blurb: 'Kurse links, Arbeit rechts. Braucht einen Tower.', price: 149, speed: 0.15, power: 0.3, requires: ['pc|workstation'] },
  { id: 'chair-old', slot: 'chair', group: 'Möbel', name: 'Küchenstuhl', blurb: 'Aus der alten WG. Dein Rücken weiß es.', price: 0, speed: 0, power: 0 },
  { id: 'chair-office', slot: 'chair', group: 'Möbel', name: 'Ergon Bürostuhl', blurb: 'Netzrücken, Wippmechanik, fünf Rollen. Du sitzt länger konzentriert.', price: 219, speed: 0.15, power: 0 },
  { id: 'desk-old', slot: 'desk', group: 'Möbel', name: 'Kleiner Schreibtisch', blurb: 'Kiefer, 120 cm, ein Bein wackelt.', price: 0, speed: 0, power: 0 },
  { id: 'desk-oak', slot: 'desk', group: 'Möbel', name: 'Schreibtisch Eiche 170', blurb: 'Massive Platte auf Stahlgestell mit Kabelkanal und Rollcontainer.', price: 329, speed: 0.08, power: 0 },
  { id: 'lamp', slot: 'lamp', group: 'Wohnen', name: 'Stehlampe Halm', blurb: 'Warmes Licht für die Leseecke, schaltet sich abends ein.', price: 89, speed: 0.03, power: 0.1 },
  { id: 'rug', slot: 'rug', group: 'Wohnen', name: 'Wollteppich Fjord', blurb: 'Handgewebt, 200 × 140 cm. Nimmt dem Raum den Hall.', price: 119, speed: 0.02, power: 0 },
  { id: 'plant', slot: 'plant', group: 'Wohnen', name: 'Monstera im Keramiktopf', blurb: 'Pflegeleicht und erstaunlich gute Zuhörerin.', price: 45, speed: 0.03, power: 0 },
  { id: 'art', slot: 'art', group: 'Wohnen', name: 'Kunstdrucke, 3er-Set', blurb: 'Gerahmte Siebdrucke für die Wand über dem Bett.', price: 69, speed: 0.02, power: 0 },
  { id: 'leds', slot: 'leds', group: 'Wohnen', name: 'Lichtleiste Kontur', blurb: 'Indirektes Licht hinter Schreibtisch und Regal.', price: 39, speed: 0.02, power: 0.1 },
  { id: 'bedding', slot: 'bedding', group: 'Wohnen', name: 'Leinenbettwäsche', blurb: 'Terrakotta, gewaschenes Leinen. Besser schlafen, besser arbeiten.', price: 95, speed: 0.04, power: 0 },
];
export const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i])) as Record<string, Item>;

export const STARTER = ['laptop', 'chair-old', 'desk-old'];
/** Vollausbau – zeigt das Hauptmenü als Ausblick. */
export const SHOWCASE: Partial<Record<Slot, string>> = {
  computer: 'workstation', monitor1: 'monitor1', monitor2: 'monitor2', chair: 'chair-office', desk: 'desk-oak',
  lamp: 'lamp', rug: 'rug', plant: 'plant', art: 'art', leds: 'leds', bedding: 'bedding',
};

const placedItems = (s: GameState) => Object.values(s.placed).map((id) => ITEM[id]).filter(Boolean);
export const workSpeed = (s: GameState) => 0.8 + placedItems(s).reduce((sum, i) => sum + i.speed, 0);
export const powerCost = (s: GameState) => cents(placedItems(s).reduce((sum, i) => sum + i.power, 0));
export const resaleValue = (s: GameState) => cents(s.owned.reduce((sum, id) => sum + ITEM[id].price * 0.5, 0));

/** Nennt das fehlende Teil, oder null wenn alles vorhanden ist. */
export function missingFor(s: GameState, item: Item): string | null {
  for (const req of item.requires ?? []) {
    const options = req.split('|');
    if (!options.some((id) => s.owned.includes(id))) return ITEM[options[0]].name;
  }
  return null;
}

export function buyItem(s: GameState, id: string): Result {
  const item = ITEM[id];
  if (!item || item.price === 0) return fail('Dieser Artikel ist nicht im Sortiment.');
  if (s.owned.includes(id)) return fail('Das besitzt du bereits.');
  const missing = missingFor(s, item);
  if (missing) return fail(`Dafür brauchst du zuerst: ${missing}.`);
  if (s.cash < item.price) return fail('Dein Guthaben reicht nicht.');
  book(s, 'equipment', -item.price, item.name);
  s.owned.push(id);
  s.placed[item.slot] = id;
  notify(s, 'good', `${item.name} aufgebaut`, item.speed > 0 ? `Dein Arbeitstempo steigt auf ${Math.round(workSpeed(s) * 100)} %.` : 'Steht jetzt in deinem Zimmer.');
  return OK;
}

const REQUIRED_SLOTS: readonly Slot[] = ['computer', 'chair', 'desk'];
export const isRemovable = (item: Item) => !REQUIRED_SLOTS.includes(item.slot);

export function placeItem(s: GameState, id: string): Result {
  const item = ITEM[id];
  if (!item || !s.owned.includes(id)) return fail('Das besitzt du nicht.');
  if (id === 'laptop' && s.placed.monitor2) return fail('Der Laptop treibt nur einen Monitor. Räum zuerst den zweiten weg.');
  if (id === 'monitor2' && s.placed.computer === 'laptop') return fail('Der Zweitmonitor braucht einen Tower.');
  if (id !== 'laptop' && item.slot === 'computer' && !s.placed.monitor1) return fail('Ein Tower braucht einen aufgebauten Monitor.');
  s.placed[item.slot] = id;
  return OK;
}

export function storeItem(s: GameState, id: string): Result {
  const item = ITEM[id];
  if (!item || s.placed[item.slot] !== id) return fail('Das steht gerade nicht im Zimmer.');
  if (!isRemovable(item)) return fail('Ohne geht es nicht. Bau stattdessen ein anderes Modell auf.');
  if (id === 'monitor1' && s.placed.computer !== 'laptop') return fail('Dein Tower braucht mindestens einen Monitor.');
  delete s.placed[item.slot];
  return OK;
}
