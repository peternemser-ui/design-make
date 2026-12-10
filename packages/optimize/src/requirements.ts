/**
 * Design → concrete cut requirements.
 *
 * Every part expands to one CutRequirement per physical copy (copyIndex
 * 0..qty-1). Solid-kind mapping:
 *
 *   board   → linear (sectionA = width, sectionB = thickness). The section
 *             must additionally match SOME catalog linear stock within the
 *             ±1.5 mm tolerance — a board nobody sells as a stick (say a
 *             500 mm-wide "board") is really a glue-up or a special order,
 *             so the whole part routes to rfqCandidates instead of the cut
 *             list (the RFQ/exporter side turns these into glue-up or
 *             fabrication notes).
 *   panel   → sheet (finalLength × finalWidth at thickness). grainAlongLength
 *             is set only when the panel declares grainMatters, which locks
 *             rotation during nesting.
 *   rod     → linear, sectionA = diameter (thickness carries the diameter).
 *   tube    → linear, sectionA = outer Ø, sectionB = wall — the StockItem
 *             sectionA/B convention documented in core/plans.ts ("tube
 *             OD/wall"); thickness carries the wall.
 *   profile → linear, sectionA = a, sectionB = b (the profile's declared
 *             cross-section size); thickness = wallThickness when present,
 *             else b (solid flat bar).
 *   slab    → slab (stone is bought one containing slab per cut).
 *   turned / extrusion / custom:true → rfqCandidates: lathe or CNC work, not
 *             a home cut from off-the-shelf stock.
 *
 * Boards default grainAlongLength to true — solid-wood sticks always run
 * their grain along the length; it is informational for 1D packing anyway.
 *
 * The optional `catalog` parameter exists for tests and previews; the
 * default is the live STOCK_CATALOG, matching the OptimizeOpts default. The
 * function remains assignable to the contract's CutRequirementsFn.
 */
import type { CutRequirement, Design, StockItem } from '@dm/core';
import { STOCK_CATALOG } from '@dm/catalog';
import { linearCandidates } from './source.js';

export function cutRequirements(
  design: Design,
  catalog: StockItem[] = STOCK_CATALOG,
): { cuts: CutRequirement[]; rfqCandidates: string[] } {
  const cuts: CutRequirement[] = [];
  const rfqCandidates: string[] = [];

  for (const part of design.parts) {
    const s = part.solid;
    if (part.custom || s.kind === 'turned' || s.kind === 'extrusion') {
      rfqCandidates.push(part.id);
      continue;
    }

    let base: Omit<CutRequirement, 'copyIndex'>;
    switch (s.kind) {
      case 'board':
        base = {
          partId: part.id,
          material: part.material,
          form: 'linear',
          finalLength: s.length,
          thickness: s.thickness,
          sectionA: s.width,
          sectionB: s.thickness,
          grainAlongLength: s.grainMatters ?? true,
        };
        break;
      case 'panel':
        base = {
          partId: part.id,
          material: part.material,
          form: 'sheet',
          finalLength: s.length,
          finalWidth: s.width,
          thickness: s.thickness,
          grainAlongLength: s.grainMatters === true,
        };
        break;
      case 'rod':
        base = {
          partId: part.id,
          material: part.material,
          form: 'linear',
          finalLength: s.length,
          thickness: s.diameter,
          sectionA: s.diameter,
        };
        break;
      case 'tube':
        base = {
          partId: part.id,
          material: part.material,
          form: 'linear',
          finalLength: s.length,
          thickness: s.wallThickness,
          sectionA: s.outerDiameter,
          sectionB: s.wallThickness,
        };
        break;
      case 'profile':
        base = {
          partId: part.id,
          material: part.material,
          form: 'linear',
          finalLength: s.length,
          thickness: s.wallThickness ?? s.b,
          sectionA: s.a,
          sectionB: s.b,
        };
        break;
      case 'slab':
        base = {
          partId: part.id,
          material: part.material,
          form: 'slab',
          finalLength: s.length,
          finalWidth: s.width,
          thickness: s.thickness,
        };
        break;
    }

    // Glue-up / special-order routing: a board whose cross-section no linear
    // stock offers cannot come off a home-center shelf.
    if (s.kind === 'board' && linearCandidates({ ...base, copyIndex: 0 }, catalog).length === 0) {
      rfqCandidates.push(part.id);
      continue;
    }

    const qty = part.qty ?? 1;
    for (let copyIndex = 0; copyIndex < qty; copyIndex++) {
      cuts.push({ ...base, copyIndex });
    }
  }

  return { cuts, rfqCandidates };
}
