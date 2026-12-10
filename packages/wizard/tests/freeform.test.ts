import { describe, expect, it } from 'vitest';
import { validateDesign } from '@dm/core';
import { freeform } from '@dm/wizard';
import { must } from './grid.js';

describe('freeform factory', () => {
  it('roundtrip: a design built by hand validates clean with no warnings', () => {
    // A little waterfall side table: a top on two upright panel legs.
    // UPRIGHT (rz 90) box: x ∈ [p.x − thickness, p.x], y ∈ [p.y, p.y + length].
    const top = freeform.board(500, 300, 18, {
      id: 'top',
      name: 'Top',
      role: 'top',
      at: { x: -250, y: 382, z: -150 },
    });
    const legLeft = freeform.panel(382, 300, 18, {
      id: 'leg-left',
      role: 'leg',
      rotate: { rz: 90 },
      at: { x: -232, y: 0, z: -150 },
    });
    const legRight = freeform.panel(382, 300, 18, {
      id: 'leg-right',
      role: 'leg',
      rotate: { rz: 90 },
      at: { x: 250, y: 0, z: -150 },
    });
    const d = freeform.design(
      'side-table',
      'Side table',
      [top, legLeft, legRight],
      [
        freeform.join(top, legLeft, 'pocket-screw', { fastenerCount: 3 }),
        freeform.join(top, legRight, 'pocket-screw', { fastenerCount: 3 }),
      ],
      { loads: { topLoadKg: 15 }, description: 'Hand-built freeform check' },
    );

    const report = validateDesign(d);
    expect(report.issues).toEqual([]);
    expect(report.ok).toBe(true);
    expect(d.schemaVersion).toBe(1);
    expect(d.units).toBe('mm');
    expect(d.loads?.topLoadKg).toBe(15);
  });

  it('builders apply documented material defaults', () => {
    expect(freeform.board(100, 50, 19, { id: 'b' }).material).toEqual({ class: 'solid-wood', species: 'pine-select' });
    expect(freeform.panel(100, 50, 18, { id: 'p' }).material).toEqual({ class: 'sheet-good', species: 'baltic-birch-ply' });
    expect(freeform.rod(12, 300, { id: 'r' }).material.species).toBe('red-oak');
    expect(freeform.tube(25, 2, 300, { id: 't' }).material.species).toBe('mild-steel');
    expect(freeform.profile('angle', 25, 25, 500, { id: 'a' }).material.species).toBe('mild-steel');
    expect(freeform.slab(600, 400, 30, { id: 's' }).material.species).toBe('granite');
    expect(freeform.turned(400, [{ y: 0, radius: 30 }, { y: 400, radius: 20 }], { id: 'tu' }).material.species).toBe('red-oak');
    expect(freeform.extrusion([{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 50, z: 80 }], 12, { id: 'e' }).material.species).toBe('baltic-birch-ply');
  });

  it('fabrication-bound forms default to custom, overridably', () => {
    expect(freeform.slab(600, 400, 30, { id: 's' }).custom).toBe(true);
    expect(freeform.slab(600, 400, 30, { id: 's', custom: false }).custom).toBe(false);
    expect(freeform.extrusion([{ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 5, z: 8 }], 12, { id: 'e' }).custom).toBe(true);
    expect(freeform.board(100, 50, 19, { id: 'b' }).custom).toBeUndefined();
  });

  it('unknown species throw instead of producing an invalid design', () => {
    expect(() => freeform.board(100, 50, 19, { id: 'b', species: 'unobtanium' })).toThrow(/unknown material species/);
  });

  it('copies become qty + copyTransforms that core validation accepts', () => {
    const leg = freeform.rod(10, 400, {
      id: 'leg',
      role: 'leg',
      at: { x: -100, z: -100 },
      copies: [
        { position: { x: 100, y: 0, z: -100 }, rotation: { rx: 0, ry: 0, rz: 0 } },
        { position: { x: -100, y: 0, z: 100 }, rotation: { rx: 0, ry: 0, rz: 0 } },
        { position: { x: 100, y: 0, z: 100 }, rotation: { rx: 0, ry: 0, rz: 0 } },
      ],
    });
    expect(leg.qty).toBe(4);
    expect(leg.copyTransforms).toHaveLength(3);

    const top = freeform.board(400, 400, 18, { id: 'top', at: { x: -200, y: 400, z: -200 } });
    const d = freeform.design('stool', 'Stool', [top, leg], [freeform.join(top, leg, 'bracket')]);
    const report = validateDesign(d);
    expect(report.issues).toEqual([]);
    expect(report.ok).toBe(true);
  });

  it('join accepts ids or instances and makes deterministic joint ids', () => {
    const a = freeform.board(100, 50, 19, { id: 'shelf' });
    const j1 = freeform.join(a, 'side', 'dado', { aFace: 'left' });
    expect(j1.id).toBe('jt-shelf-side-dado');
    expect(j1.a).toEqual({ partId: 'shelf', face: 'left' });
    expect(j1.b.partId).toBe('side');

    const j2 = freeform.join('side', 'shelf', 'dado', { id: 'my-joint', fastenerCount: 2, note: 'n' });
    expect(j2.id).toBe('my-joint');
    expect(j2.fastenerCount).toBe(2);
  });

  it('design passes groups, loads and meta through', () => {
    const p = freeform.board(100, 50, 19, { id: 'solo' });
    const d = freeform.design('one-part', 'One part', [p], [], {
      archetype: 'freeform',
      groups: [{ id: 'g', name: 'G', partIds: ['solo'] }],
      loads: { shelfLoadKg: 5 },
    });
    expect(d.meta.archetype).toBe('freeform');
    expect(must(d.groups?.[0], 'group').partIds).toEqual(['solo']);
    expect(d.loads?.shelfLoadKg).toBe(5);
    // Single-part designs validate with no connectivity warning.
    expect(validateDesign(d).issues).toEqual([]);
  });
});
