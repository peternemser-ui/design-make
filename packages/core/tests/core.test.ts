import { describe, expect, it } from 'vitest';
import {
  type Design,
  IDENTITY_TRANSFORM,
  canonicalJson,
  formatLength,
  hashValue,
  inches,
  speciesInfo,
  validateDesign,
} from '@dm/core';

function stool(): Design {
  return {
    schemaVersion: 1,
    id: 'test-stool',
    meta: { name: 'Test stool' },
    units: 'mm',
    parts: [
      {
        id: 'top',
        name: 'Seat',
        role: 'top',
        material: { class: 'solid-wood', species: 'pine-select' },
        solid: { kind: 'board', length: 300, width: 300, thickness: 38 },
        transform: { position: { x: 0, y: 450, z: 0 }, rotation: { rx: 0, ry: 0, rz: 0 } },
      },
      {
        id: 'leg',
        name: 'Leg',
        role: 'leg',
        material: { class: 'solid-wood', species: 'pine-select' },
        solid: { kind: 'rod', diameter: 40, length: 450 },
        transform: { position: { x: -100, y: 0, z: -100 }, rotation: { rx: 0, ry: 0, rz: 0 } },
        qty: 4,
        copyTransforms: [
          { position: { x: 100, y: 0, z: -100 }, rotation: { rx: 0, ry: 0, rz: 0 } },
          { position: { x: -100, y: 0, z: 100 }, rotation: { rx: 0, ry: 0, rz: 0 } },
          { position: { x: 100, y: 0, z: 100 }, rotation: { rx: 0, ry: 0, rz: 0 } },
        ],
      },
    ],
    joints: [
      { id: 'j1', kind: 'dowel', a: { partId: 'top', face: 'bottom' }, b: { partId: 'leg' }, fastenerCount: 2 },
    ],
    loads: { topLoadKg: 100 },
  };
}

describe('validateDesign', () => {
  it('accepts a valid design', () => {
    const report = validateDesign(stool());
    expect(report.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(report.ok).toBe(true);
  });

  it('rejects joints to unknown parts', () => {
    const d = stool();
    d.joints[0]!.b.partId = 'ghost';
    const report = validateDesign(d);
    expect(report.ok).toBe(false);
    expect(report.issues.some((i) => i.message.includes('"ghost"'))).toBe(true);
  });

  it('rejects qty without matching copyTransforms', () => {
    const d = stool();
    d.parts[1]!.copyTransforms = [];
    expect(validateDesign(d).ok).toBe(false);
  });

  it('rejects a self-joint', () => {
    const d = stool();
    d.joints[0]!.b.partId = 'top';
    expect(validateDesign(d).ok).toBe(false);
  });

  it('warns on unjoined parts', () => {
    const d = stool();
    d.parts.push({
      id: 'orphan',
      name: 'Orphan',
      material: { class: 'solid-wood', species: 'pine-select' },
      solid: { kind: 'board', length: 100, width: 100, thickness: 18 },
      transform: IDENTITY_TRANSFORM,
    });
    const report = validateDesign(d);
    expect(report.ok).toBe(true);
    expect(report.issues.some((i) => i.severity === 'warning' && i.message.includes('"orphan"'))).toBe(true);
  });

  it('rejects impossible tube walls and unordered turned profiles', () => {
    const d = stool();
    d.parts[1]!.solid = { kind: 'tube', outerDiameter: 20, wallThickness: 12, length: 400 };
    expect(validateDesign(d).ok).toBe(false);

    const d2 = stool();
    d2.parts[1]!.solid = {
      kind: 'turned',
      length: 400,
      profile: [
        { y: 0, radius: 30 },
        { y: 300, radius: 20 },
        { y: 200, radius: 25 },
      ],
    };
    expect(validateDesign(d2).ok).toBe(false);
  });

  it('rejects a bore wider than the thinnest turned radius', () => {
    const d = stool();
    d.parts[1]!.solid = {
      kind: 'turned',
      length: 400,
      profile: [
        { y: 0, radius: 30 },
        { y: 400, radius: 12 },
      ],
      boreDiameter: 30,
    };
    expect(validateDesign(d).ok).toBe(false);
  });

  it('flags species/class mismatches', () => {
    const d = stool();
    d.parts[0]!.material = { class: 'stone', species: 'pine-select' };
    expect(validateDesign(d).ok).toBe(false);
  });
});

describe('units & materials', () => {
  it('converts inches and formats lengths', () => {
    expect(inches(1)).toBeCloseTo(25.4);
    expect(formatLength(inches(18))).toContain('18');
    expect(formatLength(inches(18))).toContain('457');
  });

  it('resolves species info only for matching class', () => {
    expect(speciesInfo({ class: 'solid-wood', species: 'red-oak' })?.name).toBe('Red oak');
    expect(speciesInfo({ class: 'stone', species: 'red-oak' })).toBeUndefined();
  });
});

describe('deterministic hashing', () => {
  it('is key-order independent and content sensitive', () => {
    expect(canonicalJson({ b: 1, a: 2 })).toBe(canonicalJson({ a: 2, b: 1 }));
    expect(hashValue(stool())).toBe(hashValue(stool()));
    const changed = stool();
    changed.parts[0]!.solid = { kind: 'board', length: 301, width: 300, thickness: 38 };
    expect(hashValue(changed)).not.toBe(hashValue(stool()));
  });
});
