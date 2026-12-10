/**
 * Cross-section geometry for linear metal profiles (ProfileSolid).
 *
 * Convention: profiles run along +X; the cross-section lives in the (z, y)
 * plane with the bounding box's min corner at z = 0, y = 0. Section contours
 * are Point2 where `.x` carries the z coordinate and `.y` the y coordinate
 * (the helpers in triangulate.ts are axis-agnostic). All contours are stored
 * counter-clockwise.
 *
 * Shapes:
 *   flat-bar    — rectangle a (width, z) × b (thickness, y)
 *   angle       — L-section: horizontal leg a wide along z, vertical leg b
 *                 tall along y, wall t; area = t(a + b − t)
 *   channel     — U-section opening up: web across the bottom, flanges at
 *                 both z edges; area = t(a + 2b − 2t)
 *   square-tube — rectangle a × b with concentric cavity, wall t;
 *                 area = ab − (a−2t)(b−2t)
 *   round-tube  — annulus, outer diameter a, wall t; area = π(R² − r²)
 */
import type { ProfileSolid } from '@dm/core';
import { polygonArea, polygonCentroid, type Point2 } from './triangulate.js';

export interface ProfileSection {
  kind: 'polygon' | 'ring' | 'round';
  /** Outer contour, counter-clockwise. Empty for kind 'round'. */
  outer: Point2[];
  /** Inner cavity contour (kind 'ring' only), counter-clockwise, same corner order as outer. */
  inner?: Point2[];
  /** Exact cross-section area, mm². */
  area: number;
  /** Section centroid (z in .x, y in .y). */
  centroid: Point2;
  extentZ: number;
  extentY: number;
  /** kind 'round' only. */
  outerR?: number;
  innerR?: number;
  centerZ?: number;
  centerY?: number;
}

/**
 * Wall thickness when the solid omits it: a tenth of the smaller cross
 * dimension — a typical commodity-profile proportion — clamped so opposite
 * walls never overlap. Documented default, not a standards table.
 */
export function profileWall(s: ProfileSolid): number {
  const t = s.wallThickness ?? Math.min(s.a, s.b) / 10;
  return Math.min(t, Math.min(s.a, s.b) / 2);
}

function polySection(outer: Point2[], extentZ: number, extentY: number): ProfileSection {
  return {
    kind: 'polygon',
    outer,
    area: Math.abs(polygonArea(outer)),
    centroid: polygonCentroid(outer),
    extentZ,
    extentY,
  };
}

export function profileSection(s: ProfileSolid): ProfileSection {
  const { a, b } = s;
  switch (s.profile) {
    case 'flat-bar':
      return polySection([{ x: 0, y: 0 }, { x: a, y: 0 }, { x: a, y: b }, { x: 0, y: b }], a, b);

    case 'angle': {
      const t = profileWall(s);
      return polySection(
        [
          { x: 0, y: 0 },
          { x: a, y: 0 },
          { x: a, y: t },
          { x: t, y: t },
          { x: t, y: b },
          { x: 0, y: b },
        ],
        a,
        b,
      );
    }

    case 'channel': {
      const t = profileWall(s);
      return polySection(
        [
          { x: 0, y: 0 },
          { x: a, y: 0 },
          { x: a, y: b },
          { x: a - t, y: b },
          { x: a - t, y: t },
          { x: t, y: t },
          { x: t, y: b },
          { x: 0, y: b },
        ],
        a,
        b,
      );
    }

    case 'square-tube': {
      const t = profileWall(s);
      if (t * 2 >= Math.min(a, b)) {
        // Walls meet in the middle: degenerates to a solid bar.
        return polySection([{ x: 0, y: 0 }, { x: a, y: 0 }, { x: a, y: b }, { x: 0, y: b }], a, b);
      }
      const outer: Point2[] = [{ x: 0, y: 0 }, { x: a, y: 0 }, { x: a, y: b }, { x: 0, y: b }];
      const inner: Point2[] = [
        { x: t, y: t },
        { x: a - t, y: t },
        { x: a - t, y: b - t },
        { x: t, y: b - t },
      ];
      return {
        kind: 'ring',
        outer,
        inner,
        area: a * b - (a - 2 * t) * (b - 2 * t),
        centroid: { x: a / 2, y: b / 2 },
        extentZ: a,
        extentY: b,
      };
    }

    case 'round-tube': {
      // `a` is the outer diameter; `b` is unused for round sections.
      const R = a / 2;
      const t = Math.min(s.wallThickness ?? a / 10, R);
      const r = Math.max(0, R - t);
      return {
        kind: 'round',
        outer: [],
        area: Math.PI * (R * R - r * r),
        centroid: { x: R, y: R },
        extentZ: a,
        extentY: a,
        outerR: R,
        innerR: r,
        centerZ: R,
        centerY: R,
      };
    }
  }
}
