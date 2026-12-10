import { describe, expect, it } from 'vitest';
import type { Design, Joint, JointKind, MaterialRef, PartInstance } from '@dm/core';
import { IDENTITY_TRANSFORM } from '@dm/core';
import { hardwareBom } from '@dm/joinery';

/* Freeform-style helpers, inline. */

const PINE: MaterialRef = { class: 'solid-wood', species: 'pine-select' };

function board(id: string): PartInstance {
  return {
    id,
    name: id,
    material: PINE,
    solid: { kind: 'board', length: 600, width: 100, thickness: 19 },
    transform: IDENTITY_TRANSFORM,
  };
}

function join(id: string, a: string, b: string, kind: JointKind, fastenerCount?: number): Joint {
  return { id, kind, a: { partId: a }, b: { partId: b }, ...(fastenerCount !== undefined ? { fastenerCount } : {}) };
}

function design(parts: PartInstance[], joints: Joint[]): Design {
  return { schemaVersion: 1, id: 'bom-test', meta: { name: 'BOM test' }, units: 'mm', parts, joints };
}

describe('hardwareBom', () => {
  it('sums fasteners across joints of the same kind into one line', () => {
    const d = design(
      [board('a'), board('b'), board('c')],
      [
        join('j1', 'a', 'b', 'pocket-screw', 4),
        join('j2', 'b', 'c', 'pocket-screw', 6),
      ],
    );
    const bom = hardwareBom(d);
    expect(bom).toHaveLength(1);
    expect(bom[0]).toEqual({ catalogId: 'pocket-screws-coarse-32mm', qty: 10, forJoints: ['j1', 'j2'] });
  });

  it('a cam-lock joint consumes cams', () => {
    const d = design(
      [board('a'), board('b')],
      [join('c1', 'a', 'b', 'cam-lock', 4)],
    );
    const bom = hardwareBom(d);
    expect(bom).toEqual([{ catalogId: 'cam-lock-kit-20', qty: 4, forJoints: ['c1'] }]);
  });

  it('a wall-anchored rating adds exactly one strap kit', () => {
    const d = design([board('a'), board('b')], [join('j1', 'a', 'b', 'dado')]);
    d.loads = { tipPullKg: 10, wallAnchored: true };
    expect(hardwareBom(d)).toEqual([{ catalogId: 'anti-tip-kit', qty: 1, forJoints: [] }]);
  });

  it('hardware-free joints contribute nothing', () => {
    const d = design(
      [board('a'), board('b'), board('c')],
      [
        join('m1', 'a', 'b', 'mortise-tenon'),
        join('d1', 'b', 'c', 'dado'),
        join('g1', 'a', 'c', 'adhesive'),
      ],
    );
    expect(hardwareBom(d)).toEqual([]);
  });

  it('defaults a missing fastenerCount to 1 so the joint is never dropped', () => {
    const d = design([board('a'), board('b')], [join('j1', 'a', 'b', 'dowel')]);
    expect(hardwareBom(d)).toEqual([{ catalogId: 'dowel-pins-10mm-100', qty: 1, forJoints: ['j1'] }]);
  });

  it('returns lines sorted by catalogId, deterministically', () => {
    const d = design(
      [board('a'), board('b'), board('c')],
      [
        join('s1', 'a', 'b', 'butt-screw', 3),   // wood-screws-8-41mm
        join('p1', 'b', 'c', 'pocket-screw', 2), // pocket-screws-coarse-32mm
        join('c1', 'a', 'c', 'cam-lock', 2),     // cam-lock-kit-20
      ],
    );
    const ids = hardwareBom(d).map((line) => line.catalogId);
    expect(ids).toEqual(['cam-lock-kit-20', 'pocket-screws-coarse-32mm', 'wood-screws-8-41mm']);
    expect(hardwareBom(d)).toEqual(hardwareBom(d));
  });
});
