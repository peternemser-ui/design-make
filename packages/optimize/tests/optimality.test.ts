/**
 * Brute-force cost-optimality: planCuts must match an INDEPENDENT exhaustive
 * enumerator on small instances (≤6 cuts, ≤3 stock options). The enumerator
 * below shares no code with the library — it walks every set partition of
 * the cuts, prices each block at the cheapest covering SKU, and keeps the
 * global minimum.
 */
import { describe, expect, it } from 'vitest';
import type { StockItem } from '@dm/core';
import { planCuts } from '@dm/optimize';
import { lcg, lin, round2, stick } from './fixtures.js';

interface Option {
  len: number;
  price: number;
}

/** Every set partition of `items` (Bell(6) = 203 for the largest instances here). */
function* partitions<T>(items: T[]): Generator<T[][]> {
  if (items.length === 0) {
    yield [];
    return;
  }
  const first = items[0]!;
  const rest = items.slice(1);
  for (const p of partitions(rest)) {
    for (let i = 0; i < p.length; i++) {
      yield [...p.slice(0, i), [first, ...p[i]!], ...p.slice(i + 1)];
    }
    yield [[first], ...p];
  }
}

/** Minimum achievable purchase cost, or Infinity when some block fits no SKU. */
function exhaustiveBestCost(lengths: number[], options: Option[], kerf: number): number {
  let best = Infinity;
  for (const partition of partitions(lengths)) {
    let cost = 0;
    let feasible = true;
    for (const block of partition) {
      const used = block.reduce((s, l) => s + l, 0) + kerf * (block.length - 1);
      let cheapest = Infinity;
      for (const o of options) {
        if (o.len >= used - 1e-6 && o.price < cheapest) cheapest = o.price;
      }
      if (!Number.isFinite(cheapest)) {
        feasible = false;
        break;
      }
      cost += cheapest;
    }
    if (feasible && cost < best) best = cost;
  }
  return best;
}

function check(lengths: number[], stocks: StockItem[], kerf: number): void {
  const cuts = lengths.map((l, i) => lin(`p${String(i).padStart(2, '0')}`, l));
  const plan = planCuts(cuts, { catalog: stocks, kerfMm: kerf });
  const best = exhaustiveBestCost(
    lengths,
    stocks.map((s) => ({ len: s.lengthMm!, price: s.priceUsd })),
    kerf,
  );

  expect(plan.unplaceable).toHaveLength(0);
  expect(plan.stats.totalCostUsd).toBeCloseTo(best, 6);

  // Conservation: every cut placed exactly once.
  const placed = plan.lines.flatMap((l) => l.pieces.flatMap((p) => p.cuts));
  expect(placed).toHaveLength(lengths.length);
  const ids = new Set(placed.map((pc) => `${pc.requirement.partId}#${pc.requirement.copyIndex}`));
  expect(ids.size).toBe(lengths.length);

  // Waste ≥ 0 and total cost ≥ the documented lower bound.
  for (const line of plan.lines) {
    for (const piece of line.pieces) {
      expect(piece.wasteFraction).toBeGreaterThanOrEqual(0);
      expect(piece.wasteFraction).toBeLessThan(1);
    }
  }
  expect(plan.stats.totalCostUsd).toBeGreaterThanOrEqual(
    plan.stats.materialEfficiencyLowerBoundCost - 1e-6,
  );
}

describe('planCuts 1D cost-optimality vs exhaustive enumeration', () => {
  it('beats plain FFD on the classic counterexample (kerf 0, one SKU)', () => {
    // FFD at cap 1000 yields 3 sticks: [500,400],[400,300,200],[200].
    // Optimal is 2: [500,300,200],[400,400,200] — the exact search must find it.
    const stocks = [stick('s-1000', 1000, 7)];
    const lengths = [500, 400, 400, 300, 200, 200];
    check(lengths, stocks, 0);
    const plan = planCuts(
      lengths.map((l, i) => lin(`p${i}`, l)),
      { catalog: stocks, kerfMm: 0 },
    );
    expect(plan.stats.totalCostUsd).toBeCloseTo(14, 6);
  });

  it('solves kerf-sensitive pairing (two 1200s share one 2440 stick)', () => {
    // 1200 + 3.2 + 1200 = 2403.2 ≤ 2440 → one stick is optimal.
    const stocks = [stick('s-2440', 2440, 5)];
    check([1200, 1200], stocks, 3.2);
    const plan = planCuts([lin('a', 1200), lin('b', 1200)], { catalog: stocks, kerfMm: 3.2 });
    expect(plan.stats.totalCostUsd).toBeCloseTo(5, 6);
    expect(plan.lines[0]!.pieces).toHaveLength(1);
  });

  it('mixes SKU lengths when that is cheaper', () => {
    const stocks = [stick('s-1830', 1830, 4), stick('s-2440', 2440, 5), stick('s-3660', 3660, 9)];
    check([1000, 600, 500, 1700, 300], stocks, 3.2);
  });

  it('matches the enumerator across a seeded sweep of random instances', () => {
    const rnd = lcg(0xc0ffee);
    for (let t = 0; t < 30; t++) {
      const n = 3 + Math.floor(rnd() * 4); // 3..6 cuts
      const lengths = Array.from({ length: n }, () => 200 + Math.round(rnd() * 1000));
      const optionCount = 2 + Math.floor(rnd() * 2); // 2..3 SKUs
      const pool = [
        stick('s-a', 1830, round2(2 + rnd() * 10)),
        stick('s-b', 2440, round2(3 + rnd() * 12)),
        stick('s-c', 3660, round2(4 + rnd() * 15)),
      ];
      check(lengths, pool.slice(0, optionCount), 3.2);
    }
  });
});
