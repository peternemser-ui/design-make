/**
 * Shopping list: aggregation of purchased stock + hardware packs, the
 * fewest-retailers-then-cheapest assignment, search URLs, and totals.
 * Plans are hand-built literals so this file exercises shoppingList alone.
 */
import { describe, expect, it } from 'vitest';
import type { CutPlan, PurchaseLine, StockItem } from '@dm/core';
import { shoppingList } from '@dm/optimize';
import { stick } from './fixtures.js';

function planOf(lines: PurchaseLine[]): CutPlan {
  return {
    lines,
    unplaceable: [],
    stats: {
      totalCostUsd: 0,
      totalWasteFraction: 0,
      materialEfficiencyLowerBoundCost: 0,
      kerfMm: 3.2,
      deterministicHash: 'test',
    },
  };
}

function lineOf(stock: StockItem, units: number): PurchaseLine {
  return {
    stock,
    pieces: Array.from({ length: units }, () => ({ cuts: [], wasteFraction: 0 })),
  };
}

function hardwareItem(id: string, priceUsd: number, over: Partial<StockItem> = {}): StockItem {
  return {
    id,
    name: `test hardware ${id}`,
    form: 'hardware',
    priceUsd,
    availability: ['home-depot', 'ace'],
    searchQuery: `wood screws ${id}`,
    ...over,
  };
}

describe('shoppingList', () => {
  it('aggregates stock units and rounds hardware up to whole packs at one retailer', () => {
    const a = stick('pine-a', 2440, 5, { availability: ['home-depot', 'amazon'] });
    const b = stick('pine-b', 3660, 9, { availability: ['home-depot'] });
    const screws = hardwareItem('screw-box', 8, { packQty: 100 });
    const list = shoppingList(planOf([lineOf(a, 2), lineOf(b, 1)]), [{ catalogId: 'screw-box', qty: 250 }], {
      catalog: [screws],
    });

    // One store covers everything → exactly one group.
    expect(list.byRetailer).toHaveLength(1);
    const group = list.byRetailer[0]!;
    expect(group.retailer.id).toBe('home-depot');
    expect(group.items.map((i) => [i.stock.id, i.qty])).toEqual([
      ['pine-a', 2],
      ['pine-b', 1],
      ['screw-box', 3], // 250 screws / 100 per box → 3 boxes
    ]);
    expect(group.subtotalUsd).toBeCloseTo(2 * 5 + 9 + 3 * 8, 6);
    expect(list.totalUsd).toBeCloseTo(group.subtotalUsd, 6);
  });

  it('prefers one shared retailer over per-item favourites', () => {
    const x = stick('x', 2440, 5, { availability: ['amazon'] });
    const y = stick('y', 2440, 5, { availability: ['amazon'] });
    const z = stick('z', 2440, 5, { availability: ['home-depot', 'amazon'] });
    const list = shoppingList(planOf([lineOf(x, 1), lineOf(y, 1), lineOf(z, 1)]), []);
    expect(list.byRetailer).toHaveLength(1);
    expect(list.byRetailer[0]!.retailer.id).toBe('amazon');
    expect(list.byRetailer[0]!.items).toHaveLength(3);
  });

  it('splits across two retailers only when forced, in sorted order', () => {
    const x = stick('x', 2440, 5, { availability: ['amazon'] });
    const y = stick('y', 2440, 7, { availability: ['lowes'] });
    const list = shoppingList(planOf([lineOf(x, 1), lineOf(y, 2)]), []);
    expect(list.byRetailer.map((g) => g.retailer.id)).toEqual(['amazon', 'lowes']);
    expect(list.totalUsd).toBeCloseTo(5 + 14, 6);
  });

  it('builds search urls from the retailer template and leaves local stores without one', () => {
    const a = stick('pine-a', 2440, 5, { availability: ['home-depot'] });
    const local = stick('odd-stick', 2440, 4, { availability: ['local-hardware'] });
    const list = shoppingList(planOf([lineOf(a, 1), lineOf(local, 1)]), []);

    const flat = list.byRetailer.flatMap((g) => g.items.map((i) => ({ rid: g.retailer.id, ...i })));
    const hd = flat.find((i) => i.stock.id === 'pine-a')!;
    expect(hd.rid).toBe('home-depot');
    expect(hd.searchUrl).toBeDefined();
    expect(hd.searchUrl!.startsWith('https://www.homedepot.com/s/')).toBe(true);

    const loc = flat.find((i) => i.stock.id === 'odd-stick')!;
    expect(loc.rid).toBe('local-hardware');
    expect(loc.searchUrl).toBeUndefined();
  });

  it('treats missing packQty as single-unit packs', () => {
    const bolt = hardwareItem('bolt', 1.5);
    const list = shoppingList(planOf([]), [{ catalogId: 'bolt', qty: 7 }], { catalog: [bolt] });
    expect(list.byRetailer[0]!.items[0]!.qty).toBe(7);
    expect(list.totalUsd).toBeCloseTo(10.5, 6);
  });

  it('throws loudly on an unknown hardware catalog id', () => {
    expect(() => shoppingList(planOf([]), [{ catalogId: 'no-such-part', qty: 1 }], { catalog: [] })).toThrow(
      /unknown hardware catalog id/,
    );
  });

  it('returns an empty list for an empty plan', () => {
    const list = shoppingList(planOf([]), []);
    expect(list.byRetailer).toEqual([]);
    expect(list.totalUsd).toBe(0);
  });

  it('is deterministic: identical inputs give identical output', () => {
    const a = stick('pine-a', 2440, 5, { availability: ['home-depot', 'amazon'] });
    const screws = hardwareItem('screw-box', 8, { packQty: 100 });
    const run = () =>
      shoppingList(planOf([lineOf(a, 2)]), [{ catalogId: 'screw-box', qty: 150 }], { catalog: [screws] });
    expect(JSON.stringify(run())).toBe(JSON.stringify(run()));
  });
});
