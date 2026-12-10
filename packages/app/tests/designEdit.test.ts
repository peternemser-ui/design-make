import { describe, expect, it } from 'vitest';
import { validateDesign, type Design, type PartInstance, type TurnedSolid } from '@dm/core';
import {
  copyDesign,
  setPartFinish,
  setPartSpecies,
  setSolidDimension,
  slugify,
  uniqueDesignId,
  updatePart,
} from '../src/lib/designEdit.js';

const board = (id: string): PartInstance => ({
  id,
  name: id,
  material: { class: 'solid-wood', species: 'pine-select' },
  solid: { kind: 'board', length: 600, width: 140, thickness: 19 },
  transform: { position: { x: 0, y: 0, z: 0 }, rotation: { rx: 0, ry: 0, rz: 0 } },
});

const design: Design = {
  schemaVersion: 1,
  id: 'test-bench',
  meta: { name: 'Test bench' },
  units: 'mm',
  parts: [board('top'), board('leg')],
  joints: [
    { id: 'j1', kind: 'pocket-screw', a: { partId: 'top' }, b: { partId: 'leg' }, fastenerCount: 4 },
  ],
};

describe('updatePart', () => {
  it('replaces only the named part and never mutates the original', () => {
    const next = updatePart(design, 'top', (p) => ({ ...p, name: 'Benchtop' }));
    expect(next).not.toBe(design);
    expect(next.parts[0]?.name).toBe('Benchtop');
    expect(next.parts[1]).toBe(design.parts[1]);
    expect(design.parts[0]?.name).toBe('top');
  });
});

describe('setSolidDimension', () => {
  it('sets board dimensions and ignores non-positive values', () => {
    const s = design.parts[0]!.solid;
    expect(setSolidDimension(s, 'length', 750)).toMatchObject({ length: 750 });
    expect(setSolidDimension(s, 'length', 0)).toBe(s);
    expect(setSolidDimension(s, 'length', -5)).toBe(s);
  });

  it('scales a turned profile with its length so validation invariants hold', () => {
    const turned: TurnedSolid = {
      kind: 'turned',
      length: 400,
      profile: [
        { y: 0, radius: 30 },
        { y: 200, radius: 18 },
        { y: 400, radius: 24 },
      ],
      boreDiameter: 10,
    };
    const next = setSolidDimension(turned, 'length', 600) as TurnedSolid;
    expect(next.length).toBe(600);
    expect(next.profile.map((p) => p.y)).toEqual([0, 300, 600]);
    expect(next.profile.map((p) => p.radius)).toEqual([30, 18, 24]);
  });

  it('ignores keys that do not belong to the solid kind', () => {
    const s = design.parts[0]!.solid;
    expect(setSolidDimension(s, 'diameter', 25)).toBe(s);
  });
});

describe('setPartSpecies', () => {
  it('keeps the class in sync with the species', () => {
    const next = setPartSpecies(design.parts[0]!, 'mild-steel');
    expect(next.material).toEqual({ class: 'metal-steel', species: 'mild-steel' });
  });

  it('drops a finish that no longer applies', () => {
    const oiled = { ...design.parts[0]!, finish: 'danish-oil' as const };
    const next = setPartSpecies(oiled, 'marble');
    expect(next.finish).toBeUndefined();
    const stillWood = setPartSpecies(oiled, 'walnut');
    expect(stillWood.finish).toBe('danish-oil');
  });

  it('ignores unknown species', () => {
    const p = design.parts[0]!;
    expect(setPartSpecies(p, 'unobtanium')).toBe(p);
  });
});

describe('setPartFinish', () => {
  it("removes the key for 'none' and sets it otherwise", () => {
    const p = design.parts[0]!;
    expect(setPartFinish(p, 'polyurethane').finish).toBe('polyurethane');
    expect('finish' in setPartFinish({ ...p, finish: 'paint' }, 'none')).toBe(false);
  });
});

describe('slugify and uniqueDesignId', () => {
  it('kebab-cases names into valid design ids', () => {
    const id = slugify('My Walnut Lamp!');
    expect(id).toBe('my-walnut-lamp');
    expect(/^[a-z0-9][a-z0-9-]*$/.test(id)).toBe(true);
    expect(slugify('***')).toBe('design');
  });

  it('suffixes until the id is free', () => {
    const taken = new Set(['lamp', 'lamp-2']);
    expect(uniqueDesignId('lamp', taken)).toBe('lamp-3');
    expect(uniqueDesignId('shelf', taken)).toBe('shelf');
  });
});

describe('copyDesign', () => {
  it('produces an independent, still-valid design', () => {
    const copy = copyDesign(design, 'test-bench-2', 'Test bench (copy)');
    expect(copy.id).toBe('test-bench-2');
    expect(copy.meta.name).toBe('Test bench (copy)');
    expect(validateDesign(copy).ok).toBe(true);
    copy.parts[0]!.name = 'mutated';
    expect(design.parts[0]!.name).toBe('top');
  });
});
