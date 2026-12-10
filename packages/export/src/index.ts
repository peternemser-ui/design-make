/**
 * @dm/export — the documents a finished design leaves the system as:
 * printable shopping list, cost report, fabrication RFQ (with drawings), and
 * the assembly instruction kit. Contract types live in api.ts (copied from
 * the build spine); this module exports the concrete implementations.
 */
export type { ShoppingListHtmlFn, CostReportFn, RfqPackageFn, RfqHtmlFn, InstructionExportFn } from './api.js';
export { shoppingListHtml } from './shopping-html.js';
export { costReport } from './cost.js';
export { rfqPackage, rfqHtml } from './rfq.js';
export { instructionExport } from './instructions.js';
export { inferProcess, weldedPartIds, PROCESS_TOLERANCE_MM, PROCESS_LABEL } from './process.js';
export type { RfqProcess } from './process.js';
export { drawingSheet, embedSvg } from './svg-sheet.js';
