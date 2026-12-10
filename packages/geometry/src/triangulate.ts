/**
 * 2D polygon helpers: shoelace area, centroid, and ear-clipping
 * triangulation of simple polygons (convex or concave, no self-intersection,
 * no holes). These back the extrusion mesher, the profile cross-section
 * sweeps, and the footprint/area computations elsewhere in the repo.
 *
 * Point2 is axis-agnostic: callers map whichever pair of 3D axes they are
 * working in onto `.x`/`.y` (e.g. the extrusion outline maps model x→x, z→y;
 * profile cross-sections map z→x, y→y).
 */

export interface Point2 {
  x: number;
  y: number;
}

/** Signed shoelace area: positive for counter-clockwise winding. */
export function polygonArea(pts: readonly Point2[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % pts.length]!;
    sum += p.x * q.y - q.x * p.y;
  }
  return sum / 2;
}

/** Area centroid. Winding-independent; degenerate (zero-area) polygons fall back to the vertex average. */
export function polygonCentroid(pts: readonly Point2[]): Point2 {
  const a = polygonArea(pts);
  if (pts.length === 0) return { x: 0, y: 0 };
  if (Math.abs(a) < 1e-12) {
    let sx = 0;
    let sy = 0;
    for (const p of pts) {
      sx += p.x;
      sy += p.y;
    }
    return { x: sx / pts.length, y: sy / pts.length };
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % pts.length]!;
    const w = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * w;
    cy += (p.y + q.y) * w;
  }
  return { x: cx / (6 * a), y: cy / (6 * a) };
}

/** 2D cross product of (q−o) × (p−o): positive when p lies left of o→q. */
function cross2(o: Point2, q: Point2, p: Point2): number {
  return (q.x - o.x) * (p.y - o.y) - (q.y - o.y) * (p.x - o.x);
}

function strictlyInside(p: Point2, a: Point2, b: Point2, c: Point2, eps: number): boolean {
  // a,b,c counter-clockwise: strictly inside means left of every edge.
  return cross2(a, b, p) > eps && cross2(b, c, p) > eps && cross2(c, a, p) > eps;
}

/**
 * Ear-clipping triangulation. Accepts either winding (internally works
 * counter-clockwise) and returns a flat list of index triples into `pts`,
 * (pts.length − 2) triangles for well-formed input. O(n²) — outlines here are
 * small (brackets, shade frames), never meshes.
 */
export function triangulate(pts: readonly Point2[]): number[] {
  const n = pts.length;
  if (n < 3) return [];

  // Tolerance scales with the square of the outline's extent because the
  // quantities compared are cross products (areas).
  let ext = 0;
  for (const p of pts) ext = Math.max(ext, Math.abs(p.x), Math.abs(p.y));
  const eps = Math.max(1e-10, ext * ext * 1e-12);

  const order: number[] = pts.map((_, i) => i);
  if (polygonArea(pts) < 0) order.reverse();

  const tris: number[] = [];
  while (order.length > 3) {
    let clipped = false;
    for (let i = 0; i < order.length; i++) {
      const ip = order[(i + order.length - 1) % order.length]!;
      const ic = order[i]!;
      const inx = order[(i + 1) % order.length]!;
      const a = pts[ip]!;
      const b = pts[ic]!;
      const c = pts[inx]!;
      // Convex corner?
      if (cross2(a, b, c) <= eps) continue;
      // Ear is only clippable when no remaining vertex sits inside it.
      let blocked = false;
      for (const j of order) {
        if (j === ip || j === ic || j === inx) continue;
        if (strictlyInside(pts[j]!, a, b, c, eps)) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      tris.push(ip, ic, inx);
      order.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) {
      // Numerically stuck remainder (collinear chains). Emit the first corner
      // and drop its middle vertex to guarantee termination; this only adds a
      // (near) zero-area triangle for genuinely degenerate input.
      tris.push(order[0]!, order[1]!, order[2]!);
      order.splice(1, 1);
    }
  }
  tris.push(order[0]!, order[1]!, order[2]!);
  return tris;
}
