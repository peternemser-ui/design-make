import { describe, expect, it } from 'vitest';
import { meshSolid, partVolume, type MeshData } from '@dm/geometry';
import type { SolidSpec } from '@dm/core';

/** Signed volume via the divergence theorem — positive only when every face winds outward. */
function meshVolume(m: MeshData): number {
  const p = m.positions;
  let v6 = 0;
  for (let i = 0; i < m.indices.length; i += 3) {
    const a = m.indices[i]! * 3;
    const b = m.indices[i + 1]! * 3;
    const c = m.indices[i + 2]! * 3;
    const ax = p[a]!;
    const ay = p[a + 1]!;
    const az = p[a + 2]!;
    const bx = p[b]!;
    const by = p[b + 1]!;
    const bz = p[b + 2]!;
    const cx = p[c]!;
    const cy = p[c + 1]!;
    const cz = p[c + 2]!;
    v6 += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
  }
  return v6 / 6;
}

function checkInvariants(m: MeshData): void {
  expect(m.positions.length).toBeGreaterThan(0);
  expect(m.positions.length % 3).toBe(0);
  expect(m.normals.length).toBe(m.positions.length);
  expect(m.indices.length % 3).toBe(0);
  const vertexCount = m.positions.length / 3;
  for (const i of m.indices) {
    expect(Number.isInteger(i)).toBe(true);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(i).toBeLessThan(vertexCount);
  }
  for (let i = 0; i < m.normals.length; i += 3) {
    const len = Math.hypot(m.normals[i]!, m.normals[i + 1]!, m.normals[i + 2]!);
    expect(Math.abs(len - 1)).toBeLessThan(1e-6);
  }
}

const SOLIDS: Array<[string, SolidSpec]> = [
  ['board', { kind: 'board', length: 800, width: 200, thickness: 19 }],
  ['panel', { kind: 'panel', length: 600, width: 400, thickness: 18 }],
  ['slab', { kind: 'slab', length: 1200, width: 600, thickness: 30, edgeProfile: 'bullnose' }],
  ['rod', { kind: 'rod', diameter: 20, length: 100 }],
  ['tube', { kind: 'tube', outerDiameter: 30, wallThickness: 3, length: 100 }],
  [
    'turned with bore',
    {
      kind: 'turned',
      length: 300,
      profile: [
        { y: 0, radius: 20 },
        { y: 100, radius: 28 },
        { y: 220, radius: 12 },
        { y: 300, radius: 16 },
      ],
      boreDiameter: 10,
    },
  ],
  ['profile angle', { kind: 'profile', profile: 'angle', a: 40, b: 40, wallThickness: 5, length: 100 }],
  ['profile flat-bar', { kind: 'profile', profile: 'flat-bar', a: 50, b: 5, length: 1000 }],
  ['profile channel', { kind: 'profile', profile: 'channel', a: 50, b: 25, wallThickness: 5, length: 10 }],
  ['profile square-tube', { kind: 'profile', profile: 'square-tube', a: 25, b: 25, wallThickness: 2, length: 10 }],
  ['profile round-tube', { kind: 'profile', profile: 'round-tube', a: 25, b: 25, wallThickness: 2, length: 10 }],
  [
    'extrusion L-shape',
    {
      kind: 'extrusion',
      outline: [
        { x: 0, z: 0 },
        { x: 40, z: 0 },
        { x: 40, z: 10 },
        { x: 10, z: 10 },
        { x: 10, z: 30 },
        { x: 0, z: 30 },
      ],
      depth: 10,
    },
  ],
];

describe('mesh invariants (all 8 solid kinds)', () => {
  for (const [name, solid] of SOLIDS) {
    it(`${name}: index bounds, position/normal arity, unit normals`, () => {
      checkInvariants(meshSolid(solid));
    });
  }
});

describe('mesh orientation and closure (signed volume)', () => {
  it('box mesh volume equals the exact volume', () => {
    const solid = SOLIDS[0]![1];
    expect(meshVolume(meshSolid(solid))).toBeCloseTo(partVolume(solid), 6);
  });

  it('extrusion mesh volume equals area × depth, even concave', () => {
    const solid = SOLIDS[11]![1];
    expect(meshVolume(meshSolid(solid))).toBeCloseTo(partVolume(solid), 6);
  });

  it('clockwise extrusion outlines still mesh outward-facing', () => {
    const solid: SolidSpec = {
      kind: 'extrusion',
      outline: [
        { x: 0, z: 0 },
        { x: 0, z: 10 },
        { x: 10, z: 10 },
        { x: 10, z: 0 },
      ],
      depth: 5,
    };
    expect(meshVolume(meshSolid(solid))).toBeCloseTo(500, 6);
  });

  it('swept polygon profiles are exact prisms', () => {
    for (const idx of [6, 7, 8, 9]) {
      const solid = SOLIDS[idx]![1];
      expect(meshVolume(meshSolid(solid))).toBeCloseTo(partVolume(solid), 4);
    }
  });

  it('lathed solids approach the exact volume from below (inscribed polygon)', () => {
    for (const idx of [3, 4, 5, 10]) {
      const solid = SOLIDS[idx]![1];
      const ratio = meshVolume(meshSolid(solid)) / partVolume(solid);
      expect(ratio).toBeGreaterThan(0.98);
      expect(ratio).toBeLessThan(1.0001);
    }
  });
});

describe('segments option', () => {
  it('fewer segments produce fewer vertices', () => {
    const solid: SolidSpec = { kind: 'rod', diameter: 20, length: 100 };
    const coarse = meshSolid(solid, { segments: 8 });
    const fine = meshSolid(solid);
    expect(coarse.positions.length).toBeLessThan(fine.positions.length);
    checkInvariants(coarse);
  });

  it('segment count is clamped to a sane floor', () => {
    const solid: SolidSpec = { kind: 'rod', diameter: 20, length: 100 };
    checkInvariants(meshSolid(solid, { segments: 1 }));
  });
});
