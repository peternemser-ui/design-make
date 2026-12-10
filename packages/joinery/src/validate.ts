import { MATERIAL_SPECIES } from '@dm/core';
import type { Design, PartInstance, SolidSpec, ValidationIssue } from '@dm/core';
import type { JointRule, ValidateJointsFn } from './api.js';
import { JOINT_RULES } from './rules.js';

/** A joint of strengthClass ≤ 2 carrying a part heavier than this gets a warning. */
const HEAVY_PART_KG = 10;
const WEAK_STRENGTH_CLASS = 2;

/**
 * Bounding-box volume of a solid in mm³.
 *
 * The exact per-kind volume belongs to @dm/geometry (PartVolumeFn); the
 * dependency DAG forbids joinery from importing geometry, so this is a
 * deliberately simple box approximation computed from the solid dims alone.
 * It OVERESTIMATES hollow/round shapes (tube, rod, turned, open profiles),
 * which is acceptable here: it only feeds the conservative "weak joint on a
 * heavy part" warning, never a price or a structural number.
 */
function boxApproxVolumeMm3(solid: SolidSpec): number {
  switch (solid.kind) {
    case 'board':
    case 'panel':
    case 'slab':
      return solid.length * solid.width * solid.thickness;
    case 'rod':
      return solid.diameter * solid.diameter * solid.length;
    case 'tube':
      return solid.outerDiameter * solid.outerDiameter * solid.length;
    case 'profile':
      return solid.a * solid.b * solid.length;
    case 'turned': {
      let maxRadius = 0;
      for (const p of solid.profile) maxRadius = Math.max(maxRadius, p.radius);
      return (2 * maxRadius) * (2 * maxRadius) * solid.length;
    }
    case 'extrusion': {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const p of solid.outline) {
        minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
        minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
      }
      if (!Number.isFinite(minX)) return 0;
      return (maxX - minX) * (maxZ - minZ) * solid.depth;
    }
  }
}

/** Approximate single-copy mass via box volume × species density; undefined when the species is unknown. */
function approxMassKg(part: PartInstance): number | undefined {
  const species = MATERIAL_SPECIES[part.material.species];
  if (!species) return undefined;
  return (boxApproxVolumeMm3(part.solid) / 1e9) * species.densityKgM3;
}

/**
 * Joint-level validation:
 * - error  — physically impossible joints: the material pair is not in the
 *            rule's allowedPairs (weld on wood, cam-lock into steel, ...).
 * - warning — inadvisable joints: strengthClass ≤ 2 asked to carry a part
 *            over 10 kg (box-approx mass).
 *
 * Referential integrity (unknown part ids, duplicate ids) is validateDesign's
 * job in core, but unknown parts referenced by a joint are re-flagged here so
 * validateJoints is safe to call standalone.
 */
export const validateJoints: ValidateJointsFn = (design) => {
  const issues: ValidationIssue[] = [];
  const parts = new Map(design.parts.map((p) => [p.id, p]));

  design.joints.forEach((joint, i) => {
    const rule: JointRule | undefined = JOINT_RULES[joint.kind];
    if (!rule) {
      issues.push({ severity: 'error', path: `joints[${i}].kind`, message: `unknown joint kind "${String(joint.kind)}"` });
      return;
    }

    const partA = parts.get(joint.a.partId);
    const partB = parts.get(joint.b.partId);
    if (!partA || !partB) {
      if (!partA) issues.push({ severity: 'error', path: `joints[${i}].a`, message: `unknown part "${joint.a.partId}"` });
      if (!partB) issues.push({ severity: 'error', path: `joints[${i}].b`, message: `unknown part "${joint.b.partId}"` });
      return;
    }

    const classA = partA.material.class;
    const classB = partB.material.class;
    // allowedPairs are unordered: match either orientation.
    const pairOk = rule.allowedPairs.some(([x, y]) => (x === classA && y === classB) || (x === classB && y === classA));
    if (!pairOk) {
      issues.push({
        severity: 'error',
        path: `joints[${i}]`,
        message: `joint "${joint.id}": ${rule.name} cannot join ${classA} ("${partA.id}") to ${classB} ("${partB.id}")`,
      });
      return; // an impossible joint needs no further advice
    }

    if (rule.strengthClass <= WEAK_STRENGTH_CLASS) {
      for (const part of [partA, partB]) {
        const kg = approxMassKg(part);
        if (kg !== undefined && kg > HEAVY_PART_KG) {
          issues.push({
            severity: 'warning',
            path: `joints[${i}]`,
            message: `joint "${joint.id}": ${rule.name} (strength ${rule.strengthClass}/5) carries "${part.id}" (~${kg.toFixed(1)} kg) — use a stronger joint for parts over ${HEAVY_PART_KG} kg`,
          });
        }
      }
    }
  });

  return issues;
};
