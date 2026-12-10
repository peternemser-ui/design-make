/**
 * Design → CutRequirement expansion: qty copies with copyIndex, the solid→
 * form mapping, and RFQ routing for custom / turned / extrusion parts and
 * boards whose cross-section no stock offers (glue-up territory).
 */
import { describe, expect, it } from 'vitest';
import type { Design, PartInstance, Transform } from '@dm/core';
import { IDENTITY_TRANSFORM, validateDesign } from '@dm/core';
import { cutRequirements } from '@dm/optimize';
import { sheet, slab, stick } from './fixtures.js';

const T: Transform = IDENTITY_TRANSFORM;

function part(p: Partial<PartInstance> & Pick<PartInstance, 'id' | 'name' | 'material' | 'solid'>): PartInstance {
  return { transform: T, ...p };
}

const design: Design = {
  schemaVersion: 1,
  id: 'req-fixture',
  meta: { name: 'Requirements fixture' },
  units: 'mm',
  parts: [
    part({
      id: 'leg',
      name: 'Leg',
      material: { class: 'solid-wood', species: 'pine-select' },
      solid: { kind: 'board', length: 700, width: 89, thickness: 38 },
      qty: 4,
      copyTransforms: [T, T, T],
    }),
    part({
      id: 'wide-top',
      name: 'Wide top (glue-up)',
      material: { class: 'solid-wood', species: 'pine-select' },
      solid: { kind: 'board', length: 1200, width: 500, thickness: 19 },
    }),
    part({
      id: 'shelf',
      name: 'Shelf',
      material: { class: 'sheet-good', species: 'baltic-birch-ply' },
      solid: { kind: 'panel', length: 800, width: 280, thickness: 18, grainMatters: true },
    }),
    part({
      id: 'back',
      name: 'Back panel',
      material: { class: 'sheet-good', species: 'baltic-birch-ply' },
      solid: { kind: 'panel', length: 600, width: 400, thickness: 18 },
    }),
    part({
      id: 'stone-top',
      name: 'Stone top',
      material: { class: 'stone', species: 'marble' },
      solid: { kind: 'slab', length: 1100, width: 550, thickness: 30 },
    }),
    part({
      id: 'stem',
      name: 'Turned stem',
      material: { class: 'solid-wood', species: 'maple' },
      solid: {
        kind: 'turned',
        length: 400,
        profile: [
          { y: 0, radius: 30 },
          { y: 400, radius: 18 },
        ],
        boreDiameter: 10,
      },
    }),
    part({
      id: 'bracket',
      name: 'CNC bracket',
      material: { class: 'metal-steel', species: 'mild-steel' },
      solid: {
        kind: 'extrusion',
        outline: [
          { x: 0, z: 0 },
          { x: 80, z: 0 },
          { x: 0, z: 80 },
        ],
        depth: 6,
      },
    }),
    part({
      id: 'dowel',
      name: 'Dowel',
      material: { class: 'solid-wood', species: 'red-oak' },
      solid: { kind: 'rod', diameter: 20, length: 300 },
    }),
    part({
      id: 'pipe',
      name: 'Lamp pipe',
      material: { class: 'metal-steel', species: 'mild-steel' },
      solid: { kind: 'tube', outerDiameter: 25, wallThickness: 1.5, length: 400 },
    }),
    part({
      id: 'frame-rail',
      name: 'Frame rail',
      material: { class: 'metal-steel', species: 'mild-steel' },
      solid: { kind: 'profile', profile: 'square-tube', a: 25, b: 25, wallThickness: 1.6, length: 700 },
    }),
    part({
      id: 'custom-base',
      name: 'Custom stone base',
      material: { class: 'stone', species: 'granite' },
      solid: { kind: 'slab', length: 300, width: 300, thickness: 40 },
      custom: true,
    }),
  ],
  joints: [],
};

// Only board sections are probed against the catalog; one matching stick for
// the legs is enough (the 500-wide board must find nothing).
const catalog = [
  stick('pine-2x4', 2440, 5, { sectionA: 89, sectionB: 38 }),
  sheet('ply-sheet', 2440, 1220, 60),
  slab('marble-slab', 1200, 600, 300),
];

describe('cutRequirements', () => {
  const { cuts, rfqCandidates } = cutRequirements(design, catalog);

  it('starts from a validateDesign-clean fixture', () => {
    expect(validateDesign(design).ok).toBe(true);
  });

  it('expands qty into per-copy requirements with copyIndex 0..qty-1', () => {
    const legs = cuts.filter((c) => c.partId === 'leg');
    expect(legs).toHaveLength(4);
    expect(legs.map((c) => c.copyIndex).sort((a, b) => a - b)).toEqual([0, 1, 2, 3]);
    for (const c of legs) {
      expect(c.form).toBe('linear');
      expect(c.finalLength).toBe(700);
      expect(c.sectionA).toBe(89);
      expect(c.sectionB).toBe(38);
      expect(c.grainAlongLength).toBe(true);
    }
  });

  it('maps panels to sheet cuts and only locks grain when grainMatters', () => {
    const shelf = cuts.find((c) => c.partId === 'shelf')!;
    expect(shelf.form).toBe('sheet');
    expect(shelf.finalLength).toBe(800);
    expect(shelf.finalWidth).toBe(280);
    expect(shelf.thickness).toBe(18);
    expect(shelf.grainAlongLength).toBe(true);
    const back = cuts.find((c) => c.partId === 'back')!;
    expect(back.grainAlongLength).toBe(false);
  });

  it('maps slabs to slab cuts', () => {
    const top = cuts.find((c) => c.partId === 'stone-top')!;
    expect(top.form).toBe('slab');
    expect(top.finalLength).toBe(1100);
    expect(top.finalWidth).toBe(550);
    expect(top.thickness).toBe(30);
  });

  it('maps rod, tube, and profile cross-sections per the core convention', () => {
    const dowel = cuts.find((c) => c.partId === 'dowel')!;
    expect(dowel.form).toBe('linear');
    expect(dowel.sectionA).toBe(20);
    expect(dowel.sectionB).toBeUndefined();
    expect(dowel.thickness).toBe(20);

    const pipe = cuts.find((c) => c.partId === 'pipe')!;
    expect(pipe.sectionA).toBe(25);
    expect(pipe.sectionB).toBe(1.5);
    expect(pipe.thickness).toBe(1.5);

    const rail = cuts.find((c) => c.partId === 'frame-rail')!;
    expect(rail.sectionA).toBe(25);
    expect(rail.sectionB).toBe(25);
    expect(rail.thickness).toBe(1.6);
  });

  it('routes custom, turned, extrusion, and unmatched-section boards to rfqCandidates', () => {
    expect(rfqCandidates).toEqual(['wide-top', 'stem', 'bracket', 'custom-base']);
    // ...and none of them appear in the cut list.
    for (const id of rfqCandidates) {
      expect(cuts.some((c) => c.partId === id)).toBe(false);
    }
  });

  it('lists each rfq part once even with qty > 1', () => {
    const d: Design = {
      ...design,
      parts: [
        part({
          id: 'stems',
          name: 'Turned stems',
          material: { class: 'solid-wood', species: 'maple' },
          solid: {
            kind: 'turned',
            length: 400,
            profile: [
              { y: 0, radius: 30 },
              { y: 400, radius: 18 },
            ],
          },
          qty: 3,
          copyTransforms: [T, T],
        }),
      ],
    };
    expect(cutRequirements(d, catalog).rfqCandidates).toEqual(['stems']);
  });
});
