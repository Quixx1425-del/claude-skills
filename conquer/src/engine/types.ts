/** Alle Datentypen des Spielstands. Der komplette Zustand ist reines JSON und damit direkt speicherbar. */

export type Category =
  | 'freelance' | 'shop' | 'trading'
  | 'goods' | 'shipping' | 'platform' | 'development' | 'equipment' | 'living' | 'fees' | 'interest' | 'tax'
  | 'capital' | 'investment' | 'loan';

export interface Transaction { id: number; t: number; cat: Category; amount: number; label: string }

export interface DayReport {
  day: number;
  revenue: number;
  expenses: number;
  cash: number;
  netWorth: number;
  byCat: Partial<Record<Category, number>>;
}

export type Skill = 'design' | 'text' | 'data' | 'code';

export interface JobOffer {
  id: number;
  title: string;
  client: string;
  brief: string;
  skill: Skill;
  difficulty: number;
  hours: number;
  pay: number;
  /** Bearbeitungszeit in Spielminuten ab Annahme. */
  window: number;
  expires: number;
  minReputation: number;
}
export interface ActiveJob extends JobOffer { done: number; deadline: number }
export interface FinishedJob { id: number; title: string; client: string; pay: number; rating: number; t: number }

export type Sector = 'tech' | 'energie' | 'konsum' | 'medizin' | 'industrie' | 'krypto';
export interface Candle { day: number; o: number; h: number; l: number; c: number }
export interface Asset {
  id: string;
  price: number;
  /** Langfristiger fairer Wert, um den der Kurs schwankt. */
  anchor: number;
  /** Noch nicht eingepreister Nachrichteneffekt (log-Rendite). */
  pressure: number;
  intraday: [t: number, price: number][];
  candles: Candle[];
}
export interface Position { qty: number; cost: number }
export interface NewsItem { id: number; t: number; assetId: string; headline: string; body: string; tone: 1 | -1; rumor: boolean }

export type Niche = 'wohnen' | 'schreibtisch' | 'outdoor' | 'kueche';
export interface Review { id: number; t: number; productId: number; author: string; stars: number; text: string }
export interface Order { id: number; t: number; productId: number; customer: string; city: string; price: number }
export interface Product {
  id: number;
  templateId: string;
  name: string;
  price: number;
  quality: number;
  level: number;
  stock: number;
  listed: boolean;
  /** Laufende Entwicklung: geleistete Stunden, null wenn keine läuft. */
  dev: number | null;
  sold: number;
  revenue: number;
  cost: number;
}
export interface Delivery { id: number; productId: number; qty: number; arrives: number; cost: number }
export interface Shop {
  id: number;
  name: string;
  niche: Niche;
  founded: number;
  awareness: number;
  fulfillment: boolean;
  products: Product[];
  orders: Order[];
  deliveries: Delivery[];
  reviews: Review[];
  visitorsToday: number;
  /** Tageswerte, neuester zuletzt. */
  history: { day: number; visitors: number; orders: number; revenue: number; profit: number }[];
  today: { orders: number; revenue: number; profit: number };
}

export type Focus = { kind: 'job'; id: number } | { kind: 'product'; shopId: number; id: number };

export type MessageKind = 'info' | 'money' | 'good' | 'bad' | 'news';
export interface Message { id: number; t: number; kind: MessageKind; title: string; body: string; read: boolean }

export type Slot =
  | 'computer' | 'monitor1' | 'monitor2' | 'chair' | 'desk' | 'lamp' | 'rug' | 'plant' | 'art' | 'leds' | 'bedding';

export interface GameState {
  version: number;
  founder: string;
  rng: number;
  nextId: number;
  /** Spielminuten seit Tag 1, 00:00 Uhr. */
  time: number;
  cash: number;
  debt: number;
  reputation: number;
  bankrupt: boolean;
  /** Steuerpflichtiger Gewinn der laufenden Steuerperiode. */
  taxable: number;
  ledger: Transaction[];
  today: Partial<Record<Category, number>>;
  days: DayReport[];
  focus: Focus | null;
  skills: Record<Skill, number>;
  offers: JobOffer[];
  jobs: ActiveJob[];
  finished: FinishedJob[];
  clients: Record<string, number>;
  market: { assets: Record<string, Asset>; news: NewsItem[]; positions: Record<string, Position> };
  trends: Record<Niche, number>;
  shops: Shop[];
  owned: string[];
  placed: Partial<Record<Slot, string>>;
  goals: string[];
  messages: Message[];
  stats: { jobsDone: number; ordersShipped: number; trades: number; tradingProfit: number };
}

/** Ergebnis einer Spieleraktion: entweder ok oder eine verständliche Begründung. */
export type Result = { ok: true } | { ok: false; reason: string };
export const OK: Result = { ok: true };
export const fail = (reason: string): Result => ({ ok: false, reason });
