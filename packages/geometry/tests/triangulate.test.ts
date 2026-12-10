import { describe, expect, it } from 'vitest';
import { polygonArea, polygonCentroid, triangulate, type Point2 } from '@dm/geometry';

function triangleAreaSum(pts: readonly Point2[], tris: readonly number[]): number {
  let sum = 0;
  for (let i = 0; i < tris.length; i += 3) {
    const a = pts[tris[i]!]!;
    const b = pts[tris[i + 1]!]!;
    const c = pts[tris[i + 2]!]!;
    sum += Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2;
  }
  return sum;
}

const SQUARE: Point2[] = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

// Concave L: 4×1 base plus a 1×2 upright — area 6.
const L_SHAPE: Point2[] = [
  { x: 0, y: 0 },
  { x: 4, y: 0 },
  { x: 4, y: 1 },
  { x: 1, y: 1 },
  { x: 1, y: 3 },
  { x: 0, y: 3 },
];

describe('polygonArea', () => {
  it('is positive for counter-clockwise winding', () => {
    expect(polygonArea(SQUARE)).toBeCloseTo(1, 12);
  });

  it('is negative for clockwise winding', () => {
    expect(polygonArea([...SQUARE].reverse())).toBeCloseTo(-1, 12);
  });

  it('matches the decomposed L-shape area', () => {
    expect(polygonArea(L_SHAPE)).toBeCloseTo(6, 12);
  });
});

describe('polygonCentroid', () => {
  it('finds the square centre', () => {
    const c = polygonCentroid(SQUARE);
    expect(c.x).toBeCloseTo(0.5, 12);
    expect(c.y).toBeCloseTo(0.5, 12);
  });

  it('finds the L-shape centroid (area-weighted rectangles)', () => {
    // base 4×1 at (2, 0.5), upright 1×2 at (0.5, 2): (4·2+2·0.5)/6, (4·0.5+2·2)/6.
    const c = polygonCentroid(L_SHAPE);
    expect(c.x).toBeCloseTo(1.5, 12);
    expect(c.y).toBeCloseTo(1, 12);
  });
});

describe('triangulate (ear clipping)', () => {
  it('triangulates a convex square into 2 triangles preserving area', () => {
    const tris = triangulate(SQUARE);
    expect(tris.length).toBe(6);
    expect(triangleAreaSum(SQUARE, tris)).toBeCloseTo(Math.abs(polygonArea(SQUARE)), 9);
  });

  it('triangulates a concave L-shape into n−2 triangles preserving area', () => {
    const tris = triangulate(L_SHAPE);
    expect(tris.length).toBe((L_SHAPE.length - 2) * 3);
    expect(triangleAreaSum(L_SHAPE, tris)).toBeCloseTo(6, 9);
  });

  it('handles clockwise input', () => {
    const cw = [...L_SHAPE].reverse();
    const tris = triangulate(cw);
    expect(triangleAreaSum(cw, tris)).toBeCloseTo(6, 9);
    for (const i of tris) {
      expect(Number.isInteger(i)).toBe(true);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThan(cw.length);
    }
  });

  it('returns nothing for degenerate input', () => {
    expect(triangulate([{ x: 0, y: 0 }, { x: 1, y: 1 }])).toEqual([]);
  });
});
