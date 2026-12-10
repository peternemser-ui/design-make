/**
 * 2D invariants: every placement inside its sheet, no pairwise overlaps
 * (independent rect check below), rotation only when grain allows, kerf
 * spacing within rows, and cheapest-containing-slab selection for stone.
 */
import { describe, expect, it } from 'vitest';
import type { CutPlan, PlacedCut } from '@dm/core';
import { planCuts } from '@dm/optimize';
import { sheet, sheetCut, slab, slabCut } from './fixtures.js';

const KERF = 3.2;

interface Rect {
  x: number;
  y: number;
  alongX: number;
  alongY: number;
}

function rectOf(pc: PlacedCut): Rect {
  const req = pc.requirement;
  return {
    x: pc.x,
    y: pc.y ?? 0,
    alongX: pc.rotated ? req.finalWidth! : req.finalLength,
    alongY: pc.rotated ? req.finalLength : req.finalWidth!,
  };
}

/** Strict overlap (shared area), written independently of the library. */
function overlaps(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.alongX - 1e-6 &&
    b.x < a.x + a.alongX - 1e-6 &&
    a.y < b.y + b.alongY - 1e-6 &&
    b.y < a.y + a.alongY - 1e-6
  );
}

function assertGeometry(plan: CutPlan): void {
  for (const line of plan.lines) {
    const L = line.stock.lengthMm!;
    const W = line.stock.widthMm!;
    for (const piece of line.pieces) {
      const rects = piece.cuts.map(rectOf);
      for (const r of rects) {
        expect(r.x).toBeGreaterThanOrEqual(-1e-6);
        expect(r.y).toBeGreaterThanOrEqual(-1e-6);
        expect(r.x + r.alongX).toBeLessThanOrEqual(L + 1e-6);
        expect(r.y + r.alongY).toBeLessThanOrEqual(W + 1e-6);
      }
      for (let i = 0; i < rects.length; i++) {
        for (let j = i + 1; j < rects.length; j++) {
          expect(overlaps(rects[i]!, rects[j]!)).toBe(false);
        }
      }
      expect(piece.wasteFraction).toBeGreaterThanOrEqual(0);
      expect(piece.wasteFraction).toBeLessThan(1);
    }
  }
}

describe('sheet nesting', () => {
  it('places a bookcase worth of panels inside the sheets, overlap-free, grain respected', () => {
    const stocks = [sheet('ply-2440', 2440, 1220, 60)];
    const cuts = [
      sheetCut('side-a', 1800, 280, { grainAlongLength: true }),
      sheetCut('side-b', 1800, 280, { grainAlongLength: true }),
      sheetCut('shelf-a', 900, 280, { grainAlongLength: true }),
      sheetCut('shelf-b', 900, 280, { grainAlongLength: true }),
      sheetCut('shelf-c', 900, 280, { grainAlongLength: true }),
      sheetCut('shelf-d', 900, 280, { grainAlongLength: true }),
      sheetCut('cleat-a', 300, 200),
      sheetCut('cleat-b', 300, 200),
      sheetCut('cleat-c', 300, 200),
      sheetCut('cleat-d', 300, 200),
    ];
    const plan = planCuts(cuts, { catalog: stocks, kerfMm: KERF });

    expect(plan.unplaceable).toHaveLength(0);
    const placed = plan.lines.flatMap((l) => l.pieces.flatMap((p) => p.cuts));
    expect(placed).toHaveLength(cuts.length);
    assertGeometry(plan);
    // Rotation is only ever applied where grain does not matter.
    for (const pc of placed) {
      if (pc.rotated) expect(pc.requirement.grainAlongLength).toBeFalsy();
    }
    expect(plan.stats.totalCostUsd).toBeGreaterThanOrEqual(
      plan.stats.materialEfficiencyLowerBoundCost - 1e-6,
    );
  });

  it('rotates a cut to fit when grain allows — and refuses when it does not', () => {
    // 300×1000 on a 2440×610 sheet: unrotated needs 1000 of width (> 610),
    // rotated needs 1000 of length and 300 of width — only rotation fits.
    const stocks = [sheet('ply-narrow', 2440, 610, 30)];

    const free = planCuts([sheetCut('panel', 300, 1000)], { catalog: stocks, kerfMm: KERF });
    expect(free.unplaceable).toHaveLength(0);
    const pc = free.lines[0]!.pieces[0]!.cuts[0]!;
    expect(pc.rotated).toBe(true);
    assertGeometry(free);

    const grainLocked = planCuts(
      [sheetCut('panel', 300, 1000, { grainAlongLength: true })],
      { catalog: stocks, kerfMm: KERF },
    );
    expect(grainLocked.lines).toHaveLength(0);
    expect(grainLocked.unplaceable.map((u) => u.partId)).toEqual(['panel']);

    const neverRotate = planCuts([sheetCut('panel', 300, 1000)], {
      catalog: stocks,
      kerfMm: KERF,
      allowRotation: 'never',
    });
    expect(neverRotate.unplaceable.map((u) => u.partId)).toEqual(['panel']);
  });

  it('spaces row-mates by exactly one kerf', () => {
    const stocks = [sheet('ply-2440', 2440, 1220, 60)];
    const plan = planCuts(
      [sheetCut('a', 600, 300, { grainAlongLength: true }), sheetCut('b', 600, 300, { grainAlongLength: true })],
      { catalog: stocks, kerfMm: KERF },
    );
    const cuts = plan.lines[0]!.pieces[0]!.cuts;
    expect(cuts).toHaveLength(2);
    const ys = cuts.map((c) => c.y ?? 0).sort((a, b) => a - b);
    expect(ys[0]).toBeCloseTo(0, 6);
    expect(ys[1]).toBeCloseTo(300 + KERF, 6);
  });

  it('shares one sheet between a large cut and a small one via a second shelf', () => {
    const stocks = [sheet('ply-big', 2440, 1220, 60), sheet('ply-small', 1220, 610, 20)];
    const plan = planCuts(
      [sheetCut('big', 2000, 1000, { grainAlongLength: true }), sheetCut('small', 400, 300, { grainAlongLength: true })],
      { catalog: stocks, kerfMm: KERF },
    );
    expect(plan.unplaceable).toHaveLength(0);
    // 2000 + kerf + 400 = 2403.2 ≤ 2440 → both live on the single big sheet.
    expect(plan.lines).toHaveLength(1);
    expect(plan.lines[0]!.stock.id).toBe('ply-big');
    expect(plan.lines[0]!.pieces).toHaveLength(1);
    expect(plan.lines[0]!.pieces[0]!.cuts).toHaveLength(2);
    assertGeometry(plan);
  });
});

describe('slab placement', () => {
  const stocks = [slab('slab-small', 1200, 600, 300), slab('slab-big', 2400, 1200, 900)];

  it('buys the cheapest slab that contains each cut', () => {
    const plan = planCuts([slabCut('vanity', 1000, 500)], { catalog: stocks });
    expect(plan.unplaceable).toHaveLength(0);
    expect(plan.lines[0]!.stock.id).toBe('slab-small');
    const piece = plan.lines[0]!.pieces[0]!;
    expect(piece.wasteFraction).toBeCloseTo(1 - (1000 * 500) / (1200 * 600), 6);
  });

  it('steps up to the bigger slab when the small one cannot contain the cut', () => {
    const plan = planCuts([slabCut('counter', 1400, 700)], { catalog: stocks });
    expect(plan.lines[0]!.stock.id).toBe('slab-big');
  });

  it('rotates into a slab when only the swapped orientation fits', () => {
    const plan = planCuts([slabCut('runner', 500, 1300)], { catalog: stocks });
    expect(plan.unplaceable).toHaveLength(0);
    expect(plan.lines[0]!.stock.id).toBe('slab-big');
    expect(plan.lines[0]!.pieces[0]!.cuts[0]!.rotated).toBe(true);
  });

  it('routes a slab cut no stock can contain to unplaceable', () => {
    const plan = planCuts([slabCut('mega', 2600, 500)], { catalog: stocks });
    expect(plan.lines).toHaveLength(0);
    expect(plan.unplaceable.map((u) => u.partId)).toEqual(['mega']);
  });
});
