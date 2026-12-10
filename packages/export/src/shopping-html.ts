import type { ShoppingListHtmlFn } from './api.js';
import { escapeHtml, fmtUsd } from './fmt.js';

/**
 * Printable shopping list. Self-contained by construction: one HTML string,
 * all CSS inline in a <style> block, system font stack, no scripts, no
 * images, no external stylesheets or fonts. The only outbound references are
 * the retailer search links themselves (<a href>), generated offline by
 * @dm/optimize via @dm/catalog. The light palette doubles as the print
 * palette, so the page is ink-friendly on paper and legible on screen.
 */

const STYLE = `
  :root { --ink: #1c2025; --muted: #5b6470; --line: #d8dce2; --soft: #f4f6f8; --accent: #0a5c36; --warn-border: #b4540a; --warn-bg: #fdf3e6; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font: 14px/1.55 "Segoe UI", system-ui, -apple-system, Roboto, sans-serif; color: var(--ink); background: #fff; max-width: 920px; margin: 0 auto; padding: 44px 36px; }
  header { border-bottom: 3px solid var(--ink); padding-bottom: 14px; }
  header h1 { font-size: 26px; letter-spacing: -0.01em; }
  header .design { font-size: 17px; color: var(--muted); margin-top: 2px; }
  header .meta { font-size: 12px; color: var(--muted); margin-top: 6px; text-transform: uppercase; letter-spacing: 0.08em; }
  .disclaimer { border: 2px solid var(--warn-border); background: var(--warn-bg); border-radius: 8px; padding: 14px 18px; margin: 22px 0; font-size: 13px; }
  .disclaimer strong { display: block; text-transform: uppercase; letter-spacing: 0.08em; font-size: 12px; margin-bottom: 4px; }
  section.retailer { margin-top: 30px; }
  section.retailer h2 { font-size: 18px; display: flex; align-items: baseline; gap: 10px; }
  .badge { font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: var(--muted); border: 1px solid var(--line); border-radius: 999px; padding: 2px 9px; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: 0.07em; color: var(--muted); border-bottom: 2px solid var(--ink); padding: 6px 8px; }
  th.num, td.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
  td { padding: 9px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
  td .query { font-size: 12px; color: var(--muted); margin-top: 2px; }
  .btn { display: inline-block; border: 1.5px solid var(--accent); color: var(--accent); padding: 4px 12px; border-radius: 6px; text-decoration: none; font-size: 12px; font-weight: 600; white-space: nowrap; }
  .btn-url { font-size: 10px; color: var(--muted); margin-top: 3px; max-width: 180px; overflow-wrap: anywhere; }
  .in-person { font-size: 12px; color: var(--muted); font-style: italic; white-space: nowrap; }
  tfoot td { font-weight: 700; border-top: 2px solid var(--ink); border-bottom: none; background: var(--soft); }
  .grand { margin-top: 34px; border-top: 3px double var(--ink); padding-top: 12px; display: flex; justify-content: space-between; font-size: 19px; font-weight: 700; }
  footer { margin-top: 30px; font-size: 12px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 10px; }
  @media print {
    body { padding: 0; max-width: none; }
    section.retailer { break-inside: avoid; }
    .btn { border-width: 1px; }
    a { color: inherit; }
  }
  @page { margin: 16mm; }
`;

export const shoppingListHtml: ShoppingListHtmlFn = (design, list) => {
  const itemCount = list.byRetailer.reduce((n, group) => n + group.items.length, 0);

  const sections = list.byRetailer
    .map((group) => {
      const rows = group.items
        .map((item) => {
          const unitLabel = item.stock.packQty !== undefined && item.stock.packQty > 1 ? ` <span class="query">(pack of ${item.stock.packQty})</span>` : '';
          const link = item.searchUrl
            ? `<a class="btn" href="${escapeHtml(item.searchUrl)}">Search ${escapeHtml(group.retailer.name)}</a>` +
              `<div class="btn-url">${escapeHtml(item.searchUrl.replace(/^[a-z]+:\/\//, ''))}</div>`
            : `<span class="in-person">buy in person</span>`;
          return (
            `<tr>` +
            `<td>${escapeHtml(item.stock.name)}${unitLabel}<div class="query">search: ${escapeHtml(item.stock.searchQuery)}</div></td>` +
            `<td class="num">${item.qty}</td>` +
            `<td class="num">${fmtUsd(item.stock.priceUsd)}</td>` +
            `<td class="num">${fmtUsd(item.lineTotalUsd)}</td>` +
            `<td>${link}</td>` +
            `</tr>`
          );
        })
        .join('\n');
      return (
        `<section class="retailer">` +
        `<h2>${escapeHtml(group.retailer.name)} <span class="badge">${escapeHtml(group.retailer.kind)}</span></h2>` +
        `<table>` +
        `<thead><tr><th>Item</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Line total</th><th></th></tr></thead>` +
        `<tbody>\n${rows}\n</tbody>` +
        `<tfoot><tr><td colspan="3">Subtotal — ${escapeHtml(group.retailer.name)}</td><td class="num">${fmtUsd(group.subtotalUsd)}</td><td></td></tr></tfoot>` +
        `</table>` +
        `</section>`
      );
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Shopping list — ${escapeHtml(design.meta.name)}</title>
<style>${STYLE}</style>
</head>
<body>
<header>
  <h1>Shopping list</h1>
  <p class="design">${escapeHtml(design.meta.name)}</p>
  <p class="meta">Design+Make &middot; ${list.byRetailer.length} retailer${list.byRetailer.length === 1 ? '' : 's'} &middot; ${itemCount} line item${itemCount === 1 ? '' : 's'}</p>
</header>
<aside class="disclaimer">
  <strong>Indicative pricing</strong>
  Every price on this list is a synthetic planning estimate seeded into the Design+Make catalog — editable by you and never a live quote.
  Confirm current prices and stock with each retailer before buying; the search links open the retailer&#39;s own search for the matching item.
</aside>
${sections}
<div class="grand"><span>Estimated total</span><span>${fmtUsd(list.totalUsd)}</span></div>
<footer>Quantities come from the optimized cut plan (kerf and waste included) plus the hardware bill of materials. Local and fabrication purchases have no search link — take this list with you.</footer>
</body>
</html>`;
};
