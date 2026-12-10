import { describe, expect, it } from 'vitest';
import {
  applyMat3,
  applyTransform,
  eulerToMat3,
  mulMat3,
  partTransforms,
  rotX,
  rotY,
  rotZ,
  IDENTITY_MAT3,
} from '@dm/geometry';
import { partOf, tr } from './helpers.js';

describe('rotation matrices', () => {
  it('rotZ(90°) maps +X to +Y', () => {
    const v = applyMat3(rotZ(90), { x: 1, y: 0, z: 0 });
    expect(v.x).toBeCloseTo(0, 12);
    expect(v.y).toBeCloseTo(1, 12);
    expect(v.z).toBeCloseTo(0, 12);
  });

  it('rotX(90°) maps +Y to +Z', () => {
    const v = applyMat3(rotX(90), { x: 0, y: 1, z: 0 });
    expect(v.x).toBeCloseTo(0, 12);
    expect(v.y).toBeCloseTo(0, 12);
    expect(v.z).toBeCloseTo(1, 12);
  });

  it('rotY(90°) maps +X to −Z', () => {
    const v = applyMat3(rotY(90), { x: 1, y: 0, z: 0 });
    expect(v.x).toBeCloseTo(0, 12);
    expect(v.y).toBeCloseTo(0, 12);
    expect(v.z).toBeCloseTo(-1, 12);
  });

  it('multiplying by the identity is a no-op', () => {
    const m = rotZ(37);
    const r = mulMat3(IDENTITY_MAT3, m);
    for (let i = 0; i < 9; i++) expect(r[i]).toBeCloseTo(m[i]!, 12);
  });
});

describe('eulerToMat3 (intrinsic XYZ)', () => {
  it('equals Rx·Ry·Rz for arbitrary angles', () => {
    const e = { rx: 10, ry: 20, rz: 30 };
    const expected = mulMat3(rotX(e.rx), mulMat3(rotY(e.ry), rotZ(e.rz)));
    const actual = eulerToMat3(e);
    for (let i = 0; i < 9; i++) expect(actual[i]).toBeCloseTo(expected[i]!, 12);
  });

  it('rx=90 then intrinsic ry=90 sends +X to +Y', () => {
    // After Rx(90) the body Y axis points at world +Z; the intrinsic Y
    // rotation therefore spins about world +Z, taking +X to +Y.
    const v = applyMat3(eulerToMat3({ rx: 90, ry: 90, rz: 0 }), { x: 1, y: 0, z: 0 });
    expect(v.x).toBeCloseTo(0, 12);
    expect(v.y).toBeCloseTo(1, 12);
    expect(v.z).toBeCloseTo(0, 12);
  });

  it('order matters: XYZ differs from applying Rz first', () => {
    const xyz = applyMat3(eulerToMat3({ rx: 90, ry: 0, rz: 90 }), { x: 0, y: 1, z: 0 });
    // Rx·Rz: Rz(90) sends +Y to −X; Rx leaves −X alone.
    expect(xyz.x).toBeCloseTo(-1, 12);
    expect(xyz.y).toBeCloseTo(0, 12);
    expect(xyz.z).toBeCloseTo(0, 12);
  });
});

describe('applyTransform', () => {
  it('rotates about the local origin then translates', () => {
    const t = tr(100, 200, 300, 0, 0, 90);
    const w = applyTransform(t, { x: 10, y: 0, z: 0 });
    expect(w.x).toBeCloseTo(100, 9);
    expect(w.y).toBeCloseTo(210, 9);
    expect(w.z).toBeCloseTo(300, 9);
  });

  it('identity transform is a no-op', () => {
    const w = applyTransform(tr(), { x: 1, y: 2, z: 3 });
    expect(w).toEqual({ x: 1, y: 2, z: 3 });
  });
});

describe('partTransforms', () => {
  it('returns just the base transform for implicit qty 1', () => {
    const p = partOf({ kind: 'rod', diameter: 10, length: 100 });
    expect(partTransforms(p)).toHaveLength(1);
  });

  it('returns base + copies for qty > 1', () => {
    const p = partOf(
      { kind: 'rod', diameter: 10, length: 100 },
      { qty: 3, copyTransforms: [tr(100), tr(200)] },
    );
    const ts = partTransforms(p);
    expect(ts).toHaveLength(3);
    expect(ts[1]!.position.x).toBe(100);
    expect(ts[2]!.position.x).toBe(200);
  });
});
