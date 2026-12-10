import { describe, expect, it } from 'vitest';
import { validateDesign, type Design, type JointKind, type PartInstance } from '@dm/core';
import { CLASS_CAPACITY_KG, JOINT_STRENGTH_CLASS, runChecks, STONE_SPAN_RATIO_LIMIT } from '@dm/structure';
import { at, makeDesign, makeJoint } from './fixtures.js';

function board(id: string, length: number, width: number, y: number): PartInstance {
  return {
    id,
    name: id,
    material: { class: 'solid-wood', species: 'pine-select' },
    solid: { kind: 'board', length, width, thickness: 18 },
    transform: at(0, y, 0),
  };
}

describe('runChecks — no loads declared', () => {
  it('every check reports n/a and the report is worst n/a', () => {
    const d = makeDesign(
      'plain-stack',
      [board('a', 600, 100, 0), board('b', 600, 100, 18)],
      [makeJoint('j1', 'butt-screw', 'a', 'b')],
    );
    expect(validateDesign(d).ok).toBe(true);

    const report = runChecks(d);
    // One result per check: shelf-sag, tipping, leg-buckling, stone-span, joint-load.
    expect(report.results).toHaveLength(5);
    for (const r of report.results) {
      expect(r.status, `${r.id} must be n/a without declared loads`).toBe('n/a');
      expect(r.basis.length).toBeGreaterThan(0);
    }
    expect(report.worst).toBe('n/a');
  });
});

describe('stone-span check', () => {
  function slabDesign(length: number, thickness: number): Design {
    const slab: PartInstance = {
      id: 'slab',
      name: 'Stone top',
      role: 'top',
      material: { class: 'stone', species: 'granite' },
      solid: { kind: 'slab', length, width: 600, thickness },
      transform: at(0, 700, 0),
      custom: true,
    };
    return makeDesign(`stone-${length}-${thickness}`, [slab]);
  }

  it('warns on a long thin slab (ratio over the conservative limit)', () => {
    const d = slabDesign(2000, 20);
    expect(validateDesign(d).ok).toBe(true);
    const ratio = (2000 - 40) / 20; // 98 — far past the limit of 24
    expect(ratio).toBeGreaterThan(STONE_SPAN_RATIO_LIMIT);

    const r = runChecks(d).results.find((x) => x.id === 'stone-span:slab');
    expect(r).toBeDefined();
    expect(r!.status).toBe('warn'); // warn-level only, never fail
    expect(r!.detail).toContain('98');
    expect(r!.basis).toContain('span/thickness');
  });

  it('passes a short thick slab', () => {
    const r = runChecks(slabDesign(600, 30)).results.find((x) => x.id === 'stone-span:slab');
    expect((600 - 40) / 30).toBeLessThan(STONE_SPAN_RATIO_LIMIT);
    expect(r!.status).toBe('pass');
  });
});

describe('joint-load heuristic', () => {
  const SHELF_KG = 0.8 * 0.25 * 0.018 * 560; // sande-ply 800×250×18 ≈ 2.02 kg
  const LOAD_KG = 40;

  function shelfOnSide(kind: JointKind): Design {
    const side = board('side', 300, 250, 0);
    const shelf: PartInstance = {
      id: 'shelf',
      name: 'Shelf',
      role: 'shelf',
      material: { class: 'sheet-good', species: 'sande-ply' },
      solid: { kind: 'panel', length: 800, width: 250, thickness: 18 },
      transform: at(0, 300, 0),
    };
    return makeDesign(`joint-${kind}`, [side, shelf], [makeJoint('j1', kind, 'side', 'shelf')], {
      shelfLoadKg: LOAD_KG,
    });
  }

  it('warns when a weak joint carries more than its class capacity', () => {
    const carried = SHELF_KG + LOAD_KG; // ≈ 42 kg
    expect(carried).toBeGreaterThan(CLASS_CAPACITY_KG[JOINT_STRENGTH_CLASS['butt-screw']]);

    const r = runChecks(shelfOnSide('butt-screw')).results.find((x) => x.id === 'joint-load:j1');
    expect(r).toBeDefined();
    expect(r!.status).toBe('warn'); // warn-level only
    expect(r!.detail).toContain('butt-screw');
    expect(r!.detail).toContain('42.02'); // carried kg, self + service
  });

  it('passes when a strong joint carries the same load', () => {
    const carried = SHELF_KG + LOAD_KG;
    expect(carried).toBeLessThan(CLASS_CAPACITY_KG[JOINT_STRENGTH_CLASS['mortise-tenon']]);

    const r = runChecks(shelfOnSide('mortise-tenon')).results.find((x) => x.id === 'joint-load:j1');
    expect(r!.status).toBe('pass');
  });
});
