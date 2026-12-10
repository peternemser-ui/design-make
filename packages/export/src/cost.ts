import type { FinishId, MaterialClass, SolidSpec } from '@dm/core';
import { FINISHES } from '@dm/core';
import { STOCK_CATALOG, hardware } from '@dm/catalog';
import { assemblyMass, partMass, partVolume } from '@dm/geometry';
import type { CostReportFn } from './api.js';
import { round2 } from './fmt.js';
import { PROCESS_LABEL, inferProcess, weldedPartIds } from './process.js';
import type { RfqProcess } from './process.js';

/**
 * Cost report: where the money goes, largest line first, with every number
 * challengeable. All four buckets are sums of their breakdown lines (each
 * line rounded to cents), so totalUsd === Σ breakdown — the tests hold the
 * report to that invariant.
 *
 * ALL DOLLAR FIGURES ARE INDICATIVE: they derive from the catalog's
 * synthetic, user-editable seed prices and from the documented heuristics
 * below — planning numbers, never quotes.
 */

/* ------------------------- finish cost heuristic ------------------------- */
/**
 * Surface area is estimated FROM THE GEOMETRY VOLUME (PartVolumeFn) plus one
 * characteristic dimension of the solid, rather than re-deriving every face:
 *
 *   plate-like (board/panel/slab):  A ≈ 2.4 · V / thickness
 *       (two broad faces = 2·V/t exactly; ×1.2 allowance for edges)
 *   rod:                            A ≈ 2 · V / r        (lateral area, exact)
 *   tube:                           A ≈ 2 · V / wall     (outer+inner lateral, exact)
 *   turned:                         A ≈ 2 · V / r_mean   (rod formula at the mean profile radius)
 *   profile:                        A ≈ 2 · V / t        (t = wallThickness, else leg thickness b)
 *   extrusion:                      A ≈ 2.2 · V / depth  (two outline faces + 10% edge allowance)
 *
 * Accuracy is ±20% on furniture-scale parts — plenty for a finish budget,
 * which is itself a coverage estimate.
 */
function surfaceAreaM2(solid: SolidSpec): number {
  const v = partVolume(solid); // mm³ from @dm/geometry — exact per solid kind
  let areaMm2 = 0;
  switch (solid.kind) {
    case 'board':
    case 'panel':
    case 'slab':
      areaMm2 = 2.4 * (v / solid.thickness);
      break;
    case 'rod':
      areaMm2 = (2 * v) / (solid.diameter / 2);
      break;
    case 'tube':
      areaMm2 = (2 * v) / solid.wallThickness;
      break;
    case 'turned': {
      const radii = solid.profile.map((p) => p.radius);
      const mean = radii.length > 0 ? radii.reduce((a, b) => a + b, 0) / radii.length : 0;
      areaMm2 = mean > 0 ? (2 * v) / mean : 0;
      break;
    }
    case 'profile': {
      const t = solid.wallThickness ?? solid.b;
      areaMm2 = t > 0 ? (2 * v) / t : 0;
      break;
    }
    case 'extrusion':
      areaMm2 = 2.2 * (v / solid.depth);
      break;
  }
  return areaMm2 / 1e6;
}

/**
 * One purchased finish unit (a can/quart/kit from the catalog) is assumed to
 * cover 4 m² NET — i.e. ~8 m² of single-coat coverage at the customary two
 * coats. When no catalog finish item matches, the indicative $/m² fallback
 * below prices the finish instead (matching the catalog's seed-price level).
 */
const NET_COVERAGE_M2_PER_UNIT = 4;
const FALLBACK_USD_PER_M2: Record<FinishId, number> = {
  'none': 0,
  'danish-oil': 3.5,
  'polyurethane': 3.0,
  'paint': 2.5,
  'wax': 1.5,
  'powder-coat': 12.0,
  'clear-coat': 6.0,
  'stone-sealer': 4.0,
};

/** Cheapest catalog finish item whose id or search text names this finish (deterministic: price then id). */
function catalogFinishItem(finishId: FinishId) {
  const finishName = FINISHES[finishId].name.toLowerCase();
  const matches = STOCK_CATALOG.filter(
    (item) => item.form === 'finish' && (item.id.includes(finishId) || item.searchQuery.toLowerCase().includes(finishName)),
  );
  matches.sort((a, b) => (a.priceUsd !== b.priceUsd ? a.priceUsd - b.priceUsd : a.id < b.id ? -1 : 1));
  return matches[0];
}

/* ---------------------- fabrication cost heuristic ---------------------- */
/**
 * Fabrication estimate = setup fee + mass-proportional work, per part line:
 *
 *   usd = SETUP[process] + partMass(part) · qty · USD_PER_KG[process] · MATERIAL_FACTOR[class]
 *
 * Assumptions table (indicative small-shop one-off rates, USD):
 *
 *   process      setup   $/kg    rationale
 *   cnc-route      60     12     fixturing + CAM per outline
 *   laser-cut      45      8     sheet metal: fast cutting, cheap per kg
 *   lathe-turn     40     18     hand-finished turning is labor per kg
 *   weld-fab       80     15     jigging, welding, grinding
 *   stone-fab     120     10     heavy handling; mass dominates anyway
 *   other          50     10     generic shop minimum
 *
 *   material factor: solid-wood 1.0 · sheet-good 0.9 · metal-steel 1.1 ·
 *   metal-aluminum 1.0 · stone 1.3 (brittle, slow tooling) · acrylic 0.9 ·
 *   other 1.0
 *
 * Parts priced here mirror the RFQ candidate set @dm/optimize defines:
 * custom parts, turned/extrusion solids, and anything the cut plan reports
 * unplaceable.
 */
const FAB_SETUP_USD: Record<RfqProcess, number> = {
  'cnc-route': 60,
  'laser-cut': 45,
  'lathe-turn': 40,
  'weld-fab': 80,
  'stone-fab': 120,
  'other': 50,
};
const FAB_USD_PER_KG: Record<RfqProcess, number> = {
  'cnc-route': 12,
  'laser-cut': 8,
  'lathe-turn': 18,
  'weld-fab': 15,
  'stone-fab': 10,
  'other': 10,
};
const FAB_MATERIAL_FACTOR: Record<MaterialClass, number> = {
  'solid-wood': 1.0,
  'sheet-good': 0.9,
  'metal-steel': 1.1,
  'metal-aluminum': 1.0,
  'stone': 1.3,
  'acrylic': 0.9,
  'other': 1.0,
};

/** Indicative per-piece fallback when a hardware catalog id has no catalog item (keeps the line visible instead of silently $0). */
const FALLBACK_HARDWARE_USD_PER_PIECE = 0.15;

export const costReport: CostReportFn = (design, plan, hardwareBomLines) => {
  type Line = { label: string; usd: number };

  // Materials: one line per purchase line of the cut plan; the bucket total
  // is the plan's own stats figure, reconciled with an explicit rounding
  // line if the per-line cents differ from it.
  const materialLines: Line[] = plan.lines.map((line) => ({
    label: `Stock — ${line.stock.name} × ${line.pieces.length}`,
    usd: round2(line.stock.priceUsd * line.pieces.length),
  }));
  const materialsUsd = round2(plan.stats.totalCostUsd);
  const materialDelta = round2(materialsUsd - materialLines.reduce((s, l) => s + l.usd, 0));
  if (Math.abs(materialDelta) >= 0.01) {
    materialLines.push({ label: 'Stock — plan rounding adjustment', usd: materialDelta });
  }

  // Hardware: priced by whole packs via the catalog.
  const hardwareLines: Line[] = hardwareBomLines.map((bom) => {
    const item = hardware(bom.catalogId);
    if (!item) {
      return {
        label: `Hardware — ${bom.catalogId} × ${bom.qty} (no catalog item; $${FALLBACK_HARDWARE_USD_PER_PIECE.toFixed(2)}/pc indicative)`,
        usd: round2(bom.qty * FALLBACK_HARDWARE_USD_PER_PIECE),
      };
    }
    const perPack = item.packQty !== undefined && item.packQty > 0 ? item.packQty : 1;
    const packs = Math.max(1, Math.ceil(bom.qty / perPack));
    return { label: `Hardware — ${item.name} × ${packs}`, usd: round2(packs * item.priceUsd) };
  });

  // Finish: total area per finish across parts (qty copies included).
  const areaByFinish = new Map<FinishId, number>();
  for (const part of design.parts) {
    if (!part.finish || part.finish === 'none') continue;
    const area = surfaceAreaM2(part.solid) * (part.qty ?? 1);
    areaByFinish.set(part.finish, (areaByFinish.get(part.finish) ?? 0) + area);
  }
  const finishLines: Line[] = [];
  for (const [finishId, areaM2] of areaByFinish) {
    const item = catalogFinishItem(finishId);
    if (item) {
      const units = Math.max(1, Math.ceil(areaM2 / NET_COVERAGE_M2_PER_UNIT));
      finishLines.push({ label: `Finish — ${item.name} × ${units} (${areaM2.toFixed(1)} m²)`, usd: round2(units * item.priceUsd) });
    } else {
      const rate = FALLBACK_USD_PER_M2[finishId];
      finishLines.push({
        label: `Finish — ${FINISHES[finishId].name} (${areaM2.toFixed(1)} m² @ $${rate.toFixed(2)}/m² indicative)`,
        usd: round2(areaM2 * rate),
      });
    }
  }

  // Fabrication: the RFQ-bound parts.
  const unplaceableIds = new Set(plan.unplaceable.map((u) => u.partId));
  const welded = weldedPartIds(design);
  const fabricationLines: Line[] = [];
  for (const part of design.parts) {
    const isFabrication = part.custom === true || part.solid.kind === 'turned' || part.solid.kind === 'extrusion' || unplaceableIds.has(part.id);
    if (!isFabrication) continue;
    const process = inferProcess(part, welded);
    const qty = part.qty ?? 1;
    const usd = round2(FAB_SETUP_USD[process] + partMass(part) * qty * FAB_USD_PER_KG[process] * FAB_MATERIAL_FACTOR[part.material.class]);
    fabricationLines.push({ label: `Fabrication — ${part.name} (${PROCESS_LABEL[process]}, ×${qty})`, usd });
  }

  const sum = (lines: Line[]) => round2(lines.reduce((s, l) => s + l.usd, 0));
  const hardwareUsd = sum(hardwareLines);
  const finishUsd = sum(finishLines);
  const fabricationEstimateUsd = sum(fabricationLines);
  const totalUsd = round2(materialsUsd + hardwareUsd + finishUsd + fabricationEstimateUsd);

  const breakdown = [...materialLines, ...hardwareLines, ...finishLines, ...fabricationLines].sort(
    (a, b) => (a.usd !== b.usd ? b.usd - a.usd : a.label < b.label ? -1 : a.label > b.label ? 1 : 0),
  );

  return {
    materialsUsd,
    hardwareUsd,
    finishUsd,
    fabricationEstimateUsd,
    totalUsd,
    weightKg: round2(assemblyMass(design).totalKg),
    breakdown,
  };
};
