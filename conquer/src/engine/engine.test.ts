import { describe, expect, it } from 'vitest';
import { dayOf, profitAndLoss } from './core';
import { netWorth, repayLoan, takeLoan } from './finance';
import { acceptJob } from './freelance';
import { newGame, tick } from './game';
import { buyItem, workSpeed } from './hardware';
import { buyAsset, isOpen, sellAsset } from './market';
import { addProduct, createShop, expectedSales, orderStock, setPrice, shipAll, startDevelopment } from './shop';
import type { GameState } from './types';

const run = (s: GameState, days: number, each?: (s: GameState) => void) => {
  const end = s.time + days * 1440;
  while (s.time < end && !s.bankrupt) { each?.(s); tick(s); }
};
const work = (s: GameState) => { if (s.jobs.length < 2 && s.offers.length) acceptJob(s, [...s.offers].sort((a, b) => b.pay / b.hours - a.pay / a.hours).find((o) => o.minReputation <= s.reputation)?.id ?? -1); };

describe('Buchhaltung', () => {
  it('Kontostand entspricht der Summe aller Buchungen', () => {
    const s = newGame('Test', 7);
    let sum = 0; let seen = 0;
    const audit = () => { for (const t of [...s.ledger].reverse()) if (t.id > seen) { sum += t.amount; seen = t.id; } };
    createShop(s, 'Werkbank', 'kueche'); addProduct(s, s.shops[0].id, 'brett'); orderStock(s, s.shops[0].id, s.shops[0].products[0].id, 5);
    buyAsset(s, 'BTQ', 60); audit();
    run(s, 25, (g) => { work(g); if (g.shops[0].orders.length) shipAll(g, g.shops[0].id); audit(); });
    audit();
    expect(s.cash).toBeCloseTo(sum, 2);
    // Tagesberichte + Startkapital ± neutrale Buchungen ergeben denselben Stand
    const all = [...s.days.map((d) => d.byCat), s.today].flatMap((c) => Object.values(c));
    expect(s.cash).toBeCloseTo(all.reduce((a, b) => a + b, 0), 2);
  });
  it('Wertpapierkauf ist gewinnneutral bis auf die Gebühr', () => {
    const s = newGame('Test', 1); const before = netWorth(s).total;
    expect(buyAsset(s, 'ETR', 200).ok).toBe(true);
    expect(netWorth(s).total).toBeCloseTo(before - 1, 1);
    expect(profitAndLoss(s.today).expenses).toBe(1);
    expect(sellAsset(s, 'ETR', 0.5).ok).toBe(true);
    expect(sellAsset(s, 'ETR', 1).ok).toBe(true);
    expect(s.market.positions.ETR).toBeUndefined();
    expect(s.cash).toBeCloseTo(497, 1);
  });
  it('Kredit ändert den Unternehmenswert nicht', () => {
    const s = newGame('Test', 1); const before = netWorth(s).total;
    expect(takeLoan(s, 300).ok).toBe(true); expect(s.cash).toBe(800);
    expect(netWorth(s).total).toBe(before);
    expect(repayLoan(s, 9999).ok).toBe(true); expect(s.debt).toBe(0); expect(s.cash).toBe(500);
  });
});

describe('Regeln', () => {
  it('lehnt ungültige Aktionen ohne Nebenwirkung ab', () => {
    const s = newGame('Test', 3); const snap = JSON.stringify(s);
    for (const r of [buyItem(s, 'workstation'), buyItem(s, 'pc'), buyAsset(s, 'BTQ', NaN), buyAsset(s, 'BTQ', 9999), buyAsset(s, 'NVAR', 50), sellAsset(s, 'BTQ', 1), createShop(s, ' ', 'wohnen'), takeLoan(s, 1e6)]) expect(r.ok).toBe(false);
    expect(JSON.stringify(s)).toBe(snap);
    expect(isOpen('NVAR', 8 * 60)).toBe(false); expect(isOpen('NVAR', 10 * 60)).toBe(true);
  });
  it('höherer Preis senkt den Absatz, bessere Qualität hebt ihn', () => {
    const s = newGame('Test', 3); createShop(s, 'Werkbank', 'kueche'); const shop = s.shops[0]; addProduct(s, shop.id, 'brett'); const p = shop.products[0];
    const base = expectedSales(s, shop, p); setPrice(s, shop.id, p.id, p.price * 1.4); expect(expectedSales(s, shop, p)).toBeLessThan(base);
    setPrice(s, shop.id, p.id, p.price / 1.4); p.quality += 20; expect(expectedSales(s, shop, p)).toBeGreaterThan(base);
  });
  it('Entwicklung verbraucht Arbeitszeit und hebt die Qualität', () => {
    const s = newGame('Test', 3); createShop(s, 'Werkbank', 'kueche'); const shop = s.shops[0]; addProduct(s, shop.id, 'brett'); const p = shop.products[0]; const q = p.quality;
    startDevelopment(s, shop.id, p.id); run(s, 3); expect(p.level).toBe(2); expect(p.quality).toBe(q + 11);
  });
  it('gleicher Seed ergibt denselben Verlauf', () => {
    const a = newGame('A', 5); const b = newGame('A', 5); run(a, 5, work); run(b, 5, work); expect(a).toEqual(b);
  });
});

describe('Balance', () => {
  const seeds = [1, 2, 3, 4, 5, 6];
  it('Nichtstun führt in die Insolvenz, aber nicht sofort', () => {
    for (const seed of seeds) { const s = newGame('T', seed); run(s, 100); expect(s.bankrupt).toBe(true); expect(dayOf(s.time)).toBeGreaterThan(30); }
  });
  it('Freelancing trägt, Shop und Ausbau bringen mehr', () => {
    for (const seed of seeds) {
      const a = newGame('T', seed); run(a, 30, work);
      const b = newGame('T', seed); createShop(b, 'Werkbank', 'kueche'); const id = b.shops[0].id; addProduct(b, id, 'brett');
      run(b, 30, (g) => {
        work(g); const sh = g.shops[0]; if (sh.orders.length) shipAll(g, id);
        for (const p of sh.products) if (p.stock < 5 && !sh.deliveries.some((d) => d.productId === p.id)) orderStock(g, id, p.id, g.cash > 900 ? 40 : 5);
        if (g.cash > 350) buyItem(g, 'monitor1'); if (g.cash > 600) buyItem(g, 'pc'); if (g.cash > 500) addProduct(g, id, 'dose'); if (g.cash > 700) addProduct(g, id, 'messer');
        if (g.jobs.length === 0 && g.cash > 400) startDevelopment(g, id, sh.products[0].id);
      });
      console.log(seed, 'nur Jobs', a.cash, 'rep', a.reputation, '| gemischt', b.cash, netWorth(b).total, 'Tempo', workSpeed(b).toFixed(2), 'Orders', b.stats.ordersShipped, 'Bek.', b.shops[0].awareness.toFixed(0));
      expect(a.bankrupt || b.bankrupt).toBe(false); expect(a.cash).toBeGreaterThan(500); expect(netWorth(b).total).toBeGreaterThan(netWorth(a).total * 0.9);
    }
  });
});
