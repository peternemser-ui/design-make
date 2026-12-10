import type { Millimeters, Usd } from './units.js';
import type { MaterialRef } from './materials.js';

/**
 * Cross-package payload types: what the catalog offers, what the optimizer
 * produces, what the checks report, what the exporters consume. Kept in core
 * so every package depends only on core plus its own contract.
 */

/* ------------------------------ catalog ------------------------------ */

export type RetailerId = 'amazon' | 'home-depot' | 'lowes' | 'ace' | 'local-hardware' | 'lumber-yard' | 'metal-supplier' | 'stone-yard' | 'fab-shop';

export interface RetailerInfo {
  id: RetailerId;
  name: string;
  /** `{q}` placeholder → url-encoded search query; used to generate shopping links. */
  searchUrlTemplate?: string;
  kind: 'national' | 'local' | 'fabrication';
}

export type StockForm = 'linear' | 'sheet' | 'slab' | 'hardware' | 'kit' | 'finish';

/**
 * A purchasable item. All prices are INDICATIVE seed data for planning —
 * clearly synthetic, user-editable — never live quotes.
 */
export interface StockItem {
  /** Catalog id, kebab-case, e.g. "pine-2x4-96". */
  id: string;
  name: string;
  form: StockForm;
  material?: MaterialRef;
  /** For linear stock: usable length. */
  lengthMm?: Millimeters;
  /** For sheet/slab stock. */
  widthMm?: Millimeters;
  thicknessMm?: Millimeters;
  /** Cross-section for linear stock (board width/thickness, tube OD/wall...). */
  sectionA?: Millimeters;
  sectionB?: Millimeters;
  /** Hardware/kits: how many units one purchase contains (screws per box). */
  packQty?: number;
  priceUsd: Usd;
  availability: RetailerId[];
  /** Search text used with a retailer's searchUrlTemplate. */
  searchQuery: string;
}

/* ----------------------------- optimizer ----------------------------- */

/** One physical piece that must be cut from purchased stock. */
export interface CutRequirement {
  partId: string;
  copyIndex: number;
  material: MaterialRef;
  form: 'linear' | 'sheet' | 'slab';
  /** Linear: finalLength only. Sheet/slab: finalLength × finalWidth. */
  finalLength: Millimeters;
  finalWidth?: Millimeters;
  thickness: Millimeters;
  /** Required cross-section for linear stock matching. */
  sectionA?: Millimeters;
  sectionB?: Millimeters;
  grainAlongLength?: boolean;
}

export interface PlacedCut {
  requirement: CutRequirement;
  /** Offset within the stock piece. Linear: x only. */
  x: Millimeters;
  y?: Millimeters;
  /** True when the cut was rotated 90° in the sheet (only legal when grain doesn't matter). */
  rotated?: boolean;
}

export interface PurchaseLine {
  stock: StockItem;
  /** 1-based piece index per purchased unit; one entry per unit bought. */
  pieces: Array<{ cuts: PlacedCut[]; wasteFraction: number }>;
}

export interface CutPlan {
  lines: PurchaseLine[];
  /** Requirements that no catalog stock can satisfy → candidates for the RFQ path. */
  unplaceable: CutRequirement[];
  stats: CutPlanStats;
}

export interface CutPlanStats {
  totalCostUsd: Usd;
  totalWasteFraction: number;
  /** Σ(required length|area) / Σ(purchased length|area) — the no-waste bound. */
  materialEfficiencyLowerBoundCost: Usd;
  kerfMm: Millimeters;
  deterministicHash: string;
}

export interface ShoppingList {
  byRetailer: Array<{
    retailer: RetailerInfo;
    items: Array<{ stock: StockItem; qty: number; lineTotalUsd: Usd; searchUrl?: string }>;
    subtotalUsd: Usd;
  }>;
  totalUsd: Usd;
}

/* ------------------------------ checks ------------------------------ */

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'n/a';

export interface CheckResult {
  id: string;
  name: string;
  status: CheckStatus;
  /** Human-readable finding with the numbers that produced it. */
  detail: string;
  /** Which formula/table produced it (documented in @dm/structure). */
  basis: string;
  partIds: string[];
}

export interface CheckReport {
  results: CheckResult[];
  worst: CheckStatus;
}

/* -------------------------------- RFQ -------------------------------- */

export interface RfqItem {
  partId: string;
  name: string;
  material: MaterialRef;
  qty: number;
  process: 'cnc-route' | 'laser-cut' | 'lathe-turn' | 'weld-fab' | 'stone-fab' | 'other';
  toleranceMm: Millimeters;
  notes?: string;
}

export interface RfqPackage {
  designId: string;
  designName: string;
  items: RfqItem[];
  /** Self-contained SVG orthographic drawings per item, keyed by partId. */
  drawings: Record<string, string>;
}

/* ----------------------- instruction export ----------------------- */
/**
 * Assembly-instruction document emitted by @dm/export. The shape follows the
 * Assembly Atlas instruction schema (schemaVersion 1) so generated kits open
 * directly in that tool; only the subset needed for generated instructions
 * is modeled here.
 */
export interface InstructionExport {
  schemaVersion: 1;
  id: string;
  meta: { title: Record<string, string>; subtitle?: Record<string, string>; difficulty?: 1 | 2 | 3 | 4 | 5; durationMin?: number; people?: 1 | 2 };
  languages: string[];
  defaultLanguage: string;
  parts: Array<{ id: string; name: Record<string, string>; qty: number }>;
  tools: Array<{ id: string; name: Record<string, string> }>;
  warnings: Array<{ id: string; level: 'note' | 'caution' | 'danger'; text: Record<string, string> }>;
  steps: Array<{
    id: string;
    index: number;
    text?: Record<string, string>;
    usesParts: Array<{ partId: string; qty: number }>;
    usesTools: string[];
    warnings: string[];
    illustration: { kind: 'placeholder' | 'action' | 'exploded'; actors: unknown[]; arrows: unknown[] };
    callouts: Array<{ kind: 'count'; partId: string; qty: number }>;
  }>;
}

/* ------------------------------ economics ------------------------------ */

export interface CostReport {
  materialsUsd: Usd;
  hardwareUsd: Usd;
  finishUsd: Usd;
  fabricationEstimateUsd: Usd;
  totalUsd: Usd;
  weightKg: number;
  /** Lines the user can challenge: where the money goes, largest first. */
  breakdown: Array<{ label: string; usd: Usd }>;
}
