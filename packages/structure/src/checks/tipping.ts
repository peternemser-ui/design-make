/**
 * Tipping check — rigid-body overturning about the support edge.
 *
 *   M_overturn = P·g·h_top      (declared horizontal pull at the very top)
 *   M_restore  = m·g·d_edge     (assembly weight over the nearest footprint edge)
 *
 * The pull height is the assembly's top (worst case: a child pulling the
 * highest shelf edge). The restoring lever arm d_edge is the horizontal
 * distance from the center of mass to the NEAREST edge of the support
 * polygon's bounding box (worst tipping direction). Both moments are
 * reported in N·m.
 *
 * Verdict uses a stability safety factor of 1.5 (conservative practice for
 * free-standing furniture): pass when M_restore ≥ 1.5·M_overturn, warn when
 * it merely exceeds it, fail when the piece actually goes over.
 *
 * n/a when loads.tipPullKg is absent — tip loads are never guessed.
 */
import type { CheckResult, CheckStatus, Design } from '@dm/core';
import { assemblyBounds, assemblyMass, footprint } from '@dm/geometry';
import { GRAVITY_N_PER_KG, fmt, notApplicable, result } from './common.js';

const CHECK_NAME = 'Tipping stability';
const BASIS =
  'rigid-body overturning: M_over = P·g·h_top vs M_rest = m·g·d_edge (CoM over nearest footprint-bbox edge); ' +
  'required stability factor 1.5';

/** Required ratio of restoring to overturning moment. */
export const TIP_SAFETY_FACTOR = 1.5;

export interface TippingInput {
  massKg: number;
  comXMm: number;
  comZMm: number;
  footprint: { minX: number; maxX: number; minZ: number; maxZ: number };
  topHeightMm: number;
  pullKg: number;
}

export interface TippingOutcome {
  overturnNm: number;
  restoringNm: number;
  armMm: number;
  ratio: number;
  status: CheckStatus;
}

/** Pure moment balance — exported so tests can assert magnitudes directly. */
export function computeTipping(input: TippingInput): TippingOutcome {
  const { comXMm, comZMm, footprint: fp, pullKg, topHeightMm, massKg } = input;
  // Nearest-edge lever arm; a CoM outside the footprint has no restoring arm.
  const armMm = Math.max(
    0,
    Math.min(comXMm - fp.minX, fp.maxX - comXMm, comZMm - fp.minZ, fp.maxZ - comZMm),
  );
  const overturnNm = (pullKg * GRAVITY_N_PER_KG * topHeightMm) / 1000;
  const restoringNm = (massKg * GRAVITY_N_PER_KG * armMm) / 1000;
  const ratio = overturnNm > 0 ? restoringNm / overturnNm : Infinity;
  const status: CheckStatus = ratio >= TIP_SAFETY_FACTOR ? 'pass' : ratio >= 1 ? 'warn' : 'fail';
  return { overturnNm, restoringNm, armMm, ratio, status };
}

export function checkTipping(design: Design): CheckResult[] {
  const pullKg = design.loads?.tipPullKg;
  if (pullKg === undefined) {
    return [
      notApplicable('tipping', CHECK_NAME, BASIS, 'n/a — no tipPullKg declared; tip loads are never guessed'),
    ];
  }

  const mass = assemblyMass(design);
  const bounds = assemblyBounds(design);
  const fp = footprint(design);
  if (!(mass.totalKg > 0)) {
    return [notApplicable('tipping', CHECK_NAME, BASIS, 'n/a — assembly has no mass to restore with')];
  }

  const outcome = computeTipping({
    massKg: mass.totalKg,
    comXMm: mass.centerOfMass.x,
    comZMm: mass.centerOfMass.z,
    footprint: fp,
    topHeightMm: bounds.max.y,
    pullKg,
  });

  let detail =
    `overturning ${fmt(outcome.overturnNm)} N·m (${fmt(pullKg)} kg pull at ${fmt(bounds.max.y)} mm) vs ` +
    `restoring ${fmt(outcome.restoringNm)} N·m (${fmt(mass.totalKg)} kg over a ${fmt(outcome.armMm)} mm edge arm); ` +
    `stability ratio ${fmt(outcome.ratio)} (required ${TIP_SAFETY_FACTOR})`;

  // A design that declares wall anchoring is rated WITH its strap: a
  // free-standing fail becomes a warning conditioned on the anchor being
  // installed — never a silent pass, and the ratio stays in the report.
  let status = outcome.status;
  if (status !== 'pass' && design.loads?.wallAnchored) {
    status = 'warn';
    detail += '; free-standing it tips — acceptable ONLY with the declared wall anchor installed';
  }

  return [
    result(
      'tipping',
      CHECK_NAME,
      status,
      detail,
      BASIS,
      design.parts.map((p) => p.id),
    ),
  ];
}
