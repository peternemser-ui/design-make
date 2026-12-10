import { describe, expect, it } from 'vitest';
import type { CutPlan, Design, StockItem } from '@dm/core';
import { costReport } from '@dm/export';

const design: Design = {
  schemaVersion: 1,
  id: 'oiled-shelf',
  meta: { name: 'Oiled shelf' },
  units: 'mm',
  parts: [
    {
      id: 'shelf',
      name: 'Shelf',
      role: 'shelf',
      material: { class: 'solid-wood', species: 'red-oak' },
      finish: 'danish-oil',
      solid: { kind: 'board', length: 800, width: 140, thickness: 19 },
      transform: { position: { x: 0, y: 9.5, z: 0 }, rotation: { rx: 0, ry: 0, rz: 0 } },
    },
    {
      id: 'stem',
      name: 'Turned stem',
      role: 'stem',
      material: { class: 'solid-wood', species: 'red-oak' },
      solid: { kind: 'turned', length: 300, profile: [{ y: 0, radius: 20 }, { y: 300, radius: 14 }] },
      transform: { position: { x: 0, y: 169, z: 0 }, rotation: { rx: 0, ry: 0, rz: 0 } },
    },
  ],
  joints: [{ id: 'shelf-stem', kind: 'dowel', a: { partId: 'shelf' }, b: { partId: 'stem' }, fastenerCount: 2 }],
};

const oakBoard: StockItem = {
  id: 'oak-1x6-96',
  name: 'Red oak 1x6 x 8 ft',
  form: 'linear',
  material: { class: 'solid-wood', species: 'red-oak' },
  lengthMm: 2438,
  sectionA: 140,
  sectionB: 19,
  thicknessMm: 19,
  priceUsd: 32.84,
  availability: ['home-depot'],
  searchQuery: '1x6x96 red oak',
};

const plan: CutPlan = {
  lines: [
    {
      stock: oakBoard,
      pieces: [
        {
          cuts: [
            {
              requirement: { partId: 'shelf', copyIndex: 0, material: { class: 'solid-wood', species: 'red-oak' }, form: 'linear', finalLength: 800, thickness: 19, sectionA: 140, sectionB: 19 },
              x: 0,
            },
          ],
          wasteFraction: 0.67,
        },
      ],
    },
  ],
  unplaceable: [],
  stats: {
    totalCostUsd: 32.84,
    totalWasteFraction: 0.67,
    materialEfficiencyLowerBoundCost: 10.78,
    kerfMm: 3.2,
    deterministicHash: 'deadbeef',
  },
};

describe('costReport', () => {
  const hardwareBom = [{ catalogId: 'dowel-pins-8mm', qty: 2, forJoints: ['shelf-stem'] }];
  const report = costReport(design, plan, hardwareBom);

  it('totals equal the sum of the breakdown lines', () => {
    const lineSum = report.breakdown.reduce((s, l) => s + l.usd, 0);
    expect(report.totalUsd).toBeCloseTo(lineSum, 6);
  });

  it('total equals the sum of the four buckets', () => {
    expect(report.totalUsd).toBeCloseTo(report.materialsUsd + report.hardwareUsd + report.finishUsd + report.fabricationEstimateUsd, 6);
  });

  it('takes the materials bucket from the plan stats', () => {
    expect(report.materialsUsd).toBeCloseTo(plan.stats.totalCostUsd, 2);
  });

  it('prices the finish from surface area and the turned part as fabrication', () => {
    expect(report.finishUsd).toBeGreaterThan(0);
    expect(report.fabricationEstimateUsd).toBeGreaterThan(0);
    expect(report.breakdown.some((l) => l.label.startsWith('Finish —'))).toBe(true);
    expect(report.breakdown.some((l) => l.label.startsWith('Fabrication — Turned stem'))).toBe(true);
  });

  it('sorts the breakdown largest-first and reports a positive weight', () => {
    for (let i = 1; i < report.breakdown.length; i++) {
      const prev = report.breakdown[i - 1];
      const curr = report.breakdown[i];
      expect((prev?.usd ?? 0) >= (curr?.usd ?? 0)).toBe(true);
    }
    expect(report.weightKg).toBeGreaterThan(0);
  });
});
