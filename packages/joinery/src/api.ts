/**
 * @dm/joinery contract — copied verbatim from the design-make build spine
 * (section "@dm/joinery"). The only change: `declare` is added to the two
 * const declarations so this declaration-only module compiles under strict
 * TS; the concrete values live in rules.ts / tools.ts and are what
 * index.ts exports.
 */
import type { Design, JointKind, MaterialClass, ValidationIssue } from '@dm/core';

export interface JointRule { kind: JointKind; name: string; allowedPairs: Array<[MaterialClass, MaterialClass]>; strengthClass: 1|2|3|4|5; homeBuildable: boolean; tools: string[]; hardwareCatalogId?: string; hardwarePerFastener?: number; }
export declare const JOINT_RULES: Record<JointKind, JointRule>;
export declare const TOOL_INFO: Record<string, { id: string; name: string }>;   // drill, driver, pocket-jig, allen-key, wrench, circular-saw, hand-saw, clamps, welder, file, level, stud-finder
export type ValidateJointsFn = (design: Design) => ValidationIssue[];   // material-pair violations, weld-on-wood etc.; severity 'error' for impossible, 'warning' for inadvisable
export type AssemblyGraphFn = (design: Design) => Map<string, string[]>; // partId → joined partIds
export type AssemblyOrderFn = (design: Design) => string[][];           // build stages: each stage = partIds added together; floor-supporting parts first (lowest world-AABB bottom), then BFS by connectivity, deterministic tie-break by partId
export type HardwareBomFn = (design: Design) => Array<{ catalogId: string; qty: number; forJoints: string[] }>;
