/**
 * Rigid-body placement math for core's Transform (position + intrinsic XYZ
 * Euler rotation in degrees).
 *
 * Convention (documented in core/units.ts and pinned by tests): the rotation
 * is INTRINSIC X→Y→Z — rotate about the body X axis, then the rotated body Y
 * axis, then the rotated body Z axis. Intrinsic sequences compose by
 * right-multiplication, so the world-from-local matrix is
 *
 *     R = Rx(rx) · Ry(ry) · Rz(rz)
 *
 * applied to column vectors: world = R · local + position.
 */
import type { EulerDeg, PartInstance, Transform, Vec3 } from '@dm/core';

/** 3×3 rotation matrix, row-major: [m00,m01,m02, m10,m11,m12, m20,m21,m22]. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

export const IDENTITY_MAT3: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

const DEG = Math.PI / 180;

export function rotX(deg: number): Mat3 {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

export function rotY(deg: number): Mat3 {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

export function rotZ(deg: number): Mat3 {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

export function mulMat3(a: Mat3, b: Mat3): Mat3 {
  const r: number[] = new Array<number>(9).fill(0);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      let s = 0;
      for (let k = 0; k < 3; k++) s += a[i * 3 + k]! * b[k * 3 + j]!;
      r[i * 3 + j] = s;
    }
  }
  return r as Mat3;
}

/** World-from-local rotation for an intrinsic XYZ Euler triple (degrees). */
export function eulerToMat3(e: EulerDeg): Mat3 {
  return mulMat3(rotX(e.rx), mulMat3(rotY(e.ry), rotZ(e.rz)));
}

export function applyMat3(m: Mat3, v: Vec3): Vec3 {
  return {
    x: m[0] * v.x + m[1] * v.y + m[2] * v.z,
    y: m[3] * v.x + m[4] * v.y + m[5] * v.z,
    z: m[6] * v.x + m[7] * v.y + m[8] * v.z,
  };
}

/** world = R·local + position. */
export function applyTransform(t: Transform, v: Vec3): Vec3 {
  const r = applyMat3(eulerToMat3(t.rotation), v);
  return {
    x: r.x + t.position.x,
    y: r.y + t.position.y,
    z: r.z + t.position.z,
  };
}

/**
 * Every world placement of a part: the base transform plus the qty−1 copy
 * transforms. Copy transforms are ABSOLUTE placements (validate.ts enforces
 * copyTransforms.length === qty − 1), not offsets from the base.
 */
export function partTransforms(part: PartInstance): Transform[] {
  const qty = part.qty ?? 1;
  if (qty <= 1) return [part.transform];
  return [part.transform, ...(part.copyTransforms ?? [])];
}
