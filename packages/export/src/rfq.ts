import type { PartInstance, RfqItem } from '@dm/core';
import { FINISHES, MATERIAL_SPECIES } from '@dm/core';
import { cutRequirements } from '@dm/optimize';
import { partDrawing } from '@dm/geometry';
import type { RfqHtmlFn, RfqPackageFn } from './api.js';
import { escapeHtml } from './fmt.js';
import { PROCESS_LABEL, PROCESS_TOLERANCE_MM, inferProcess, weldedPartIds } from './process.js';
import { drawingSheet } from './svg-sheet.js';

/**
 * RFQ package: every part that cannot come off the home-center shelf —
 * parts flagged custom:true plus @dm/optimize's rfqCandidates (turned /
 * extrusion solids and cuts no catalog stock satisfies) — each with an
 * inferred process, a process-default tolerance, and a one-sheet fabrication
 * drawing (front + top + side via @dm/geometry's partDrawing, composed with
 * a title block in svg-sheet.ts).
 */
export const rfqPackage: RfqPackageFn = (design) => {
  const candidateIds = new Set(cutRequirements(design).rfqCandidates);
  const welded = weldedPartIds(design);

  const items: RfqItem[] = [];
  const drawings: Record<string, string> = {};

  // Iterate design.parts so item order is the design's own part order — deterministic.
  for (const part of design.parts) {
    if (!(part.custom === true || candidateIds.has(part.id))) continue;
    const process = inferProcess(part, welded);
    const toleranceMm = PROCESS_TOLERANCE_MM[process];
    const notes = itemNotes(part);
    const item: RfqItem = {
      partId: part.id,
      name: part.name,
      material: part.material,
      qty: part.qty ?? 1,
      process,
      toleranceMm,
    };
    if (notes) item.notes = notes;
    items.push(item);

    const species = MATERIAL_SPECIES[part.material.species];
    drawings[part.id] = drawingSheet(
      {
        front: partDrawing(part, { view: 'front', dims: true }),
        top: partDrawing(part, { view: 'top', dims: true }),
        side: partDrawing(part, { view: 'side', dims: true }),
      },
      {
        partName: part.name,
        material: `${species?.name ?? part.material.species} (${part.material.class})`,
        qty: part.qty ?? 1,
        finish: part.finish ? FINISHES[part.finish].name : 'None',
        toleranceMm,
      },
    );
  }

  return { designId: design.id, designName: design.meta.name, items, drawings };
};

function itemNotes(part: PartInstance): string | undefined {
  const notes: string[] = [];
  if (part.finish && part.finish !== 'none') notes.push(`Finish: ${FINISHES[part.finish].name}.`);
  if (part.solid.kind === 'turned' && part.solid.boreDiameter !== undefined && part.solid.boreDiameter > 0) {
    notes.push(`Through-bore Ø${part.solid.boreDiameter} mm along the axis.`);
  }
  if (part.solid.kind === 'slab' && part.solid.edgeProfile) notes.push(`Edge profile: ${part.solid.edgeProfile}.`);
  if (part.solid.kind === 'extrusion') notes.push(`Cut outline per drawing; deburr all edges.`);
  return notes.length > 0 ? notes.join(' ') : undefined;
}

/* ------------------------------ RFQ HTML ------------------------------ */

const STYLE = `
  :root { --ink: #1c2025; --muted: #5b6470; --line: #d8dce2; --soft: #f4f6f8; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font: 14px/1.55 "Segoe UI", system-ui, -apple-system, Roboto, sans-serif; color: var(--ink); background: #fff; max-width: 980px; margin: 0 auto; padding: 44px 36px; }
  header { border-bottom: 3px solid var(--ink); padding-bottom: 14px; }
  header .kicker { font-size: 12px; text-transform: uppercase; letter-spacing: 0.12em; color: var(--muted); }
  header h1 { font-size: 26px; letter-spacing: -0.01em; margin-top: 2px; }
  header .meta { font-size: 13px; color: var(--muted); margin-top: 6px; }
  .intro { margin: 20px 0; font-size: 14px; }
  section.item { margin-top: 34px; break-inside: avoid; }
  section.item h2 { font-size: 18px; border-bottom: 1.5px solid var(--ink); padding-bottom: 6px; }
  table.specs { width: 100%; border-collapse: collapse; margin: 12px 0 16px; }
  table.specs th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.07em; color: var(--muted); padding: 6px 10px 2px 0; }
  table.specs td { font-size: 14px; padding: 0 10px 6px 0; vertical-align: top; }
  .drawing { border: 1px solid var(--line); border-radius: 6px; padding: 8px; color: var(--ink); background: #fff; overflow-x: auto; }
  .drawing svg { max-width: 100%; height: auto; display: block; }
  footer { margin-top: 36px; font-size: 12px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 10px; }
  @media print { body { padding: 0; max-width: none; } section.item { page-break-inside: avoid; } }
  @page { margin: 14mm; }
`;

/** Printable RFQ document: cover intro, then one section per item with a spec table and the composed drawing sheet. */
export const rfqHtml: RfqHtmlFn = (pkg) => {
  const sections = pkg.items
    .map((item, i) => {
      const species = MATERIAL_SPECIES[item.material.species];
      const drawing = pkg.drawings[item.partId];
      return (
        `<section class="item">` +
        `<h2>${i + 1}. ${escapeHtml(item.name)}</h2>` +
        `<table class="specs"><thead><tr>` +
        `<th>Part ID</th><th>Material</th><th>Process</th><th>Qty</th><th>Tolerance</th><th>Notes</th>` +
        `</tr></thead><tbody><tr>` +
        `<td>${escapeHtml(item.partId)}</td>` +
        `<td>${escapeHtml(species?.name ?? item.material.species)} (${escapeHtml(item.material.class)})</td>` +
        `<td>${escapeHtml(PROCESS_LABEL[item.process])}</td>` +
        `<td>${item.qty}</td>` +
        `<td>±${item.toleranceMm} mm</td>` +
        `<td>${escapeHtml(item.notes ?? '—')}</td>` +
        `</tr></tbody></table>` +
        `<div class="drawing">${drawing ?? '<p>Drawing unavailable.</p>'}</div>` +
        `</section>`
      );
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>RFQ — ${escapeHtml(pkg.designName)}</title>
<style>${STYLE}</style>
</head>
<body>
<header>
  <p class="kicker">Request for Quotation</p>
  <h1>${escapeHtml(pkg.designName)}</h1>
  <p class="meta">Design reference: ${escapeHtml(pkg.designId)} &middot; ${pkg.items.length} line item${pkg.items.length === 1 ? '' : 's'} &middot; all dimensions in millimetres</p>
</header>
<p class="intro">Please quote unit price, lead time, and shipping for the line items below. Quantities, materials, and tolerances are specified per item; the orthographic drawing beneath each item governs its dimensions. Unless noted, supply the material; finish only where the title block names one. This package was generated from a parametric model by Design+Make — reply with any manufacturability concerns before quoting.</p>
${sections}
<footer>This RFQ is a non-binding inquiry prepared for a private individual&#39;s one-off build. Tolerances are process defaults unless noted. Please quote per line item.</footer>
</body>
</html>`;
};
