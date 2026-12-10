/**
 * Shelf-sag check — midspan deflection of a simply supported board/panel
 * under a uniformly distributed service load.
 *
 *   δ = 5wL⁴ / 384EI   with w = W/L (N/mm)  ⇔  δ = 5WL³ / 384EI
 *
 * where W is the total load in N, L the clear span in mm, E the species
 * modulus in MPa (N/mm²) and I = b·h³/12 the section's second moment of
 * area in mm⁴ (b = width, h = thickness). Span is the part's length minus a
 * 20 mm bearing allowance per end.
 *
 * Limits (per the product spec): the span/360 serviceability limit is the
 * HARD limit → fail; the "visible sag" threshold of 1 mm per 300 mm of span
 * (= span/300) → warn. Note that span/360 < span/300, so with these two
 * constants the hard limit governs first; the warn tier exists so the
 * thresholds can be tuned independently and so detail strings always report
 * both numbers.
 *
 * Deflection is computed from the DECLARED service load only. The shelf's
 * own weight is deliberately excluded: it is small next to any rated load,
 * and including it would make results depend on density guesses rather than
 * on what the user said the shelf must carry.
 */
import type { CheckResult, Design, PartInstance } from '@dm/core';
import { applyTransform, localBounds, partTransforms, type Aabb } from '@dm/geometry';
import { engineeringFor } from '../engineering.js';
import { BEARING_MM, GRAVITY_N_PER_KG, fmt, notApplicable, rectI, result } from './common.js';

const CHECK_NAME = 'Shelf sag';
const BASIS =
  'δ = 5wL⁴/384EI (simply supported, uniform load), I = bh³/12, span = length − 20 mm bearing per end; ' +
  'hard limit span/360, visible threshold 1 mm per 300 mm (warn)';

export interface ShelfSagInput {
  loadKg: number;
  spanMm: number;
  widthMm: number;
  thicknessMm: number;
  modulusMPa: number;
}

/** Pure midspan deflection in mm — exported so tests can assert magnitude. */
export function shelfSagDeflectionMm(input: ShelfSagInput): number {
  const totalLoadN = input.loadKg * GRAVITY_N_PER_KG;
  const inertia = rectI(input.widthMm, input.thicknessMm);
  // 5WL³/384EI — identical to 5wL⁴/384EI with w = W/L.
  return (5 * totalLoadN * input.spanMm ** 3) / (384 * input.modulusMPa * inertia);
}

interface Candidate {
  part: PartInstance;
  loadKg: number;
  length: number;
  width: number;
  thickness: number;
}

function candidates(design: Design): Candidate[] {
  const out: Candidate[] = [];
  for (const part of design.parts) {
    if (part.solid.kind !== 'board' && part.solid.kind !== 'panel') continue;
    const loadKg =
      part.role === 'shelf' ? design.loads?.shelfLoadKg : part.role === 'top' ? design.loads?.topLoadKg : undefined;
    if (loadKg === undefined) continue;
    out.push({
      part,
      loadKg,
      length: part.solid.length,
      width: part.solid.width,
      thickness: part.solid.thickness,
    });
  }
  return out;
}

/* ----------------- support-aware span derivation ----------------- *
 * The governing span is the largest clear gap between the parts that
 * actually BEAR the shelf: other parts whose world AABB crosses the
 * shelf's underside plane (±3 mm) and overlaps its plan. Two filters keep
 * the model honest:
 *  - a bearer must overlap the shelf's SHORT axis by ≥ 20 mm (a 3 mm back
 *    panel nailed along the rear edge is not a bearing surface);
 *  - a bearer must be a transverse band, not a full-length edge member
 *    (< 60% of the shelf's long extent) — front/back rails stiffen the
 *    edges but do not interrupt the span the 1D beam model bends over.
 * With fewer than two bearers the check falls back to the length-based
 * span (simply supported at the ends), which is the conservative reading.
 * End overhangs beyond the outermost bearers are ignored (short cantilevers
 * in every archetype this models).
 */
const SUPPORT_TOL_Y_MM = 3;
const MIN_BEARING_SHORT_MM = 20;
const MAX_BAND_FRACTION = 0.6;

function worldAabb(part: PartInstance, which: number): Aabb {
  const t = partTransforms(part)[which] ?? part.transform;
  const lb = localBounds(part.solid);
  const corners = [
    { x: lb.min.x, y: lb.min.y, z: lb.min.z },
    { x: lb.max.x, y: lb.min.y, z: lb.min.z },
    { x: lb.min.x, y: lb.max.y, z: lb.min.z },
    { x: lb.max.x, y: lb.max.y, z: lb.min.z },
    { x: lb.min.x, y: lb.min.y, z: lb.max.z },
    { x: lb.max.x, y: lb.min.y, z: lb.max.z },
    { x: lb.min.x, y: lb.max.y, z: lb.max.z },
    { x: lb.max.x, y: lb.max.y, z: lb.max.z },
  ].map((c) => applyTransform(t, c));
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  const zs = corners.map((c) => c.z);
  return {
    min: { x: Math.min(...xs), y: Math.min(...ys), z: Math.min(...zs) },
    max: { x: Math.max(...xs), y: Math.max(...ys), z: Math.max(...zs) },
  };
}

/** Largest clear gap between bearers, worst copy; undefined → fall back. */
export function supportedSpanMm(design: Design, shelf: PartInstance): number | undefined {
  let worst: number | undefined;
  const copies = partTransforms(shelf).length;
  for (let c = 0; c < copies; c++) {
    const sb = worldAabb(shelf, c);
    const long: 'x' | 'z' = sb.max.x - sb.min.x >= sb.max.z - sb.min.z ? 'x' : 'z';
    const short: 'x' | 'z' = long === 'x' ? 'z' : 'x';
    const longExtent = sb.max[long] - sb.min[long];

    const bands: Array<[number, number]> = [];
    for (const other of design.parts) {
      if (other.id === shelf.id) continue;
      const otherCopies = partTransforms(other).length;
      for (let oc = 0; oc < otherCopies; oc++) {
        const ob = worldAabb(other, oc);
        if (ob.min.y > sb.min.y + SUPPORT_TOL_Y_MM || ob.max.y < sb.min.y - SUPPORT_TOL_Y_MM) continue;
        const shortOverlap = Math.min(sb.max[short], ob.max[short]) - Math.max(sb.min[short], ob.min[short]);
        if (shortOverlap < MIN_BEARING_SHORT_MM) continue;
        const lo = Math.max(sb.min[long], ob.min[long]);
        const hi = Math.min(sb.max[long], ob.max[long]);
        if (hi <= lo) continue;
        if (hi - lo > MAX_BAND_FRACTION * longExtent) continue;
        bands.push([lo, hi]);
      }
    }
    if (bands.length < 2) return undefined;

    bands.sort((a, b) => a[0] - b[0]);
    const merged: Array<[number, number]> = [];
    for (const band of bands) {
      const last = merged[merged.length - 1];
      if (last && band[0] <= last[1]) last[1] = Math.max(last[1], band[1]);
      else merged.push([band[0], band[1]]);
    }
    if (merged.length < 2) return undefined;
    let maxGap = 0;
    for (let i = 1; i < merged.length; i++) {
      const prev = merged[i - 1];
      const cur = merged[i];
      if (prev && cur) maxGap = Math.max(maxGap, cur[0] - prev[1]);
    }
    worst = Math.max(worst ?? 0, maxGap);
  }
  return worst;
}

export function checkShelfSag(design: Design): CheckResult[] {
  const found = candidates(design);
  if (found.length === 0) {
    return [
      notApplicable(
        'shelf-sag',
        CHECK_NAME,
        BASIS,
        'n/a — no shelf/top board or panel with a declared shelfLoadKg/topLoadKg; loads are never guessed',
      ),
    ];
  }

  return found.map(({ part, loadKg, length, width, thickness }) => {
    const supported = supportedSpanMm(design, part);
    const span = supported !== undefined ? supported : length - 2 * BEARING_MM;
    const spanModel =
      supported !== undefined
        ? 'largest clear gap between bearers'
        : `length − ${BEARING_MM} mm bearing per end`;
    if (span <= 0) {
      if (supported !== undefined) {
        return result(
          `shelf-sag:${part.id}`,
          CHECK_NAME,
          'pass',
          'continuously supported — no clear gap between bearers, deflection negligible',
          BASIS,
          [part.id],
        );
      }
      return result(
        `shelf-sag:${part.id}`,
        CHECK_NAME,
        'n/a',
        `n/a — length ${fmt(length)} mm leaves no span after the 2 × ${BEARING_MM} mm bearing allowance`,
        BASIS,
        [part.id],
      );
    }
    const eng = engineeringFor(part.material.species);
    if (!eng) {
      return result(
        `shelf-sag:${part.id}`,
        CHECK_NAME,
        'n/a',
        `n/a — no engineering properties for species "${part.material.species}"`,
        BASIS,
        [part.id],
      );
    }

    const deflection = shelfSagDeflectionMm({
      loadKg,
      spanMm: span,
      widthMm: width,
      thicknessMm: thickness,
      modulusMPa: eng.modulusMPa,
    });
    const hardLimit = span / 360;
    const visibleLimit = span / 300; // 1 mm per 300 mm of span

    const status = deflection > hardLimit ? 'fail' : deflection > visibleLimit ? 'warn' : 'pass';
    const copiesNote = (part.qty ?? 1) > 1 ? ` (×${part.qty} copies, each carrying the full load)` : '';
    const detail =
      `deflection ${fmt(deflection)} mm under ${fmt(loadKg)} kg over a ${fmt(span)} mm span (${spanModel}) ` +
      `(E = ${fmt(eng.modulusMPa)} MPa, I = ${fmt(rectI(width, thickness))} mm⁴); ` +
      `hard limit span/360 = ${fmt(hardLimit)} mm, visible threshold span/300 = ${fmt(visibleLimit)} mm${copiesNote}`;

    return result(`shelf-sag:${part.id}`, CHECK_NAME, status, detail, BASIS, [part.id]);
  });
}
