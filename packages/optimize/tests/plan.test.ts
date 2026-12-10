/**
 * Plan-level guarantees: SKU sourcing flips with prices, determinism of the
 * whole plan (including hashValue(lines)), grouping discipline, and loud
 * routing of unplaceable requirements.
 */
import { describe, expect, it } from 'vitest';
import { planCuts } from '@dm/optimize';
import { lin, sheet, sheetCut, slab, slabCut, stick } from './fixtures.js';

describe('stock sourcing picks the cheaper combination', () => {
  // Two 1700 mm cuts: one 12 ft stick holds both (1700+3.2+1700 = 3403.2 ≤ 3660),
  // or each goes on its own 8 ft stick.
  const cuts = () => [lin('rail-a', 1700), lin('rail-b', 1700)];

  it('buys two 8 ft sticks when that is cheaper than one 12 ft', () => {
    const stocks = [stick('s8', 2440, 4), stick('s12', 3660, 9)];
    const plan = planCuts(cuts(), { catalog: stocks });
    expect(plan.unplaceable).toHaveLength(0);
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0]!.stock.id).toBe('s8');
    expect(plan.lines[0]!.pieces).toHaveLength(2);
    expect(plan.stats.totalCostUsd).toBeCloseTo(8, 6);
  });

  it('buys one 12 ft stick when the prices flip', () => {
    const stocks = [stick('s8', 2440, 6), stick('s12', 3660, 9)];
    const plan = planCuts(cuts(), { catalog: stocks });
    expect(plan.unplaceable).toHaveLength(0);
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0]!.stock.id).toBe('s12');
    expect(plan.lines[0]!.pieces).toHaveLength(1);
    expect(plan.lines[0]!.pieces[0]!.cuts).toHaveLength(2);
    expect(plan.stats.totalCostUsd).toBeCloseTo(9, 6);
  });
});

describe('determinism', () => {
  const catalog = [
    stick('s8', 2440, 4),
    stick('s12', 3660, 9),
    stick('s-narrow', 2440, 3, { sectionA: 38, sectionB: 19 }),
    sheet('ply', 2440, 1220, 60),
    slab('marble', 1200, 600, 300),
  ];
  const mixedCuts = () => [
    lin('rail-a', 1700),
    lin('rail-b', 1700),
    lin('slat-a', 500, { sectionA: 38, sectionB: 19 }),
    lin('slat-b', 700, { sectionA: 38, sectionB: 19 }),
    sheetCut('panel-a', 900, 400, { grainAlongLength: true }),
    sheetCut('panel-b', 600, 300),
    slabCut('top', 1000, 500),
  ];

  it('produces the identical plan and hash on repeated runs', () => {
    const a = planCuts(mixedCuts(), { catalog });
    const b = planCuts(mixedCuts(), { catalog });
    expect(a.stats.deterministicHash).toBe(b.stats.deterministicHash);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('is independent of input cut order', () => {
    const a = planCuts(mixedCuts(), { catalog });
    const b = planCuts(mixedCuts().reverse(), { catalog });
    expect(a.stats.deterministicHash).toBe(b.stats.deterministicHash);
    expect(JSON.stringify(a.lines)).toBe(JSON.stringify(b.lines));
  });

  it('keeps sections and materials in separate groups (no shared sticks)', () => {
    const plan = planCuts(mixedCuts(), { catalog });
    for (const line of plan.lines) {
      for (const piece of line.pieces) {
        for (const pc of piece.cuts) {
          if (line.stock.form === 'linear') {
            // Every cut on a stick matches that stick's section.
            expect(Math.abs((pc.requirement.sectionA ?? 0) - (line.stock.sectionA ?? 0))).toBeLessThanOrEqual(1.5);
          }
          expect(pc.requirement.material.species).toBe(line.stock.material!.species);
        }
      }
    }
  });

  it('uses the default 3.2 mm kerf and hashes an empty plan stably', () => {
    const a = planCuts([]);
    const b = planCuts([]);
    expect(a.stats.kerfMm).toBe(3.2);
    expect(a.lines).toHaveLength(0);
    expect(a.stats.totalCostUsd).toBe(0);
    expect(a.stats.totalWasteFraction).toBe(0);
    expect(a.stats.deterministicHash).toBe(b.stats.deterministicHash);
  });
});

describe('unplaceable routing — never silent', () => {
  it('routes a 3000 mm cut to unplaceable when the longest stock is 2440 mm', () => {
    const stocks = [stick('s8', 2440, 4)];
    const plan = planCuts([lin('giant', 3000)], { catalog: stocks });
    expect(plan.lines).toHaveLength(0);
    expect(plan.stats.totalCostUsd).toBe(0);
    expect(plan.unplaceable.map((u) => u.partId)).toEqual(['giant']);
  });

  it('still places what it can around an unplaceable cut', () => {
    const stocks = [stick('s8', 2440, 4)];
    const plan = planCuts([lin('giant', 3000), lin('ok', 800)], { catalog: stocks });
    const placed = plan.lines.flatMap((l) => l.pieces.flatMap((p) => p.cuts));
    expect(placed.map((pc) => pc.requirement.partId)).toEqual(['ok']);
    expect(plan.unplaceable.map((u) => u.partId)).toEqual(['giant']);
    // Conservation: placed + unplaceable = input.
    expect(placed.length + plan.unplaceable.length).toBe(2);
  });

  it('routes everything to unplaceable when no stock matches the material at all', () => {
    const plan = planCuts([lin('lonely', 500)], { catalog: [] });
    expect(plan.lines).toHaveLength(0);
    expect(plan.unplaceable.map((u) => u.partId)).toEqual(['lonely']);
  });
});
