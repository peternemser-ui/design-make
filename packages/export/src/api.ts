/**
 * @dm/export contract — copied verbatim from the design-make build spine
 * (section "@dm/export"). Only the imports above the contract lines are
 * additions; the concrete implementations live in shopping-html.ts, cost.ts,
 * rfq.ts and instructions.ts, and index.ts exports them.
 */
import type { CostReport, CutPlan, Design, InstructionExport, RfqPackage, ShoppingList } from '@dm/core';
import type { HardwareBomFn } from '@dm/joinery';

export type ShoppingListHtmlFn = (design: Design, list: ShoppingList) => string;              // self-contained printable HTML, grouped by retailer, links, totals, indicative-pricing disclaimer
export type CostReportFn = (design: Design, plan: CutPlan, hardware: ReturnType<HardwareBomFn>) => CostReport;  // + finish cost from catalog finish items by surface area (geometry volumes/areas), fabricationEstimateUsd heuristic by process+material documented in code
export type RfqPackageFn = (design: Design) => RfqPackage;                                    // items from custom parts + optimize rfqCandidates; process inferred (turned→lathe-turn, extrusion→cnc-route/laser by material, slab stone→stone-fab, welded profile frames→weld-fab); drawings via PartDrawingFn (front+top+side combined per part)
export type RfqHtmlFn = (pkg: RfqPackage) => string;                                          // printable, professional
export type InstructionExportFn = (design: Design) => InstructionExport;                      // stages from AssemblyOrderFn → steps; usesParts per stage; tools from joint rules; warnings: assembly >25kg → two-people caution, wall-anchor parts → anchor danger, stone parts → handling caution; EN strings; validates against the shape in core/plans.ts
