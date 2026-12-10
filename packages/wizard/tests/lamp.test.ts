import { describe, expect, it } from 'vitest';
import type { SlabSolid, TubeSolid, TurnedSolid } from '@dm/core';
import { generate } from '@dm/wizard';
import { must, part } from './grid.js';

function turnedOf(p: { solid: { kind: string } }): TurnedSolid {
  if (p.solid.kind !== 'turned') throw new Error(`expected turned, got ${p.solid.kind}`);
  return p.solid as TurnedSolid;
}

describe('table-lamp generator', () => {
  it('turned stem: cord bore stays well inside the thinnest neck', () => {
    // Including the slimmest allowed stem.
    for (const stemDiameter of [32, 44, 64]) {
      const d = generate('table-lamp', { stemStyle: 'turned-wood', stemDiameter });
      const stem = turnedOf(part(d, 'stem'));
      const bore = must(stem.boreDiameter, 'cord bore');
      expect(bore).toBe(10);
      const minRadius = Math.min(...stem.profile.map((p) => p.radius));
      expect(bore / 2).toBeLessThan(minRadius);
    }
  });

  it('steel stem: lamp pipe with threaded-rod hardware path, cord fits the pipe bore', () => {
    const d = generate('table-lamp', { stemStyle: 'steel-pipe' });
    const stem = part(d, 'stem');
    expect(stem.solid.kind).toBe('tube');
    const tube = stem.solid as TubeSolid;
    // Inner diameter must pass a standard lamp cord (~6 mm).
    expect(tube.outerDiameter - 2 * tube.wallThickness).toBeGreaterThanOrEqual(6);
    const joint = must(d.joints[0], 'stem joint');
    expect(joint.kind).toBe('threaded-rod');
    expect(d.joints).toHaveLength(1);
  });

  it('total height is exact: base thickness + stem length', () => {
    const cases: Array<{ totalHeight: number } & Record<string, string | number | boolean>> = [
      { totalHeight: 300 },
      { totalHeight: 800, baseMaterial: 'marble' },
      { totalHeight: 550, stemStyle: 'steel-pipe' },
      { totalHeight: 600, baseShape: 'block' },
    ];
    for (const answers of cases) {
      const d = generate('table-lamp', answers);
      const base = part(d, 'base');
      const stem = part(d, 'stem');
      const baseSolid = base.solid;
      const baseT =
        baseSolid.kind === 'slab' || baseSolid.kind === 'board'
          ? baseSolid.thickness
          : turnedOf(base).length;
      const stemSolid = stem.solid;
      const stemLen = stemSolid.kind === 'tube' ? stemSolid.length : turnedOf(stem).length;
      expect(baseT + stemLen).toBeCloseTo(answers.totalHeight, 9);
      // Stem starts exactly on top of the base.
      expect(stem.transform.position.y).toBeCloseTo(baseT, 9);
    }
  });

  it('stone base is a custom slab block whatever the shape answer says', () => {
    for (const species of ['marble', 'granite', 'soapstone']) {
      const d = generate('table-lamp', { baseMaterial: species, baseShape: 'disc' });
      const base = part(d, 'base');
      expect(base.solid.kind).toBe('slab');
      expect(base.custom).toBe(true);
      expect((base.solid as SlabSolid).thickness).toBe(30);
      expect(base.material.class).toBe('stone');
    }
  });

  it('wood disc base is turned and bored; wood block base is a board with cord features', () => {
    const disc = generate('table-lamp', { baseShape: 'disc', baseMaterial: 'red-oak' });
    const discBase = part(disc, 'base');
    expect(discBase.solid.kind).toBe('turned');
    expect(turnedOf(discBase).boreDiameter).toBe(10);

    const block = generate('table-lamp', { baseShape: 'block', baseMaterial: 'red-oak' });
    const blockBase = part(block, 'base');
    expect(blockBase.solid.kind).toBe('board');
    const features = (blockBase.solid as { features?: Array<{ kind: string }> }).features ?? [];
    expect(features.some((f) => f.kind === 'hole')).toBe(true); // cord path
    expect(features.some((f) => f.kind === 'slot')).toBe(true); // underside cord exit
  });

  it('exotic turned stems are custom; home-center species are not', () => {
    const walnut = generate('table-lamp', { stemStyle: 'turned-wood', stemWoodSpecies: 'walnut' });
    expect(part(walnut, 'stem').custom).toBe(true);

    const oak = generate('table-lamp', { stemStyle: 'turned-wood', stemWoodSpecies: 'red-oak' });
    expect(part(oak, 'stem').custom).toBeFalsy();
  });

  it('joint hardware follows the material pair', () => {
    const woodOnWood = generate('table-lamp', { stemStyle: 'turned-wood', baseMaterial: 'red-oak' });
    expect(must(woodOnWood.joints[0], 'joint').kind).toBe('mortise-tenon');

    const woodOnStone = generate('table-lamp', { stemStyle: 'turned-wood', baseMaterial: 'granite' });
    expect(must(woodOnStone.joints[0], 'joint').kind).toBe('threaded-rod');

    const steelOnStone = generate('table-lamp', { stemStyle: 'steel-pipe', baseMaterial: 'marble' });
    expect(must(steelOnStone.joints[0], 'joint').kind).toBe('threaded-rod');
  });
});
