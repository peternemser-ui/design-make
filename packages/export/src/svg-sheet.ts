import { escapeXml } from './fmt.js';

/**
 * RFQ drawing sheet: the three orthographic views produced by
 * @dm/geometry's partDrawing (front, top, side) composed onto one
 * self-contained SVG sheet with a title block.
 *
 * Determinism: the sheet introduces NO ids of its own (no defs, no url()
 * references), so the only ids in the output are the counter-based ones the
 * embedded drawings reset per call — the whole sheet is reproducible
 * byte-for-byte. All strokes/fills use currentColor so the sheet renders in
 * light and dark hosts alike.
 */

export interface SheetTitleBlock {
  partName: string;
  material: string;
  qty: number;
  finish: string;
  toleranceMm: number;
}

const SHEET_W = 1120;
const SHEET_H = 790;
const MARGIN = 16;
const VIEW_TOP = 40;
const VIEW_H = 500;
const GAP = 18;
const TITLE_TOP = 600;
const TITLE_H = 160;

/**
 * Re-host an SVG document string as a nested <svg> element at x/y scaled
 * into w×h. The inner document's viewBox is preserved (or synthesized from
 * its width/height attributes) so its own coordinate system keeps working;
 * preserveAspectRatio centers it in the cell. Nested <svg> elements are
 * plain SVG — no foreignObject, no external references.
 */
export function embedSvg(svg: string, x: number, y: number, w: number, h: number): string {
  const open = svg.match(/<svg\b[^>]*>/i);
  if (!open || open.index === undefined) {
    return `<text x="${x + w / 2}" y="${y + h / 2}" text-anchor="middle" fill="currentColor" font-size="12">drawing unavailable</text>`;
  }
  const openTag = open[0];
  const afterOpen = svg.slice(open.index + openTag.length);
  const closeAt = afterOpen.lastIndexOf('</svg>');
  const inner = closeAt >= 0 ? afterOpen.slice(0, closeAt) : afterOpen;

  let viewBox = attrValue(openTag, 'viewBox');
  if (!viewBox) {
    const innerW = numericAttr(openTag, 'width');
    const innerH = numericAttr(openTag, 'height');
    viewBox = innerW && innerH ? `0 0 ${innerW} ${innerH}` : `0 0 ${w} ${h}`;
  }
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${escapeXml(viewBox)}" preserveAspectRatio="xMidYMid meet">${inner}</svg>`;
}

function attrValue(tag: string, name: string): string | undefined {
  const m = tag.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`));
  return m?.[1];
}

function numericAttr(tag: string, name: string): number | undefined {
  const raw = attrValue(tag, name);
  if (raw === undefined) return undefined;
  const n = Number.parseFloat(raw); // "320px" / "320mm" → 320
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

export function drawingSheet(views: { front: string; top: string; side: string }, title: SheetTitleBlock): string {
  const cellW = (SHEET_W - 2 * MARGIN - 2 * GAP) / 3;
  const cells: Array<{ label: string; svg: string }> = [
    { label: 'FRONT', svg: views.front },
    { label: 'TOP', svg: views.top },
    { label: 'SIDE', svg: views.side },
  ];

  const viewMarkup = cells
    .map((cell, i) => {
      const x = MARGIN + i * (cellW + GAP);
      return [
        `<rect x="${x}" y="${VIEW_TOP}" width="${cellW}" height="${VIEW_H}" fill="none" stroke="currentColor" stroke-width="1"/>`,
        embedSvg(cell.svg, x + 8, VIEW_TOP + 8, cellW - 16, VIEW_H - 16),
        `<text x="${x + cellW / 2}" y="${VIEW_TOP + VIEW_H + 24}" text-anchor="middle" fill="currentColor" font-size="13" font-family="ui-monospace, 'Cascadia Mono', Consolas, monospace" letter-spacing="2">${cell.label}</text>`,
      ].join('');
    })
    .join('');

  const fields: Array<[string, string]> = [
    ['PART', title.partName],
    ['MATERIAL', title.material],
    ['QTY', String(title.qty)],
    ['FINISH', title.finish],
    ['TOLERANCE', `±${title.toleranceMm} mm`],
  ];
  const colW = (SHEET_W - 2 * MARGIN) / fields.length;
  const titleMarkup = fields
    .map((field, i) => {
      const x = MARGIN + i * colW;
      const divider = i > 0 ? `<line x1="${x}" y1="${TITLE_TOP}" x2="${x}" y2="${TITLE_TOP + TITLE_H}" stroke="currentColor" stroke-width="1"/>` : '';
      return [
        divider,
        `<text x="${x + 12}" y="${TITLE_TOP + 28}" fill="currentColor" font-size="11" font-family="ui-monospace, 'Cascadia Mono', Consolas, monospace" letter-spacing="1.5" opacity="0.65">${escapeXml(field[0])}</text>`,
        `<text x="${x + 12}" y="${TITLE_TOP + 62}" fill="currentColor" font-size="16" font-family="ui-monospace, 'Cascadia Mono', Consolas, monospace">${escapeXml(clip(field[1], 26))}</text>`,
      ].join('');
    })
    .join('');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET_W}" height="${SHEET_H}" viewBox="0 0 ${SHEET_W} ${SHEET_H}" role="img" aria-label="Fabrication drawing: ${escapeXml(title.partName)}">`,
    // Sheet frame
    `<rect x="2" y="2" width="${SHEET_W - 4}" height="${SHEET_H - 4}" fill="none" stroke="currentColor" stroke-width="2"/>`,
    `<text x="${MARGIN}" y="${VIEW_TOP - 14}" fill="currentColor" font-size="13" font-family="ui-monospace, 'Cascadia Mono', Consolas, monospace" letter-spacing="1">THIRD-ANGLE ORTHOGRAPHIC VIEWS — ALL DIMENSIONS IN MM</text>`,
    viewMarkup,
    // Title block
    `<rect x="${MARGIN}" y="${TITLE_TOP}" width="${SHEET_W - 2 * MARGIN}" height="${TITLE_H}" fill="none" stroke="currentColor" stroke-width="1.5"/>`,
    titleMarkup,
    `<text x="${MARGIN}" y="${TITLE_TOP + TITLE_H + 24}" fill="currentColor" font-size="11" font-family="ui-monospace, 'Cascadia Mono', Consolas, monospace" opacity="0.65">UNSPECIFIED TOLERANCES PER TITLE BLOCK · BREAK SHARP EDGES · GENERATED BY DESIGN+MAKE</text>`,
    `</svg>`,
  ].join('');
}

function clip(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}
