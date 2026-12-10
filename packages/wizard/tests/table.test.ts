import { describe, expect, it } from 'vitest';
import type { BoardSolid, ProfileSolid, SlabSolid } from '@dm/core';
import { generate } from '@dm/wizard';
import { must, part } from './grid.js';

const OVERHANG = 40; // documented leg setback from the top edge

describe('table generator', () => {
  it('always places exactly 4 legs via qty/copyTransforms', () => {
    for (const legStyle of ['tapered-wood', 'steel-square-tube', 'hairpin']) {
      const d = generate('table', { legStyle });
      const leg = part(d, 'leg');
      expect(leg.qty).toBe(4);
      expect(leg.copyTransforms).toHaveLength(3);
      // All four placements are distinct.
      const spots = new Set(
        [leg.transform, ...(leg.copyTransforms ?? [])].map((t) => `${t.position.x},${t.position.z}`),
      );
      expect(spots.size).toBe(4);
    }
  });

  it('apron lengths derive from top dims minus leg setbacks', () => {
    const L = 1600;
    const W = 900;
    const d = generate('table', { legStyle: 'tapered-wood', topLength: L, topWidth: W });
    const leg = part(d, 'leg');
    expect(leg.solid.kind).toBe('board');
    const legT = (leg.solid as BoardSolid).thickness; // the square blank size

    const front = part(d, 'apron-front').solid as BoardSolid;
    const left = part(d, 'apron-left').solid as BoardSolid;
    expect(front.length).toBeCloseTo(L - 2 * OVERHANG - 2 * legT, 9);
    expect(left.length).toBeCloseTo(W - 2 * OVERHANG - 2 * legT, 9);

    // Aprons pocket-screw into the legs, one joint per apron.
    const pockets = d.joints.filter((j) => j.kind === 'pocket-screw' && j.a.partId === 'leg');
    expect(pockets).toHaveLength(4);
  });

  it('steel frame: rails derive the same way and the whole frame is custom weld-fab', () => {
    const L = 1400;
    const W = 700;
    const d = generate('table', { legStyle: 'steel-square-tube', topLength: L, topWidth: W });
    const leg = part(d, 'leg');
    expect(leg.solid.kind).toBe('profile');
    const legT = (leg.solid as ProfileSolid).a;

    const front = part(d, 'rail-front').solid as ProfileSolid;
    expect(front.length).toBeCloseTo(L - 2 * OVERHANG - 2 * legT, 9);
    expect(leg.custom).toBe(true);
    expect(part(d, 'rail-front').custom).toBe(true);
    expect(d.joints.filter((j) => j.kind === 'weld')).toHaveLength(4);
  });

  it('glue-up top is real boards with adhesive joints, widths summing to the top width', () => {
    const W = 800;
    const d = generate('table', { topStyle: 'glue-up', topWidth: W });
    const boards = d.parts.filter((p) => p.id.startsWith('top-board-'));
    expect(boards.length).toBe(Math.max(2, Math.ceil(W / 140)));
    const total = boards.reduce((s, b) => s + (b.solid as BoardSolid).width, 0);
    expect(total).toBeCloseTo(W, 6);
    for (const b of boards) {
      expect(b.solid.kind).toBe('board');
      expect((b.solid as BoardSolid).width).toBeLessThanOrEqual(150);
    }
    expect(d.joints.filter((j) => j.kind === 'adhesive')).toHaveLength(boards.length - 1);
  });

  it('stone top is a single custom slab', () => {
    const d = generate('table', { topStyle: 'stone-slab', stoneSpecies: 'marble' });
    const top = part(d, 'top');
    expect(top.solid.kind).toBe('slab');
    expect(top.custom).toBe(true);
    expect((top.solid as SlabSolid).thickness).toBe(30);
    expect(top.material.species).toBe('marble');
  });

  it('kind sets the height exactly (top surface = kind height)', () => {
    const expectTopAt = (kind: string, h: number) => {
      const d = generate('table', { kind });
      const aTop = must(
        d.parts.find((p) => p.role === 'top'),
        'top part',
      );
      const s = aTop.solid;
      if (s.kind !== 'board' && s.kind !== 'slab') throw new Error(`unexpected top solid ${s.kind}`);
      expect(aTop.transform.position.y + s.thickness).toBeCloseTo(h, 9);
    };
    expectTopAt('dining', 745);
    expectTopAt('coffee', 430);
    expectTopAt('console', 800);
    expectTopAt('bench', 440);
  });

  it('bench with wood legs gets a stretcher; hairpin bases get neither aprons nor stretcher', () => {
    const bench = generate('table', { kind: 'bench', legStyle: 'tapered-wood' });
    expect(bench.parts.some((p) => p.id === 'stretcher')).toBe(true);

    const hairpin = generate('table', { kind: 'bench', legStyle: 'hairpin' });
    expect(hairpin.parts.some((p) => p.id === 'stretcher')).toBe(false);
    expect(hairpin.parts.some((p) => p.id.startsWith('apron'))).toBe(false);
    // Hairpins are purchased hardware, not fabrication.
    expect(part(hairpin, 'leg').custom).toBeFalsy();
  });

  it('top duty lands in loads.topLoadKg', () => {
    const d = generate('table', { dutyKg: 60 });
    expect(d.loads?.topLoadKg).toBe(60);
  });
});
