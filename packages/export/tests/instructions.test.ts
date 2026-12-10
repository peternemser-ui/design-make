import { describe, expect, it } from 'vitest';
import type { Design } from '@dm/core';
import { assemblyOrder } from '@dm/joinery';
import { instructionExport } from '@dm/export';

/** Two pine boards, the top screwed to the base with 4 wood screws (~2 kg total). */
function twoPartScrewedDesign(): Design {
  return {
    schemaVersion: 1,
    id: 'step-stand',
    meta: { name: 'Step stand' },
    units: 'mm',
    parts: [
      {
        id: 'base',
        name: 'Base',
        role: 'leg',
        material: { class: 'solid-wood', species: 'pine-select' },
        solid: { kind: 'board', length: 400, width: 200, thickness: 38 },
        transform: { position: { x: 0, y: 19, z: 0 }, rotation: { rx: 0, ry: 0, rz: 0 } },
      },
      {
        id: 'top',
        name: 'Top',
        role: 'top',
        material: { class: 'solid-wood', species: 'pine-select' },
        solid: { kind: 'board', length: 400, width: 200, thickness: 19 },
        transform: { position: { x: 0, y: 47.5, z: 0 }, rotation: { rx: 0, ry: 0, rz: 0 } },
      },
    ],
    joints: [{ id: 'base-top', kind: 'butt-screw', a: { partId: 'base' }, b: { partId: 'top' }, fastenerCount: 4 }],
  };
}

/** A granite slab (~55 kg alone) bolted to a wood top via threaded rod — total far over 25 kg. */
function heavyStoneDesign(): Design {
  return {
    schemaVersion: 1,
    id: 'stone-bench',
    meta: { name: 'Stone bench' },
    units: 'mm',
    parts: [
      {
        id: 'slab',
        name: 'Granite slab',
        role: 'base',
        material: { class: 'stone', species: 'granite' },
        solid: { kind: 'slab', length: 1000, width: 500, thickness: 40 },
        transform: { position: { x: 0, y: 20, z: 0 }, rotation: { rx: 0, ry: 0, rz: 0 } },
        custom: true,
      },
      {
        id: 'seat',
        name: 'Seat',
        role: 'top',
        material: { class: 'solid-wood', species: 'red-oak' },
        solid: { kind: 'board', length: 1000, width: 300, thickness: 38 },
        transform: { position: { x: 0, y: 59, z: 0 }, rotation: { rx: 0, ry: 0, rz: 0 } },
      },
    ],
    joints: [{ id: 'slab-seat', kind: 'threaded-rod', a: { partId: 'slab' }, b: { partId: 'seat' }, fastenerCount: 2 }],
  };
}

describe('instructionExport', () => {
  it('produces at least one stage-step with templated fastener text naming the count', () => {
    const design = twoPartScrewedDesign();
    const kit = instructionExport(design);

    expect(kit.schemaVersion).toBe(1);
    expect(kit.steps.length).toBeGreaterThanOrEqual(1);
    expect(kit.languages).toEqual(['en']);
    expect(kit.defaultLanguage).toBe('en');

    const attachStep = kit.steps.find((s) => /wood screws?/.test(s.text?.['en'] ?? ''));
    expect(attachStep).toBeDefined();
    // The template grammar surfaces the joint's fastenerCount verbatim.
    expect(attachStep?.text?.['en']).toContain('with 4 wood screws');
  });

  it('mirrors assemblyOrder stages in usesParts, in stage order', () => {
    const design = twoPartScrewedDesign();
    const kit = instructionExport(design);
    const stages = assemblyOrder(design);

    expect(kit.steps.length).toBe(stages.length);
    expect(kit.steps.map((s) => s.usesParts.map((u) => u.partId))).toEqual(stages);
    // Callouts and illustration actors cover the same stage parts.
    for (const [i, step] of kit.steps.entries()) {
      expect(step.callouts.map((c) => c.partId)).toEqual(stages[i]);
      expect(step.index).toBe(i);
    }
  });

  it('lists the joint rule tools for the screwed joint', () => {
    const kit = instructionExport(twoPartScrewedDesign());
    const toolIds = kit.tools.map((t) => t.id);
    expect(toolIds).toContain('drill');
    expect(toolIds).toContain('driver');
    const attachStep = kit.steps.find((s) => /wood screws?/.test(s.text?.['en'] ?? ''));
    expect(attachStep?.usesTools).toContain('driver');
  });

  it('adds the two-people caution and people=2 for assemblies over 25 kg', () => {
    const kit = instructionExport(heavyStoneDesign());
    const twoPeople = kit.warnings.find((w) => w.id === 'two-people');
    expect(twoPeople).toBeDefined();
    expect(twoPeople?.level).toBe('caution');
    expect(twoPeople?.text['en']).toMatch(/two people/i);
    expect(kit.meta.people).toBe(2);
    // Stone parts also pick up the handling caution.
    expect(kit.warnings.some((w) => w.id === 'stone-handling' && w.level === 'caution')).toBe(true);
  });

  it('keeps a light two-part build at people=1 with no two-people caution', () => {
    const kit = instructionExport(twoPartScrewedDesign());
    expect(kit.meta.people).toBe(1);
    expect(kit.warnings.some((w) => w.id === 'two-people')).toBe(false);
  });

  it('a wall-anchored rating adds the anchor danger warning and the stud finder', () => {
    const d = twoPartScrewedDesign();
    d.loads = { tipPullKg: 10, wallAnchored: true };
    const kit = instructionExport(d);
    const anchor = kit.warnings.find((w) => w.id === 'wall-anchor');
    expect(anchor?.level).toBe('danger');
    expect(kit.tools.some((t) => t.id === 'stud-finder')).toBe(true);

    const plain = instructionExport(twoPartScrewedDesign());
    expect(plain.warnings.some((w) => w.id === 'wall-anchor')).toBe(false);
  });
});
