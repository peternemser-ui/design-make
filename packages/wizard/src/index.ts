/**
 * @dm/wizard — guided archetype designers and the freeform factory.
 *
 * Contract (see api.ts for the verbatim spine text):
 * - WIZARDS: the four questionnaire schemas;
 * - generate: GenerateFn turning answers into validateDesign-clean Designs;
 * - freeform: hand-build parts, joints and designs directly.
 */
export * from './api.js';
export { WIZARDS } from './schemas.js';
export { generate, defaultAnswers } from './generate.js';
export { freeform } from './freeform.js';
export type {
  FreeformFactory,
  FreeformOpts,
  FreeformJoinOpts,
  FreeformDesignOpts,
  TurnedProfilePoint,
} from './freeform.js';
