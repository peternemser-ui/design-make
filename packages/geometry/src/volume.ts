/**
 * Exact volumes, masses and centers of mass.
 *
 * Volumes are closed-form per solid kind. Machining features (holes, dados,
 * rabbets, slots) remove a negligible fraction of stock, so they are
 * deliberately IGNORED throughout volume/mass/CoM — a documented
 * simplification; drawings always show them (drawing.ts).
 *
 * Formulae:
 *   board/panel/slab  L·W·T
 *   rod               π r² L
 *   tube              π (R² − r²) L, r = R − wall
 *   profile           sectionArea · L   (section.ts, exact per shape)
 *   turned            Σ frusta π·h·(r0² + r0r1 + r1²)/3 between adjacent
 *                     profile points, minus the bore cylinder over the
 *                     profile's spanned y-range
 *   extrusion         |shoelace(outline)| · depth
 */
import { MATERIAL_SPECIES } from '@dm/core';
import type { Design, SolidSpec, TurnedSolid, Vec3 } from '@dm/core';
import type { AssemblyMassFn, PartMassFn, PartVolumeFn } from './api.js';
import { polygonArea, polygonCentroid } from './triangulate.js';
import { profileSection } from './section.js';
import { applyTransform, partTransforms } from './transform.js';

/**
 * Volume plus first moment about y for a turned solid: each adjacent profile
 * pair forms a conical frustum. With r(t) = r0 + (r1−r0)t over t ∈ [0,1]:
 *   V  = π h ∫ r(t)² dt      = π h (r0² + r0·r1 + r1²)/3
 *   My = π ∫ r(y)² y dy      = y0·V + π h² (r0²/2 + 2 r0 d/3 + d²/4), d = r1−r0
 * The through-bore subtracts a cylinder spanning the profile's y-range with
 * its centroid at the span's midpoint.
 */
function turnedVolumeMoment(s: TurnedSolid): { volume: number; momentY: number } {
  let v = 0;
  let m = 0;
  for (let i = 0; i < s.profile.length - 1; i++) {
    const p0 = s.profile[i]!;
    const p1 = s.profile[i + 1]!;
    const h = p1.y - p0.y;
    const r0 = p0.radius;
    const r1 = p1.radius;
    const d = r1 - r0;
    const vi = (Math.PI * h * (r0 * r0 + r0 * r1 + r1 * r1)) / 3;
    const mi = p0.y * vi + Math.PI * h * h * ((r0 * r0) / 2 + (2 * r0 * d) / 3 + (d * d) / 4);
    v += vi;
    m += mi;
  }
  const first = s.profile[0];
  const last = s.profile[s.profile.length - 1];
  const boreR = (s.boreDiameter ?? 0) / 2;
  if (boreR > 0 && first && last) {
    const span = last.y - first.y;
    const vb = Math.PI * boreR * boreR * span;
    v -= vb;
    m -= (vb * (first.y + last.y)) / 2;
  }
  return { volume: v, momentY: m };
}

/** Exact volume of the base solid, mm³ (features ignored — see module note). */
export const partVolume: PartVolumeFn = (solid: SolidSpec): number => {
  switch (solid.kind) {
    case 'board':
    case 'panel':
    case 'slab':
      return solid.length * solid.width * solid.thickness;
    case 'rod': {
      const r = solid.diameter / 2;
      return Math.PI * r * r * solid.length;
    }
    case 'tube': {
      const R = solid.outerDiameter / 2;
      const r = Math.max(0, R - solid.wallThickness);
      return Math.PI * (R * R - r * r) * solid.length;
    }
    case 'profile':
      return profileSection(solid).area * solid.length;
    case 'turned':
      return turnedVolumeMoment(solid).volume;
    case 'extrusion':
      return Math.abs(polygonArea(solid.outline.map((p) => ({ x: p.x, y: p.z })))) * solid.depth;
  }
};

/**
 * Center of mass in PART-LOCAL coordinates (uniform density). Local frames
 * follow model.ts: boards span [0,L]×[0,T]×[0,W]; axial solids run along +Y
 * centred on the Y axis; profiles run along +X with the section's min corner
 * at z = 0, y = 0; extrusions sweep the XZ outline from y = 0 to depth.
 */
export function localCenterOfMass(solid: SolidSpec): Vec3 {
  switch (solid.kind) {
    case 'board':
    case 'panel':
    case 'slab':
      return { x: solid.length / 2, y: solid.thickness / 2, z: solid.width / 2 };
    case 'rod':
    case 'tube':
      return { x: 0, y: solid.length / 2, z: 0 };
    case 'turned': {
      const { volume, momentY } = turnedVolumeMoment(solid);
      return { x: 0, y: volume > 0 ? momentY / volume : 0, z: 0 };
    }
    case 'profile': {
      const sec = profileSection(solid);
      return { x: solid.length / 2, y: sec.centroid.y, z: sec.centroid.x };
    }
    case 'extrusion': {
      const c = polygonCentroid(solid.outline.map((p) => ({ x: p.x, y: p.z })));
      return { x: c.x, y: solid.depth / 2, z: c.y };
    }
  }
}

/** Mass of ONE copy, kg: volume (mm³ → m³ at 1e−9) × species density (kg/m³). */
export const partMass: PartMassFn = (part): number => {
  const info = MATERIAL_SPECIES[part.material.species];
  if (!info) {
    throw new Error(`partMass: unknown material species "${part.material.species}"`);
  }
  return partVolume(part.solid) * 1e-9 * info.densityKgM3;
};

/**
 * Total mass and world-space center of mass over every part copy. Each
 * copy's local CoM is carried through its full transform (rotation included),
 * then mass-weight-averaged.
 */
export const assemblyMass: AssemblyMassFn = (design: Design) => {
  let total = 0;
  let mx = 0;
  let my = 0;
  let mz = 0;
  for (const part of design.parts) {
    const m = partMass(part);
    if (m <= 0) continue;
    const local = localCenterOfMass(part.solid);
    for (const t of partTransforms(part)) {
      const world = applyTransform(t, local);
      total += m;
      mx += m * world.x;
      my += m * world.y;
      mz += m * world.z;
    }
  }
  if (total <= 0) return { totalKg: 0, centerOfMass: { x: 0, y: 0, z: 0 } };
  return { totalKg: total, centerOfMass: { x: mx / total, y: my / total, z: mz / total } };
};
