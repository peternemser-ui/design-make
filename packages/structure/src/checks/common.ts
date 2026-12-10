/**
 * Shared helpers for the structural checks: unit conventions, section
 * properties, and result construction.
 *
 * Unit discipline (everything falls out of core's mm/kg convention):
 * - E in MPa = N/mm², I in mm⁴, lengths in mm, forces in N → Euler loads in
 *   N and beam deflections in mm with no conversion factors.
 * - Moments are reported in N·m (lever arms converted mm → m) because that
 *   is the unit a reader can sanity-check against intuition.
 */
import type { CheckResult, CheckStatus, Design, SolidSpec } from '@dm/core';

/** Standard gravity: newtons per kilogram. Loads are declared in kg. */
export const GRAVITY_N_PER_KG = 9.81;

/**
 * Bearing allowance: a shelf/slab does not bend over its full length — the
 * last ~20 mm at each end sits on its support. Span = length − 2 × 20 mm.
 */
export const BEARING_MM = 20;

/** Second moment of area, rectangle bent about its weak axis: I = b·h³/12. */
export function rectI(widthMm: number, thicknessMm: number): number {
  return (widthMm * thicknessMm ** 3) / 12;
}

/** Solid circular section: I = π·d⁴/64. */
export function rodI(diameterMm: number): number {
  return (Math.PI * diameterMm ** 4) / 64;
}

/** Hollow circular section: I = π·(D⁴ − d⁴)/64. */
export function tubeI(outerDiameterMm: number, wallMm: number): number {
  const inner = Math.max(0, outerDiameterMm - 2 * wallMm);
  return (Math.PI * (outerDiameterMm ** 4 - inner ** 4)) / 64;
}

/** Hollow rectangle a×b, wall t — I about the WEAK axis (min of both axes). */
export function rectTubeMinI(aMm: number, bMm: number, wallMm: number): number {
  const ai = Math.max(0, aMm - 2 * wallMm);
  const bi = Math.max(0, bMm - 2 * wallMm);
  const iAboutA = (bMm * aMm ** 3 - bi * ai ** 3) / 12;
  const iAboutB = (aMm * bMm ** 3 - ai * bi ** 3) / 12;
  return Math.min(iAboutA, iAboutB);
}

/**
 * Minimum-axis second moment of area for the axial solids a leg/stem can be.
 * Undefined means the section is not one we can evaluate honestly.
 *
 * Buckling always happens about the weakest axis, so every branch returns
 * the minimum I. Angle/channel profiles get a deliberately crude lower
 * bound: the weak-axis I of a single leg plate (ignores the compound
 * section entirely — conservative, documented, better than guessing high).
 */
export function minAxisI(solid: SolidSpec): number | undefined {
  switch (solid.kind) {
    case 'rod':
      return rodI(solid.diameter);
    case 'tube':
      return tubeI(solid.outerDiameter, solid.wallThickness);
    case 'turned': {
      // Conservative: the thinnest point of the turning governs.
      let rMin = Infinity;
      for (const p of solid.profile) rMin = Math.min(rMin, p.radius);
      if (!Number.isFinite(rMin)) return undefined;
      return rodI(2 * rMin);
    }
    case 'profile': {
      switch (solid.profile) {
        case 'square-tube':
          return rectTubeMinI(solid.a, solid.b, solid.wallThickness ?? Math.min(solid.a, solid.b) / 2);
        case 'round-tube':
          return tubeI(solid.a, solid.wallThickness ?? solid.a / 2);
        case 'flat-bar':
          return Math.min(rectI(solid.a, solid.b), rectI(solid.b, solid.a));
        case 'angle':
        case 'channel': {
          const t = solid.wallThickness ?? solid.b;
          return rectI(Math.max(solid.a, solid.b), t); // single-plate lower bound
        }
      }
      return undefined;
    }
    default:
      return undefined; // board/panel/slab/extrusion legs are not axial solids
  }
}

/** Compact number for check `detail` strings: 2 decimals, no trailing zeros noise. */
export function fmt(n: number): string {
  return String(Math.round(n * 100) / 100);
}

export function result(
  id: string,
  name: string,
  status: CheckStatus,
  detail: string,
  basis: string,
  partIds: string[],
): CheckResult {
  return { id, name, status, detail, basis, partIds };
}

/** The single n/a result a check emits when its inputs are absent. */
export function notApplicable(id: string, name: string, basis: string, reason: string): CheckResult {
  return result(id, name, 'n/a', reason, basis, []);
}

/** Severity order for CheckReport.worst: n/a < pass < warn < fail. */
export const STATUS_RANK: Record<CheckStatus, number> = { 'n/a': 0, pass: 1, warn: 2, fail: 3 };

/** True when the design declares any service load at all. */
export function hasAnyLoad(design: Design): boolean {
  const l = design.loads;
  return !!l && (l.shelfLoadKg !== undefined || l.topLoadKg !== undefined || l.tipPullKg !== undefined);
}

/** Copy count of a part (qty ≥ 1). */
export function copies(qty: number | undefined): number {
  return qty ?? 1;
}
