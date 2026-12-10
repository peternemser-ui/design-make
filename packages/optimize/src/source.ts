/**
 * Stock sourcing + the cut-plan orchestrator.
 *
 * `planCuts` groups cut requirements, finds the catalog stock that can
 * satisfy each group, dispatches to the 1D stick packer (pack1d.ts) or the
 * 2D sheet/slab packers (pack2d.ts), and assembles the CutPlan:
 *
 *   - linear cuts group by material + NORMALIZED cross-section — an 89×38
 *     requirement and a 38×89 requirement call for the same stick, so the
 *     section pair is sorted (larger first) before keying and matching;
 *   - sheet and slab cuts group by material + thickness;
 *   - groups are processed in sorted-key order and each group's pieces are
 *     aggregated into one PurchaseLine per stock SKU in sorted-id order, so
 *     `lines` — and therefore stats.deterministicHash = hashValue(lines) —
 *     depends only on the input set, never on map iteration or input order.
 *
 * Matching: material class AND species must equal the requirement's;
 * cross-section (linear) and thickness (sheet/slab) match within the ±1.5 mm
 * tolerance that @dm/catalog documents for its own finders. A requirement
 * with no matching stock at all — or none long/large enough — lands in
 * CutPlan.unplaceable, never silently dropped.
 *
 * Stats:
 *   - totalCostUsd: Σ price × purchased units.
 *   - materialEfficiencyLowerBoundCost: per group, Σ required length (or
 *     area) × the group's best price-per-mm (or per-mm²) candidate rate —
 *     the cost of the material itself if nothing were wasted. Unplaceable
 *     requirements are excluded. Documented here because the app surfaces
 *     "you pay X, the theoretical floor is Y".
 *   - totalWasteFraction: purchase-price-weighted mean of per-piece waste
 *     fractions, which keeps linear mm and sheet mm² comparable in one
 *     number.
 *
 * All prices are the catalog's INDICATIVE synthetic seed prices,
 * user-editable — never live quotes.
 */
import type {
  CutPlanStats,
  CutRequirement,
  MaterialRef,
  PurchaseLine,
  StockItem,
} from '@dm/core';
import { hashValue } from '@dm/core';
import { STOCK_CATALOG } from '@dm/catalog';
import type { PlanCutsFn } from './api.js';
import { cmpStr, packLinearGroup, type GroupPackResult } from './pack1d.js';
import { packSheetGroup, placeSlabCuts } from './pack2d.js';

/** Standard circular-saw / table-saw blade kerf. */
export const DEFAULT_KERF_MM = 3.2;
/** Mirrors @dm/catalog's documented section/thickness matching tolerance. */
export const SECTION_TOLERANCE_MM = 1.5;

export function materialMatches(stock: StockItem, mat: MaterialRef): boolean {
  return (
    stock.material !== undefined &&
    stock.material.class === mat.class &&
    stock.material.species === mat.species
  );
}

/** Orientation-normalized section pair: larger dimension first. A solid section (rod) duplicates its single dimension. */
function normSection(
  a: number | undefined,
  b: number | undefined,
): [number, number] | undefined {
  const x = a ?? b;
  const y = b ?? a;
  if (x === undefined || y === undefined) return undefined;
  return x >= y ? [x, y] : [y, x];
}

/**
 * Does the stock's cross-section match the requirement's within tolerance?
 * Both pairs are orientation-normalized. A rod requirement (single section
 * dimension) normalizes to [d, d], so tube stock encoded as [OD, wall] can
 * never satisfy it — the wall would have to be within tolerance of the OD.
 *
 * Solid wood additionally matches WIDER stock at the same thickness: ripping
 * a board narrower is a basic home-saw operation (a 120 mm glue-up strip
 * comes off a 1×6), so a width-exceeding stick is a legal source. The rip's
 * width offcut is not tracked as waste — only length waste is modeled — and
 * the cost optimizer still prefers the exact (cheaper) width when one
 * exists. Metal profiles and tubes never rip: exact sections only.
 */
export function sectionMatches(stock: StockItem, req: CutRequirement): boolean {
  const rs = normSection(req.sectionA, req.sectionB);
  const ss = normSection(stock.sectionA, stock.sectionB);
  if (!rs || !ss) return false;
  const thicknessOk = Math.abs(rs[1] - ss[1]) <= SECTION_TOLERANCE_MM;
  const widthExact = Math.abs(rs[0] - ss[0]) <= SECTION_TOLERANCE_MM;
  if (thicknessOk && widthExact) return true;
  const ripAllowed = req.material.class === 'solid-wood';
  return ripAllowed && thicknessOk && ss[0] >= rs[0] - SECTION_TOLERANCE_MM;
}

/** Linear stock able to yield the sample's cross-section and material (any length). */
export function linearCandidates(sample: CutRequirement, catalog: StockItem[]): StockItem[] {
  return catalog.filter(
    (s) =>
      s.form === 'linear' &&
      typeof s.lengthMm === 'number' &&
      s.lengthMm > 0 &&
      materialMatches(s, sample.material) &&
      sectionMatches(s, sample),
  );
}

/** Sheet stock of the sample's material at its thickness (±tolerance). */
export function sheetCandidates(sample: CutRequirement, catalog: StockItem[]): StockItem[] {
  return catalog.filter(
    (s) =>
      s.form === 'sheet' &&
      typeof s.thicknessMm === 'number' &&
      Math.abs(s.thicknessMm - sample.thickness) <= SECTION_TOLERANCE_MM &&
      materialMatches(s, sample.material),
  );
}

/** Slab stock of the sample's material at its thickness (±tolerance). */
export function slabCandidates(sample: CutRequirement, catalog: StockItem[]): StockItem[] {
  return catalog.filter(
    (s) =>
      s.form === 'slab' &&
      typeof s.thicknessMm === 'number' &&
      Math.abs(s.thicknessMm - sample.thickness) <= SECTION_TOLERANCE_MM &&
      materialMatches(s, sample.material),
  );
}

function groupKey(c: CutRequirement): string {
  const m = `${c.material.class}|${c.material.species}`;
  if (c.form === 'linear') {
    const ns = normSection(c.sectionA, c.sectionB);
    return `linear|${m}|${ns ? `${ns[0]}x${ns[1]}` : 'none'}`;
  }
  return `${c.form}|${m}|t${c.thickness}`;
}

export const planCuts: PlanCutsFn = (cuts, opts) => {
  const kerfMm = opts?.kerfMm ?? DEFAULT_KERF_MM;
  const allowRotation = opts?.allowRotation ?? 'auto';
  const catalog = opts?.catalog ?? STOCK_CATALOG;

  const groups = new Map<string, CutRequirement[]>();
  for (const c of cuts) {
    const key = groupKey(c);
    const g = groups.get(key);
    if (g) g.push(c);
    else groups.set(key, [c]);
  }

  const lines: PurchaseLine[] = [];
  const unplaceable: CutRequirement[] = [];
  let lowerBound = 0;

  for (const key of [...groups.keys()].sort(cmpStr)) {
    const group = groups.get(key)!;
    const sample = group[0]!;
    let res: GroupPackResult;
    if (sample.form === 'linear') {
      res = packLinearGroup(group, linearCandidates(sample, catalog), kerfMm);
    } else if (sample.form === 'sheet') {
      res = packSheetGroup(group, sheetCandidates(sample, catalog), kerfMm, allowRotation);
    } else {
      res = placeSlabCuts(group, slabCandidates(sample, catalog), allowRotation);
    }
    unplaceable.push(...res.unplaceable);
    lowerBound += res.lowerBoundUsd;

    // One PurchaseLine per SKU within the group, SKUs in sorted-id order.
    const bySku = new Map<string, PurchaseLine>();
    for (const piece of res.pieces) {
      const entry = { cuts: piece.cuts, wasteFraction: piece.wasteFraction };
      const line = bySku.get(piece.stock.id);
      if (line) line.pieces.push(entry);
      else bySku.set(piece.stock.id, { stock: piece.stock, pieces: [entry] });
    }
    for (const skuId of [...bySku.keys()].sort(cmpStr)) {
      lines.push(bySku.get(skuId)!);
    }
  }

  let totalCostUsd = 0;
  let wasteCost = 0;
  for (const line of lines) {
    totalCostUsd += line.stock.priceUsd * line.pieces.length;
    for (const p of line.pieces) wasteCost += p.wasteFraction * line.stock.priceUsd;
  }

  const stats: CutPlanStats = {
    totalCostUsd,
    totalWasteFraction: totalCostUsd > 0 ? wasteCost / totalCostUsd : 0,
    materialEfficiencyLowerBoundCost: lowerBound,
    kerfMm,
    deterministicHash: hashValue(lines),
  };

  return { lines, unplaceable, stats };
};
