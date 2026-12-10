/**
 * @dm/structure — engineering properties and structural sanity checks for
 * Design+Make designs: shelf sag, tipping, leg buckling, stone spans and a
 * joint-load heuristic, each reporting the numbers and the formula it used.
 */
export type { EngineeringProps, RunChecksFn } from './api.js';
export { ENGINEERING, engineeringFor } from './engineering.js';
export { runChecks } from './run.js';

// Pure calculators and tables, exported for tests and for UI explanations.
export {
  BEARING_MM,
  GRAVITY_N_PER_KG,
  minAxisI,
  rectI,
  rectTubeMinI,
  rodI,
  tubeI,
} from './checks/common.js';
export { checkShelfSag, shelfSagDeflectionMm, type ShelfSagInput } from './checks/shelf-sag.js';
export {
  checkTipping,
  computeTipping,
  TIP_SAFETY_FACTOR,
  type TippingInput,
  type TippingOutcome,
} from './checks/tipping.js';
export { BUCKLING_SAFETY_FACTOR, checkLegBuckling, eulerCriticalLoadN } from './checks/leg-buckling.js';
export { checkStoneSpan, STONE_SPAN_RATIO_LIMIT } from './checks/stone-span.js';
export { checkJointLoad, CLASS_CAPACITY_KG, JOINT_STRENGTH_CLASS } from './checks/joint-load.js';
