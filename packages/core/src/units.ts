/**
 * Every length in the system is millimetres, every mass kilograms, every
 * price US dollars (indicative). One unit system, converted only at the UI
 * edge (imperial display for lumber-aisle familiarity).
 */
export type Millimeters = number;
export type Kilograms = number;
export type Usd = number;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Intrinsic XYZ Euler rotation, degrees. */
export interface EulerDeg {
  rx: number;
  ry: number;
  rz: number;
}

/** Placement of a part in the assembly. Y is up; the floor is y = 0. */
export interface Transform {
  position: Vec3;
  rotation: EulerDeg;
}

export const IDENTITY_TRANSFORM: Transform = {
  position: { x: 0, y: 0, z: 0 },
  rotation: { rx: 0, ry: 0, rz: 0 },
};

export const MM_PER_INCH = 25.4;

export function inches(n: number): Millimeters {
  return n * MM_PER_INCH;
}

/** Format mm for display, e.g. 457.2 → `457 mm (18")`. */
export function formatLength(mm: Millimeters): string {
  const inch = mm / MM_PER_INCH;
  const inchStr = Number.isInteger(Math.round(inch * 16) / 16)
    ? String(Math.round(inch))
    : (Math.round(inch * 16) / 16).toFixed(2).replace(/\.?0+$/, '');
  return `${Math.round(mm)} mm (${inchStr}")`;
}
