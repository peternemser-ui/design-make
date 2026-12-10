import { describe, expect, it } from 'vitest';
import { MATERIAL_SPECIES, hashValue } from '@dm/core';
import { WIZARDS, defaultAnswers, generate } from '@dm/wizard';
import type { ArchetypeId } from '@dm/wizard';

const ARCHETYPES: ArchetypeId[] = ['table-lamp', 'bookcase', 'table', 'storage-shelving'];

describe('WIZARDS schemas', () => {
  it('covers exactly the four archetypes, keyed consistently', () => {
    expect(Object.keys(WIZARDS).sort()).toEqual([...ARCHETYPES].sort());
    for (const a of ARCHETYPES) expect(WIZARDS[a].archetype).toBe(a);
  });

  for (const a of ARCHETYPES) {
    describe(a, () => {
      const schema = WIZARDS[a];

      it('has a real intro and titled, helpful fields', () => {
        expect(schema.title.length).toBeGreaterThan(0);
        expect(schema.intro.length).toBeGreaterThan(80); // a paragraph, not a stub
        expect(schema.fields.length).toBeGreaterThan(0);
        for (const f of schema.fields) {
          expect(f.id.length).toBeGreaterThan(0);
          expect(f.label.length).toBeGreaterThan(0);
          expect(f.help, `${a}.${f.id} needs help text`).toBeDefined();
          expect((f.help ?? '').length).toBeGreaterThan(20);
        }
      });

      it('field ids are unique and dependsOn points to an earlier field', () => {
        const seen = new Set<string>();
        for (const f of schema.fields) {
          expect(seen.has(f.id)).toBe(false);
          if (f.dependsOn) expect(seen.has(f.dependsOn.fieldId)).toBe(true);
          seen.add(f.id);
        }
      });

      it('defaults are self-consistent', () => {
        for (const f of schema.fields) {
          if (f.type === 'number') {
            expect(typeof f.default).toBe('number');
            const v = f.default as number;
            if (f.min !== undefined) expect(v).toBeGreaterThanOrEqual(f.min);
            if (f.max !== undefined) expect(v).toBeLessThanOrEqual(f.max);
          } else if (f.type === 'choice' || f.type === 'material') {
            expect(typeof f.default).toBe('string');
            const choices = f.choices ?? [];
            expect(choices.length).toBeGreaterThan(0);
            expect(choices.some((c) => c.id === f.default)).toBe(true);
            if (f.type === 'material') {
              // Every material choice is a real species id.
              for (const c of choices) expect(MATERIAL_SPECIES[c.id], `species ${c.id}`).toBeDefined();
            }
          } else {
            expect(typeof f.default).toBe('boolean');
          }
        }
      });

      it('defaultAnswers covers every field and matches generating from {}', () => {
        const defaults = defaultAnswers(a);
        for (const f of schema.fields) expect(defaults[f.id]).toBe(f.default);
        expect(hashValue(generate(a, defaults))).toBe(hashValue(generate(a, {})));
      });
    });
  }
});
