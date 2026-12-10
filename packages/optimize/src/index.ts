/**
 * @dm/optimize — cut-list generation, cost-minimizing stock nesting (1D
 * sticks, 2D sheets, stone slabs), and retailer-grouped shopping lists.
 * The frozen cross-package contract lives in api.ts.
 */
export type { CutRequirementsFn, OptimizeOpts, PlanCutsFn, ShoppingListFn } from './api.js';
export { cutRequirements } from './requirements.js';
export {
  DEFAULT_KERF_MM,
  SECTION_TOLERANCE_MM,
  linearCandidates,
  materialMatches,
  planCuts,
  sectionMatches,
  sheetCandidates,
  slabCandidates,
} from './source.js';
export { shoppingList } from './shopping.js';
export type { GroupPackResult, PackedPiece } from './pack1d.js';

// Compile-time proof that the concrete implementations satisfy the contract
// (cutRequirements and shoppingList carry extra OPTIONAL parameters for
// catalog injection in tests, which keeps them assignable).
import type { CutRequirementsFn, PlanCutsFn, ShoppingListFn } from './api.js';
import { cutRequirements } from './requirements.js';
import { planCuts } from './source.js';
import { shoppingList } from './shopping.js';

const contractCheck: {
  cutRequirements: CutRequirementsFn;
  planCuts: PlanCutsFn;
  shoppingList: ShoppingListFn;
} = { cutRequirements, planCuts, shoppingList };
void contractCheck;
