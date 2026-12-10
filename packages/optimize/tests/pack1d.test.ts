/**
 * 1D accounting invariants: kerf exactness (cuts + kerf×(n−1) + waste =
 * stock length on every purchased stick), placement offsets, cheapest-SKU
 * selection, and the greedy path used beyond the exact-search gate.
 */
import { describe, expect, it } from 'vitest';
import { planCuts } from '@dm/optimize';
import { lin, stick } from './fixtures.js';

const KERF = 3.2;

describe('kerf exactness', () => {
  it('sums cuts + kerf between adjacent cuts + waste to exactly the stock length, per piece', () => {
    const stocks = [stick('s-2440', 2440, 8)];
    const cuts = [lin('a', 900), lin('b', 800), lin('c', 600), lin('d', 450), lin('e', 300)];
    const plan = planCuts(cuts, { catalog: stocks, kerfMm: KERF });

    expect(plan.unplaceable).toHaveLength(0);
    let total = 0;
    for (const line of plan.lines) {
      const stockLen = line.stock.lengthMm!;
      for (const piece of line.pieces) {
        const cutSum = piece.cuts.reduce((s, pc) => s + pc.requirement.finalLength, 0);
        const kerfSum = KERF * (piece.cuts.length - 1);
        const waste = piece.wasteFraction * stockLen;
        expect(cutSum + kerfSum + waste).toBeCloseTo(stockLen, 6);
        total += piece.cuts.length;
      }
    }
    expect(total).toBe(cuts.length);
  });

  it('places cuts at cumulative offsets with one kerf between neighbours and none after the last', () => {
    const stocks = [stick('s-2440', 2440, 8)];
    const plan = planCuts([lin('a', 900), lin('b', 800), lin('c', 600)], {
      catalog: stocks,
      kerfMm: KERF,
    });
    const piece = plan.lines[0]!.pieces[0]!;
    expect(piece.cuts[0]!.x).toBe(0);
    for (let i = 1; i < piece.cuts.length; i++) {
      const prev = piece.cuts[i - 1]!;
      expect(piece.cuts[i]!.x).toBeCloseTo(prev.x + prev.requirement.finalLength + KERF, 6);
    }
    // Last cut must end within the stick without demanding a trailing kerf.
    const last = piece.cuts[piece.cuts.length - 1]!;
    expect(last.x + last.requirement.finalLength).toBeLessThanOrEqual(2440 + 1e-6);
  });
});

describe('SKU selection', () => {
  it('buys the cheapest stick that covers the piece, not the longest', () => {
    const stocks = [stick('s-long', 2440, 9), stick('s-short', 610, 3)];
    const plan = planCuts([lin('small', 400)], { catalog: stocks, kerfMm: KERF });
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0]!.stock.id).toBe('s-short');
    expect(plan.stats.totalCostUsd).toBeCloseTo(3, 6);
  });
});

describe('greedy path (beyond the ≤12-cut exact gate)', () => {
  it('packs 13 identical cuts four to a stick', () => {
    // 4 × 500 + 3 kerfs = 2009.6 ≤ 2440; five would need 2512.8 — impossible.
    const stocks = [stick('s-2440', 2440, 8)];
    const cuts = Array.from({ length: 13 }, (_, i) => lin(`p${String(i).padStart(2, '0')}`, 500));
    const plan = planCuts(cuts, { catalog: stocks, kerfMm: KERF });

    expect(plan.unplaceable).toHaveLength(0);
    const pieces = plan.lines.flatMap((l) => l.pieces);
    expect(pieces).toHaveLength(4);
    expect(plan.stats.totalCostUsd).toBeCloseTo(32, 6);
    const sizes = pieces.map((p) => p.cuts.length).sort((a, b) => b - a);
    expect(sizes).toEqual([4, 4, 4, 1]);
    // Kerf exactness holds on the greedy path too.
    for (const piece of pieces) {
      const cutSum = piece.cuts.reduce((s, pc) => s + pc.requirement.finalLength, 0);
      expect(cutSum + KERF * (piece.cuts.length - 1) + piece.wasteFraction * 2440).toBeCloseTo(
        2440,
        6,
      );
    }
  });
});
