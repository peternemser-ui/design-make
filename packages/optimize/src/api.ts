/**
 * @dm/optimize — frozen cross-package contract, copied verbatim from the
 * repo spine. Do not edit the shapes. Concrete implementations:
 * cutRequirements (requirements.ts), planCuts (source.ts, dispatching to
 * pack1d.ts / pack2d.ts), shoppingList (shopping.ts); index.ts exports them
 * alongside these types.
 *
 * Contract tests (mandatory, see tests/): brute-force cost-optimality on
 * small instances (≤6 cuts, ≤3 stock options), waste ≥ 0 and totalCost ≥
 * lower bound, kerf exactness (cuts + kerfs + waste = stock length),
 * rotation respects grain, determinism (two runs, same hash), unplaceable
 * routing.
 */
import type { CutPlan, CutRequirement, Design, ShoppingList, StockItem } from '@dm/core';

export interface OptimizeOpts { kerfMm?: number /* default 3.2 */; allowRotation?: 'auto' | 'never'; catalog?: StockItem[] /* default STOCK_CATALOG */; }
export type CutRequirementsFn = (design: Design) => { cuts: CutRequirement[]; rfqCandidates: string[] /* partIds: custom parts + turned/extrusion + unmatched */ };
export type PlanCutsFn = (cuts: CutRequirement[], opts?: OptimizeOpts) => CutPlan;            // 1D: sorted FFD + pairwise-swap improvement; 2D: guillotine shelf nesting, rotation only when grain allows; stock choice minimizes total cost (exact for ≤12 cuts per material group via bounded search, greedy beyond); kerf between every adjacent cut; stats.deterministicHash = hashValue(lines)
export type ShoppingListFn = (plan: CutPlan, hardware: Array<{ catalogId: string; qty: number }>) => ShoppingList; // retailer assignment prefers fewest distinct retailers at lowest total; searchUrl via @dm/catalog
