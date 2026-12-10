/**
 * Axis-aligned bounds and the floor footprint of an assembly.
 *
 * World AABBs are computed by transforming the 8 corners of each part copy's
 * LOCAL AABB — exact for boxes under 90° rotations and conservative (never
 * too small) for everything else, which is what the downstream stability
 * checks need.
 */
import type { Design, SolidSpec, Vec3 } from '@dm/core';
import type { AssemblyBoundsFn, FootprintFn } from './api.js';
import { profileSection } from './section.js';
import { applyTransform, partTransforms } from './transform.js';

export interface Aabb {
  min: Vec3;
  max: Vec3;
}

/** Part-local AABB per the local-coordinate conventions in model.ts. */
export function localBounds(solid: SolidSpec): Aabb {
  switch (solid.kind) {
    case 'board':
    case 'panel':
    case 'slab':
      return {
        min: { x: 0, y: 0, z: 0 },
        max: { x: solid.length, y: solid.thickness, z: solid.width },
      };
    case 'rod': {
      const r = solid.diameter / 2;
      return { min: { x: -r, y: 0, z: -r }, max: { x: r, y: solid.length, z: r } };
    }
    case 'tube': {
      const r = solid.outerDiameter / 2;
      return { min: { x: -r, y: 0, z: -r }, max: { x: r, y: solid.length, z: r } };
    }
    case 'turned': {
      let rMax = 0;
      let y0 = 0;
      let y1 = 0;
      const first = solid.profile[0];
      const last = solid.profile[solid.profile.length - 1];
      if (first && last) {
        y0 = first.y;
        y1 = last.y;
        for (const p of solid.profile) rMax = Math.max(rMax, p.radius);
      }
      return { min: { x: -rMax, y: y0, z: -rMax }, max: { x: rMax, y: y1, z: rMax } };
    }
    case 'profile': {
      const sec = profileSection(solid);
      return {
        min: { x: 0, y: 0, z: 0 },
        max: { x: solid.length, y: sec.extentY, z: sec.extentZ },
      };
    }
    case 'extrusion': {
      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const p of solid.outline) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z);
        maxZ = Math.max(maxZ, p.z);
      }
      if (!Number.isFinite(minX)) {
        minX = maxX = minZ = maxZ = 0;
      }
      return { min: { x: minX, y: 0, z: minZ }, max: { x: maxX, y: solid.depth, z: maxZ } };
    }
  }
}

function aabbCorners(b: Aabb): Vec3[] {
  const { min, max } = b;
  return [
    { x: min.x, y: min.y, z: min.z },
    { x: max.x, y: min.y, z: min.z },
    { x: min.x, y: max.y, z: min.z },
    { x: max.x, y: max.y, z: min.z },
    { x: min.x, y: min.y, z: max.z },
    { x: max.x, y: min.y, z: max.z },
    { x: min.x, y: max.y, z: max.z },
    { x: max.x, y: max.y, z: max.z },
  ];
}

/** World AABB of one placed copy: transform all 8 local corners, re-box. */
function worldAabb(local: Aabb, transform: Parameters<typeof applyTransform>[0]): Aabb {
  const min: Vec3 = { x: Infinity, y: Infinity, z: Infinity };
  const max: Vec3 = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const corner of aabbCorners(local)) {
    const w = applyTransform(transform, corner);
    min.x = Math.min(min.x, w.x);
    min.y = Math.min(min.y, w.y);
    min.z = Math.min(min.z, w.z);
    max.x = Math.max(max.x, w.x);
    max.y = Math.max(max.y, w.y);
    max.z = Math.max(max.z, w.z);
  }
  return { min, max };
}

/** Every placed copy's world AABB, in deterministic part/copy order. */
function copyAabbs(design: Design): Aabb[] {
  const out: Aabb[] = [];
  for (const part of design.parts) {
    const local = localBounds(part.solid);
    for (const t of partTransforms(part)) out.push(worldAabb(local, t));
  }
  return out;
}

export const assemblyBounds: AssemblyBoundsFn = (design: Design) => {
  const boxes = copyAabbs(design);
  if (boxes.length === 0) {
    return { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } };
  }
  const min: Vec3 = { x: Infinity, y: Infinity, z: Infinity };
  const max: Vec3 = { x: -Infinity, y: -Infinity, z: -Infinity };
  for (const b of boxes) {
    min.x = Math.min(min.x, b.min.x);
    min.y = Math.min(min.y, b.min.y);
    min.z = Math.min(min.z, b.min.z);
    max.x = Math.max(max.x, b.max.x);
    max.y = Math.max(max.y, b.max.y);
    max.z = Math.max(max.z, b.max.z);
  }
  return { min, max };
};

/**
 * Support-polygon bounding box: the x/z extent of the copies that actually
 * touch the floor — those whose AABB bottom lies within 2 mm of the
 * assembly's lowest y. Judged per COPY, so a part with one floor copy and one
 * raised copy contributes only the floor copy.
 */
export const footprint: FootprintFn = (design: Design) => {
  const boxes = copyAabbs(design);
  if (boxes.length === 0) {
    return { minX: 0, maxX: 0, minZ: 0, maxZ: 0 };
  }
  let lowest = Infinity;
  for (const b of boxes) lowest = Math.min(lowest, b.min.y);

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const b of boxes) {
    if (b.min.y > lowest + 2) continue;
    minX = Math.min(minX, b.min.x);
    maxX = Math.max(maxX, b.max.x);
    minZ = Math.min(minZ, b.min.z);
    maxZ = Math.max(maxZ, b.max.z);
  }
  return { minX, maxX, minZ, maxZ };
};
