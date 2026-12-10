import { describe, expect, it } from 'vitest';
import { MATERIAL_SPECIES } from '@dm/core';
import { ENGINEERING } from '@dm/structure';

describe('ENGINEERING table', () => {
  it('covers every MATERIAL_SPECIES id with non-zero values and a named source', () => {
    for (const id of Object.keys(MATERIAL_SPECIES)) {
      const entry = ENGINEERING[id];
      expect(entry, `missing engineering entry for species "${id}"`).toBeDefined();
      expect(entry!.speciesId).toBe(id);
      expect(entry!.modulusMPa, `${id} modulus`).toBeGreaterThan(0);
      expect(entry!.bendingAllowMPa, `${id} allowable bending`).toBeGreaterThan(0);
      expect(entry!.source.trim().length, `${id} source`).toBeGreaterThan(10);
    }
  });

  it('contains no entries for unknown species', () => {
    for (const id of Object.keys(ENGINEERING)) {
      expect(MATERIAL_SPECIES[id], `ENGINEERING has unknown species "${id}"`).toBeDefined();
    }
  });

  it('uses the standard metal moduli', () => {
    expect(ENGINEERING['mild-steel']!.modulusMPa).toBe(200000);
    expect(ENGINEERING['aluminum-6061']!.modulusMPa).toBe(69000);
  });

  it('keeps stone allowables conservative (brittle material)', () => {
    for (const id of ['marble', 'granite', 'soapstone']) {
      expect(ENGINEERING[id]!.bendingAllowMPa).toBeLessThan(3);
      expect(ENGINEERING[id]!.source).toMatch(/conservative engineering practice/i);
    }
  });
});
