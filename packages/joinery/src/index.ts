/**
 * @dm/joinery — joint rules, joint validation, assembly graph/order, and the
 * hardware bill of materials. Contract types live in api.ts (copied from the
 * build spine); this module exports the concrete implementations.
 */
export type { JointRule, ValidateJointsFn, AssemblyGraphFn, AssemblyOrderFn, HardwareBomFn } from './api.js';
export { JOINT_RULES } from './rules.js';
export { TOOL_INFO } from './tools.js';
export { validateJoints } from './validate.js';
export { assemblyGraph, assemblyOrder } from './graph.js';
export { hardwareBom } from './bom.js';
