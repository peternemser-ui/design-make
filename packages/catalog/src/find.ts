import type { StockItem } from '@dm/core';
import type { FindStockFn, HardwareFn, SearchUrlFn } from './api.js';
import { RETAILERS } from './retailers.js';
import { LUMBER } from './data/lumber.js';
import { SHEET_GOODS } from './data/sheet.js';
import { METAL_STOCK } from './data/metal.js';
import { STONE_SLABS } from './data/stone.js';
import { HARDWARE_STOCK } from './data/hardware.js';
import { FINISH_STOCK } from './data/finish.js';

/**
 * The assembled stock catalog plus the lookups built on it. Everything here
 * is pure and deterministic: same inputs, same outputs, same ordering.
 */
export const STOCK_CATALOG: StockItem[] = [
  ...LUMBER,
  ...SHEET_GOODS,
  ...METAL_STOCK,
  ...STONE_SLABS,
  ...HARDWARE_STOCK,
  ...FINISH_STOCK,
];

const BY_ID = new Map<string, StockItem>(STOCK_CATALOG.map((item) => [item.id, item]));

/**
 * Dimension-match tolerance. Real stock never hits the drawing number
 * exactly ("3/4 in" plywood is 18.3 mm; a designer asks for 18): anything
 * within ±1.5 mm is the same material for purchasing purposes, anything
 * beyond it is a different product (12 mm ply must never satisfy an 18 mm
 * request — 1.5 mm is well under the step between adjacent stocked sizes).
 */
export const TOLERANCE_MM = 1.5;

/** True when the stock dimension exists and is within tolerance of the request. */
function withinTol(requested: number, actual: number | undefined): boolean {
  return actual !== undefined && Math.abs(actual - requested) <= TOLERANCE_MM;
}

/**
 * Filter the catalog by whichever criteria the query provides. Criteria the
 * query omits are not checked; criteria the query provides must be satisfied
 * by the item (an item missing that dimension does not match). Lengths and
 * widths are minimums (stock gets cut down); thickness and cross-section are
 * ±TOLERANCE_MM matches (stock is bought as-is in that dimension).
 *
 * Linear-stock conventions (set by the data files): sectionA = width /
 * outer size, sectionB = thickness / wall, thicknessMm duplicates the
 * thickness-like dimension; round stock has all three equal to the diameter.
 *
 * Results are sorted cheapest-first (id tie-break) so callers that take the
 * first viable hit get the economical one, deterministically.
 */
export const findStock: FindStockFn = (q) => {
  const hits = STOCK_CATALOG.filter((item) => {
    if (q.form !== undefined && item.form !== q.form) return false;
    if (q.materialClass !== undefined && item.material?.class !== q.materialClass) return false;
    if (q.species !== undefined && item.material?.species !== q.species) return false;
    if (q.minLengthMm !== undefined && !(item.lengthMm !== undefined && item.lengthMm >= q.minLengthMm)) return false;
    if (q.minWidthMm !== undefined && !(item.widthMm !== undefined && item.widthMm >= q.minWidthMm)) return false;
    if (q.thicknessMm !== undefined && !withinTol(q.thicknessMm, item.thicknessMm)) return false;
    if (q.sectionA !== undefined && !withinTol(q.sectionA, item.sectionA)) return false;
    if (q.sectionB !== undefined && !withinTol(q.sectionB, item.sectionB)) return false;
    return true;
  });
  return hits.sort((a, b) => a.priceUsd - b.priceUsd || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
};

/**
 * Outbound search link for an item at a retailer: the retailer's public
 * search template with the item's query encodeURIComponent-encoded into the
 * `{q}` slot. Local and fabrication "retailers" have no template → undefined
 * (those purchases happen in person or via RFQ). The caller decides whether
 * the retailer actually stocks the item (item.availability).
 */
export const searchUrl: SearchUrlFn = (item, retailer) => {
  const template = RETAILERS[retailer].searchUrlTemplate;
  return template?.replace('{q}', encodeURIComponent(item.searchQuery));
};

/**
 * Hardware lookup by catalog id — the resolver for JointRule.hardwareCatalogId
 * and hardware BOM lines. Returns only 'hardware' and 'kit' items; any other
 * id (stock, finish, unknown) → undefined, so a miswired joint rule surfaces
 * as a missing item instead of silently pricing a 2x4 as a screw box.
 */
export const hardware: HardwareFn = (id) => {
  const item = BY_ID.get(id);
  return item !== undefined && (item.form === 'hardware' || item.form === 'kit') ? item : undefined;
};
