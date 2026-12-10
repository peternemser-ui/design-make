import { describe, expect, it } from 'vitest';
import { assemblyBounds, assemblyMass, footprint, partMass } from '@dm/geometry';
import { designOf, partOf, tr } from './helpers.js';
import type { PartInstance } from '@dm/core';

/** A four-legged table: rod legs at (±200, 0, ±200) plus a centred 500×500 top. */
function symmetricTable(): { legs: PartInstance; top: PartInstance } {
  const legs = partOf(
    { kind: 'rod', diameter: 40, length: 700 },
    {
      id: 'leg',
      qty: 4,
      transform: tr(-200, 0, -200),
      copyTransforms: [tr(200, 0, -200), tr(-200, 0, 200), tr(200, 0, 200)],
    },
  );
  // Board local frame starts at its min corner, so centring needs −250 offsets.
  const top = partOf(
    { kind: 'board', length: 500, width: 500, thickness: 25 },
    { id: 'top', transform: tr(-250, 700, -250) },
  );
  return { legs, top };
}

describe('assemblyMass', () => {
  it('CoM of a symmetric assembly lands on the axis of symmetry', () => {
    const { legs, top } = symmetricTable();
    const { totalKg, centerOfMass } = assemblyMass(designOf([legs, top]));
    expect(centerOfMass.x).toBeCloseTo(0, 9);
    expect(centerOfMass.z).toBeCloseTo(0, 9);
    expect(totalKg).toBeCloseTo(4 * partMass(legs) + partMass(top), 9);
    // Legs centre at y=350, top at y=712.5 — the blend must land between.
    const ml = partMass(legs);
    const mt = partMass(top);
    expect(centerOfMass.y).toBeCloseTo((4 * ml * 350 + mt * 712.5) / (4 * ml + mt), 9);
  });

  it('CoM shifts correctly for an offset copy', () => {
    const board = partOf(
      { kind: 'board', length: 100, width: 50, thickness: 20 },
      { qty: 2, copyTransforms: [tr(1000, 0, 0)] },
    );
    const { totalKg, centerOfMass } = assemblyMass(designOf([board]));
    // Local CoM (50, 10, 25); copies at x=0 and x=1000 → blended x = 550.
    expect(centerOfMass.x).toBeCloseTo(550, 9);
    expect(centerOfMass.y).toBeCloseTo(10, 9);
    expect(centerOfMass.z).toBeCloseTo(25, 9);
    expect(totalKg).toBeCloseTo(2 * partMass(board), 12);
  });

  it('rotation moves the CoM contribution, not just the AABB', () => {
    // 100-long board rotated 90° about Z: its centre (50,10,25) maps to (−10,50,25).
    const board = partOf(
      { kind: 'board', length: 100, width: 50, thickness: 20 },
      { transform: tr(0, 0, 0, 0, 0, 90) },
    );
    const { centerOfMass } = assemblyMass(designOf([board]));
    expect(centerOfMass.x).toBeCloseTo(-10, 9);
    expect(centerOfMass.y).toBeCloseTo(50, 9);
    expect(centerOfMass.z).toBeCloseTo(25, 9);
  });
});

describe('assemblyBounds', () => {
  it('bounds a translated rod', () => {
    const rod = partOf({ kind: 'rod', diameter: 20, length: 100 }, { transform: tr(5, 7, 9) });
    const b = assemblyBounds(designOf([rod]));
    expect(b.min.x).toBeCloseTo(-5, 9);
    expect(b.min.y).toBeCloseTo(7, 9);
    expect(b.min.z).toBeCloseTo(-1, 9);
    expect(b.max.x).toBeCloseTo(15, 9);
    expect(b.max.y).toBeCloseTo(107, 9);
    expect(b.max.z).toBeCloseTo(19, 9);
  });

  it('bounds under 90° rotation about Z swap the right extents', () => {
    const board = partOf(
      { kind: 'board', length: 100, width: 50, thickness: 20 },
      { transform: tr(0, 0, 0, 0, 0, 90) },
    );
    const b = assemblyBounds(designOf([board]));
    // Local x∈[0,100] maps to y; local y∈[0,20] maps to −x.
    expect(b.min.x).toBeCloseTo(-20, 9);
    expect(b.max.x).toBeCloseTo(0, 9);
    expect(b.min.y).toBeCloseTo(0, 9);
    expect(b.max.y).toBeCloseTo(100, 9);
    expect(b.min.z).toBeCloseTo(0, 9);
    expect(b.max.z).toBeCloseTo(50, 9);
  });

  it('covers every copy of a multi-copy part', () => {
    const { legs, top } = symmetricTable();
    const b = assemblyBounds(designOf([legs, top]));
    expect(b.min.x).toBeCloseTo(-250, 9);
    expect(b.max.x).toBeCloseTo(250, 9);
    expect(b.min.y).toBeCloseTo(0, 9);
    expect(b.max.y).toBeCloseTo(725, 9);
  });
});

describe('footprint', () => {
  it('picks only floor-touching parts', () => {
    const legs = partOf(
      { kind: 'rod', diameter: 40, length: 700 },
      {
        id: 'leg',
        qty: 4,
        transform: tr(-180, 0, -180),
        copyTransforms: [tr(180, 0, -180), tr(-180, 0, 180), tr(180, 0, 180)],
      },
    );
    const top = partOf(
      { kind: 'board', length: 500, width: 500, thickness: 25 },
      { id: 'top', transform: tr(-250, 700, -250) },
    );
    const f = footprint(designOf([legs, top]));
    // The wider top is 700 mm up and must not widen the support polygon.
    expect(f.minX).toBeCloseTo(-200, 9);
    expect(f.maxX).toBeCloseTo(200, 9);
    expect(f.minZ).toBeCloseTo(-200, 9);
    expect(f.maxZ).toBeCloseTo(200, 9);
  });

  it('judges copies individually — a raised copy is excluded', () => {
    const board = partOf(
      { kind: 'board', length: 100, width: 50, thickness: 20 },
      { qty: 2, copyTransforms: [tr(1000, 500, 0)] },
    );
    const f = footprint(designOf([board]));
    expect(f.maxX).toBeCloseTo(100, 9);
  });

  it('includes parts within the 2 mm floor tolerance', () => {
    const a = partOf({ kind: 'board', length: 100, width: 50, thickness: 20 }, { id: 'a' });
    const b = partOf(
      { kind: 'board', length: 100, width: 50, thickness: 20 },
      { id: 'b', transform: tr(500, 1.5, 0) },
    );
    const f = footprint(designOf([a, b]));
    expect(f.maxX).toBeCloseTo(600, 9);
  });
});
