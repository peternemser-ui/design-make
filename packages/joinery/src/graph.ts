import type { Design, EulerDeg, PartInstance, SolidSpec, Vec3 } from '@dm/core';
import type { AssemblyGraphFn, AssemblyOrderFn } from './api.js';

/**
 * Connectivity + assembly ordering. Everything here is deterministic: maps
 * are built in design.parts order, neighbor lists and stages are sorted by
 * part id, and no randomness or wall-clock input exists anywhere.
 */

/** A part whose world bottom is within this of the assembly's lowest point counts as floor-supporting (same 2 mm convention as geometry's FootprintFn). */
const FLOOR_TOLERANCE_MM = 2;

/**
 * Local-space AABB of a solid.
 *
 * Exact meshes/bounds belong to @dm/geometry; the dependency DAG forbids
 * joinery from importing it, so this is a local approximation from the solid
 * dims. Conventions assumed (documented, coordinated with geometry):
 * - solids are CENTERED on the local origin;
 * - board/panel/slab: length→X, thickness→Y, width→Z (per core model.ts);
 * - rod/tube/turned: axis along Y (per core model.ts);
 * - profile: a stick along X with cross-section a→Z, b→Y;
 * - extrusion: outline coords in XZ are explicit (not re-centered), depth
 *   extruded symmetrically along Y.
 */
function localAabb(solid: SolidSpec): { min: Vec3; max: Vec3 } {
  switch (solid.kind) {
    case 'board':
    case 'panel':
    case 'slab':
      return box(solid.length / 2, solid.thickness / 2, solid.width / 2);
    case 'rod':
      return box(solid.diameter / 2, solid.length / 2, solid.diameter / 2);
    case 'tube':
      return box(solid.outerDiameter / 2, solid.length / 2, solid.outerDiameter / 2);
    case 'turned': {
      let maxRadius = 0;
      for (const p of solid.profile) maxRadius = Math.max(maxRadius, p.radius);
      return box(maxRadius, solid.length / 2, maxRadius);
    }
    case 'profile':
      return box(solid.length / 2, solid.b / 2, solid.a / 2);
    case 'extrusion': {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of solid.outline) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
      }
      if (!Number.isFinite(minX)) return box(0, solid.depth / 2, 0);
      return { min: { x: minX, y: -solid.depth / 2, z: minZ }, max: { x: maxX, y: solid.depth / 2, z: maxZ } };
    }
  }
}

function box(hx: number, hy: number, hz: number): { min: Vec3; max: Vec3 } {
  return { min: { x: -hx, y: -hy, z: -hz }, max: { x: hx, y: hy, z: hz } };
}

/** Intrinsic XYZ Euler rotation (degrees), i.e. v' = Rx·Ry·Rz·v: Rz applied first. */
function applyEuler(v: Vec3, r: EulerDeg): Vec3 {
  const rad = Math.PI / 180;
  const [sx, cx] = [Math.sin(r.rx * rad), Math.cos(r.rx * rad)];
  const [sy, cy] = [Math.sin(r.ry * rad), Math.cos(r.ry * rad)];
  const [sz, cz] = [Math.sin(r.rz * rad), Math.cos(r.rz * rad)];
  // Rz
  let x = v.x * cz - v.y * sz;
  let y = v.x * sz + v.y * cz;
  let z = v.z;
  // Ry
  const x2 = x * cy + z * sy;
  const z2 = -x * sy + z * cy;
  x = x2; z = z2;
  // Rx
  const y2 = y * cx - z * sx;
  const z3 = y * sx + z * cx;
  y = y2; z = z3;
  return { x, y, z };
}

/**
 * Lowest world Y the part reaches: transform.position.y plus the minimum Y
 * of the rotated local-AABB corners (an AABB-of-AABB approximation — fine
 * for stage ordering). For qty > 1 parts the minimum across the primary
 * transform and every copyTransform is used, so "legs ×4" count as
 * floor-supporting when any copy touches the floor.
 */
function worldBottomY(part: PartInstance): number {
  const aabb = localAabb(part.solid);
  const xs = [aabb.min.x, aabb.max.x];
  const ys = [aabb.min.y, aabb.max.y];
  const zs = [aabb.min.z, aabb.max.z];
  let bottom = Infinity;
  for (const t of [part.transform, ...(part.copyTransforms ?? [])]) {
    for (const x of xs) for (const y of ys) for (const z of zs) {
      const corner = applyEuler({ x, y, z }, t.rotation);
      bottom = Math.min(bottom, t.position.y + corner.y);
    }
  }
  return bottom;
}

/**
 * Undirected adjacency: partId → sorted ids of parts it is joined to.
 * Every part appears as a key (isolated parts map to []). Joints that
 * reference unknown parts or join a part to itself contribute no edge —
 * validateDesign/validateJoints report those.
 */
export const assemblyGraph: AssemblyGraphFn = (design) => {
  const adjacency = new Map<string, Set<string>>();
  for (const part of design.parts) {
    if (!adjacency.has(part.id)) adjacency.set(part.id, new Set());
  }
  for (const joint of design.joints) {
    const a = adjacency.get(joint.a.partId);
    const b = adjacency.get(joint.b.partId);
    if (!a || !b || joint.a.partId === joint.b.partId) continue;
    a.add(joint.b.partId);
    b.add(joint.a.partId);
  }
  const result = new Map<string, string[]>();
  for (const [id, neighbors] of adjacency) result.set(id, [...neighbors].sort());
  return result;
};

/**
 * Build stages:
 * 1. every part whose world bottom is within FLOOR_TOLERANCE_MM of the
 *    assembly's lowest bottom (the parts the piece stands on);
 * 2. BFS outward: each next stage is every unbuilt part joined to the
 *    previous stage, sorted by part id;
 * 3. a disconnected remainder (no joints into the built set) is re-seeded
 *    from the lowest-bottom remaining parts, so every part lands in exactly
 *    one stage even in a malformed design.
 */
export const assemblyOrder: AssemblyOrderFn = (design) => {
  if (design.parts.length === 0) return [];
  const graph = assemblyGraph(design);
  const bottoms = new Map<string, number>();
  for (const part of design.parts) {
    // First definition wins on duplicate ids (core validation flags those).
    if (!bottoms.has(part.id)) bottoms.set(part.id, worldBottomY(part));
  }

  const remaining = new Set([...bottoms.keys()].sort());
  const stages: string[][] = [];
  let frontier: string[] = [];

  const seedLowest = (): string[] => {
    let lowest = Infinity;
    for (const id of remaining) lowest = Math.min(lowest, bottoms.get(id) ?? 0);
    return [...remaining].filter((id) => (bottoms.get(id) ?? 0) <= lowest + FLOOR_TOLERANCE_MM).sort();
  };

  while (remaining.size > 0) {
    let stage: string[];
    if (frontier.length === 0) {
      stage = seedLowest();
    } else {
      const next = new Set<string>();
      for (const id of frontier) {
        for (const neighbor of graph.get(id) ?? []) {
          if (remaining.has(neighbor)) next.add(neighbor);
        }
      }
      stage = next.size > 0 ? [...next].sort() : seedLowest();
    }
    for (const id of stage) remaining.delete(id);
    stages.push(stage);
    frontier = stage;
  }

  return stages;
};
