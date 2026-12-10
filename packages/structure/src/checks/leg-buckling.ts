/**
 * Leg-buckling check — Euler critical load of the weakest leg/stem axis.
 *
 *   Pcr = π²EI / (KL)²   with K = 1 (pinned-pinned, conservative for
 *                         furniture legs that are screwed, not fixed)
 *
 * Each leg's share of load is the declared gravity loads (topLoadKg plus
 * shelfLoadKg per shelf copy) plus the weight the legs carry (assembly mass
 * minus the legs themselves), split evenly across all leg/stem copies.
 *
 * Verdict: a required safety factor of 3 (classic column practice — Euler
 * is an upper bound that real crookedness and load eccentricity never
 * reach). pass when Pcr ≥ 3·P, warn when Pcr ≥ P (stands, but below the
 * required factor), fail when the leg would actually buckle (Pcr < P).
 *
 * n/a when neither topLoadKg nor shelfLoadKg is declared — loads are never
 * guessed, and a self-weight-only verdict would be misleading.
 */
import type { CheckResult, Design, PartInstance } from '@dm/core';
import { assemblyMass, partMass } from '@dm/geometry';
import { engineeringFor } from '../engineering.js';
import { GRAVITY_N_PER_KG, copies, fmt, minAxisI, notApplicable, result } from './common.js';

const CHECK_NAME = 'Leg buckling';
const BASIS = 'Euler Pcr = π²EI/L² (K = 1, pinned-pinned) on the weakest section axis; required safety factor 3';

/** Required ratio of critical load to the leg's share of load. */
export const BUCKLING_SAFETY_FACTOR = 3;

/** Pure Euler critical load in N — exported so tests can assert magnitude. */
export function eulerCriticalLoadN(modulusMPa: number, inertiaMm4: number, lengthMm: number): number {
  return (Math.PI ** 2 * modulusMPa * inertiaMm4) / lengthMm ** 2;
}

function isLeg(part: PartInstance): boolean {
  return part.role === 'leg' || part.role === 'stem';
}

function axialLength(part: PartInstance): number | undefined {
  const s = part.solid;
  if (s.kind === 'rod' || s.kind === 'tube' || s.kind === 'turned' || s.kind === 'profile') return s.length;
  return undefined;
}

export function checkLegBuckling(design: Design): CheckResult[] {
  const loads = design.loads;
  if (loads?.topLoadKg === undefined && loads?.shelfLoadKg === undefined) {
    return [
      notApplicable(
        'leg-buckling',
        CHECK_NAME,
        BASIS,
        'n/a — no topLoadKg/shelfLoadKg declared; axial loads are never guessed',
      ),
    ];
  }

  const legs = design.parts.filter((p) => isLeg(p) && axialLength(p) !== undefined);
  if (legs.length === 0) {
    return [notApplicable('leg-buckling', CHECK_NAME, BASIS, 'n/a — no leg/stem parts with an axial solid')];
  }

  // Applied service load: the top load plus the full shelf load on every shelf copy.
  const shelfCopies = design.parts
    .filter((p) => p.role === 'shelf')
    .reduce((n, p) => n + copies(p.qty), 0);
  const appliedKg = (loads.topLoadKg ?? 0) + (loads.shelfLoadKg ?? 0) * shelfCopies;

  // Dead load the legs carry: everything except the legs themselves.
  const legCount = legs.reduce((n, p) => n + copies(p.qty), 0);
  const legMassKg = legs.reduce((m, p) => m + partMass(p) * copies(p.qty), 0);
  const supportedKg = Math.max(0, assemblyMass(design).totalKg - legMassKg);
  const perLegN = ((appliedKg + supportedKg) * GRAVITY_N_PER_KG) / legCount;

  return legs.map((part) => {
    const length = axialLength(part) as number; // filtered above
    const inertia = minAxisI(part.solid);
    if (inertia === undefined) {
      return result(
        `leg-buckling:${part.id}`,
        CHECK_NAME,
        'n/a',
        `n/a — section of "${part.id}" is not one the Euler check can evaluate`,
        BASIS,
        [part.id],
      );
    }
    const eng = engineeringFor(part.material.species);
    if (!eng) {
      return result(
        `leg-buckling:${part.id}`,
        CHECK_NAME,
        'n/a',
        `n/a — no engineering properties for species "${part.material.species}"`,
        BASIS,
        [part.id],
      );
    }

    const pcr = eulerCriticalLoadN(eng.modulusMPa, inertia, length);
    const ratio = perLegN > 0 ? pcr / perLegN : Infinity;
    const status = ratio >= BUCKLING_SAFETY_FACTOR ? 'pass' : ratio >= 1 ? 'warn' : 'fail';
    const detail =
      `critical load ${fmt(pcr)} N vs ${fmt(perLegN)} N per leg ` +
      `(${fmt(appliedKg)} kg applied + ${fmt(supportedKg)} kg carried mass over ${legCount} leg${legCount === 1 ? '' : 's'}; ` +
      `E = ${fmt(eng.modulusMPa)} MPa, I_min = ${fmt(inertia)} mm⁴, L = ${fmt(length)} mm); ` +
      `safety ratio ${fmt(ratio)} (required ${BUCKLING_SAFETY_FACTOR})`;

    return result(`leg-buckling:${part.id}`, CHECK_NAME, status, detail, BASIS, [part.id]);
  });
}
