/**
 * Joint-load check — a coarse heuristic, warn-level only.
 *
 * Each joint kind gets a strength class 1 (weakest) … 5 (strongest) and each
 * class a conservative "carried mass" capacity. A joint carries the mass of
 * the part that attaches through it (end `b` of the joint — one copy) plus
 * that part's declared service load when it is a shelf or top. When the
 * carried mass exceeds the class capacity the joint is flagged.
 *
 * The class table mirrors @dm/joinery's strengthClass values but is
 * duplicated here on purpose: the dependency DAG (core ← geometry ←
 * structure) forbids structure from importing joinery. Keep the two tables
 * aligned by review.
 *
 * n/a when the design declares no loads at all — without service loads the
 * estimate would be self-weight-only and give false confidence.
 */
import type { CheckResult, Design, JointKind, PartInstance } from '@dm/core';
import { partMass } from '@dm/geometry';
import { fmt, hasAnyLoad, notApplicable, result } from './common.js';

const CHECK_NAME = 'Joint load';
const BASIS = 'joint strength-class capacity table (heuristic) vs carried mass; warn-level only';

/** Strength class per joint kind — mirror of @dm/joinery (see header note). */
export const JOINT_STRENGTH_CLASS: Record<JointKind, 1 | 2 | 3 | 4 | 5> = {
  'butt-screw': 2,
  'pocket-screw': 3,
  dowel: 3,
  'cam-lock': 2,
  dado: 4,
  rabbet: 3,
  'mortise-tenon': 5,
  bracket: 2,
  'bolt-through': 5,
  'threaded-insert': 4,
  weld: 5,
  adhesive: 2,
  'threaded-rod': 4,
};

/** Heuristic carried-mass capacity (kg) per strength class. */
export const CLASS_CAPACITY_KG: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 5,
  2: 15,
  3: 30,
  4: 60,
  5: 120,
};

export function checkJointLoad(design: Design): CheckResult[] {
  if (!hasAnyLoad(design)) {
    return [
      notApplicable(
        'joint-load',
        CHECK_NAME,
        BASIS,
        'n/a — no service loads declared; carried-load estimates are never guessed',
      ),
    ];
  }
  if (design.joints.length === 0) {
    return [notApplicable('joint-load', CHECK_NAME, BASIS, 'n/a — design has no joints')];
  }

  const byId = new Map<string, PartInstance>(design.parts.map((p) => [p.id, p]));

  return design.joints.map((joint) => {
    const attached = byId.get(joint.b.partId);
    if (!attached) {
      return result(
        `joint-load:${joint.id}`,
        CHECK_NAME,
        'n/a',
        `n/a — joint references unknown part "${joint.b.partId}"`,
        BASIS,
        [joint.a.partId],
      );
    }

    const selfKg = partMass(attached); // one copy — the copy this joint holds
    const serviceKg =
      attached.role === 'shelf'
        ? design.loads?.shelfLoadKg ?? 0
        : attached.role === 'top'
          ? design.loads?.topLoadKg ?? 0
          : 0;
    const carriedKg = selfKg + serviceKg;

    const strengthClass = JOINT_STRENGTH_CLASS[joint.kind];
    const capacityKg = CLASS_CAPACITY_KG[strengthClass];
    const status = carriedKg > capacityKg ? 'warn' : 'pass';
    const detail =
      `${joint.kind} (class ${strengthClass}, capacity ${fmt(capacityKg)} kg) carries ` +
      `${fmt(carriedKg)} kg ("${attached.id}" self ${fmt(selfKg)} kg + service ${fmt(serviceKg)} kg)`;

    return result(`joint-load:${joint.id}`, CHECK_NAME, status, detail, BASIS, [joint.a.partId, joint.b.partId]);
  });
}
