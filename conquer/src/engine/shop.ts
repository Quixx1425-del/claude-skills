import { addReputation, between, book, cents, clamp, hourOf, newId, notify, pick, poisson, rand } from './core';
import { fail, OK, type GameState, type Niche, type Order, type Product, type Result, type Shop } from './types';

export const NICHE_LABEL: Record<Niche, string> = { wohnen: 'Wohnen', schreibtisch: 'Schreibtisch', outdoor: 'Draußen', kueche: 'Küche' };
export interface Template { id: string; niche: Niche; name: string; cost: number; worth: number; quality: number; blurb: string }
/** worth = Preis, den Kunden bei mittlerer Qualität für fair halten. */
export const TEMPLATES: readonly Template[] = [
  { id: 'kerze', niche: 'wohnen', name: 'Sojawachskerze', cost: 4.2, worth: 16, quality: 46, blurb: 'Kleine Marge, dreht sich schnell.' },
  { id: 'decke', niche: 'wohnen', name: 'Wolldecke', cost: 19, worth: 59, quality: 50, blurb: 'Hoher Wert, bindet Kapital.' },
  { id: 'vase', niche: 'wohnen', name: 'Keramikvase', cost: 9.5, worth: 32, quality: 42, blurb: 'Lebt von gutem Design.' },
  { id: 'matte', niche: 'schreibtisch', name: 'Filz-Schreibunterlage', cost: 6.8, worth: 25, quality: 48, blurb: 'Solider Einstieg mit fairer Marge.' },
  { id: 'staender', niche: 'schreibtisch', name: 'Laptopständer Alu', cost: 11, worth: 38, quality: 45, blurb: 'Gefragt, aber streng bewertet.' },
  { id: 'lampe', niche: 'schreibtisch', name: 'Akku-Leselampe', cost: 15.5, worth: 49, quality: 40, blurb: 'Braucht Entwicklung, zahlt sich dann aus.' },
  { id: 'flasche', niche: 'outdoor', name: 'Isolierflasche', cost: 6.2, worth: 24, quality: 47, blurb: 'Kauft fast jeder.' },
  { id: 'rucksack', niche: 'outdoor', name: 'Rolltop-Rucksack', cost: 24, worth: 74, quality: 44, blurb: 'Teuer im Einkauf, stark im Ertrag.' },
  { id: 'stirn', niche: 'outdoor', name: 'Stirnlampe', cost: 7.4, worth: 27, quality: 43, blurb: 'Kompakt und günstig zu lagern.' },
  { id: 'brett', niche: 'kueche', name: 'Schneidebrett Olive', cost: 9.8, worth: 34, quality: 52, blurb: 'Gute Grundqualität, wenig Ärger.' },
  { id: 'messer', niche: 'kueche', name: 'Kochmesser 20 cm', cost: 21, worth: 66, quality: 45, blurb: 'Kunden zahlen für Schärfe.' },
  { id: 'dose', niche: 'kueche', name: 'Vorratsdosen-Set', cost: 8.1, worth: 28, quality: 46, blurb: 'Praktisch, ständig nachgefragt.' },
];
export const TEMPLATE = Object.fromEntries(TEMPLATES.map((t) => [t.id, t])) as Record<string, Template>;

export const SHOP_SETUP = 49;
export const SHOP_DAILY = 1.5;
export const SHIPPING = 3.4;
export const FULFILLMENT_FEE = 1.1;
export const LISTING_FEE = 15;
export const MAX_PRODUCTS = 6;
export const BATCHES: readonly { qty: number; discount: number }[] = [
  { qty: 5, discount: 0 }, { qty: 15, discount: 0.05 }, { qty: 40, discount: 0.1 }, { qty: 100, discount: 0.16 },
];
export const batchCost = (p: Product, qty: number) =>
  cents(TEMPLATE[p.templateId].cost * (1 + (p.level - 1) * 0.06) * qty * (1 - (BATCHES.findLast((b) => qty >= b.qty)?.discount ?? 0)));

const CUSTOMERS = ['Mara K.', 'Jonas W.', 'Aylin T.', 'Piotr S.', 'Lena B.', 'Tariq A.', 'Sophie R.', 'Emil H.', 'Ngozi O.', 'Clara V.', 'Mateo F.', 'Hannah L.', 'Yuki M.', 'Ole P.', 'Greta N.', 'Samir D.'];
const CITIES = ['Leipzig', 'Hamburg', 'Graz', 'Köln', 'Bern', 'Freiburg', 'Rostock', 'Wien', 'Kassel', 'Bremen', 'Zürich', 'Mainz', 'Erfurt', 'Linz'];

/** Wert, den Kunden dem Produkt beimessen. Steigt mit der Qualität. */
export const perceivedValue = (p: Product) => TEMPLATE[p.templateId].worth * (0.7 + (p.quality / 100) * 0.65);
export function shopRating(shop: Shop): number | null {
  return shop.reviews.length ? shop.reviews.reduce((a, r) => a + r.stars, 0) / shop.reviews.length : null;
}
/** Anteil der Interessenten, die kaufen: abhängig von Preis, Qualität und Bewertungen. */
export function conversion(shop: Shop, p: Product): number {
  const rating = shopRating(shop) ?? 3.8;
  const price = Math.exp(-1.7 * (p.price / perceivedValue(p) - 1));
  return clamp(0.034 * price * (0.55 + p.quality / 110) * (0.4 + rating * 0.16), 0, 0.2);
}
export const dailyVisitors = (s: GameState, shop: Shop) =>
  (55 + shop.awareness ** 1.5 * 0.6) * s.trends[shop.niche] * (1 + s.reputation / 200);
const variety = (n: number) => (n ? n ** 0.6 / n : 0);
export const expectedSales = (s: GameState, shop: Shop, p: Product) => {
  const listed = shop.products.filter((x) => x.listed).length + (p.listed ? 0 : 1);
  return dailyVisitors(s, shop) * conversion(shop, p) * variety(listed);
};

export const findShop = (s: GameState, id: number) => s.shops.find((x) => x.id === id);
const findProduct = (s: GameState, shopId: number, id: number) => findShop(s, shopId)?.products.find((p) => p.id === id);

export function createShop(s: GameState, name: string, niche: Niche): Result {
  const clean = name.trim().slice(0, 24);
  if (clean.length < 2) return fail('Der Name braucht mindestens zwei Zeichen.');
  if (s.shops.length >= 3) return fail('Drei Shops sind das Maximum für eine Person.');
  if (s.shops.some((x) => x.name.toLowerCase() === clean.toLowerCase())) return fail('So heißt schon einer deiner Shops.');
  if (s.cash < SHOP_SETUP) return fail('Dein Guthaben reicht nicht.');
  book(s, 'platform', -SHOP_SETUP, `Einrichtung ${clean}`);
  s.shops.push({
    id: newId(s), name: clean, niche, founded: s.time, awareness: 4, fulfillment: false, products: [], orders: [],
    deliveries: [], reviews: [], visitorsToday: 0, history: [], today: { orders: 0, revenue: 0, profit: 0 },
  });
  return OK;
}

export function addProduct(s: GameState, shopId: number, templateId: string): Result {
  const shop = findShop(s, shopId);
  const t = TEMPLATE[templateId];
  if (!shop || !t || t.niche !== shop.niche) return fail('Das passt nicht in diesen Shop.');
  if (shop.products.some((p) => p.templateId === templateId)) return fail('Das Produkt führst du bereits.');
  if (shop.products.length >= MAX_PRODUCTS) return fail('Mehr Produkte passen nicht ins Sortiment.');
  if (s.cash < LISTING_FEE) return fail('Dein Guthaben reicht nicht.');
  spend(s, shop, 'platform', LISTING_FEE, `Produktanlage ${t.name}`);
  shop.products.push({
    id: newId(s), templateId, name: t.name, price: Math.round(t.worth) - 0.1, quality: t.quality, level: 1,
    stock: 0, listed: true, dev: null, sold: 0, revenue: 0, cost: 0,
  });
  return OK;
}

function spend(s: GameState, shop: Shop, cat: 'platform' | 'goods' | 'shipping' | 'development', amount: number, label: string) {
  book(s, cat, -amount, label);
  shop.today.profit = cents(shop.today.profit - amount);
}

export function setPrice(s: GameState, shopId: number, id: number, price: number): Result {
  const p = findProduct(s, shopId, id);
  if (!p) return fail('Produkt nicht gefunden.');
  if (!(price >= 1 && price <= 999)) return fail('Der Preis muss zwischen 1 und 999 € liegen.');
  p.price = cents(price);
  return OK;
}

export function toggleListing(s: GameState, shopId: number, id: number): Result {
  const p = findProduct(s, shopId, id);
  if (!p) return fail('Produkt nicht gefunden.');
  p.listed = !p.listed;
  return OK;
}

export function orderStock(s: GameState, shopId: number, id: number, qty: number): Result {
  const shop = findShop(s, shopId);
  const p = findProduct(s, shopId, id);
  if (!shop || !p || !BATCHES.some((b) => b.qty === qty)) return fail('Produkt nicht gefunden.');
  const cost = batchCost(p, qty);
  if (s.cash < cost) return fail('Dein Guthaben reicht nicht.');
  spend(s, shop, 'goods', cost, `${qty} × ${p.name}`);
  p.cost = cents(p.cost + cost);
  shop.deliveries.push({ id: newId(s), productId: id, qty, cost, arrives: s.time + Math.round(between(s, 18, 40)) * 60 });
  return OK;
}

export const devHours = (p: Product) => 6 + p.level * 5;
export const devCost = (p: Product) => 25 + p.level * 30;
export const MAX_LEVEL = 5;
export function startDevelopment(s: GameState, shopId: number, id: number): Result {
  const shop = findShop(s, shopId);
  const p = findProduct(s, shopId, id);
  if (!shop || !p) return fail('Produkt nicht gefunden.');
  if (p.dev !== null) return fail('Daran arbeitest du schon.');
  if (p.level >= MAX_LEVEL) return fail('Das Produkt ist ausentwickelt.');
  if (s.cash < devCost(p)) return fail('Dein Guthaben reicht nicht.');
  spend(s, shop, 'development', devCost(p), `Entwicklung ${p.name}`);
  p.dev = 0;
  if (!s.focus) s.focus = { kind: 'product', shopId, id };
  return OK;
}
export function finishDevelopment(s: GameState, p: Product) {
  p.dev = null;
  p.level++;
  p.quality = Math.min(98, p.quality + 11);
  notify(s, 'good', `${p.name} ist jetzt Version ${p.level}`, `Qualität ${p.quality} von 100. Kunden akzeptieren damit einen höheren Preis.`);
}

export function toggleFulfillment(s: GameState, shopId: number): Result {
  const shop = findShop(s, shopId);
  if (!shop) return fail('Shop nicht gefunden.');
  shop.fulfillment = !shop.fulfillment;
  return OK;
}

function writeReview(s: GameState, shop: Shop, p: Product, order: Order) {
  const waited = (s.time - order.t) / 1440;
  const value = perceivedValue(p) / order.price;
  const score = 2.1 + p.quality / 33 + clamp((value - 1) * 2, -1.2, 0.8) - Math.max(0, waited - 1) * 0.8 + between(s, -0.7, 0.7);
  const stars = clamp(Math.round(score), 1, 5);
  const text =
    stars >= 5 ? pick(s, ['Besser als erwartet. Kaufe ich wieder.', 'Tolle Verarbeitung, kam gut verpackt an.', 'Schon das zweite Mal bestellt, wieder top.'])
    : waited > 2 ? pick(s, ['Produkt okay, aber der Versand hat ewig gedauert.', 'Musste viel zu lange warten.'])
    : value < 0.85 ? pick(s, ['Ganz nett, aber für den Preis zu teuer.', 'Gibt es anderswo günstiger.'])
    : p.quality < 50 ? pick(s, ['Erfüllt seinen Zweck, wirkt aber etwas billig.', 'Nach einer Woche schon Gebrauchsspuren.'])
    : pick(s, ['Macht, was es soll.', 'Solide, nichts zu meckern.', 'Gutes Produkt, schlichte Verpackung.']);
  shop.reviews.unshift({ id: newId(s), t: s.time, productId: p.id, author: order.customer, stars, text });
  if (shop.reviews.length > 40) shop.reviews.length = 40;
  shop.awareness = clamp(shop.awareness + (stars - 3) * (stars > 3 ? 0.3 * (1 - shop.awareness / 100) : 0.4), 0, 100);
  addReputation(s, (stars - 3) * 0.06);
}

export function shipOrder(s: GameState, shopId: number, orderId: number, viaFulfillment = false): Result {
  const shop = findShop(s, shopId);
  const order = shop?.orders.find((o) => o.id === orderId);
  const p = shop?.products.find((x) => x.id === order?.productId);
  if (!shop || !order || !p) return fail('Bestellung nicht gefunden.');
  shop.orders = shop.orders.filter((o) => o.id !== orderId);
  book(s, 'shop', order.price, `${p.name} · ${shop.name}`);
  spend(s, shop, 'shipping', SHIPPING + (viaFulfillment ? FULFILLMENT_FEE : 0), `Versand ${p.name}`);
  shop.today.orders++;
  shop.today.revenue = cents(shop.today.revenue + order.price);
  shop.today.profit = cents(shop.today.profit + order.price);
  p.sold++;
  p.revenue = cents(p.revenue + order.price);
  s.stats.ordersShipped++;
  shop.awareness = clamp(shop.awareness + 0.3 * (1 - shop.awareness / 100), 0, 100);
  if (rand(s) < 0.4) writeReview(s, shop, p, order);
  return OK;
}
export function shipAll(s: GameState, shopId: number): Result {
  const shop = findShop(s, shopId);
  if (!shop?.orders.length) return fail('Es ist nichts zu versenden.');
  for (const o of [...shop.orders]) shipOrder(s, shopId, o.id);
  return OK;
}

/** Anteil der Tagesbesucher je Stunde, abends am stärksten. Summe = 1. */
const RAW = Array.from({ length: 24 }, (_, h) => 0.15 + Math.exp(-((h - 20) ** 2) / 14) + 0.6 * Math.exp(-((h - 12) ** 2) / 10));
const SUM = RAW.reduce((a, b) => a + b, 0);
const HOURLY = RAW.map((v) => v / SUM);

export function shopHour(s: GameState) {
  for (const shop of s.shops) {
    for (const d of shop.deliveries.filter((x) => x.arrives <= s.time)) {
      const p = shop.products.find((x) => x.id === d.productId);
      if (p) {
        p.stock += d.qty;
        notify(s, 'info', 'Lieferung angekommen', `${d.qty} × ${p.name} liegen im Lager von ${shop.name}.`);
      }
    }
    shop.deliveries = shop.deliveries.filter((d) => d.arrives > s.time);

    const listed = shop.products.filter((p) => p.listed);
    if (listed.length) {
      const visitors = poisson(s, dailyVisitors(s, shop) * HOURLY[hourOf(s.time)]);
      shop.visitorsToday += visitors;
      for (const p of listed) {
        const wanted = poisson(s, visitors * variety(listed.length) * conversion(shop, p));
        const got = Math.min(wanted, p.stock);
        p.stock -= got;
        for (let i = 0; i < got; i++) {
          shop.orders.push({ id: newId(s), t: s.time, productId: p.id, customer: pick(s, CUSTOMERS), city: pick(s, CITIES), price: p.price });
        }
        if (got && p.stock === 0) notify(s, 'bad', `${p.name} ausverkauft`, `Bestell nach, sonst verliert ${shop.name} Kunden.`);
        else if (got && !shop.fulfillment) notify(s, 'money', got === 1 ? 'Neue Bestellung' : `${got} neue Bestellungen`, `${p.name} für ${p.price.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })}. Bitte versenden.`);
      }
    }
    if (shop.fulfillment) for (const o of [...shop.orders]) shipOrder(s, shop.id, o.id, true);
    for (const o of shop.orders.filter((x) => s.time - x.t > 4 * 1440)) {
      shop.orders = shop.orders.filter((x) => x.id !== o.id);
      const p = shop.products.find((x) => x.id === o.productId);
      if (p) p.stock++;
      shop.awareness = clamp(shop.awareness - 1.5, 0, 100);
      addReputation(s, -0.8);
      notify(s, 'bad', 'Bestellung storniert', `${o.customer} hat zu lange gewartet.`);
    }
  }
}

export function shopDayEnd(s: GameState, day: number) {
  for (const shop of s.shops) {
    spend(s, shop, 'platform', SHOP_DAILY, `ShopForge ${shop.name}`);
    shop.history.push({ day, visitors: shop.visitorsToday, ...shop.today });
    if (shop.history.length > 60) shop.history.shift();
    shop.visitorsToday = 0;
    shop.today = { orders: 0, revenue: 0, profit: 0 };
    shop.awareness = clamp(shop.awareness * 0.965, 2, 100);
  }
  for (const n of Object.keys(s.trends) as Niche[]) {
    s.trends[n] = clamp(s.trends[n] + (1 - s.trends[n]) * 0.06 + between(s, -0.09, 0.09), 0.6, 1.5);
  }
}

export const stockValue = (s: GameState) => cents(s.shops.reduce((sum, shop) => sum
  + shop.products.reduce((a, p) => a + p.stock * TEMPLATE[p.templateId].cost, 0)
  + shop.orders.reduce((a, o) => a + o.price, 0)
  + shop.deliveries.reduce((a, d) => a + d.cost, 0), 0));
/** Shops werden mit dem 30-fachen Tagesertrag der letzten zwei Wochen bewertet. */
export function shopValuation(shop: Shop): number {
  const recent = shop.history.slice(-14);
  if (recent.length < 3) return 0;
  return cents(Math.max(0, (recent.reduce((a, d) => a + d.profit, 0) / 14) * 30));
}
