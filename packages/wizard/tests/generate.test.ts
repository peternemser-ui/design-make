import { describe, expect, it } from 'vitest';
import { hashValue, validateDesign } from '@dm/core';
import { WIZARDS, generate } from '@dm/wizard';
import type { ArchetypeId } from '@dm/wizard';
import { answerGrid } from './grid.js';

/**
 * The cross-archetype guarantee: for a grid of answer sets (defaults, min
 * bounds, max bounds, every choice branch) each generator returns a Design
 * that core validation accepts with zero errors, with every part connected
 * by at least one joint, the archetype stamped in meta, duty answers turned
 * into loads, and fully deterministic output.
 */
const ARCHETYPES = Object.keys(WIZARDS) as ArchetypeId[];

// Which LoadSpec key the archetype's duty question feeds (null: no duty question).
const DUTY_KEY: Record<ArchetypeId, 'shelfLoadKg' | 'topLoadKg' | null> = {
  'table-lamp': null,
  bookcase: 'shelfLoadKg',
  table: 'topLoadKg',
  'storage-shelving': 'shelfLoadKg',
};

for (const archetype of ARCHETYPES) {
  describe(`generate('${archetype}')`, () => {
    for (const c of answerGrid(WIZARDS[archetype])) {
      it(`is validateDesign-clean and fully joined [${c.label}]`, () => {
        const d = generate(archetype, c.answers);
        const report = validateDesign(d);

        expect(report.issues.filter((i) => i.severity === 'error')).toEqual([]);
        expect(report.ok).toBe(true);
        // Connectivity: core warns per part left out of every joint.
        expect(report.issues.filter((i) => i.message.includes('not connected'))).toEqual([]);

        expect(d.meta.archetype).toBe(archetype);
        expect(d.units).toBe('mm');
        expect(d.groups && d.groups.length).toBeGreaterThan(0);
        expect(d.joints.length).toBeGreaterThan(0);

        const dutyKey = DUTY_KEY[archetype];
        if (dutyKey) expect(d.loads?.[dutyKey]).toBeTypeOf('number');
        // Every archetype ships loads of some kind (lamp: tip pull).
        expect(d.loads).toBeDefined();
      });

      it(`is deterministic [${c.label}]`, () => {
        const first = generate(archetype, c.answers);
        const second = generate(archetype, c.answers);
        expect(hashValue(second)).toBe(hashValue(first));
        expect(second.id).toBe(first.id);
      });
    }

    it('clamps out-of-range and ignores junk answers', () => {
      const junk = generate(archetype, {
        nonsense: 'ignored',
        width: 1e9,
        height: -5,
        totalHeight: 1e9,
        topLength: -1,
        bays: 99,
        dutyKg: 1e9,
      });
      const report = validateDesign(junk);
      expect(report.issues.filter((i) => i.severity === 'error')).toEqual([]);
      expect(report.ok).toBe(true);
    });

    it('different answers give different deterministic ids', () => {
      const a = generate(archetype, {});
      const b = generate(archetype, { dutyKg: 77, totalHeight: 700, shadeDiameter: 400 });
      expect(a.id).toMatch(new RegExp(`^${archetype}-[0-9a-f]{8}$`));
      // Lamp has no dutyKg but has totalHeight; every archetype has at least
      // one of the tweaked fields, so the resolved answers differ.
      expect(b.id).not.toBe(a.id);
    });
  });
}
