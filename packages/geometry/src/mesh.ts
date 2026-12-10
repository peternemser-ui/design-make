/**
 * Meshers for the eight parametric solids, in PART-LOCAL coordinates
 * (model.ts conventions):
 *   board/panel/slab — boxes spanning [0,length]×[0,thickness]×[0,width]
 *   rod/tube/turned  — surfaces of revolution along +Y, centred on the Y axis
 *   profile          — cross-section (section.ts, (z,y) plane) swept along +X
 *   extrusion        — XZ outline (ear-clip triangulated) swept from y=0 to depth
 *
 * Machining features (holes/dados/…) are intentionally OMITTED from meshes —
 * an allowed visual simplification; drawings (drawing.ts) always show them.
 *
 * Mesh style: triangles carry duplicated vertices (none shared across faces),
 * so flat faces stay crisp while curved surfaces get exact analytic normals.
 * Every triangle's winding is corrected against its supplied normal, so front
 * faces point outward consistently for back-face-culling renderers, and the
 * mesh's signed volume is positive (tests rely on this).
 */
import type { SolidSpec, Vec3 } from '@dm/core';
import type { MeshData, SolidMesher } from './api.js';
import { polygonArea, triangulate, type Point2 } from './triangulate.js';
import { profileSection } from './section.js';

const DEFAULT_SEGMENTS = 32;
const TAU = Math.PI * 2;

const v3 = (x: number, y: number, z: number): Vec3 => ({ x, y, z });

class MeshBuilder {
  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly indices: number[] = [];

  private pushVertex(p: Vec3, n: Vec3): void {
    const len = Math.hypot(n.x, n.y, n.z);
    const inv = len > 0 ? 1 / len : 0;
    this.positions.push(p.x, p.y, p.z);
    this.normals.push(n.x * inv, n.y * inv, n.z * inv);
  }

  /**
   * One triangle with per-vertex normals. Degenerate (zero-area) triangles
   * are skipped; winding is flipped when the geometric normal disagrees with
   * the supplied normals, so callers only have to get the NORMAL right.
   */
  tri(a: Vec3, b: Vec3, c: Vec3, na: Vec3, nb: Vec3, nc: Vec3): void {
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = b.z - a.z;
    const vx = c.x - a.x;
    const vy = c.y - a.y;
    const vz = c.z - a.z;
    const gx = uy * vz - uz * vy;
    const gy = uz * vx - ux * vz;
    const gz = ux * vy - uy * vx;
    if (gx * gx + gy * gy + gz * gz < 1e-12) return; // degenerate
    const dot = gx * (na.x + nb.x + nc.x) + gy * (na.y + nb.y + nc.y) + gz * (na.z + nb.z + nc.z);
    let pb = b;
    let pc = c;
    let qb = nb;
    let qc = nc;
    if (dot < 0) {
      pb = c;
      pc = b;
      qb = nc;
      qc = nb;
    }
    const base = this.positions.length / 3;
    this.pushVertex(a, na);
    this.pushVertex(pb, qb);
    this.pushVertex(pc, qc);
    this.indices.push(base, base + 1, base + 2);
  }

  /** Flat triangle. */
  face(a: Vec3, b: Vec3, c: Vec3, n: Vec3): void {
    this.tri(a, b, c, n, n, n);
  }

  /** Flat quad a-b-c-d in perimeter order. */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, n: Vec3): void {
    this.face(a, b, c, n);
    this.face(a, c, d, n);
  }

  build(): MeshData {
    return { positions: this.positions, normals: this.normals, indices: this.indices };
  }
}

/* --------------------------------- box --------------------------------- */

function addBox(b: MeshBuilder, sx: number, sy: number, sz: number): void {
  const p000 = v3(0, 0, 0);
  const p100 = v3(sx, 0, 0);
  const p010 = v3(0, sy, 0);
  const p110 = v3(sx, sy, 0);
  const p001 = v3(0, 0, sz);
  const p101 = v3(sx, 0, sz);
  const p011 = v3(0, sy, sz);
  const p111 = v3(sx, sy, sz);
  b.quad(p000, p010, p011, p001, v3(-1, 0, 0));
  b.quad(p100, p110, p111, p101, v3(1, 0, 0));
  b.quad(p000, p100, p101, p001, v3(0, -1, 0));
  b.quad(p010, p110, p111, p011, v3(0, 1, 0));
  b.quad(p000, p100, p110, p010, v3(0, 0, -1));
  b.quad(p001, p101, p111, p011, v3(0, 0, 1));
}

/* ------------------------- lathe surfaces (Y axis) ------------------------ */

/**
 * One band of a surface of revolution about Y between (y0,r0) and (y1,r1).
 * The outward normal in the (radial, y) plane is the profile tangent rotated
 * 90°: (nr, ny) = normalize(dy, −dr); `inward` flips it (tube bores).
 */
function latheBand(b: MeshBuilder, y0: number, r0: number, y1: number, r1: number, seg: number, inward = false): void {
  const dy = y1 - y0;
  const dr = r1 - r0;
  const len = Math.hypot(dy, dr) || 1;
  let nr = dy / len;
  let ny = -dr / len;
  if (inward) {
    nr = -nr;
    ny = -ny;
  }
  for (let i = 0; i < seg; i++) {
    const t0 = (TAU * i) / seg;
    const t1 = (TAU * (i + 1)) / seg;
    const c0 = Math.cos(t0);
    const s0 = Math.sin(t0);
    const c1 = Math.cos(t1);
    const s1 = Math.sin(t1);
    const a = v3(r0 * c0, y0, r0 * s0);
    const bb = v3(r0 * c1, y0, r0 * s1);
    const c = v3(r1 * c1, y1, r1 * s1);
    const d = v3(r1 * c0, y1, r1 * s0);
    const n0 = v3(nr * c0, ny, nr * s0);
    const n1 = v3(nr * c1, ny, nr * s1);
    b.tri(a, bb, c, n0, n1, n1);
    b.tri(a, c, d, n0, n1, n0);
  }
}

/** Horizontal cap at height y: full disc (rInner = 0) or annulus. */
function latheCap(b: MeshBuilder, y: number, rOuter: number, rInner: number, seg: number, up: boolean): void {
  const n = v3(0, up ? 1 : -1, 0);
  for (let i = 0; i < seg; i++) {
    const t0 = (TAU * i) / seg;
    const t1 = (TAU * (i + 1)) / seg;
    const o0 = v3(rOuter * Math.cos(t0), y, rOuter * Math.sin(t0));
    const o1 = v3(rOuter * Math.cos(t1), y, rOuter * Math.sin(t1));
    if (rInner > 0) {
      const i0 = v3(rInner * Math.cos(t0), y, rInner * Math.sin(t0));
      const i1 = v3(rInner * Math.cos(t1), y, rInner * Math.sin(t1));
      b.quad(o0, o1, i1, i0, n);
    } else {
      b.face(v3(0, y, 0), o0, o1, n);
    }
  }
}

/* ----------------------- round tube along X (profile) ---------------------- */

function tubeAlongX(b: MeshBuilder, cz: number, cy: number, R: number, r: number, length: number, seg: number): void {
  for (let i = 0; i < seg; i++) {
    const t0 = (TAU * i) / seg;
    const t1 = (TAU * (i + 1)) / seg;
    const y0 = Math.sin(t0);
    const z0 = Math.cos(t0);
    const y1 = Math.sin(t1);
    const z1 = Math.cos(t1);
    // Outer wall.
    b.tri(
      v3(0, cy + R * y0, cz + R * z0),
      v3(0, cy + R * y1, cz + R * z1),
      v3(length, cy + R * y1, cz + R * z1),
      v3(0, y0, z0),
      v3(0, y1, z1),
      v3(0, y1, z1),
    );
    b.tri(
      v3(0, cy + R * y0, cz + R * z0),
      v3(length, cy + R * y1, cz + R * z1),
      v3(length, cy + R * y0, cz + R * z0),
      v3(0, y0, z0),
      v3(0, y1, z1),
      v3(0, y0, z0),
    );
    if (r > 0) {
      // Inner wall (normals toward the axis).
      b.tri(
        v3(0, cy + r * y0, cz + r * z0),
        v3(0, cy + r * y1, cz + r * z1),
        v3(length, cy + r * y1, cz + r * z1),
        v3(0, -y0, -z0),
        v3(0, -y1, -z1),
        v3(0, -y1, -z1),
      );
      b.tri(
        v3(0, cy + r * y0, cz + r * z0),
        v3(length, cy + r * y1, cz + r * z1),
        v3(length, cy + r * y0, cz + r * z0),
        v3(0, -y0, -z0),
        v3(0, -y1, -z1),
        v3(0, -y0, -z0),
      );
    }
    // End caps (annular, or fans when solid).
    for (const [x, nx] of [
      [0, -1],
      [length, 1],
    ] as const) {
      const n = v3(nx, 0, 0);
      const o0 = v3(x, cy + R * y0, cz + R * z0);
      const o1 = v3(x, cy + R * y1, cz + R * z1);
      if (r > 0) {
        const i0 = v3(x, cy + r * y0, cz + r * z0);
        const i1 = v3(x, cy + r * y1, cz + r * z1);
        b.quad(o0, o1, i1, i0, n);
      } else {
        b.face(v3(x, cy, cz), o0, o1, n);
      }
    }
  }
}

/* ----------------------- polygon sweeps along X (profile) ------------------ */

/**
 * Side walls of a cross-section contour swept along +X. Contour points are
 * Point2 with .x ≡ z and .y ≡ y, counter-clockwise. For a CCW contour the
 * outward normal of edge p→q is (nz, ny) = normalize(dy, −dz); `inward`
 * negates it for cavity contours (material lies outside the inner contour).
 */
function sweepContour(b: MeshBuilder, pts: readonly Point2[], length: number, inward: boolean): void {
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const q = pts[(i + 1) % pts.length]!;
    const dz = q.x - p.x;
    const dy = q.y - p.y;
    const len = Math.hypot(dz, dy);
    if (len === 0) continue;
    let nz = dy / len;
    let ny = -dz / len;
    if (inward) {
      nz = -nz;
      ny = -ny;
    }
    const n = v3(0, ny, nz);
    b.quad(v3(0, p.y, p.x), v3(length, p.y, p.x), v3(length, q.y, q.x), v3(0, q.y, q.x), n);
  }
}

/** End caps of a simple (hole-free) swept polygon, ear-clip triangulated. */
function polygonCapsX(b: MeshBuilder, pts: readonly Point2[], length: number): void {
  const tris = triangulate(pts);
  for (let i = 0; i < tris.length; i += 3) {
    const p0 = pts[tris[i]!]!;
    const p1 = pts[tris[i + 1]!]!;
    const p2 = pts[tris[i + 2]!]!;
    b.face(v3(0, p0.y, p0.x), v3(0, p1.y, p1.x), v3(0, p2.y, p2.x), v3(-1, 0, 0));
    b.face(v3(length, p0.y, p0.x), v3(length, p1.y, p1.x), v3(length, p2.y, p2.x), v3(1, 0, 0));
  }
}

/** End caps of a rectangular ring section (square tube): 4 trapezoids per end. */
function ringCapsX(b: MeshBuilder, outer: readonly Point2[], inner: readonly Point2[], length: number): void {
  for (let i = 0; i < outer.length; i++) {
    const o0 = outer[i]!;
    const o1 = outer[(i + 1) % outer.length]!;
    const i0 = inner[i]!;
    const i1 = inner[(i + 1) % inner.length]!;
    b.quad(v3(0, o0.y, o0.x), v3(0, o1.y, o1.x), v3(0, i1.y, i1.x), v3(0, i0.y, i0.x), v3(-1, 0, 0));
    b.quad(v3(length, o0.y, o0.x), v3(length, o1.y, o1.x), v3(length, i1.y, i1.x), v3(length, i0.y, i0.x), v3(1, 0, 0));
  }
}

/* -------------------------------- mesher -------------------------------- */

export const meshSolid: SolidMesher = (solid: SolidSpec, opts?: { segments?: number }): MeshData => {
  const segRaw = opts?.segments ?? DEFAULT_SEGMENTS;
  const seg = Math.max(3, Math.min(128, Math.round(segRaw)));
  const b = new MeshBuilder();

  switch (solid.kind) {
    case 'board':
    case 'panel':
    case 'slab':
      addBox(b, solid.length, solid.thickness, solid.width);
      break;

    case 'rod': {
      const r = solid.diameter / 2;
      latheBand(b, 0, r, solid.length, r, seg);
      latheCap(b, 0, r, 0, seg, false);
      latheCap(b, solid.length, r, 0, seg, true);
      break;
    }

    case 'tube': {
      const R = solid.outerDiameter / 2;
      const r = Math.max(0, R - solid.wallThickness);
      latheBand(b, 0, R, solid.length, R, seg);
      if (r > 0) latheBand(b, 0, r, solid.length, r, seg, true);
      latheCap(b, 0, R, r, seg, false);
      latheCap(b, solid.length, R, r, seg, true);
      break;
    }

    case 'turned': {
      const prof = solid.profile;
      const first = prof[0];
      const last = prof[prof.length - 1];
      if (!first || !last) break;
      for (let i = 0; i < prof.length - 1; i++) {
        const p0 = prof[i]!;
        const p1 = prof[i + 1]!;
        latheBand(b, p0.y, p0.radius, p1.y, p1.radius, seg);
      }
      const boreR = (solid.boreDiameter ?? 0) / 2;
      if (boreR > 0) latheBand(b, first.y, boreR, last.y, boreR, seg, true);
      latheCap(b, first.y, first.radius, boreR, seg, false);
      latheCap(b, last.y, last.radius, boreR, seg, true);
      break;
    }

    case 'profile': {
      const sec = profileSection(solid);
      if (sec.kind === 'round') {
        tubeAlongX(b, sec.centerZ ?? 0, sec.centerY ?? 0, sec.outerR ?? 0, sec.innerR ?? 0, solid.length, seg);
      } else if (sec.kind === 'ring' && sec.inner) {
        sweepContour(b, sec.outer, solid.length, false);
        sweepContour(b, sec.inner, solid.length, true);
        ringCapsX(b, sec.outer, sec.inner, solid.length);
      } else {
        sweepContour(b, sec.outer, solid.length, false);
        polygonCapsX(b, sec.outer, solid.length);
      }
      break;
    }

    case 'extrusion': {
      // Normalise to CCW so edge normals and cap windings are consistent.
      const raw: Point2[] = solid.outline.map((p) => ({ x: p.x, y: p.z }));
      const pts = polygonArea(raw) < 0 ? [...raw].reverse() : raw;
      const d = solid.depth;
      // Side walls: outward normal of CCW edge p→q in (x,z) is (dz, −dx).
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i]!;
        const q = pts[(i + 1) % pts.length]!;
        const dx = q.x - p.x;
        const dz = q.y - p.y;
        const len = Math.hypot(dx, dz);
        if (len === 0) continue;
        const n = v3(dz / len, 0, -dx / len);
        b.quad(v3(p.x, 0, p.y), v3(q.x, 0, q.y), v3(q.x, d, q.y), v3(p.x, d, p.y), n);
      }
      // Caps via ear clipping.
      const tris = triangulate(pts);
      for (let i = 0; i < tris.length; i += 3) {
        const p0 = pts[tris[i]!]!;
        const p1 = pts[tris[i + 1]!]!;
        const p2 = pts[tris[i + 2]!]!;
        b.face(v3(p0.x, 0, p0.y), v3(p1.x, 0, p1.y), v3(p2.x, 0, p2.y), v3(0, -1, 0));
        b.face(v3(p0.x, d, p0.y), v3(p1.x, d, p1.y), v3(p2.x, d, p2.y), v3(0, 1, 0));
      }
      break;
    }
  }

  return b.build();
};
