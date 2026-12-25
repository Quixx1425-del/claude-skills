import { between, book, cents, dayOf, gauss, hourOf, minuteOfDay, newId, notify, pick, rand, TICK } from './core';
import { fail, OK, type Asset, type GameState, type Result, type Sector } from './types';

export interface Listing { id: string; name: string; sector: Sector; start: number; vol: number; drift: number; about: string }

export const LISTINGS: readonly Listing[] = [
  { id: 'NVAR', name: 'Novarc Systems', sector: 'tech', start: 142, vol: 0.026, drift: 0.0009, about: 'Entwirft Prozessoren für Rechenzentren.' },
  { id: 'KLDR', name: 'Kaldera Cloud', sector: 'tech', start: 61, vol: 0.031, drift: 0.0007, about: 'Speicher und Hosting für Mittelständler.' },
  { id: 'WNDF', name: 'Windfeld Energie', sector: 'energie', start: 38, vol: 0.018, drift: 0.0004, about: 'Betreibt Windparks an Nord- und Ostsee.' },
  { id: 'BRKE', name: 'Brückner Elektro', sector: 'industrie', start: 87, vol: 0.014, drift: 0.0003, about: 'Schaltschränke, Motoren, Steuerungen seit 1931.' },
  { id: 'MRLN', name: 'Merlin Handel', sector: 'konsum', start: 24, vol: 0.016, drift: 0.0002, about: 'Supermärkte und Lieferdienst.' },
  { id: 'FLUX', name: 'Fluxo Mobility', sector: 'industrie', start: 17.5, vol: 0.04, drift: 0.0004, about: 'E-Roller und Leihräder in 60 Städten.' },
  { id: 'HELX', name: 'Helix Biotech', sector: 'medizin', start: 53, vol: 0.036, drift: 0.0006, about: 'Forscht an Antikörper-Therapien.' },
  { id: 'ORBS', name: 'Orbis Pharma', sector: 'medizin', start: 112, vol: 0.013, drift: 0.0003, about: 'Generika und Impfstoffe.' },
  { id: 'BTQ', name: 'Bitquant', sector: 'krypto', start: 28400, vol: 0.038, drift: 0.0008, about: 'Die älteste Kette im Markt.' },
  { id: 'ETR', name: 'Etheron', sector: 'krypto', start: 1720, vol: 0.046, drift: 0.0007, about: 'Plattform für Smart Contracts.' },
  { id: 'SOLX', name: 'Solaxis', sector: 'krypto', start: 64, vol: 0.064, drift: 0.0005, about: 'Schnell, günstig, gelegentlich offline.' },
  { id: 'MOPS', name: 'Mopscoin', sector: 'krypto', start: 0.42, vol: 0.105, drift: -0.0008, about: 'Begann als Witz. Ist immer noch einer.' },
];
export const LISTING = Object.fromEntries(LISTINGS.map((l) => [l.id, l])) as Record<string, Listing>;
export const SECTOR_LABEL: Record<Sector, string> = {
  tech: 'Technologie', energie: 'Energie', konsum: 'Konsum', medizin: 'Medizin', industrie: 'Industrie', krypto: 'Krypto',
};

const NEWS: Record<Sector, [tone: 1 | -1, impact: number, headline: string, body: string][]> = {
  tech: [
    [1, 0.09, '{n} gewinnt Großauftrag aus Skandinavien', 'Der Vertrag läuft über mehrere Jahre und übertrifft die Erwartungen.'],
    [1, 0.06, '{n} hebt Jahresprognose an', 'Die Nachfrage nach Rechenleistung bleibt hoch.'],
    [-1, 0.1, 'Sicherheitslücke bei {n}', 'Kunden wurden aufgefordert, Systeme sofort zu aktualisieren.'],
    [-1, 0.06, '{n} verschiebt neue Produktgeneration', 'Lieferprobleme bei einem Zulieferer bremsen den Start.'],
  ],
  energie: [
    [1, 0.06, '{n} erhält Zuschlag für neuen Windpark', 'Der Bau soll noch dieses Jahr beginnen.'],
    [-1, 0.06, 'Flaute drückt Ertrag von {n}', 'Die eingespeiste Menge liegt deutlich unter Plan.'],
  ],
  industrie: [
    [1, 0.06, '{n} mit vollen Auftragsbüchern', 'Die Werke sind bis ins nächste Jahr ausgelastet.'],
    [-1, 0.08, 'Rückruf bei {n}', 'Betroffen ist eine komplette Baureihe.'],
  ],
  konsum: [
    [1, 0.05, '{n} wächst mit Lieferdienst', 'Online-Bestellungen steigen zweistellig.'],
    [-1, 0.05, 'Preiskampf belastet {n}', 'Die Margen im Lebensmittelhandel geraten unter Druck.'],
  ],
  medizin: [
    [1, 0.13, 'Studie von {n} liefert starke Daten', 'Fachleute sprechen von einem wichtigen Schritt zur Zulassung.'],
    [-1, 0.13, '{n} bricht Studie ab', 'Die Wirksamkeit lag unter der gesetzten Schwelle.'],
  ],
  krypto: [
    [1, 0.14, 'Zahlungsanbieter nimmt {n} auf', 'Millionen Händler könnten die Währung bald akzeptieren.'],
    [1, 0.1, 'Große Adressen kaufen {n}', 'On-Chain-Daten zeigen ungewöhnlich hohe Zuflüsse.'],
    [-1, 0.16, 'Börse stoppt Handel mit {n}', 'Grund sind technische Unregelmäßigkeiten.'],
    [-1, 0.11, 'Behörde prüft {n}', 'Anleger reagieren verunsichert.'],
  ],
};

export const isCrypto = (id: string) => LISTING[id].sector === 'krypto';
const STOCK_OPEN = 9 * 60;
const STOCK_CLOSE = 17 * 60 + 30;
export const isOpen = (id: string, t: number) =>
  isCrypto(id) || (minuteOfDay(t) >= STOCK_OPEN && minuteOfDay(t) < STOCK_CLOSE);

const STOCK_TICKS = (STOCK_CLOSE - STOCK_OPEN) / TICK;
const roundPrice = (p: number) => (p < 5 ? Math.round(p * 1e4) / 1e4 : cents(p));

function stepAsset(s: { rng: number }, asset: Asset, t: number) {
  if (!isOpen(asset.id, t)) return;
  const def = LISTING[asset.id];
  const n = def.sector === 'krypto' ? 1440 / TICK : STOCK_TICKS;
  const absorbed = asset.pressure * (3.2 / n);
  asset.pressure -= absorbed;
  asset.anchor *= Math.exp(def.drift / n + (gauss(s) * def.vol * 0.4) / Math.sqrt(n));
  const pull = Math.log(asset.anchor / asset.price) * (0.1 / n);
  const move = (gauss(s) * def.vol) / Math.sqrt(n) + pull + absorbed;
  asset.price = Math.max(0.0001, roundPrice(asset.price * Math.exp(move)));
  const day = dayOf(t);
  const last = asset.candles.at(-1);
  if (last?.day === day) {
    last.h = Math.max(last.h, asset.price);
    last.l = Math.min(last.l, asset.price);
    last.c = asset.price;
  } else {
    const open = last?.c ?? asset.price;
    asset.candles.push({ day, o: open, h: Math.max(open, asset.price), l: Math.min(open, asset.price), c: asset.price });
    if (asset.candles.length > 120) asset.candles.shift();
  }
  if (minuteOfDay(t) % 30 === 0) {
    asset.intraday.push([t, asset.price]);
    if (asset.intraday.length > 340) asset.intraday.shift();
  }
}

/** Die Vorgeschichte entsteht mit demselben Simulator wie die laufenden Kurse. */
export function createMarket(s: { rng: number }, now: number): GameState['market'] {
  const assets: Record<string, Asset> = {};
  for (const def of LISTINGS) {
    const asset: Asset = { id: def.id, price: def.start, anchor: def.start, pressure: 0, intraday: [], candles: [] };
    for (let t = now - 90 * 1440; t <= now; t += TICK) {
      // Modulo mit negativen Zeiten vermeiden: um ganze Tage verschoben rechnen, Zeitstempel danach korrigieren.
      stepAsset(s, asset, t + 100 * 1440);
    }
    asset.intraday = asset.intraday.map(([t, p]) => [t - 100 * 1440, p]);
    asset.candles = asset.candles.map((c) => ({ ...c, day: c.day - 100 }));
    assets[def.id] = asset;
  }
  return { assets, news: [], positions: {} };
}

export function marketTick(s: GameState) {
  for (const asset of Object.values(s.market.assets)) stepAsset(s, asset, s.time);
}

/** Nachrichten wirken zu einem Drittel sofort, der Rest über etwa einen Handelstag. Gerüchte verpuffen wieder. */
export function newsHour(s: GameState) {
  const h = hourOf(s.time);
  if (h < 7 || h > 21 || rand(s) > 0.11) return;
  const def = pick(s, LISTINGS);
  const [tone, impact, headline, body] = pick(s, NEWS[def.sector]);
  const rumor = rand(s) < 0.22;
  const size = tone * impact * between(s, 0.6, 1.4);
  const asset = s.market.assets[def.id];
  asset.price = roundPrice(asset.price * Math.exp(size * 0.35));
  asset.pressure += rumor ? -size * 0.35 : size * 0.65;
  if (!rumor) asset.anchor *= Math.exp(size * 0.8);
  s.market.news.unshift({ id: newId(s), t: s.time, assetId: def.id, headline: (rumor ? 'Gerücht: ' : '') + headline.replace('{n}', def.name), body, tone, rumor });
  if (s.market.news.length > 25) s.market.news.length = 25;
  if (s.market.positions[def.id]) notify(s, 'news', s.market.news[0].headline, `Du hältst ${def.id}.`);
}

export const orderFee = (value: number) => cents(Math.max(1, value * 0.002));

/** Kauf für einen Eurobetrag inklusive Gebühr, Bruchstücke sind möglich. */
export function buyAsset(s: GameState, id: string, budget: number): Result {
  const amount = cents(budget);
  if (!(amount >= 5)) return fail('Der Mindestbetrag liegt bei 5 €.');
  if (!isOpen(id, s.time)) return fail('Die Börse ist geschlossen. Aktien handelst du von 9:00 bis 17:30 Uhr.');
  if (amount > s.cash) return fail('Dein Guthaben reicht nicht.');
  const fee = orderFee(amount);
  const invested = cents(amount - fee);
  const pos = (s.market.positions[id] ??= { qty: 0, cost: 0 });
  pos.qty += invested / s.market.assets[id].price;
  pos.cost = cents(pos.cost + invested);
  book(s, 'investment', -invested, `Kauf ${id}`);
  book(s, 'fees', -fee, `Ordergebühr ${id}`);
  s.stats.trades++;
  return OK;
}

export function sellAsset(s: GameState, id: string, fraction: number, forced = false): Result {
  const pos = s.market.positions[id];
  if (!pos) return fail('Du hältst davon nichts.');
  if (!forced && !isOpen(id, s.time)) return fail('Die Börse ist geschlossen. Aktien handelst du von 9:00 bis 17:30 Uhr.');
  if (!(fraction > 0 && fraction <= 1)) return fail('Wähle einen Anteil zwischen 1 und 100 %.');
  const proceeds = cents(pos.qty * fraction * s.market.assets[id].price);
  const basis = fraction === 1 ? pos.cost : cents(pos.cost * fraction);
  const gain = cents(proceeds - basis);
  if (fraction === 1) delete s.market.positions[id];
  else { pos.qty *= 1 - fraction; pos.cost = cents(pos.cost - basis); }
  book(s, 'investment', basis, `Verkauf ${id}`);
  book(s, 'trading', gain, `${gain >= 0 ? 'Gewinn' : 'Verlust'} ${id}`);
  book(s, 'fees', -orderFee(proceeds), `Ordergebühr ${id}`);
  s.stats.trades++;
  s.stats.tradingProfit = cents(s.stats.tradingProfit + gain);
  return OK;
}

export const portfolioValue = (s: GameState) =>
  cents(Object.entries(s.market.positions).reduce((sum, [id, p]) => sum + p.qty * s.market.assets[id].price, 0));
export const portfolioCost = (s: GameState) => cents(Object.values(s.market.positions).reduce((sum, p) => sum + p.cost, 0));

/** Veränderung zum Schlusskurs des Vortags. */
export function dayChange(asset: Asset, t: number): number {
  const prev = asset.candles.filter((c) => c.day < dayOf(t)).at(-1);
  return prev ? asset.price / prev.c - 1 : 0;
}

/** Kennzahlen aus den letzten 30 Tageskerzen: Tagesschwankung und Rendite. */
export function riskReturn(asset: Asset) {
  const c = asset.candles.slice(-31).map((x) => x.c);
  const r = c.slice(1).map((v, i) => Math.log(v / c[i]));
  const mean = r.reduce((a, b) => a + b, 0) / Math.max(1, r.length);
  const vol = Math.sqrt(r.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, r.length));
  return { vol, ret: c.length ? c[c.length - 1] / c[0] - 1 : 0, level: vol < 0.017 ? 1 : vol < 0.028 ? 2 : vol < 0.042 ? 3 : vol < 0.065 ? 4 : 5 };
}
